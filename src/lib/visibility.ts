import { signal, type ReadonlySignal } from '@preact/signals'

const HIDDEN_GRACE_MS = 5000

export const pageVisible = signal(!document.hidden)
export const streamsAwake = signal(!document.hidden)

let hideTimer: ReturnType<typeof setTimeout> | undefined

document.addEventListener('visibilitychange', () => {
  const visible = !document.hidden
  pageVisible.value = visible
  clearTimeout(hideTimer)
  if (visible) {
    streamsAwake.value = true
  } else {
    hideTimer = setTimeout(() => {
      if (document.hidden) streamsAwake.value = false
    }, HIDDEN_GRACE_MS)
  }
})

export function mediaSignal(query: string): ReadonlySignal<boolean> {
  const mq = matchMedia(query)
  const matches = signal(mq.matches)
  mq.addEventListener('change', () => {
    matches.value = mq.matches
  })
  return matches
}

export const isMobileViewport = mediaSignal('(max-width: 860px)')
