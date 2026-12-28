import { signal } from '@preact/signals'

interface ToastState {
  text: string
  tone: 'ok' | 'warn' | 'err'
  visible: boolean
}

export const toastState = signal<ToastState>({ text: '', tone: 'ok', visible: false })

let timer: ReturnType<typeof setTimeout> | undefined

export function showToast(text: string, tone: 'ok' | 'warn' | 'err' = 'ok'): void {
  toastState.value = { text, tone, visible: true }
  if (timer !== undefined) clearTimeout(timer)
  timer = setTimeout(() => {
    toastState.value = { ...toastState.value, visible: false }
  }, 2400)
}
