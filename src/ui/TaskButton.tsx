import { Icon, type IconName } from '../lib/icons'
import { useTaskPhase, type TaskKey } from '../state/tasks'

interface Props {
  task: TaskKey
  icon: IconName
  labels: { idle: string; busy: string; done: string }
  onClick: () => void
}

export function TaskButton({ task, icon, labels, onClick }: Props) {
  const phase = useTaskPhase(task)
  const cls = phase === 'busy' ? 'is-loading' : phase === 'done' ? 'is-done' : 'btn-ghost'
  return (
    <button class={`btn btn-xs ${cls}`} onClick={onClick}>
      <Icon name={phase === 'done' ? 'check' : icon} sw={phase === 'done' ? 2.3 : 2} />
      {labels[phase ?? 'idle']}
    </button>
  )
}
