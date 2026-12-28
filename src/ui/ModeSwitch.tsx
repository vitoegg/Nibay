import { backend, PROXY_MODES, proxyMode } from '../state/backend'
import { switchProxyMode } from '../state/proxies'
import { Glide } from './Glide'

export function ModeSwitch() {
  const ready = Boolean(backend.value)
  return (
    <div class="mode-seg glide-box" role="group" aria-label="代理模式">
      <Glide />
      {PROXY_MODES.map((m) => (
        <button
          key={m.key}
          class={proxyMode.value === m.key ? 'active' : ''}
          aria-pressed={proxyMode.value === m.key}
          disabled={!ready}
          onClick={() => switchProxyMode(m.key)}
        >
          {m.label}
        </button>
      ))}
    </div>
  )
}
