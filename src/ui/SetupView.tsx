import { useState } from 'preact/hooks'
import type { BackendConfig } from '../api/types'
import { Icon } from '../lib/icons'
import { connectBackend, defaultBackendDraft } from '../state/backend'
import { Mascot } from './Mascot'

const NO_AUTOFILL = {
  type: 'text',
  autoComplete: 'off',
  spellcheck: false,
  'data-1p-ignore': '',
  'data-lpignore': 'true',
  'data-bwignore': 'true',
} as const

export function SetupView({ initialError = '' }: { initialError?: string }) {
  const [form, setForm] = useState<BackendConfig>(defaultBackendDraft)
  const [showSecret, setShowSecret] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(initialError)

  const patch = (next: Partial<BackendConfig>) => {
    if (error) setError('')
    setForm((prev) => ({ ...prev, ...next }))
  }

  const handleSubmit = async (e: Event) => {
    e.preventDefault()
    const host = form.host.trim()
    if (!host || submitting) return
    setSubmitting(true)
    try {
      const err = await connectBackend({ ...form, host, port: form.port.trim() })
      if (err) setError(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div class="setup-screen">
      <div class="setup-stack">
        <Mascot />
        <form class="setup-card" autoComplete="off" onSubmit={handleSubmit}>
          <div class="setup-brand">
            <div class="lead-name">Nibay</div>
            <div>连接 Mihomo</div>
          </div>

          <div class="field-grid">
            <div class="field-row-host">
              <div class="field">
                <label>协议</label>
                <button
                  type="button"
                  class="proto-toggle mono"
                  onClick={() => patch({ protocol: form.protocol === 'http' ? 'https' : 'http' })}
                >
                  {form.protocol}
                </button>
              </div>
              <div class="field field-host">
                <label>主机</label>
                <div class="field-input-wrap">
                  <input
                    {...NO_AUTOFILL}
                    class="mono"
                    name="backend-host"
                    value={form.host}
                    placeholder="127.0.0.1"
                    onInput={(e) => patch({ host: e.currentTarget.value })}
                  />
                </div>
              </div>
              <div class="field">
                <label>端口</label>
                <div class="field-input-wrap">
                  <input
                    {...NO_AUTOFILL}
                    class="mono"
                    name="backend-port"
                    inputMode="numeric"
                    value={form.port}
                    placeholder="9090"
                    onInput={(e) => patch({ port: e.currentTarget.value })}
                  />
                </div>
              </div>
            </div>

            <div class="field">
              <label>密码</label>
              <div class="field-input-wrap">
                <input
                  {...NO_AUTOFILL}
                  class={`mono${showSecret ? '' : ' masked'}`}
                  name="backend-secret"
                  autoCapitalize="off"
                  value={form.secret}
                  placeholder="选填"
                  onInput={(e) => patch({ secret: e.currentTarget.value })}
                />
                <button
                  type="button"
                  class="icon-btn"
                  style={{ width: '26px', height: '26px' }}
                  aria-label={showSecret ? '隐藏密码' : '显示密码'}
                  onClick={() => setShowSecret((v) => !v)}
                >
                  <Icon name={showSecret ? 'eyeOff' : 'eye'} sw={1.8} />
                </button>
              </div>
            </div>
          </div>

          {error && <div class="setup-error">{error}</div>}

          <button type="submit" class="btn btn-primary btn-lg" disabled={submitting || !form.host.trim()}>
            {submitting ? '连接中...' : '连接'}
          </button>

          <div class="setup-hint">配置保存在本地，下次自动连接</div>
        </form>
      </div>
    </div>
  )
}
