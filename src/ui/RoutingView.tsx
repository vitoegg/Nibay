import type { ComponentChildren } from 'preact'
import { useComputed, useSignal, type Signal } from '@preact/signals'
import { useMemo, useState } from 'preact/hooks'
import type { MihomoProxy } from '../api/types'
import { delayClass, fmtDelay } from '../lib/format'
import { Icon } from '../lib/icons'
import { useVirtualRows } from '../lib/use-virtual-rows'
import { groupConnCounts } from '../state/connections'
import {
  allProxyMap,
  clearFixed,
  getGroupColor,
  getProxyHistory,
  groupMetaMap,
  pendingChoice,
  proxiesLoaded,
  resolveFinalNode,
  selectNode,
  testGroup,
  visibleGroups,
  type GroupMeta,
} from '../state/proxies'
import { rules } from '../state/rules'
import { useTaskPhase } from '../state/tasks'
import { Glide } from './Glide'
import { Latency, Pulse } from './Latency'
import { LeadCard } from './LeadCard'
import { SearchBox } from './SearchBox'
import { TaskButton } from './TaskButton'

const LARGE_GROUP_THRESHOLD = 8
const PAIRED_GROUP_MAX = 3
const MAX_FEEDS = 3
const GRID_ROW_STRIDE = 78
const GRID_GAP = 10

const isLargePool = (g: MihomoProxy, meta: GroupMeta) =>
  !meta.composite && (g.all?.length ?? 0) > LARGE_GROUP_THRESHOLD

function pickHalfWidthGroups(groups: MihomoProxy[], metaMap: Map<string, GroupMeta>): Set<string> {
  const half = new Set<string>()
  let pending: string | null = null
  for (const g of groups) {
    const short = metaMap.get(g.name)!.composite && (g.all?.length ?? 0) <= PAIRED_GROUP_MAX
    if (short && pending) {
      half.add(pending).add(g.name)
      pending = null
    } else {
      pending = short ? g.name : null
    }
  }
  return half
}

function GroupConnCount({ name }: { name: string }) {
  const count = groupConnCounts.value.get(name) ?? 0
  return <span class="group-conn">{count > 0 ? `${count} 连接` : '空闲'}</span>
}

function TileConnSummary({ name }: { name: string }) {
  const count = groupConnCounts.value.get(name) ?? 0
  return count > 0 ? <span class="tile-conn">{count} 连接</span> : null
}

const SelectMark = ({ active }: { active: boolean }) => (
  <span class="select-mark">{active && <Icon name="check" sw={3.6} />}</span>
)

type Folded = Signal<ReadonlySet<string>>

function FoldAllButton({ names, folded }: { names: string[]; folded: Folded }) {
  const allFolded = names.every((name) => folded.value.has(name))
  return (
    <button class="btn btn-ghost" onClick={() => (folded.value = new Set(allFolded ? [] : names))}>
      {allFolded ? '展开大组' : '折叠大组'}
    </button>
  )
}

interface CardProps {
  group: MihomoProxy
  meta: GroupMeta
  lead: boolean
  halfWidth: boolean
  proxyMap: Record<string, MihomoProxy>
  feeds: string[]
  parents: string[]
  folded: Folded
  pageAction?: ComponentChildren
}

