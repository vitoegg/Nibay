import { effect } from '@preact/signals'
import { streamsAwake } from '../lib/visibility'

const INITIAL_RETRY_MS = 800
const MAX_RETRY_MS = 10000

interface StreamOptions {
  onStatus?: (connected: boolean) => void
  /**
   * Reconnect after this long without a message. A router that loses power never closes its sockets.
   * Only for feeds the core pushes on a fixed beat.
   */
  silenceMs?: number
}

export function openStream<T>(
  url: string,
  onMessage: (data: T) => void,
  { onStatus, silenceMs }: StreamOptions = {},
): () => void {
  let ws: WebSocket | null = null
  let retryMs = INITIAL_RETRY_MS
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let silenceTimer: ReturnType<typeof setTimeout> | undefined
  let closed = false

  const teardown = (notify: boolean) => {
    clearTimeout(silenceTimer)
    clearTimeout(retryTimer)
    retryTimer = undefined
    if (!ws) return
    const cur = ws
    ws = null
    cur.onopen = cur.onmessage = cur.onclose = cur.onerror = null
    if (cur.readyState <= WebSocket.OPEN) cur.close()
    if (notify) onStatus?.(false)
  }

  const schedule = () => {
    if (closed || !streamsAwake.value || retryTimer !== undefined) return
    retryTimer = setTimeout(() => {
      retryTimer = undefined
      connect()
    }, retryMs)
    retryMs = Math.min(MAX_RETRY_MS, Math.round(retryMs * 1.8))
  }

  const expectMessage = () => {
    if (silenceMs === undefined) return
    clearTimeout(silenceTimer)
    silenceTimer = setTimeout(() => {
      teardown(true)
      schedule()
    }, silenceMs)
  }

  const connect = () => {
    if (closed || !streamsAwake.value || ws) return
    try {
      const socket = new WebSocket(url)
      ws = socket
      expectMessage()
      socket.onopen = () => {
        retryMs = INITIAL_RETRY_MS
        onStatus?.(true)
      }
      socket.onmessage = (ev) => {
        expectMessage()
        onMessage(JSON.parse(ev.data as string) as T)
      }
      socket.onerror = () => socket.close()
      socket.onclose = () => {
        clearTimeout(silenceTimer)
        if (ws === socket) ws = null
        onStatus?.(false)
        schedule()
      }
    } catch {
      schedule()
    }
  }

  const dispose = effect(() => {
    if (streamsAwake.value) {
      retryMs = INITIAL_RETRY_MS
      connect()
    } else {
      teardown(true)
    }
  })

  return () => {
    closed = true
    dispose()
    teardown(false)
  }
}
