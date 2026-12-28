import type { ComponentChildren } from 'preact'

interface Props {
  name: ComponentChildren
  tag?: ComponentChildren
  notes?: ComponentChildren
  /** Search box and segments; on narrow screens they drop below the header */
  tools?: ComponentChildren
  actions?: ComponentChildren
  /** The data has not arrived yet */
  loading?: boolean
  children?: ComponentChildren
}

/** First card of every page. Its header has the same size everywhere, because the shell draws the mascot over it. */
export function LeadCard({ name, tag, notes, tools, actions, loading, children }: Props) {
  return (
    <section class="panel lead">
      <div class="lead-head">
        <div class="lead-title">
          <span class="lead-name truncate">{name}</span>
          {tag && <span class="panel-tag">{tag}</span>}
          {notes && <span class="lead-notes">{notes}</span>}
        </div>
        {tools && <div class="lead-tools">{tools}</div>}
        <div class="lead-actions">{actions}</div>
      </div>
      {loading ? (
        <div class="skeleton" aria-label="正在加载">
          <span />
          <span />
          <span />
          <span />
        </div>
      ) : (
        children
      )}
    </section>
  )
}
