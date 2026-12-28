import { toastState } from '../state/toast'

export function Toast() {
  const t = toastState.value
  return (
    <div class={`toast ${t.visible ? 'show' : ''}`} role="status" aria-live="polite">
      <span class={`dot ${t.tone}`} />
      <span>{t.text}</span>
    </div>
  )
}
