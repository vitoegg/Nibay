import { computed, signal } from '@preact/signals'
import { enc } from '../api/client'
import type {
  DelayHistoryEntry,
  MihomoConnectionRaw,
  MihomoProxy,
  MihomoProxyProvider,
  ProxyMode,
} from '../api/types'
import { createLimiter } from '../lib/limit'
import { FALLBACK_GROUP_COLOR, PALETTE, specialTargetColor } from '../lib/palette'
import { api, changeProxyMode, proxyMode } from './backend'
import { runRoutePrune } from './connections'
import { runTask } from './tasks'
import { showToast } from './toast'

const rawProxies = signal<Record<string, MihomoProxy>>({})
export const proxyProviders = signal<MihomoProxyProvider[]>([])
export const proxiesLoaded = signal(false)
/** Choices already shown in the UI while the core is still confirming them */
export const pendingChoice = signal<Record<string, string>>({})

export const allProxyMap = computed<Record<string, MihomoProxy>>(() => {
  const merged: Record<string, MihomoProxy> = { ...rawProxies.value }
  for (const prov of proxyProviders.value) {
    for (const p of prov.proxies) merged[p.name] ??= p
  }
  return merged
})

export const visibleGroups = computed<MihomoProxy[]>(() => {
  const map = rawProxies.value
  const globalGroup = map.GLOBAL
  const list: MihomoProxy[] = []
  const seen = new Set<string>()
  const push = (name: string) => {
    const item = map[name]
    if (item && Array.isArray(item.all) && !item.hidden && !seen.has(name)) {
      list.push(item)
      seen.add(name)
    }
  }
  if (globalGroup?.all) for (const name of globalGroup.all) push(name)
  for (const name of Object.keys(map)) if (name !== 'GLOBAL') push(name)
  return proxyMode.value === 'global' && globalGroup?.all ? [globalGroup, ...list] : list
})

export interface GroupMeta {
  composite: boolean
  color: string
  testUrl: string | null
  testTargets: { name: string; url: string }[]
}

export const groupMetaMap = computed<Map<string, GroupMeta>>(() => {
  const groups = visibleGroups.value
  const raw = rawProxies.value
  const map = allProxyMap.value
  const groupNames = new Set(groups.map((g) => g.name))
  if (raw.GLOBAL) groupNames.add('GLOBAL')

  const provUrls = new Map<string, string>()
  for (const p of proxyProviders.value) if (p.testUrl) provUrls.set(p.name, p.testUrl)

  const resolveUrl = (g: MihomoProxy): string | null => {
    if (g.testUrl) return g.testUrl
    if (!g.all?.length) return null
    let common: string | null = null
    for (const m of g.all) {
      const provName = map[m]?.['provider-name']
      const url = provName ? provUrls.get(provName) : undefined
      if (!url) continue
      if (common === null) common = url
      else if (common !== url) return null
    }
    return common
  }

  const meta = new Map<string, GroupMeta>()
  let leafIdx = 0
  for (const g of groups) {
    const members = g.all ?? []
    const childGroups = members.reduce((n, m) => n + (groupNames.has(m) ? 1 : 0), 0)
    const composite = childGroups > 0 && childGroups >= members.length / 2
    const color =
      specialTargetColor(g.name) ??
      (composite ? FALLBACK_GROUP_COLOR : PALETTE[leafIdx++ % PALETTE.length])
    meta.set(g.name, { composite, color, testUrl: resolveUrl(g), testTargets: [] })
  }

  for (const g of groups) {
    const m = meta.get(g.name)!
    if (m.testUrl) {
      m.testTargets = [{ name: g.name, url: m.testUrl }]
    } else if (m.composite) {
      for (const name of g.all ?? []) {
        const child = raw[name]
        const url = meta.get(name)?.testUrl ?? (child?.all ? resolveUrl(child) : null)
        if (url) m.testTargets.push({ name, url })
      }
    }
  }
  return meta
})

export const getGroupColor = (name: string): string =>
  specialTargetColor(name) ?? groupMetaMap.value.get(name)?.color ?? FALLBACK_GROUP_COLOR

const NO_DELAY_TYPES = new Set(['Reject', 'RejectDrop', 'Pass', 'Compatible'])
const EMPTY_HISTORY: DelayHistoryEntry[] = []

export function getProxyHistory(proxy: MihomoProxy | undefined, testUrl?: string): DelayHistoryEntry[] {
  if (!proxy || NO_DELAY_TYPES.has(proxy.type)) return EMPTY_HISTORY
  if (testUrl && proxy.extra?.[testUrl]?.history?.length) return proxy.extra[testUrl].history!
  return proxy.type !== 'Direct' && proxy.history?.length ? proxy.history : EMPTY_HISTORY
}

export function getProxyDelay(proxy: MihomoProxy | undefined, testUrl?: string): number | null {
  const hist = getProxyHistory(proxy, testUrl)
  return hist[hist.length - 1]?.delay ?? null
}

