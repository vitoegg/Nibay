import { signal, useComputed } from '@preact/signals'
import { showToast } from './toast'

export type TaskKey = `${'group' | 'health' | 'update' | 'node' | 'rule' | 'rules'}:${string}`
type TaskPhase = 'busy' | 'done'

const DONE_MS = 1400
const phases = signal<Readonly<Record<string, TaskPhase>>>({})
const timers = new Map<TaskKey, ReturnType<typeof setTimeout>>()
let gen = 0

function setPhase(key: TaskKey, phase: TaskPhase | null): void {
  const cur = phases.value
  if (phase === null) {
    if (!(key in cur)) return
    const { [key]: _dropped, ...rest } = cur
    phases.value = rest
  } else if (cur[key] !== phase) {
    phases.value = { ...cur, [key]: phase }
  }
}

export function useTaskPhase(key: TaskKey): TaskPhase | null {
  return useComputed(() => phases.value[key] ?? null).value
}

export function clearTasks(): void {
  gen++
  for (const t of timers.values()) clearTimeout(t)
  timers.clear()
  phases.value = {}
}

export async function runTask(
  key: TaskKey,
  job: () => Promise<void>,
  messages?: { done?: string; failed: string },
): Promise<boolean> {
  if (phases.value[key] === 'busy') return false
  const curGen = gen
  clearTimeout(timers.get(key))
  timers.delete(key)
  setPhase(key, 'busy')
  try {
    await job()
  } catch {
    if (curGen !== gen) return false
    setPhase(key, null)
    if (messages) showToast(messages.failed, 'err')
    return false
  }
  if (curGen !== gen) return false
  setPhase(key, 'done')
  timers.set(
    key,
    setTimeout(() => {
      timers.delete(key)
      if (curGen === gen && phases.value[key] === 'done') setPhase(key, null)
    }, DONE_MS),
  )
  if (messages?.done) showToast(messages.done)
  return true
}
