import { useState } from 'preact/hooks'
import { baseUrl } from '../api/client'
import { backend, bootState, coreVersion, openSetupScreen } from '../state/backend'
import { coreDown } from '../state/telemetry'
import { showToast } from '../state/toast'
import { ModeSwitch } from './ModeSwitch'
import { Fact, Sheet } from './Sheet'

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const [showSecret, setShowSecret] = useState(false)
  const boot = bootState.value
  const isBooting = boot.kind === 'booting'
  const cfg = isBooting ? boot.target : backend.value
  if (!cfg) return null

  const copySecret = async () => {
    try {
      await navigator.clipboard.writeText(cfg.secret)
      showToast('已复制密码')
    } catch {
      showToast('复制失败', 'err')
    }
  }

  return (
    <Sheet
      title="后端设置"
      sub="配置保存在本地，下次自动连接"
      onClose={onClose}
      footer={
        <button
          class="btn btn-lg full-w"
          onClick={() => {
            onClose()
            openSetupScreen()
          }}
        >
          修改配置
        </button>
      }
    >
      <ModeSwitch />
      <dl class="facts">
        <Fact label="后端地址">{baseUrl(cfg)}</Fact>
        <Fact label="核心版本">
          {isBooting ? (
            '连接中...'
          ) : (
            <span class="row-gap-8">
              <span class={`dot ${coreDown.value ? 'err' : ''}`} />
              Mihomo {coreVersion.value || '-'}
            </span>
          )}
        </Fact>
        <Fact label="密码">{!cfg.secret ? '未设置' : showSecret ? cfg.secret : '••••••••••••'}</Fact>
        {cfg.secret && (
          <div class="fact-actions">
            <button class="btn btn-ghost" onClick={() => setShowSecret((v) => !v)}>
              {showSecret ? '隐藏' : '查看'}
            </button>
            {/* Browsers offer the clipboard on https and localhost only */}
            {window.isSecureContext && (
              <button class="btn btn-ghost" onClick={copySecret}>
                复制
              </button>
            )}
          </div>
        )}
      </dl>
    </Sheet>
  )
}