export function resolveFinalNode(name: string, testUrl?: string) {
  const map = allProxyMap.value
  const pending = pendingChoice.value
  let cur = name
  let url = testUrl
  const seen = new Set<string>()
  while (cur && !seen.has(cur)) {
    seen.add(cur)
    const node = map[cur]
    if (!node) break
    if (node.testUrl) url = node.testUrl
    const next = pending[cur] ?? node.now
    if (!node.all || !next) {
      return { name: node.name, delay: getProxyDelay(node, url), history: getProxyHistory(node, url) }
    }
    cur = next
  }
  return { name: cur, delay: null, history: EMPTY_HISTORY }
}

let proxySession = 0
let proxyReqSeq = 0
let proxyAppliedSeq = 0
let providerAppliedSeq = 0
let choiceSeq = 0
const pendingTokens = new Map<string, number>()
const groupWriteQueue = new Map<string, Promise<void>>()
const dirtyGroups = new Set<string>()

function clearPendingChoice(groupName: string, token?: number): void {
  if (token !== undefined && pendingTokens.get(groupName) !== token) return
  pendingTokens.delete(groupName)
  if (!(groupName in pendingChoice.value)) return
  const { [groupName]: _settled, ...rest } = pendingChoice.value
  pendingChoice.value = rest
}

function applyProxies(seq: number, proxies?: Record<string, MihomoProxy>): void {
  if (seq > proxyAppliedSeq) {
    proxyAppliedSeq = seq
    rawProxies.value = proxies ?? {}
  }
}

async function fetchProxiesOnly(): Promise<boolean> {
  const seq = ++proxyReqSeq
  const res = await api<{ proxies: Record<string, MihomoProxy> }>('/proxies').catch(() => null)
  if (res) applyProxies(seq, res.proxies)
  return res !== null
}

export async function fetchProxiesData(): Promise<boolean> {
  const session = proxySession
  const seq = ++proxyReqSeq
  const [pRes, ppRes] = await Promise.allSettled([
    api<{ proxies: Record<string, MihomoProxy> }>('/proxies'),
    api<{ providers: Record<string, MihomoProxyProvider> }>('/providers/proxies'),
  ])
  if (pRes.status === 'fulfilled') applyProxies(seq, pRes.value.proxies)
  if (ppRes.status === 'fulfilled' && seq > providerAppliedSeq) {
    providerAppliedSeq = seq
    proxyProviders.value = Object.values(ppRes.value.providers ?? {}).filter(
      (p) => p.name !== 'default' && p.vehicleType !== 'Compatible',
    )
  }
  if (session === proxySession) proxiesLoaded.value = true
  return pRes.status === 'fulfilled' && ppRes.status === 'fulfilled'
}

export function clearProxiesData(): void {
  proxySession++
  proxyAppliedSeq = providerAppliedSeq = ++proxyReqSeq
  pendingTokens.clear()
  groupWriteQueue.clear()
  dirtyGroups.clear()
  rawProxies.value = {}
  proxyProviders.value = []
  proxiesLoaded.value = false
  pendingChoice.value = {}
}

function enqueueGroupWrite(groupName: string, fn: () => Promise<void>): Promise<void> {
  const task = (groupWriteQueue.get(groupName) ?? Promise.resolve()).then(fn, fn)
  const tail = task.finally(() => {
    if (groupWriteQueue.get(groupName) === tail) groupWriteQueue.delete(groupName)
  })
  groupWriteQueue.set(groupName, tail)
  return task
}

type ConnMatcher = (c: MihomoConnectionRaw) => boolean

function groupStaleMatcher(groupName: string, releasedFixed?: string): ConnMatcher | null {
  const nextNow = releasedFixed ? undefined : rawProxies.value[groupName]?.now
  if (!releasedFixed && !nextNow) return null
  return ({ chains }) => {
    const i = Array.isArray(chains) ? chains.indexOf(groupName) : -1
    return i > 0 && (releasedFixed ? chains[i - 1] === releasedFixed : chains[i - 1] !== nextNow)
  }
}

function modeStaleMatcher(nextMode: ProxyMode): ConnMatcher {
  return ({ chains, rule, metadata }) => {
    if (!Array.isArray(chains)) return false
    const nonInner = metadata?.type !== 'Inner'
    if (nextMode === 'direct') return chains[0] !== 'DIRECT' && (nonInner || Boolean(rule) || chains.includes('GLOBAL'))
    if (nextMode === 'global') return !chains.includes('GLOBAL') && (nonInner || Boolean(rule))
    return !rule && (chains.includes('GLOBAL') || (nonInner && chains[0] === 'DIRECT'))
  }
}

