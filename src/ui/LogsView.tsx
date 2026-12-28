import { useEffect, useMemo, useState } from 'preact/hooks'
import type { LogLevel } from '../api/types'
import { cachedSearch } from '../lib/count'
import { logEntries, logLevel, logsActive, logsConnected, logsPaused } from '../state/logs'
import { Glide } from './Glide'
import { LeadCard } from './LeadCard'
import { SearchBox } from './SearchBox'

const LEVELS: readonly [LogLevel, string, string][] = [
  ['debug', 'Debug', 'DBG'],
  ['info', 'Info', 'INF'],
  ['warning', 'Warning', 'WRN'],
  ['error', 'Error', 'ERR'],
]
const LEVEL_TAG = Object.fromEntries(LEVELS.map(([k, , tag]) => [k, tag])) as Record<LogLevel, string>

export function LogsView() {
  const [query, setQuery] = useState('')

  useEffect(() => {
    logsActive.value = true
    return () => {
      logsActive.value = false
    }
  }, [])

  const entries = logEntries.value
  const level = logLevel.value
  const paused = logsPaused.value
  const connected = logsConnected.value

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q
      ? entries.filter((it) => cachedSearch(it, () => `${it.payload} ${it.time} ${it.level}`).includes(q))
      : entries
  }, [entries, query])

  return (
    <div class="container fill">
      <LeadCard
        name="日志"
        tag={`${visible.length} 条`}
        notes={
          <span class="panel-note status">
            <span class={`dot sm flat ${paused || !connected ? 'warn' : ''}`} />
            {paused ? '已暂停' : connected ? '已连接' : '连接中'}
          </span>
        }
        tools={
          <>
            <SearchBox value={query} onChange={setQuery} placeholder="搜索日志" />
            <div class="mode-seg glide-box" role="group" aria-label="订阅的日志等级">
              <Glide />
              {LEVELS.map(([key, label]) => (
                <button
                  key={key}
                  class={level === key ? 'active' : ''}
                  aria-pressed={level === key}
                  onClick={() => (logLevel.value = key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        }
        actions={
          <>
            <button class="btn btn-ghost" onClick={() => (logsPaused.value = !paused)}>
              {paused ? '继续' : '暂停'}
            </button>
            <button class="btn btn-ghost" onClick={() => (logEntries.value = [])}>
              清空
            </button>
          </>
        }
      >
        <div class="logs-box">
          {visible.length === 0 ? (
            <div class="empty-state">{query.trim() ? '无匹配日志' : '等待日志...'}</div>
          ) : (
            visible.map((item) => (
              <div key={item.seq} class="log-line">
                <span class="c-muted">{item.time}</span>
                <span class={`log-lvl ${item.level}`}>{LEVEL_TAG[item.level]}</span>
                {item.payload}
              </div>
            ))
          )}
        </div>
      </LeadCard>
    </div>
  )
}
