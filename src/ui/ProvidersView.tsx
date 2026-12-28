import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import type { MihomoProxy, MihomoProxyProvider } from '../api/types'
import { cachedSearch, countBy } from '../lib/count'
import { fmtBytes, fmtDateTime, fmtExpire } from '../lib/format'
import { protoColor } from '../lib/palette'
import {
  getProxyDelay,
  getProxyHistory,
  proxiesLoaded,
  proxyProviders,
  runProviderHealthcheck,
  runProviderUpdate,
  testSingleProviderNode,
} from '../state/proxies'
import { useTaskPhase } from '../state/tasks'
import { FilterGroup } from './FilterGroup'
import { Latency, Pulse } from './Latency'
import { LeadCard } from './LeadCard'
import { SearchBox } from './SearchBox'
import { TaskButton } from './TaskButton'

function ProviderNode({ prov, node }: { prov: MihomoProxyProvider; node: MihomoProxy }) {
  const isTesting = useTaskPhase(`node:${prov.name}::${node.name}`) === 'busy'
  const history = getProxyHistory(node, prov.testUrl)
  return (
    <button
      class={`dense-node ${node.alive === false ? 'offline' : ''}`}
      style={{ '--t': protoColor(node.type) }}
      onClick={() => testSingleProviderNode(prov, node.name)}
    >
      <span class="node-label">{node.name}</span>
      {isTesting ? (
        <span class="latency testing">
          <small>测速中</small>
        </span>
      ) : (
        <Latency delay={history[history.length - 1]?.delay ?? null} history={history} tipName={node.name} />
      )}
      <span class="node-proto">
        {node.type}
        {node.udp && ' · UDP'}
      </span>
      <Pulse history={history} />
    </button>
  )
}

function ProviderCard({ prov, query, tools }: { prov: MihomoProxyProvider; query: string; tools?: ComponentChildren }) {
  const [proto, setProto] = useState<string | null>(null)
  const list = prov.proxies ?? []
  let aliveCount = 0
  let delaySum = 0
  let delayCount = 0

  for (const p of list) {
    if (p.alive !== false) aliveCount++
    const d = getProxyDelay(p, prov.testUrl)
    if (d !== null && d > 0) {
      delaySum += d
      delayCount++
    }
  }

  const protocols = countBy(list, (p) => p.type, proto ? [proto] : [])
  const visibleNodes = list.filter(
    (p) => (proto === null || p.type === proto) && (!query || cachedSearch(p, () => `${p.name} ${p.type}`).includes(query)),
  )

  const sub = prov.subscriptionInfo
  const quotaTotal = sub?.Total ?? 0
  const usedBytes = (sub?.Upload ?? 0) + (sub?.Download ?? 0)
  const quotaPct = quotaTotal > 0 ? Math.min(100, Math.round((usedBytes / quotaTotal) * 100)) : 0
  const updatedAt = <span class="panel-note">更新于 {fmtDateTime(prov.updatedAt)}</span>

  const actions = (
    <>
      <TaskButton
        task={`health:${prov.name}`}
        icon="bolt"
        labels={{ idle: '健康检查', busy: '检查中', done: '已完成' }}
        onClick={() => runProviderHealthcheck(prov.name)}
      />
      {prov.vehicleType === 'HTTP' && (
        <TaskButton
          task={`update:${prov.name}`}
          icon="refresh"
          labels={{ idle: '更新', busy: '更新中', done: '已更新' }}
          onClick={() => runProviderUpdate(prov.name)}
        />
      )}
    </>
  )

  const body = (
    <div class="provider-body">
      <div class="stat-tiles">
        <div class="stat-tile">
          <span class="stat-label">节点</span>
          <span class="stat-value">{list.length}</span>
          <span class="stat-sub">{aliveCount} 在线</span>
        </div>
        <div class="stat-tile">
          <span class="stat-label">平均延迟</span>
          <span class="stat-value">
            <Latency delay={delayCount ? Math.round(delaySum / delayCount) : null} />
          </span>
          <span class="stat-sub">{delayCount} 节点已测</span>
        </div>
        {quotaTotal > 0 && (
          <div class="stat-tile wide">
            <div class="stat-head">
              <span class="stat-label">已用流量</span>
              <span class="stat-sub truncate">到期 {fmtExpire(sub?.Expire)}</span>
            </div>
            <span class="stat-value">
              {fmtBytes(usedBytes)}
              <small>/ {fmtBytes(quotaTotal)}</small>
            </span>
            <div class="quota-track" title={`${quotaPct}%`}>
              <div class="quota-fill" style={{ width: `${quotaPct}%` }} />
            </div>
          </div>
        )}
      </div>

      <div>
        <div class="proto-bar">
          {protocols.map(({ key: type, count }) => (
            <div key={type} style={{ flex: count, background: protoColor(type) }} />
          ))}
        </div>
        <FilterGroup
          all={
            <>
              全部 <span class="pill-count">{list.length}</span>
            </>
          }
          items={protocols}
          selected={proto}
          onSelect={setProto}
          colorOf={protoColor}
        />
      </div>

      {visibleNodes.length === 0 ? (
        <div class="empty-state">无匹配节点</div>
      ) : (
        <div class="provider-nodes">
          {visibleNodes.map((node) => (
            <ProviderNode key={node.name} prov={prov} node={node} />
          ))}
        </div>
      )}
    </div>
  )

  return tools ? (
    <LeadCard name={prov.name} tag={prov.vehicleType} notes={updatedAt} tools={tools} actions={actions}>
      {body}
    </LeadCard>
  ) : (
    <section class="panel">
      <div class="panel-head">
        <div class="panel-title">
          <span class="panel-name truncate">{prov.name}</span>
          <span class="panel-tag">{prov.vehicleType}</span>
          {updatedAt}
        </div>
        <div class="panel-actions">{actions}</div>
      </div>
      {body}
    </section>
  )
}

export function ProvidersView() {
  const providers = proxyProviders.value
  const [query, setQuery] = useState('')

  if (providers.length === 0) {
    return (
      <div class="container">
        <LeadCard name="订阅" loading={!proxiesLoaded.value}>
          <div class="empty-state">未配置代理订阅</div>
        </LeadCard>
      </div>
    )
  }

  const q = query.trim().toLowerCase()
  const search = <SearchBox value={query} onChange={setQuery} placeholder="搜索节点或协议" />

  return (
    <div class="container">
      {providers.map((prov, i) => (
        <ProviderCard key={prov.name} prov={prov} query={q} tools={i === 0 ? search : undefined} />
      ))}
    </div>
  )
}
