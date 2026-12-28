import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import nibayIcon from '../assets/nibay-icon.webp'
import { fmtBytes, fmtSpeed, joinHostPort } from '../lib/format'
import { Icon } from '../lib/icons'
import { activeTab, backend, bootState, setActiveTab, type TabName } from '../state/backend'
import { activeConnCount } from '../state/connections'
import { coreDown, dlHistory, dlSpeed, memInuse, telemetryOpen, trafficTick, ulSpeed } from '../state/telemetry'
import { DelayTip } from './DelayTip'
import { Glide } from './Glide'
import { Mascot } from './Mascot'
import { ModeSwitch } from './ModeSwitch'
import { SettingsModal } from './SettingsModal'
import { SparkCanvas, type SparkSeries } from './SparkCanvas'
import { TelemetryPopover } from './TelemetryPopover'

/** Tab names double as icon names */
const NAV_ITEMS: readonly [TabName, string][] = [
  ['proxies', '代理'],
  ['providers', '订阅'],
  ['connections', '连接'],
  ['rules', '规则'],
  ['logs', '日志'],
]

const MINI_SERIES: SparkSeries[] = [
  { data: dlHistory, color: '#34d399', fill: 'rgba(52,211,153,0.18)' },
]

function TelemetrySpeeds() {
  if (coreDown.value) {
    return (
      <div class="tele-pill-speeds">
        <span class="dot err" />
        连接已断开
      </div>
    )
  }
  return (
    <div class="tele-pill-speeds">
      <span class="speed-val c-green">↓ {fmtSpeed(dlSpeed.value)}</span>
      <span class="speed-val c-sky">↑ {fmtSpeed(ulSpeed.value)}</span>
    </div>
  )
}

function TelemetryMeta() {
  if (coreDown.value) return <span class="tele-pill-meta">正在重连</span>
  const mem = memInuse.value
  return (
    <span class="tele-pill-meta">
      <span class="c-primary">{activeConnCount.value}</span> 连接 · {mem > 0 ? fmtBytes(mem) : '-'}
    </span>
  )
}

export function Shell({ children }: { children: ComponentChildren }) {
  const [settingsOpen, setSettingsOpen] = useState(false)

  useEffect(() => {
    const onDocClick = () => {
      telemetryOpen.value = false
    }
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') telemetryOpen.value = false
      if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return
      if (e.key === '/') {
        const input = document.querySelector<HTMLInputElement>('.workspace .search-box input')
        if (input) {
          e.preventDefault()
          input.focus()
        }
      }
      const tab = NAV_ITEMS[Number(e.key) - 1]
      if (tab) setActiveTab(tab[0])
    }
    document.addEventListener('click', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('click', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const boot = bootState.value
  const cfg = boot.kind === 'booting' ? boot.target : backend.value
  const hostText = cfg ? joinHostPort(cfg.host, cfg.port) : ''
  const curTab = activeTab.value
  const teleOpen = telemetryOpen.value

  return (
    <div class="shell">
      <header class="topbar">
        <div class="top-left">
          <div class="brand">
            <img class="brand-mark" src={nibayIcon} alt="" width={32} height={32} />
            <div class="brand-info">
              <div class="brand-title">
                <span>Nibay</span>
                <span class="brand-ver">{__APP_VERSION__}</span>
              </div>
              <div class="brand-sub">
                <span class={`dot ${boot.kind === 'booting' ? 'warn' : coreDown.value ? 'err' : ''}`} />
                <span>{hostText}</span>
              </div>
            </div>
          </div>

          <nav class="ws-nav glide-box" aria-label="主导航">
            <Glide />
            {NAV_ITEMS.map(([key, label]) => (
              <button
                key={key}
                class={`ws-btn ${curTab === key ? 'active' : ''}`}
                aria-current={curTab === key ? 'page' : undefined}
                onClick={() => setActiveTab(key)}
              >
                <Icon name={key} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div class="top-right">
          <button
            class={`tele-pill ${teleOpen ? 'open' : ''}`}
            aria-label="60 秒流量与连接分布"
            onClick={(e) => {
              e.stopPropagation()
              telemetryOpen.value = !teleOpen
            }}
          >
            <TelemetrySpeeds />
            <SparkCanvas
              series={MINI_SERIES}
              tick={trafficTick}
              class="tele-pill-canvas"
              width={52}
              height={20}
            />
            <span class="tele-pill-sep" />
            <TelemetryMeta />
          </button>

          <ModeSwitch />

          <button
            class="icon-btn"
            aria-label="后端设置"
            onClick={() => setSettingsOpen(true)}
          >
            <Icon name="settings" sw={1.8} />
          </button>
        </div>
      </header>

      <main class={`workspace ${curTab === 'connections' || curTab === 'logs' ? 'fill' : ''}`}>
        {/* Drawn once here, so it never moves when the page changes */}
        <Mascot />
        {children}
      </main>

      {teleOpen && <TelemetryPopover onClose={() => (telemetryOpen.value = false)} />}
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      <DelayTip />
    </div>
  )
}
