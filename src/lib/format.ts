const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

export function fmtBytes(bytes: number): string {
  if (!(bytes > 0) || !Number.isFinite(bytes)) return '0 B'
  let v = bytes
  let i = 0
  while (v >= 1000 && i < 4) {
    v /= 1000
    i++
  }
  return `${v.toFixed(i === 0 || v >= 100 ? 0 : 1)} ${BYTE_UNITS[i]}`
}

export const fmtSpeed = (bps: number): string =>
  bps > 0 && Number.isFinite(bps) ? `${fmtBytes(bps)}/s` : '0 B/s'

export function fmtDuration(startMs: number, nowMs = Date.now()): string {
  const sec = Math.max(0, Math.floor((nowMs - startMs) / 1000))
  if (sec < 60) return `${sec}s`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ${sec % 60}s`
  const hrs = Math.floor(min / 60)
  return hrs < 24 ? `${hrs}h ${min % 60}m` : `${Math.floor(hrs / 24)}d ${hrs % 24}h`
}

const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`)
const fmtMonthDay = (d: Date) => `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const fmtDate = (d: Date) => `${d.getFullYear()}-${fmtMonthDay(d)}`
const fmtHourMinute = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`

export const fmtClock = (d = new Date()): string => `${fmtHourMinute(d)}:${pad2(d.getSeconds())}`

export function fmtDateTime(iso?: string): string {
  if (!iso || iso.startsWith('0001-')) return '-'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '-' : `${fmtDate(d)} ${fmtHourMinute(d)}`
}

export function fmtSampleTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  return fmtDate(d) === fmtDate(new Date()) ? fmtClock(d) : `${fmtMonthDay(d)} ${fmtHourMinute(d)}`
}

export function fmtExpire(unixSec?: number): string {
  if (!unixSec || unixSec <= 0) return '不限时'
  const d = new Date(unixSec * 1000)
  if (Number.isNaN(d.getTime())) return '-'
  const days = Math.ceil((d.getTime() - Date.now()) / 86400000)
  return `${fmtDate(d)} (${days >= 0 ? `剩余 ${days} 天` : '已过期'})`
}

export function joinHostPort(host: string, port: string): string {
  const h = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host
  return port ? `${h}:${port}` : h
}

type DelayTone = 'fast' | 'good' | 'mid' | 'slow' | 'bad' | 'timeout' | 'none'

export const delayClass = (d: number | null): DelayTone =>
  d === null ? 'none' : d <= 0 ? 'timeout' : d < 80 ? 'fast' : d < 150 ? 'good' : d < 250 ? 'mid' : d < 400 ? 'slow' : 'bad'

export const fmtDelay = (d: number | null): string =>
  d === null ? '-' : d <= 0 ? '超时' : `${d} ms`
