import { batch, computed, effect, signal } from '@preact/signals'
import { enc, wsUrl } from '../api/client'
import { openStream } from '../api/stream'
import type { ConnectionRow, MihomoConnectionRaw, MihomoConnectionsPayload } from '../api/types'
import { joinHostPort } from '../lib/format'
import { createLimiter } from '../lib/limit'
import { pageVisible } from '../lib/visibility'
import { activeTab, api, backend } from './backend'
import { coreDown, telemetryOpen } from './telemetry'
import { showToast } from './toast'

const CLOSED_CAP = 300
const REALTIME_INTERVAL_MS = 1000
const SUMMARY_POLL_MS = 10000
const BG_CLOSE_TIMEOUT_MS = 3000

export const activeConnections = signal<ConnectionRow[]>([])
export const closedConnections = signal<ConnectionRow[]>([])
export const connectionsLoaded = signal(false)
export const activeConnCount = computed(() => activeConnections.value.length)
export const downloadTotal = signal(0)
export const uploadTotal = signal(0)
export const connectionsPaused = signal(false)

const EMPTY_COUNTS: ReadonlyMap<string, number> = new Map()

/** Live connections passing through each group or node */
export const groupConnCounts = computed<ReadonlyMap<string, number>>(() => {
  const conns = activeConnections.value
  if (conns.length === 0) return EMPTY_COUNTS
  const map = new Map<string, number>()
  for (const c of conns) {
    const { chains } = c
    for (let i = 0; i < chains.length; i++) {
      const step = chains[i]
      if (chains.indexOf(step) !== i) continue
      map.set(step, (map.get(step) ?? 0) + 1)
    }
  }
  return map
})

const needRealtime = computed(
  () => (activeTab.value === 'connections' && !connectionsPaused.value) || telemetryOpen.value,
)

let lastFrameAt = 0
let sessionEpoch = 0
let frameGen = 0
let globalPruneEpoch = 0
let nextPruneId = 0
const scopePruneEpochs = new Map<string, number>()
let prevMap = new Map<string, ConnectionRow>()
const closedIdSet = new Set<string>()

function buildRow(
  raw: MihomoConnectionRaw,
  prev: ConnectionRow | undefined,
  elapsedSec: number,
): ConnectionRow {
  const download = raw.download || 0
  const upload = raw.upload || 0

  if (prev) {
    const dlSpeed = Math.max(0, Math.round((download - prev.download) / elapsedSec))
    const ulSpeed = Math.max(0, Math.round((upload - prev.upload) / elapsedSec))
    return download === prev.download && upload === prev.upload && prev.dlSpeed === 0 && prev.ulSpeed === 0
      ? prev
      : { ...prev, download, upload, dlSpeed, ulSpeed, raw }
  }

  const md = raw.metadata
  const net = (md.destinationPort === '443' || md.sniffHost) && md.network === 'udp' ? 'quic' : md.network
  const chains = Array.isArray(raw.chains) ? raw.chains : []
  const exitNode = chains[0] || '-'

  return {
    id: raw.id,
    sourceIP: md.sourceIP || '-',
    host: joinHostPort(md.host || md.sniffHost || md.destinationIP || '-', md.destinationPort),
    typeLabel: md.type ? `${md.type}/${net}` : net,
    ruleLabel: raw.rulePayload ? `${raw.rule}: ${raw.rulePayload}` : raw.rule || '-',
    pool: chains[1] ?? exitNode,
    exitNode,
    chains,
    download,
    upload,
    dlSpeed: 0,
    ulSpeed: 0,
    startMs: Date.parse(raw.start) || Date.now(),
    raw,
  }
}

