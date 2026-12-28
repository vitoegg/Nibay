import { effect } from '@preact/signals'
import { pageVisible } from '../lib/visibility'
import { activeTab, backend, refreshCoreConfig, refreshCoreVersion, type TabName } from './backend'
import { clearProxiesData, fetchProxiesData } from './proxies'
import { clearRulesData, fetchRulesData } from './rules'
import { clearTasks } from './tasks'
import { coreDown } from './telemetry'

const REFRESH_MS = 60_000
/** Going back and forth between tabs reuses data this fresh */
const REUSE_MS = 10_000

type Dataset = 'proxies' | 'rules'
const FETCH: Record<Dataset, () => Promise<unknown>> = { proxies: fetchProxiesData, rules: fetchRulesData }
/** Connections and logs are live streams and need no refresh */
const PAGE_DATA: Partial<Record<TabName, Dataset>> = { proxies: 'proxies', providers: 'proxies', rules: 'rules' }

const loadedAt = new Map<Dataset, number>()

function load(dataset: Dataset): void {
  loadedAt.set(dataset, performance.now())
  void FETCH[dataset]()
}

effect(() => {
  if (!backend.value) return
  return () => {
    clearProxiesData()
    clearRulesData()
    clearTasks()
  }
})

// Loads everything after a (re)connect, then keeps the open page current while someone can see it
effect(() => {
  if (!backend.value || coreDown.value) {
    loadedAt.clear()
    return
  }
  if (!pageVisible.value) return
  const shown = PAGE_DATA[activeTab.value]

  void refreshCoreConfig()
  if (loadedAt.size === 0) {
    void refreshCoreVersion()
    load('proxies')
    load('rules')
  } else if (shown && performance.now() - (loadedAt.get(shown) ?? 0) > REUSE_MS) {
    load(shown)
  }

  const timer = setInterval(() => {
    void refreshCoreConfig()
    if (shown) load(shown)
  }, REFRESH_MS)
  return () => clearInterval(timer)
})