function GroupCard({ group: g, meta, lead, halfWidth, proxyMap, feeds, parents, folded, pageAction }: CardProps) {
  const [localQuery, setLocalQuery] = useState('')
  const isFolded = useComputed(() => folded.value.has(g.name)).value
  const pending = useComputed(() => pendingChoice.value[g.name]).value

  const members = g.all ?? []
  const { composite, color, testUrl: groupUrl, testTargets } = meta
  const isLarge = isLargePool(g, meta)
  const now = pending ?? g.now
  const testing = useTaskPhase(`group:${g.name}`) === 'busy' ? 'testing' : ''
  const width = halfWidth ? 'paired' : composite || members.length > 12 ? 'span-full' : ''

  const query = localQuery.trim().toLowerCase()
  const filteredMembers = query
    ? members.filter((m) => m.toLowerCase().includes(query) || (proxyMap[m]?.type ?? '').toLowerCase().includes(query))
    : members

  const isCollapsed = isLarge && !query && isFolded
  const finalResolved = isCollapsed ? resolveFinalNode(g.name, groupUrl ?? undefined) : null
  const canSelect = g.type !== 'LoadBalance'
  const win = useVirtualRows(isLarge && !isCollapsed ? filteredMembers.length : 0, GRID_ROW_STRIDE, GRID_GAP)
  const visibleMembers = isLarge ? filteredMembers.slice(win.start, win.end) : filteredMembers

  const body = isCollapsed ? null : composite ? (
    <div class={`composite-tiles glide-box ${testing}`}>
      <Glide />
      {filteredMembers.map((memberName) => {
        const active = now === memberName
        const mGroup = proxyMap[memberName]
        const leaf = resolveFinalNode(memberName, mGroup?.testUrl || g.testUrl)
        return (
          <button
            key={memberName}
            class={`switch-tile ${active ? 'active' : ''}`}
            style={{ '--t': getGroupColor(memberName) }}
            aria-pressed={active}
            disabled={!canSelect}
            onClick={() => selectNode(g.name, memberName)}
          >
            <span class="tile-name">
              <SelectMark active={active} />
              <span class="truncate">{memberName}</span>
            </span>
            <Latency
              delay={leaf.delay}
              history={leaf.history}
              tipName={leaf.name === memberName ? memberName : `${memberName} · ${leaf.name}`}
            />
            <span class="tile-exit">
              <span class="truncate">
                {leaf.name === memberName ? (mGroup?.type ?? '-') : leaf.name}
              </span>
              <TileConnSummary name={memberName} />
            </span>
            <Pulse history={leaf.history} />
          </button>
        )
      })}
    </div>
  ) : (
    <div class={`pool-body ${isLarge ? 'dense-grid' : ''} glide-box ${testing}`} ref={isLarge ? win.ref : undefined}>
      <Glide />
      {isLarge && win.padTop > 0 && <div class="span-full" style={{ height: `${win.padTop}px` }} />}
      {visibleMembers.map((memberName) => {
        const p = proxyMap[memberName]
        const active = now === memberName
        const history = getProxyHistory(p, groupUrl ?? undefined)
        const delay = history[history.length - 1]?.delay ?? null
        return (
          <button
            key={memberName}
            class={`${isLarge ? 'dense-node' : 'node-row'} ${active ? 'active' : ''}`}
            aria-pressed={active}
            disabled={!canSelect}
            onClick={() => selectNode(g.name, memberName)}
          >
            {!isLarge && <SelectMark active={active} />}
            <span class="node-label">{memberName}</span>
            <span class="node-proto">{p?.type || '-'}</span>
            <Pulse history={history} />
            <Latency delay={delay} history={history} tipName={memberName} />
          </button>
        )
      })}
      {isLarge && win.padBottom > 0 && <div class="span-full" style={{ height: `${win.padBottom}px` }} />}
    </div>
  )

  const toggle = isLarge
    ? () => {
        const next = new Set(folded.value)
        if (!next.delete(g.name)) next.add(g.name)
        folded.value = next
      }
    : undefined
  const chevron = isLarge && (
    <span class={`chev-wrap ${isCollapsed ? '' : 'open'}`}>
      <Icon name="chevron" sw={2.2} />
    </span>
  )
  const summary = finalResolved && (
    <span class="group-collapsed-summary">
      → {finalResolved.name}
      {finalResolved.delay !== null && (
        <span class={`delay ${delayClass(finalResolved.delay)}`}>{fmtDelay(finalResolved.delay)}</span>
      )}
    </span>
  )
  const sources =
    !isCollapsed &&
    [...parents, ...feeds].map((s) => (
      <span key={s} class="panel-note">
        ← {s}
      </span>
    ))
  const filter = isLarge && !isCollapsed && (
    <SearchBox
      class={lead ? '' : 'sm'}
      value={localQuery}
      onChange={setLocalQuery}
      placeholder={`筛选 ${members.length} 个节点`}
    />
  )
  const actions = (
    <>
      {!composite && <GroupConnCount name={g.name} />}
      {g.fixed && (
        <button
          class="fixed-pill"
          title={`固定于 ${g.fixed}，点击恢复自动`}
          onClick={() => clearFixed(g.name)}
        >
          恢复自动
        </button>
      )}
      {testTargets.length > 0 && (
        <TaskButton
          task={`group:${g.name}`}
          icon="bolt"
          labels={{ idle: '测速', busy: '测速中', done: '已完成' }}
          onClick={() => testGroup(g.name)}
        />
      )}
      {pageAction}
    </>
  )

  if (lead) {
    return (
      <LeadCard
        name={
          toggle ? (
            <button class="fold-btn" aria-expanded={!isCollapsed} onClick={toggle}>
              {chevron}
              {g.name}
            </button>
          ) : (
            g.name
          )
        }
        tag={g.type}
        notes={summary || sources}
        tools={filter || undefined}
        actions={actions}
      >
        {body}
      </LeadCard>
    )
  }

  return (
    <section class={`panel ${width}`} style={{ '--t': color }}>
      <div class={`panel-head ${isLarge ? 'clickable' : ''}`} onClick={toggle}>
        <div class="panel-title">
          {chevron}
          <span class="panel-name">{g.name}</span>
          <span class="panel-tag">{g.type}</span>
          {summary}
          {sources}
        </div>
        <div class="panel-actions" onClick={(e) => e.stopPropagation()}>
          {filter}
          {actions}
        </div>
      </div>
      {body}
    </section>
  )
}

