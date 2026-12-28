import { useRef } from 'preact/hooks'
import { Icon } from '../lib/icons'

interface Props {
  value: string
  onChange: (value: string) => void
  placeholder: string
  class?: string
}

export function SearchBox({ value, onChange, placeholder, class: cls = '' }: Props) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div class={`search-box ${cls}`}>
      <Icon name="search" sw={2} />
      <input
        ref={input}
        type="text"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onInput={(e) => onChange(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          if (value) {
            e.preventDefault()
            e.stopPropagation()
            onChange('')
          } else {
            e.currentTarget.blur()
          }
        }}
      />
      {value && (
        <button
          class="search-clear"
          aria-label="清空搜索"
          onClick={() => {
            onChange('')
            input.current?.focus()
          }}
        >
          <Icon name="close" sw={2.4} />
        </button>
      )}
    </div>
  )
}
