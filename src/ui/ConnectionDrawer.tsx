import type { ConnectionRow } from '../api/types'
import { fmtBytes, fmtDuration, fmtSpeed, joinHostPort } from '../lib/format'
import { getGroupColor } from '../state/proxies'
import { Fact, Sheet } from './Sheet'

interface Props {
  connection: ConnectionRow
  onClose: () => void
  onDisconnect: (id: string) => void
}

export function ConnectionDrawer({ connection, onClose, onDisconnect }: Props) {
  const { raw, chains, pool, closedAt } = connection
  const { sourceIP, sourcePort, destinationIP, destinationPort, remoteDestination } = raw.metadata

  return (
    <Sheet
      side
      title={connection.host}
      sub={`${connection.typeLabel} · ${closedAt ? '持续' : '已连接'} ${fmtDuration(connection.startMs, closedAt)}`}
      onClose={onClose}
      footer={
        !closedAt && (
          <button class="btn btn-lg btn-danger full-w" onClick={() => onDisconnect(connection.id)}>
            断开连接
          </button>
        )
      }
    >
      <div class="metric-pair">
        <div class="pop-box">
          <div class="c-muted">下载</div>
          <div class="c-green metric-val">{fmtSpeed(connection.dlSpeed)}</div>
          <div class="c-sec">累计 {fmtBytes(connection.download)}</div>
        </div>
        <div class="pop-box">
          <div class="c-muted">上传</div>
          <div class="c-sky metric-val">{fmtSpeed(connection.ulSpeed)}</div>
          <div class="c-sec">累计 {fmtBytes(connection.upload)}</div>
        </div>
      </div>

      <div class="pop-box row-gap-6 wrap">
        <span class="fw-500">{connection.sourceIP}</span>
        {[...chains].reverse().map((step, i) => {
          const hi = step === pool || i === chains.length - 1
          return (
            <span key={`${step}-${i}`} class="row-gap-6 min-w-0">
              <span class="c-muted">→</span>
              <span class={`pool-chip${hi ? '' : ' neutral'}`} style={hi ? { '--t': getGroupColor(pool) } : undefined}>
                {step}
              </span>
            </span>
          )
        })}
      </div>

      <dl class="facts">
        <Fact label="源地址">{sourceIP ? joinHostPort(sourceIP, sourcePort) : '-'}</Fact>
        <Fact label="解析地址">{destinationIP ? joinHostPort(destinationIP, destinationPort) : '-'}</Fact>
        {remoteDestination && <Fact label="远端地址">{remoteDestination}</Fact>}
        <Fact label="规则">{connection.ruleLabel}</Fact>
      </dl>

      <details class="raw">
        <summary>原始数据</summary>
        <pre class="mono">{JSON.stringify(raw, null, 2)}</pre>
      </details>
    </Sheet>
  )
}
