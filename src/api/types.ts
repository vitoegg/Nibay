export type ProxyMode = 'rule' | 'global' | 'direct'

export interface BackendConfig {
  protocol: 'http' | 'https'
  host: string
  port: string
  secret: string
}

export interface MihomoVersion {
  version: string
}

export interface MihomoConfigs {
  mode: ProxyMode
}

export interface DelayHistoryEntry {
  time: string
  delay: number
}

export interface MihomoProxy {
  name: string
  type: string
  udp?: boolean
  alive?: boolean
  all?: string[]
  now?: string
  fixed?: string
  hidden?: boolean
  testUrl?: string
  'provider-name'?: string
  history?: DelayHistoryEntry[]
  extra?: Record<string, { alive?: boolean; history?: DelayHistoryEntry[] }>
}

export interface MihomoProxyProvider {
  name: string
  vehicleType: string
  proxies: MihomoProxy[]
  testUrl?: string
  updatedAt?: string
  subscriptionInfo?: {
    Upload?: number
    Download?: number
    Total?: number
    Expire?: number
  } | null
}

export interface MihomoRule {
  index?: number
  type: string
  payload: string
  proxy: string
  extra?: {
    hitCount?: number
    missCount?: number
  }
}

export interface MihomoRuleProvider {
  name: string
  vehicleType: string
  behavior: string
  ruleCount: number
  updatedAt?: string
}

export interface MihomoConnectionRaw {
  id: string
  metadata: {
    network: string
    type: string
    sourceIP: string
    sourcePort: string
    destinationIP: string
    destinationPort: string
    host: string
    sniffHost?: string
    remoteDestination?: string
  }
  upload: number
  download: number
  start: string
  chains: string[]
  rule: string
  rulePayload: string
}

export interface MihomoConnectionsPayload {
  downloadTotal: number
  uploadTotal: number
  connections: MihomoConnectionRaw[] | null
}

export interface ConnectionRow {
  id: string
  sourceIP: string
  host: string
  typeLabel: string
  ruleLabel: string
  pool: string
  exitNode: string
  /** Exit first, as the core reports it */
  chains: string[]
  download: number
  upload: number
  dlSpeed: number
  ulSpeed: number
  startMs: number
  closedAt?: number
  /** Lazily populated lowercase search key */
  q?: string
  raw: MihomoConnectionRaw
}

export interface TrafficSample {
  up: number
  down: number
}

export interface MemorySample {
  inuse: number
}

export type LogLevel = 'debug' | 'info' | 'warning' | 'error'

export interface MihomoLogRaw {
  type: string
  payload: string
}

export interface LogEntry {
  seq: number
  time: string
  level: LogLevel
  payload: string
}
