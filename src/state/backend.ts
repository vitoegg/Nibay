import { signal } from '@preact/signals'
import { ApiError, probeBackend, request, type ReqInit } from '../api/client'
import type { BackendConfig, MihomoConfigs, MihomoVersion, ProxyMode } from '../api/types'
import { showToast } from './toast'

const TABS = ['proxies', 'providers', 'connections', 'rules', 'logs'] as const
export type TabName = (typeof TABS)[number]

export const PROXY_MODES: readonly { key: ProxyMode; label: string }[] = [
  { key: 'rule', label: '规则' },
  { key: 'global', label: '全局' },
  { key: 'direct', label: '直连' },
]

const STORAGE_KEY = 'nibay/backend-v1'
const TAB_KEY = 'nibay/tab'

function loadTab(): TabName {
  try {
    const saved = sessionStorage.getItem(TAB_KEY)
    return TABS.find((t) => t === saved) ?? 'proxies'
  } catch {
    return 'proxies'
  }
}

function loadCachedBackend(): BackendConfig | null {
  try {
    const p = JSON.parse(localStorage.getItem(STORAGE_KEY) || '') as Partial<BackendConfig>
    if (!p || typeof p.host !== 'string' || !p.host) return null
    return {
      protocol: p.protocol === 'https' ? 'https' : 'http',
      host: p.host,
      port: typeof p.port === 'string' ? p.port : '',
      secret: typeof p.secret === 'string' ? p.secret : '',
    }
  } catch {
    return null
  }
}

type BootState =
  | { kind: 'booting'; target: BackendConfig }
  | { kind: 'setup'; error: string }
  | { kind: 'ready' }

const initialTarget = loadCachedBackend()
export const activeTab = signal<TabName>(loadTab())
export const backend = signal<BackendConfig | null>(null)
export const coreVersion = signal('')
export const proxyMode = signal<ProxyMode>('rule')
export const bootState = signal<BootState>(
  initialTarget ? { kind: 'booting', target: initialTarget } : { kind: 'setup', error: '' },
)

let probeAbort: AbortController | null = null
let sessionAbort: AbortController | null = null
let connectEpoch = 0
let confirmedMode: ProxyMode = 'rule'
let modeEpoch = 0
let modeDirty = false
let modeQueue: Promise<void> = Promise.resolve()

export function setActiveTab(tab: TabName): void {
  activeTab.value = tab
  try {
    sessionStorage.setItem(TAB_KEY, tab)
  } catch {}
}

export function api<T>(path: string, init?: ReqInit): Promise<T> {
  const cfg = backend.value
  return cfg
    ? request<T>(cfg, path, { ...init, signal: sessionAbort?.signal })
    : Promise.reject(new ApiError(0, 'disconnected'))
}

export function defaultBackendDraft(): BackendConfig {
  const cached = loadCachedBackend()
  if (cached) return cached
  const isHttps = location.protocol === 'https:'
  return {
    protocol: isHttps ? 'https' : 'http',
    host: location.hostname || '127.0.0.1',
    port: location.port || (isHttps ? '443' : '9090'),
    secret: '',
  }
}

export async function refreshCoreConfig(): Promise<void> {
  // A read overtaking a pending mode change would bring the old mode back
  await modeQueue
  const epoch = modeEpoch
  try {
    const conf = await api<MihomoConfigs>('/configs')
    const mode = conf?.mode?.toLowerCase()
    if (epoch === modeEpoch && (mode === 'rule' || mode === 'global' || mode === 'direct')) {
      confirmedMode = mode
      proxyMode.value = mode
    }
  } catch {}
}

/** The core may come back from a restart as a different version */
export async function refreshCoreVersion(): Promise<void> {
  const cfg = backend.peek()
  const res = await api<MihomoVersion>('/version').catch(() => null)
  if (res && cfg === backend.peek()) coreVersion.value = res.version
}

function startSession(cfg: BackendConfig | null): void {
  probeAbort?.abort()
  probeAbort = null
  sessionAbort?.abort()
  sessionAbort = cfg && new AbortController()
  connectEpoch++
  modeEpoch++
  confirmedMode = 'rule'
  modeDirty = false
  modeQueue = Promise.resolve()
  backend.value = cfg
}

export async function connectBackend(cfg: BackendConfig): Promise<string | null> {
  probeAbort?.abort()
  const ctrl = new AbortController()
  probeAbort = ctrl
  const epoch = ++connectEpoch

  const result = await probeBackend(cfg, 4000, ctrl.signal)
  if (epoch !== connectEpoch) return null
  probeAbort = null
  if (!result.ok) return result.message

  const active = { ...cfg }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(active))
  } catch {}

  startSession(active)
  coreVersion.value = result.version
  bootState.value = { kind: 'ready' }
  document.title = `Nibay · ${active.host}`
  return null
}

export function openSetupScreen(): void {
  startSession(null)
  bootState.value = { kind: 'setup', error: '' }
  document.title = 'Nibay'
}

export function changeProxyMode(mode: ProxyMode): Promise<ProxyMode | null> {
  const activeBackend = backend.value
  if (!activeBackend || proxyMode.value === mode) return Promise.resolve(null)
  proxyMode.value = mode
  const epoch = ++modeEpoch

  const task = modeQueue.then(async (): Promise<ProxyMode | null> => {
    if (epoch !== modeEpoch || backend.value !== activeBackend) return null
    try {
      await api<void>('/configs', { method: 'PATCH', body: JSON.stringify({ mode }) })
      if (backend.value !== activeBackend) return null
      confirmedMode = mode
      if (epoch !== modeEpoch) {
        modeDirty = true
        return null
      }
      modeDirty = false
      showToast(`已切至${PROXY_MODES.find((m) => m.key === mode)?.label}模式`)
      return mode
    } catch {
      if (epoch === modeEpoch && backend.value === activeBackend) {
        proxyMode.value = confirmedMode
        showToast('切换模式失败', 'err')
        if (modeDirty) {
          modeDirty = false
          return confirmedMode
        }
      }
      return null
    }
  })

  modeQueue = task.then(() => undefined, () => undefined)
  return task
}

export async function bootApp(): Promise<void> {
  const boot = bootState.value
  if (boot.kind !== 'booting') return
  const err = await connectBackend(boot.target)
  if (err && bootState.value.kind === 'booting') bootState.value = { kind: 'setup', error: err }
}