function commitGroupSwitch(
  groupName: string,
  write: () => Promise<void>,
  onDone: () => string,
  failMsg: string,
  releasedSmartFixed?: string,
): Promise<void> {
  const session = proxySession
  return runRoutePrune(groupName, async (alive, prune) => {
    let wrote = false
    let failed = false
    await enqueueGroupWrite(groupName, async () => {
      if (!alive()) return
      try {
        await write()
        if (session === proxySession) dirtyGroups.add(groupName)
        wrote = true
      } catch {
        failed = true
      }
    })
    if (!alive()) return
    if (failed) {
      showToast(failMsg, 'err')
      if (dirtyGroups.delete(groupName)) {
        await prune(async () => ((await fetchProxiesOnly()) && alive() ? groupStaleMatcher(groupName) : null))
      } else {
        void fetchProxiesOnly()
      }
      return
    }
    if (!wrote) return
    dirtyGroups.delete(groupName)
    await prune(async () => {
      if (!(await fetchProxiesOnly()) || !alive()) return null
      showToast(onDone())
      return groupStaleMatcher(groupName, releasedSmartFixed)
    })
  })
}

export async function selectNode(groupName: string, nodeName: string): Promise<void> {
  if (rawProxies.value[groupName]?.type === 'LoadBalance') return
  const token = ++choiceSeq
  pendingTokens.set(groupName, token)
  pendingChoice.value = { ...pendingChoice.value, [groupName]: nodeName }
  try {
    await commitGroupSwitch(
      groupName,
      () => api<void>(`/proxies/${enc(groupName)}`, { method: 'PUT', body: JSON.stringify({ name: nodeName }) }),
      () => {
        clearPendingChoice(groupName, token)
        return `${groupName} → ${rawProxies.value[groupName]?.now || nodeName}`
      },
      `切换 ${groupName} 失败`,
    )
  } finally {
    clearPendingChoice(groupName, token)
  }
}

export async function clearFixed(groupName: string): Promise<void> {
  clearPendingChoice(groupName)
  const prev = rawProxies.value[groupName]
  await commitGroupSwitch(
    groupName,
    () => api<void>(`/proxies/${enc(groupName)}`, { method: 'DELETE' }),
    () => `${groupName} 已恢复自动`,
    `${groupName} 恢复自动失败`,
    prev?.type === 'Smart' && prev.fixed ? prev.fixed : undefined,
  )
}

export async function switchProxyMode(mode: ProxyMode): Promise<void> {
  if (proxyMode.value === mode) return
  await runRoutePrune(null, async (alive, prune) => {
    const settled = await changeProxyMode(mode)
    if (!settled || !alive()) return
    void fetchProxiesData()
    await prune(() => Promise.resolve(modeStaleMatcher(settled)))
  })
}

export async function testGroup(groupName: string): Promise<void> {
  const targets = groupMetaMap.value.get(groupName)?.testTargets
  if (!targets?.length) return
  await runTask(
    `group:${groupName}`,
    async () => {
      const queued = createLimiter()
      const results = await Promise.allSettled(
        targets.map((t) =>
          queued(() =>
            api<Record<string, number>>(
              `/group/${enc(t.name)}/delay?${new URLSearchParams({ url: t.url, timeout: '5000' })}`,
              { timeoutMs: 12000 },
            ),
          ),
        ),
      )
      await fetchProxiesData()
      const failed = results.filter((r) => r.status === 'rejected').length
      if (failed === results.length) throw new Error('all failed')
      if (failed > 0) showToast(`${groupName} ${failed} 个子组测速失败`, 'warn')
    },
    { failed: `${groupName} 测速失败` },
  )
}

export const runProviderHealthcheck = (name: string): Promise<boolean> =>
  runTask(
    `health:${name}`,
    async () => {
      await api<void>(`/providers/proxies/${enc(name)}/healthcheck`, { timeoutMs: 20000 })
      await fetchProxiesData()
    },
    { done: `${name} 检查完成`, failed: `${name} 检查失败` },
  )

export const runProviderUpdate = (name: string): Promise<boolean> =>
  runTask(
    `update:${name}`,
    async () => {
      await api<void>(`/providers/proxies/${enc(name)}`, { method: 'PUT', timeoutMs: 20000 })
      await fetchProxiesData()
    },
    { done: `${name} 已更新`, failed: `${name} 更新失败` },
  )

export async function testSingleProviderNode(provider: MihomoProxyProvider, nodeName: string): Promise<void> {
  if (!provider.testUrl) return showToast(`${provider.name} 未配置测速地址`, 'warn')
  const q = new URLSearchParams({ url: provider.testUrl, timeout: '5000' })
  await runTask(`node:${provider.name}::${nodeName}`, async () => {
    const delay = await api<{ delay: number }>(
      `/providers/proxies/${enc(provider.name)}/${enc(nodeName)}/healthcheck?${q}`,
      { timeoutMs: 10000 },
    )
      .catch(() => api<{ delay: number }>(`/proxies/${enc(nodeName)}/delay?${q}`, { timeoutMs: 10000 }))
      .then((res) => res?.delay ?? 0)
      .catch(() => 0)
    await fetchProxiesData()
    showToast(delay > 0 ? `${nodeName} · ${delay} ms` : `${nodeName} 测速超时`, delay > 0 ? 'ok' : 'warn')
  })
}
