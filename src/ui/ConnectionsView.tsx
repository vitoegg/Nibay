import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { ConnectionRow } from '../api/types'
import { countBy } from '../lib/count'
import { fmtBytes, fmtDuration, fmtSpeed } from '../lib/format'
import { Icon } from '../lib/icons'
import { useVirtualRows } from '../lib/use-virtual-rows'
import { isMobileViewport } from '../lib/visibility'
import {
  activeConnections,
  closedConnections,
  connectionsLoaded,
  connectionsPaused,
  disconnectMany,
  disconnectOne,
} from '../state/connections'
import { getGroupColor } from '../state/proxies'
import { coreDown } from '../state/telemetry'
import { ConnectionDrawer } from './ConnectionDrawer'
import { FilterGroup } from './FilterGroup'
import { Glide } from './Glide'
import { LeadCard } from './LeadCard'
import { SearchBox } from './SearchBox'

type SortKey = 'sourceIP' | 'host' | 'dlSpeed' | 'ulSpeed' | 'download' | 'upload' | 'startMs'

const ROW_HEIGHT = 40
const CARD_HEIGHT = 74
const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

const COLS: readonly [number, string, SortKey?, boolean?][] = [
  [48, ''],
  [126, '源 IP', 'sourceIP'],
  [236, '目标主机', 'host'],
  [96, '类型'],
  [132, '规则'],
  [202, '代理链'],
  [90, '下载速度', 'dlSpeed', true],
  [88, '上传速度', 'ulSpeed', true],
  [78, '下载', 'download', true],
  [76, '上传', 'upload', true],
  [86, '时长', 'startMs', true],
]

const matchesQuery = (c: ConnectionRow, q: string) =>
  (c.q ??= `${c.sourceIP} ${c.host} ${c.typeLabel} ${c.ruleLabel} ${c.chains.join(' ')}`.toLowerCase()).includes(q)

