import { countBy } from '../lib/count'
import { fmtBytes, fmtSpeed } from '../lib/format'
import { isMobileViewport } from '../lib/visibility'
import { activeConnCount, activeConnections, downloadTotal, uploadTotal } from '../state/connections'
import { getGroupColor } from '../state/proxies'
import {
  dlHistory,
  dlSpeed,
  memHistory,
  memInuse,
  memoryTick,
  trafficTick,
  ulHistory,
  ulSpeed,
} from '../state/telemetry'
import { Sheet } from './Sheet'
import { SparkCanvas, type SparkSeries } from './SparkCanvas'

const SPEED_SERIES: SparkSeries[] = [
  { data: ulHistory, color: '#38bdf8' },
  { data: dlHistory, color: '#34d399', fill: 'rgba(52,211,153,0.18)' },
]
const MEM_SERIES: SparkSeries[] = [{ data: memHistory, color: '#8f92ff', fill: 'rgba(143,146,255,0.18)' }]

const SpeedValues = () => (
  <span class="fw-500">
    <span class="c-green">↓ {fmtSpeed(dlSpeed.value)}</span> · <span class="c-sky">↑ {fmtSpeed(ulSpeed.value)}</span>
  </span>
)

const MemValue = () => <span class="fw-500">{memInuse.value > 0 ? fmtBytes(memInuse.value) : '-'}</span>

function PoolShareBox() {
  const totalConns = activeConnCount.value
  const pools = countBy(activeConnections.value, (c) => c.pool)
  return (
    <div class="pop-box">
      <div class="pop-label-row">
        <span class="c-muted">活跃连接分布</span>
        <span class="fw-500">{totalConns} 条</span>
      </div>
      {pools.length > 0 ? (
        <>
          <div class="share-bar">
            {pools.map(({ key, count }) => (
              <div key={key} style={{ width: `${(count / totalConns) * 100}%`, background: getGroupColor(key) }} />
            ))}
          </div>
          <div class="pop-legend">
            {pools.map(({ key, count }) => (
              <span key={key}>
                <span class="pool-pill-dot" style={{ background: getGroupColor(key) }} />
                {key} {count}
              </span>
            ))}
          </div>
        </>
      ) : (
        <div class="c-muted" style={{ marginTop: '6px' }}>
          暂无活跃连接
        </div>
      )}
    </div>
  )
}

const Totals = () => (
  <>
    累计 ↓ {fmtBytes(downloadTotal.value)} · ↑ {fmtBytes(uploadTotal.value)}
  </>
)

const Charts = () => (
  <>
    <div class="pop-box">
      <div class="pop-label-row">
        <span class="c-muted">最近 60 秒</span>
        <SpeedValues />
      </div>
      <SparkCanvas series={SPEED_SERIES} tick={trafficTick} class="pop-canvas-lg" height={68} />
    </div>
    <div class="pop-box">
      <div class="pop-label-row">
        <span class="c-muted">内存使用</span>
        <MemValue />
      </div>
      <SparkCanvas series={MEM_SERIES} tick={memoryTick} class="pop-canvas-sm" height={46} zeroBase={false} />
    </div>
    <PoolShareBox />
  </>
)

const TITLE = '实时流量'

export function TelemetryPopover({ onClose }: { onClose: () => void }) {
  if (isMobileViewport.value) {
    return (
      <Sheet title={TITLE} sub={<Totals />} onClose={onClose}>
        <Charts />
      </Sheet>
    )
  }
  return (
    <div class="tele-popover" onClick={(e) => e.stopPropagation()}>
      <div>
        <div class="pop-title">{TITLE}</div>
        <div class="pop-sub">
          <Totals />
        </div>
      </div>
      <Charts />
    </div>
  )
}
