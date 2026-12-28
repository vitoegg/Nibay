import type { ComponentChildren } from 'preact'
import type { Bucket } from '../lib/count'

interface Props {
  /** Label of the pill that clears the filter */
  all: ComponentChildren
  items: Bucket[]
  selected: string | null
  onSelect: (key: string | null) => void
  colorOf?: (key: string) => string
}

/** One line of pills that scrolls sideways when it runs out of room */
export function FilterGroup({ all, items, selected, onSelect, colorOf }: Props) {
  return (
    <div class="filter-group">
      <button
        class={`filter-pill ${selected === null ? 'active' : ''}`}
        aria-pressed={selected === null}
        onClick={() => onSelect(null)}
      >
        {all}
      </button>
      <div
        class="filter-scroll"
        // A plain mouse wheel only scrolls vertically
        onWheel={(e) => {
          e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        {items.map(({ key, count }) => (
          <button
            key={key}
            class={`filter-pill ${selected === key ? 'active' : count === 0 ? 'c-muted' : ''}`}
            aria-pressed={selected === key}
            onClick={(e) => {
              e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
              onSelect(selected === key ? null : key)
            }}
          >
            {colorOf && <span class="pool-pill-dot" style={{ background: colorOf(key) }} />}
            {key}
            <span class="pill-count">{count}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
