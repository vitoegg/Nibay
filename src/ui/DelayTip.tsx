import type { JSX } from 'preact'
import { signal } from '@preact/signals'
import { useEffect } from 'preact/hooks'
import type { DelayHistoryEntry } from '../api/types'
import { delayClass, fmtDelay, fmtSampleTime } from '../lib/format'

const SHOW_AFTER_MS = 160
const WIDTH = 296
const DISMISS_EVENTS = ['scroll', 'pointerdown', 'blur', 'resize'] as const
const MODIFIER_KEYS = new Set(['Meta', 'Control', 'Alt', 'Shift'])

const tip = signal<{ name: string; history: DelayHistoryEntry[]; rect: DOMRect } | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined
let listening = false

const onKeyDown = (e: KeyboardEvent) => {
  if (!MODIFIER_KEYS.has(e.key)) hideDelayTip()
}

function toggleListeners(on: boolean): void {
  if (listening === on) return
  listening = on
  const opts = { capture: true, passive: true } as const
  for (const ev of DISMISS_EVENTS) {
    if (on) window.addEventListener(ev, hideDelayTip, opts)
    else window.removeEventListener(ev, hideDelayTip, true)
  }
  if (on) window.addEventListener('keydown', onKeyDown, opts)
  else window.removeEventListener('keydown', onKeyDown, true)
}

function showDelayTip(anchor: Element, name: string, history: DelayHistoryEntry[]): void {
  clearTimeout(timer)
  toggleListeners(true)
  timer = setTimeout(() => {
    if (anchor.isConnected) tip.value = { name, history, rect: anchor.getBoundingClientRect() }
    else toggleListeners(false)
  }, SHOW_AFTER_MS)
}

function hideDelayTip(): void {
  clearTimeout(timer)
  toggleListeners(false)
  tip.value = null
}

export function delayTipProps(name?: string, history?: DelayHistoryEntry[]) {
  if (!name || !history?.length) return undefined
  return {
    'data-tip': '',
    onPointerEnter: (e: JSX.TargetedPointerEvent<Element>) => {
      if (e.pointerType === 'mouse') showDelayTip(e.currentTarget, name, history)
    },
    onPointerLeave: hideDelayTip,
  }
}

/** Recent tests of the hovered latency readout; drawn once at the shell root */
export function DelayTip() {
  useEffect(() => hideDelayTip, [])

  if (!tip.value) return null
  const { name, history, rect } = tip.value
  const recent = history.slice(-10)

  const estH = 114 + recent.length * 21
  const left = Math.max(12, Math.min(window.innerWidth - WIDTH - 12, rect.right - WIDTH))
  const spaceAbove = rect.top - 12
  const spaceBelow = window.innerHeight - rect.bottom - 12
  const vertical =
    spaceAbove < estH && spaceBelow >= spaceAbove
      ? { top: `${Math.round(rect.bottom + 8)}px` }
      : { bottom: `${Math.round(window.innerHeight - rect.top + 8)}px` }

  const okDelays = recent.map((h) => h.delay).filter((d) => d > 0)
  const max = okDelays.length ? Math.max(...okDelays) : null
  const min = okDelays.length ? Math.min(...okDelays) : null
  const avg = okDelays.length ? Math.round(okDelays.reduce((a, b) => a + b, 0) / okDelays.length) : null
  const timeouts = recent.length - okDelays.length
  const barCeiling = Math.max(60, max ?? 100)

  return (
    <div class="delay-tip" role="tooltip" style={{ left: `${Math.round(left)}px`, ...vertical }}>
      <div class="delay-tip-name truncate">{name}</div>
      <div class="delay-tip-bars" aria-hidden="true">
        {recent.map(({ delay }, i) => (
          <div
            key={i}
            class={`delay-tip-bar ${delayClass(delay)}`}
            style={delay > 0 ? { height: `${Math.max(16, Math.round((delay / barCeiling) * 100))}%` } : undefined}
          />
        ))}
      </div>
      <div class="delay-tip-summary">
        <span>最低 {fmtDelay(min)}</span>
        <span>均值 {fmtDelay(avg)}</span>
        <span>最高 {fmtDelay(max)}</span>
        {timeouts > 0 && <span class="timeout">超时 {timeouts}</span>}
      </div>
      <div class="delay-tip-list">
        {[...recent].reverse().map(({ time, delay }, i) => (
          <div key={i} class="delay-tip-row">
            <span class="c-muted">{fmtSampleTime(time)}</span>
            <span class={`delay ${delayClass(delay)}`}>{fmtDelay(delay)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
