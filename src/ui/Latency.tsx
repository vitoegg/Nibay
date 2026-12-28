import type { DelayHistoryEntry } from '../api/types'
import { delayClass } from '../lib/format'
import { delayTipProps } from './DelayTip'

const SAMPLES = 10
const STEP = 5
const HEIGHT = 16
const WIDTH = SAMPLES * STEP - 2
const BASE_Y = HEIGHT - 1.5
const FULL_SCALE_MS = 450

export function Latency({
  delay,
  history,
  tipName,
}: {
  delay: number | null
  history?: DelayHistoryEntry[]
  tipName?: string
}) {
  return (
    <span class={`latency ${delayClass(delay)}`} {...delayTipProps(tipName, history)}>
      {delay === null ? (
        <small>未测</small>
      ) : delay <= 0 ? (
        <small>超时</small>
      ) : (
        <>
          {delay}
          <small>ms</small>
        </>
      )}
    </span>
  )
}

export function Pulse({ history }: { history: DelayHistoryEntry[] }) {
  if (history.length === 0) return null
  const recent = history.slice(-SAMPLES)
  const offset = SAMPLES - recent.length
  const paths: Record<string, string> = {}
  for (let i = 0; i < recent.length; i++) {
    const delay = recent[i].delay
    const tone = delayClass(delay)
    const x = (offset + i) * STEP + 1.5
    const seg =
      delay <= 0
        ? `M${x} ${BASE_Y}v0`
        : `M${x} ${BASE_Y}v-${(1.5 + Math.min(1, delay / FULL_SCALE_MS) * (HEIGHT - 4.5)).toFixed(1)}`
    paths[tone] = (paths[tone] || '') + seg
  }
  return (
    <svg class="pulse" width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
      {Object.entries(paths).map(([tone, d]) => (
        <path key={tone} class={tone} d={d} />
      ))}
    </svg>
  )
}
