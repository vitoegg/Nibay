import { useMemo, useRef, useState } from 'preact/hooks'
import type { MihomoRule, MihomoRuleProvider } from '../api/types'
import { cachedSearch } from '../lib/count'
import { fmtDateTime } from '../lib/format'
import { useVirtualRows } from '../lib/use-virtual-rows'
import { getGroupColor } from '../state/proxies'
import {
  ruleProviders,
  rules,
  rulesLoaded,
  updateAllHttpRuleProviders,
  updateOneRuleProvider,
} from '../state/rules'
import { useTaskPhase } from '../state/tasks'
import { LeadCard } from './LeadCard'
import { SearchBox } from './SearchBox'
import { TaskButton } from './TaskButton'

const RULE_ROW_H = 40

function RuleProviderRow({ rp, target }: { rp: MihomoRuleProvider; target?: string }) {
  const justUpdated = useTaskPhase(`rule:${rp.name}`) === 'done'
  return (
    <div class={`rp-row ${justUpdated ? 'just-updated' : ''}`}>
      <div class="min-w-0">
        <div class="row-gap-8 wrap">
          <span class="node-label">{rp.name}</span>
          {target && (
            <span class="pool-chip" style={{ '--t': getGroupColor(target) }}>
              {target}
            </span>
          )}
        </div>
        <div class="rp-meta">
          {rp.vehicleType} · {rp.behavior} · {rp.ruleCount.toLocaleString()} 条
          <br />
          更新于 {fmtDateTime(rp.updatedAt)}
        </div>
      </div>
      {rp.vehicleType === 'HTTP' && (
        <TaskButton
          task={`rule:${rp.name}`}
          icon="refresh"
          labels={{ idle: '更新', busy: '更新中', done: '已更新' }}
          onClick={() => updateOneRuleProvider(rp.name)}
        />
      )}
    </div>
  )
}

export function RulesView() {
  const allRules = rules.value
  const providers = ruleProviders.value
  const [query, setQuery] = useState('')

  const prevSearch = useRef<{ src: MihomoRule[]; q: string; out: MihomoRule[] }>({
    src: allRules,
    q: '',
    out: allRules,
  })

  const filteredRules = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return allRules
    const prev = prevSearch.current
    const base = prev.src === allRules && prev.q && q.startsWith(prev.q) ? prev.out : allRules
    const out = base.filter((r) => cachedSearch(r, () => `${r.type} ${r.payload} ${r.proxy}`).includes(q))
    prevSearch.current = { src: allRules, q, out }
    return out
  }, [allRules, query])

  const { ruleTargetBySet, totalHits } = useMemo(() => {
    const map = new Map<string, string>()
    let hits = 0
    for (const r of allRules) {
      if (r.type === 'RuleSet' && r.payload && !map.has(r.payload)) map.set(r.payload, r.proxy)
      hits += r.extra?.hitCount ?? 0
    }
    return { ruleTargetBySet: map, totalHits: hits }
  }, [allRules])

  const hasHttpProviders = providers.some((p) => p.vehicleType === 'HTTP')
  const win = useVirtualRows(filteredRules.length, RULE_ROW_H)
  const visibleRules = filteredRules.slice(win.start, win.end)

  return (
    <div class="container">
      <LeadCard
        name="规则"
        tag={rulesLoaded.value ? `${filteredRules.length} 条` : undefined}
        notes={rulesLoaded.value && <span class="panel-note">命中 {totalHits.toLocaleString()}</span>}
        loading={!rulesLoaded.value}
        tools={<SearchBox value={query} onChange={setQuery} placeholder="搜索规则或策略" />}
        actions={
          hasHttpProviders && (
            <TaskButton
              task="rules:all"
              icon="refresh"
              labels={{ idle: '全部更新', busy: '更新中', done: '已完成' }}
              onClick={updateAllHttpRuleProviders}
            />
          )
        }
      >
        <div class="rules-body">
          <div class="min-w-0">
            <div class="rule-row head">
              <span>#</span>
              <span>类型</span>
              <span>内容</span>
              <span>策略</span>
              <span class="right">命中</span>
              <span class="right">未命中</span>
            </div>
            <div class="rules-scroll" ref={win.ref}>
              {filteredRules.length === 0 ? (
                <div class="empty-state">无匹配规则</div>
              ) : (
                <>
                  {win.padTop > 0 && <div style={{ height: `${win.padTop}px` }} />}
                  {visibleRules.map((r, i) => {
                    const hits = r.extra?.hitCount ?? 0
                    const rowNum = (r.index ?? win.start + i) + 1
                    return (
                      <div key={`${rowNum}-${r.type}-${r.payload}`} class="rule-row">
                        <span class="c-muted">{rowNum}</span>
                        <span class="c-muted truncate">{r.type}</span>
                        <span class="fw-500 truncate">{r.payload || '*'}</span>
                        <span>
                          <span class="pool-chip" style={{ '--t': getGroupColor(r.proxy) }}>
                            {r.proxy}
                          </span>
                        </span>
                        <span class={`right rule-hits ${hits > 0 ? '' : 'c-muted'}`}>
                          {hits.toLocaleString()}
                        </span>
                        <span class="right c-muted">{(r.extra?.missCount ?? 0).toLocaleString()}</span>
                      </div>
                    )
                  })}
                  {win.padBottom > 0 && <div style={{ height: `${win.padBottom}px` }} />}
                </>
              )}
            </div>
          </div>
          <aside>
            <div class="sub-title">
              规则集 <span>{providers.length}</span>
            </div>
            {providers.length === 0 ? (
              <div class="empty-state">暂无规则集</div>
            ) : (
              <div class="rp-list">
                {providers.map((rp) => (
                  <RuleProviderRow key={rp.name} rp={rp} target={ruleTargetBySet.get(rp.name)} />
                ))}
              </div>
            )}
          </aside>
        </div>
      </LeadCard>
    </div>
  )
}
