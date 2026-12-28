import { effect, signal } from '@preact/signals'
import { wsUrl } from '../api/client'
import { openStream } from '../api/stream'
import type { LogEntry, LogLevel, MihomoLogRaw } from '../api/types'
import { fmtClock } from '../lib/format'
import { backend } from './backend'
import { coreDown } from './telemetry'

const LOG_CAP = 500
const FLUSH_MS = 250

export const logEntries = signal<LogEntry[]>([])
export const logLevel = signal<LogLevel>('info')
export const logsActive = signal(false)
export const logsPaused = signal(false)
export const logsConnected = signal(false)

let seq = 1

effect(() => {
  const cfg = backend.value
  if (!cfg) {
    logsPaused.value = false
    logEntries.value = []
    logsConnected.value = false
    return
  }
  if (coreDown.value || !logsActive.value || logsPaused.value) {
    logsConnected.value = false
    return
  }

  let pending: LogEntry[] = []
  let flushTimer: ReturnType<typeof setTimeout> | undefined

  const flush = () => {
    flushTimer = undefined
    if (pending.length === 0) return
    const items = pending.length > LOG_CAP ? pending.slice(-LOG_CAP) : pending
    items.reverse()
    pending = []
    logEntries.value = items.concat(logEntries.value).slice(0, LOG_CAP)
  }

  const close = openStream<MihomoLogRaw>(
    wsUrl(cfg, '/logs', { level: logLevel.value }),
    (raw) => {
      if (!raw?.payload) return
      const lvl = (raw.type || 'info').toLowerCase()
      const level: LogLevel =
        lvl === 'debug' || lvl === 'warning' || lvl === 'error' ? lvl : 'info'
      pending.push({ seq: seq++, time: fmtClock(), level, payload: raw.payload })
      if (flushTimer === undefined) flushTimer = setTimeout(flush, FLUSH_MS)
    },
    {
      onStatus: (ok) => {
        logsConnected.value = ok
      },
    },
  )

  return () => {
    clearTimeout(flushTimer)
    close()
    logsConnected.value = false
  }
})