export function ConnectionsView() {
  const isMobile = isMobileViewport.value
  const [tab, setTab] = useState<'active' | 'closed'>('active')
  const [ipFilter, setIpFilter] = useState<string | null>(null)
  const [poolFilter, setPoolFilter] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('dlSpeed')
  const [sortDesc, setSortDesc] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [confirmKill, setConfirmKill] = useState(false)
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [frozen, setFrozen] = useState<{ active: ConnectionRow[]; closed: ConnectionRow[] } | null>(null)

  const lists = frozen ?? { active: activeConnections.value, closed: closedConnections.value }
  const sourceList = lists[tab]

  useEffect(
    () => () => {
      clearTimeout(confirmTimerRef.current)
      connectionsPaused.value = false
    },
    [],
  )

  // Closed connections keep a quiet device or policy in its place
  const facet = (keyOf: (c: ConnectionRow) => string, selected: string | null) =>
    countBy(sourceList, keyOf, [...lists.active, ...lists.closed].map(keyOf).concat(selected ?? []))
  const ips = useMemo(() => facet((c) => c.sourceIP, ipFilter), [lists.active, lists.closed, tab, ipFilter])
  const pools = useMemo(() => facet((c) => c.pool, poolFilter), [lists.active, lists.closed, tab, poolFilter])

  const { rows, sliceDl, sliceUl } = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered: ConnectionRow[] = []
    let dl = 0
    let ul = 0
    for (const c of sourceList) {
      if (ipFilter !== null && c.sourceIP !== ipFilter) continue
      if (poolFilter !== null && c.pool !== poolFilter) continue
      if (q && !matchesQuery(c, q)) continue
      filtered.push(c)
      dl += c.dlSpeed
      ul += c.ulSpeed
    }
    const dir = sortDesc ? -1 : 1
    filtered.sort((a, b) => {
      const va = a[sortKey]
      const vb = b[sortKey]
      const res =
        typeof va === 'number'
          ? sortKey === 'startMs'
            ? (vb as number) - va
            : va - (vb as number)
          : cmpStr(va, vb as string)
      return res !== 0 ? res * dir : cmpStr(a.id, b.id)
    })
    return { rows: filtered, sliceDl: dl, sliceUl: ul }
  }, [sourceList, ipFilter, poolFilter, query, sortKey, sortDesc])

  const isFiltered = ipFilter !== null || poolFilter !== null || query.trim() !== ''
  const nowMs = Date.now()
  const totalRows = rows.length
  const win = useVirtualRows(totalRows, isMobile ? CARD_HEIGHT : ROW_HEIGHT)
  const visibleRows = rows.slice(win.start, win.end)

  const dropAfter = async (req: Promise<string[]>) => {
    const drop = new Set(await req)
    if (drop.size > 0) {
      setFrozen((prev) => prev && { ...prev, active: prev.active.filter((c) => !drop.has(c.id)) })
    }
  }

  const handleBulkDisconnect = () => {
    if (totalRows === 0) return
    clearTimeout(confirmTimerRef.current)
    if (!confirmKill) {
      setConfirmKill(true)
      confirmTimerRef.current = setTimeout(() => setConfirmKill(false), 3000)
      return
    }
    setConfirmKill(false)
    void dropAfter(disconnectMany(rows.map((r) => r.id), !isFiltered))
  }

  const selectedConn = selectedId
    ? lists.active.find((c) => c.id === selectedId) || lists.closed.find((c) => c.id === selectedId) || null
    : null

  return (
    <div class="container fill">
      <LeadCard
        name="连接"
        tag={sourceList.length > 0 && `${totalRows} 条`}
        loading={!connectionsLoaded.value}
        notes={
          coreDown.value ? (
            <span class="panel-note status">
              <span class="dot sm err" />
              断开前的数据
            </span>
          ) : (
            <>
              <span class="panel-note">↓ {fmtSpeed(sliceDl)}</span>
              <span class="panel-note">↑ {fmtSpeed(sliceUl)}</span>
            </>
          )
        }
        tools={
          <>
            <SearchBox value={query} onChange={setQuery} placeholder="搜索主机、IP 或节点" />
            <div class="mode-seg glide-box" role="group" aria-label="连接状态">
              <Glide />
              <button class={tab === 'active' ? 'active' : ''} onClick={() => setTab('active')}>
                活跃 {lists.active.length}
              </button>
              <button class={tab === 'closed' ? 'active' : ''} onClick={() => setTab('closed')}>
                已关闭 {lists.closed.length}
              </button>
            </div>
          </>
        }
        actions={
          <>
            <button
              class="btn btn-ghost"
              onClick={() => {
                const nextPaused = !frozen
                connectionsPaused.value = nextPaused
                setFrozen(nextPaused ? lists : null)
              }}
            >
              <span class={`dot flat ${frozen ? 'warn' : ''}`} />
              {frozen ? '继续' : '暂停'}
            </button>
            {tab === 'active' && (
              <button
                class={`btn btn-ghost btn-danger-ghost ${confirmKill ? 'confirming' : ''}`}
                disabled={totalRows === 0}
                onClick={handleBulkDisconnect}
              >
                {confirmKill
                  ? `确认断开 (${totalRows})?`
                  : isFiltered
                    ? `断开筛选 (${totalRows})`
                    : '断开全部'}
              </button>
            )}
          </>
        }
      >
        <div class="conn-body">
          <div class="filter-strip">
            <FilterGroup
              all={
                <>
                  全部 IP <span class="pill-count">{sourceList.length}</span>
                </>
              }
              items={ips}
              selected={ipFilter}
              onSelect={setIpFilter}
            />
            <FilterGroup
              all="全部策略"
              items={pools}
              selected={poolFilter}
              onSelect={setPoolFilter}
              colorOf={getGroupColor}
            />
          </div>

          {!isMobile ? (
            <div class="table-wrap" ref={win.ref}>
              <table class="conn-table">
                <colgroup>
                  {COLS.map(([w], i) => (
                    <col key={i} style={{ width: `${w}px` }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {COLS.map(([, label, key, right], i) => (
                      <th
                        key={i}
                        class={`${right ? 'right ' : ''}${key && sortKey === key ? 'sorted' : ''}`}
                        onClick={
                          key
                            ? () => (sortKey === key ? setSortDesc((v) => !v) : (setSortKey(key), setSortDesc(true)))
                            : undefined
                        }
                      >
                        {label}
                        {key && sortKey === key ? (sortDesc ? ' ↓' : ' ↑') : ''}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {totalRows === 0 ? (
                    <tr>
                      <td colSpan={11}>
                        <div class="empty-state">暂无连接</div>
                      </td>
                    </tr>
                  ) : (
                    <>
                      {win.padTop > 0 && (
                        <tr class="spacer">
                          <td colSpan={11} style={{ height: `${win.padTop}px` }} />
                        </tr>
                      )}
                      {visibleRows.map((c) => (
                        <tr
                          key={c.id}
                          class={`data-row ${selectedId === c.id ? 'selected' : ''}`}
                          onClick={() => setSelectedId(c.id)}
                        >
                          <td>
                            {tab === 'active' && (
                              <button
                                class="kill-btn"
                                aria-label="断开连接"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  void dropAfter(disconnectOne(c.id))
                                }}
                              >
                                <Icon name="close" sw={2.2} />
                              </button>
                            )}
                          </td>
                          <td class="c-sec">{c.sourceIP}</td>
                          <td class="fw-500">{c.host}</td>
                          <td class="c-muted">{c.typeLabel}</td>
                          <td class="c-sec">{c.ruleLabel}</td>
                          <td>
                            <span class="pool-chip" style={{ '--t': getGroupColor(c.pool) }}>
                              {c.pool}
                            </span>
                            {c.exitNode !== c.pool && c.exitNode}
                          </td>
                          <td class={`right ${c.dlSpeed >= 50000 ? 'hot-dl' : 'c-muted'}`}>
                            {c.dlSpeed > 0 ? fmtSpeed(c.dlSpeed) : '-'}
                          </td>
                          <td class={`right ${c.ulSpeed >= 50000 ? 'hot-ul' : 'c-muted'}`}>
                            {c.ulSpeed > 0 ? fmtSpeed(c.ulSpeed) : '-'}
                          </td>
                          <td class="right">{fmtBytes(c.download)}</td>
                          <td class="right c-sec">{fmtBytes(c.upload)}</td>
                          <td class="right c-muted">{fmtDuration(c.startMs, c.closedAt ?? nowMs)}</td>
                        </tr>
                      ))}
                      {win.padBottom > 0 && (
                        <tr class="spacer">
                          <td colSpan={11} style={{ height: `${win.padBottom}px` }} />
                        </tr>
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div class="conn-cards-mobile" ref={win.ref}>
              {win.padTop > 0 && <div style={{ height: `${win.padTop}px` }} />}
              {visibleRows.map((c) => (
                <div key={c.id} class="m-card" onClick={() => setSelectedId(c.id)}>
                  <div class="row-between gap-8">
                    <span class="fw-500 truncate">{c.host}</span>
                    <span class={`shrink-0 ${c.dlSpeed >= 50000 ? 'c-green' : 'c-muted'}`}>
                      {c.dlSpeed > 0 ? `↓ ${fmtSpeed(c.dlSpeed)}` : fmtBytes(c.download)}
                    </span>
                  </div>
                  <div class="row-between gap-8 fs-115 c-sec">
                    <span class="row-gap-6 min-w-0">
                      <span class="pool-chip" style={{ '--t': getGroupColor(c.pool) }}>
                        {c.pool}
                      </span>
                      <span class="truncate">
                        {c.sourceIP}
                        {c.exitNode !== c.pool ? ` → ${c.exitNode}` : ''}
                      </span>
                    </span>
                    <span class="c-muted shrink-0">{fmtDuration(c.startMs, c.closedAt ?? nowMs)}</span>
                  </div>
                </div>
              ))}
              {win.padBottom > 0 && <div style={{ height: `${win.padBottom}px` }} />}
              {totalRows === 0 && <div class="empty-state">暂无连接</div>}
            </div>
          )}
        </div>
      </LeadCard>

      {selectedConn && (
        <ConnectionDrawer
          connection={selectedConn}
          onClose={() => setSelectedId(null)}
          onDisconnect={(id) => {
            void dropAfter(disconnectOne(id))
            setSelectedId(null)
          }}
        />
      )}
    </div>
  )
}