function applyFrame(payload: MihomoConnectionsPayload, intervalMs: number): void {
  const now = performance.now()
  const elapsedSec = Math.max(intervalMs / 2, now - lastFrameAt) / 1000
  lastFrameAt = now

  const list = payload.connections ?? []
  const prevList = activeConnections.peek()
  const nextMap = new Map<string, ConnectionRow>()
  const active = new Array<ConnectionRow>(list.length)
  let sameActive = list.length === prevList.length

  for (let i = 0; i < list.length; i++) {
    const raw = list[i]
    const prev = prevMap.get(raw.id)
    const row = buildRow(raw, prev, elapsedSec)
    active[i] = row
    nextMap.set(raw.id, row)
    if (prev) prevMap.delete(raw.id)
    if (sameActive && row !== prevList[i]) sameActive = false
  }

  const closedAt = Date.now()
  const newlyClosed: ConnectionRow[] = []
  for (const gone of prevMap.values()) {
    if (!closedIdSet.has(gone.id)) {
      closedIdSet.add(gone.id)
      newlyClosed.push({ ...gone, dlSpeed: 0, ulSpeed: 0, closedAt })
    }
  }
  prevMap = nextMap

  batch(() => {
    downloadTotal.value = payload.downloadTotal
    uploadTotal.value = payload.uploadTotal
    connectionsLoaded.value = true
    if (!sameActive || (list.length > 0 && activeTab.peek() === 'connections')) {
      activeConnections.value = active
    }
    if (newlyClosed.length > 0) {
      const merged = newlyClosed.concat(closedConnections.value)
      if (merged.length > CLOSED_CAP) {
        for (let i = CLOSED_CAP; i < merged.length; i++) closedIdSet.delete(merged[i].id)
        merged.length = CLOSED_CAP
      }
      closedConnections.value = merged
    }
  })
}

function resetConnections(): void {
  lastFrameAt = 0
  sessionEpoch++
  frameGen++
  globalPruneEpoch++
  scopePruneEpochs.clear()
  prevMap.clear()
  closedIdSet.clear()
  batch(() => {
    activeConnections.value = []
    closedConnections.value = []
    connectionsLoaded.value = false
    downloadTotal.value = 0
    uploadTotal.value = 0
    connectionsPaused.value = false
  })
}

effect(() => (backend.value ? () => resetConnections() : resetConnections()))

// Off while the core is down. 1s WS only when inspecting live connections or telemetry popover; 10s HTTP poll otherwise
effect(() => {
  const cfg = backend.value
  if (!cfg || coreDown.value) return
  const sEpoch = sessionEpoch

  if (needRealtime.value) {
    return openStream<MihomoConnectionsPayload>(
      wsUrl(cfg, '/connections', { interval: String(REALTIME_INTERVAL_MS) }),
      (payload) => {
        frameGen++
        applyFrame(payload, REALTIME_INTERVAL_MS)
      },
      {
        onStatus: (ok) => {
          if (!ok && pageVisible.peek() && sEpoch === sessionEpoch) connectionsLoaded.value = true
        },
      },
    )
  }

  if (!pageVisible.value) return

  let cancelled = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const schedule = (delay = SUMMARY_POLL_MS) => {
    if (!cancelled && timer === undefined) {
      timer = setTimeout(() => {
        timer = undefined
        void poll()
      }, delay)
    }
  }
  const poll = async () => {
    if (cancelled) return
    const remaining = SUMMARY_POLL_MS - (performance.now() - lastFrameAt)
    if (lastFrameAt > 0 && remaining > REALTIME_INTERVAL_MS) return schedule(remaining)
    const gen = ++frameGen
    const payload = await api<MihomoConnectionsPayload>('/connections').catch(() => null)
    if (cancelled) return
    try {
      if (payload && gen === frameGen) applyFrame(payload, SUMMARY_POLL_MS)
    } finally {
      connectionsLoaded.value = true
      schedule()
    }
  }

  const age = performance.now() - lastFrameAt
  if (lastFrameAt === 0 || age >= SUMMARY_POLL_MS) void poll()
  else schedule(Math.max(REALTIME_INTERVAL_MS, SUMMARY_POLL_MS - age))

  return () => {
    cancelled = true
    clearTimeout(timer)
  }
})