export function RoutingView() {
  const groups = visibleGroups.value
  const metaMap = groupMetaMap.value
  const proxyMap = allProxyMap.value
  const allRules = rules.value
  const folded: Folded = useSignal(new Set<string>())

  const feedsByGroup = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const r of allRules) {
      const list = map.get(r.proxy)
      if (list && list.length >= MAX_FEEDS) continue
      const label = r.payload ? `${r.type}: ${r.payload}` : r.type
      if (!list) map.set(r.proxy, [label])
      else if (!list.includes(label)) list.push(label)
    }
    return map
  }, [allRules])

  const parentsByGroup = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const g of groups) {
      if (!g.now) continue
      const list = map.get(g.now)
      if (list) list.push(g.name)
      else map.set(g.now, [g.name])
    }
    return map
  }, [groups])

  if (groups.length === 0) {
    return (
      <div class="container">
        <LeadCard name="代理" loading={!proxiesLoaded.value}>
          <div class="empty-state">暂无策略组</div>
        </LeadCard>
      </div>
    )
  }

  const halfWidth = pickHalfWidthGroups(groups.slice(1), metaMap)
  const largeNames = groups.filter((g) => isLargePool(g, metaMap.get(g.name)!)).map((g) => g.name)

  return (
    <div class="container">
      <div class="routing-grid">
        {groups.map((g, i) => (
          <GroupCard
            key={g.name}
            group={g}
            meta={metaMap.get(g.name)!}
            lead={i === 0}
            halfWidth={halfWidth.has(g.name)}
            proxyMap={proxyMap}
            feeds={feedsByGroup.get(g.name) ?? []}
            parents={parentsByGroup.get(g.name) ?? []}
            folded={folded}
            pageAction={i === 0 && largeNames.length > 0 && <FoldAllButton names={largeNames} folded={folded} />}
          />
        ))}
      </div>
    </div>
  )
}
