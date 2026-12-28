import { batch, effect, signal } from '@preact/signals'
import { wsUrl } from '../api/client'
import { openStream } from '../api/stream'
import type { MemorySample, TrafficSample } from '../api/types'
import { mediaSignal, streamsAwake } from '../lib/visibility'
import { backend } from './backend'

const HISTORY_LEN = 60
const TRAFFIC_SILENCE_MS = 6000
const hideTopbarMemory = mediaSignal('(max-width: 1120px)')

export const dlHistory = new Float64Array(HISTORY_LEN)
export const ulHistory = new Float64Array(HISTORY_LEN)
export const memHistory = new Float64Array(HISTORY_LEN)

export const dlSpeed = signal(0)
export const ulSpeed = signal(0)
export const memInuse = signal(0)
export const trafficTick = signal(0)
export const memoryTick = signal(0)
export const telemetryOpen = signal(false)
/**
 * The core is unreachable. The traffic feed beats every second, so it alone decides;
 * everything else that talks to the core waits for this to clear.
 */
export const coreDown = signal(false)

effect(() => {
  const cfg = backend.value
  if (!cfg) return

  const onSample = (sample: TrafficSample) => {
    const down = Number(sample?.down) || 0
    const up = Number(sample?.up) || 0
    dlHistory.copyWithin(0, 1)
    ulHistory.copyWithin(0, 1)
    dlHistory[HISTORY_LEN - 1] = down
    ulHistory[HISTORY_LEN - 1] = up
    batch(() => {
      dlSpeed.value = down
      ulSpeed.value = up
      trafficTick.value++
    })
  }
  const onStatus = (ok: boolean) => {
    // A hidden page closes its streams on purpose
    const down = !ok && streamsAwake.peek()
    batch(() => {
      coreDown.value = down
      if (down) dlSpeed.value = ulSpeed.value = memInuse.value = 0
    })
  }
  const closeTraffic = openStream(wsUrl(cfg, '/traffic'), onSample, { onStatus, silenceMs: TRAFFIC_SILENCE_MS })

  return () => {
    closeTraffic()
    dlHistory.fill(0)
    ulHistory.fill(0)
    memHistory.fill(0)
    batch(() => {
      dlSpeed.value = 0
      ulSpeed.value = 0
      memInuse.value = 0
      telemetryOpen.value = false
      coreDown.value = false
    })
  }
})

effect(() => {
  const cfg = backend.value
  if (!cfg || coreDown.value || (hideTopbarMemory.value && !telemetryOpen.value)) return

  return openStream<MemorySample>(wsUrl(cfg, '/memory'), (sample) => {
    const inuse = Number(sample?.inuse) || 0
    if (inuse <= 0) return
    memHistory.copyWithin(0, 1)
    memHistory[HISTORY_LEN - 1] = inuse
    batch(() => {
      memInuse.value = inuse
      memoryTick.value++
    })
  })
})