function dropActiveIds(ids: readonly string[], expectedSession: number): void {
  if (ids.length === 0 || expectedSession !== sessionEpoch) return
  frameGen++
  const drop = new Set(ids)
  activeConnections.value = activeConnections.value.filter((c) => !drop.has(c.id))
}

async function closeIds(
  ids: readonly string[],
  alive?: () => boolean,
  timeoutMs?: number,
): Promise<string[]> {
  const closed: string[] = []
  const init = timeoutMs ? { method: 'DELETE', timeoutMs } : { method: 'DELETE' }
  const queued = createLimiter()
  await Promise.all(
    ids.map((id) =>
      queued(async () => {
        if (alive && !alive()) return
        try {
          await api<void>(`/connections/${enc(id)}`, init)
          closed.push(id)
        } catch {}
      }),
    ),
  )
  return closed
}

type RoutePruneRunner = (
  waitMatcher: () => Promise<((raw: MihomoConnectionRaw) => boolean) | null>,
) => Promise<void>

export async function runRoutePrune(
  scope: string | null,
  exec: (alive: () => boolean, prune: RoutePruneRunner) => Promise<void>,
): Promise<void> {
  const sEpoch = sessionEpoch
  const gVer = scope === null ? ++globalPruneEpoch : globalPruneEpoch
  const sVer = scope === null ? (scopePruneEpochs.clear(), 0) : ++nextPruneId
  if (scope !== null) scopePruneEpochs.set(scope, sVer)

  const alive = () =>
    sEpoch === sessionEpoch &&
    gVer === globalPruneEpoch &&
    (scope === null || scopePruneEpochs.get(scope) === sVer)

  const prune: RoutePruneRunner = async (waitMatcher) => {
    if (!alive()) return
    const gen = ++frameGen
    const [matcher, conns] = await Promise.all([
      waitMatcher(),
      api<MihomoConnectionsPayload>('/connections')
        .catch(() => null)
        .then((p) => {
          if (!p || sEpoch !== sessionEpoch) return null
          if (gen === frameGen) applyFrame(p, REALTIME_INTERVAL_MS)
          return p.connections ?? []
        }),
    ])
    if (!alive() || !matcher || !conns?.length) return
    const ids = conns.filter(matcher).map((c) => c.id)
    if (ids.length > 0) dropActiveIds(await closeIds(ids, alive, BG_CLOSE_TIMEOUT_MS), sEpoch)
  }

  try {
    await exec(alive, prune)
  } finally {
    if (scope !== null && sEpoch === sessionEpoch && scopePruneEpochs.get(scope) === sVer) {
      scopePruneEpochs.delete(scope)
    }
  }
}

export const disconnectOne = (id: string): Promise<string[]> => disconnectMany([id], false, true)

export async function disconnectMany(ids: string[], isAllActive: boolean, single = false): Promise<string[]> {
  if (ids.length === 0) return []
  const sEpoch = sessionEpoch
  try {
    if (isAllActive) {
      await api<void>('/connections', { method: 'DELETE' })
      if (sEpoch === sessionEpoch) {
        frameGen++
        activeConnections.value = []
        showToast(`已断开 ${ids.length} 条连接`)
      }
      return ids
    }
    const closed = await closeIds(ids, () => sEpoch === sessionEpoch)
    if (closed.length === 0) throw new Error('all failed')
    dropActiveIds(closed, sEpoch)
    const failed = ids.length - closed.length
    if (sEpoch === sessionEpoch) {
      showToast(
        single
          ? '已断开连接'
          : failed > 0
            ? `已断开 ${closed.length} 条连接，${failed} 条失败`
            : `已断开 ${ids.length} 条连接`,
        failed > 0 ? 'warn' : 'ok',
      )
    }
    return closed
  } catch {
    if (sEpoch === sessionEpoch) showToast(single ? '断开连接失败' : '批量断开连接失败', 'err')
    return []
  }
}
