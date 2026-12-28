import { batch, signal } from '@preact/signals'
import { enc } from '../api/client'
import type { MihomoRule, MihomoRuleProvider } from '../api/types'
import { createLimiter } from '../lib/limit'
import { api } from './backend'
import { runTask } from './tasks'
import { showToast } from './toast'

export const rules = signal<MihomoRule[]>([])
export const ruleProviders = signal<MihomoRuleProvider[]>([])
export const rulesLoaded = signal(false)

let ruleSession = 0

export async function fetchRulesData(): Promise<void> {
  const session = ruleSession
  const res = await Promise.all([
    api<{ rules: MihomoRule[] }>('/rules'),
    api<{ providers: Record<string, MihomoRuleProvider> }>('/providers/rules'),
  ]).catch(() => null)
  if (session !== ruleSession) return
  if (!res) {
    rulesLoaded.value = true
    return
  }
  const [rRes, rpRes] = res
  const list = rRes.rules ?? []
  for (let i = 0; i < list.length; i++) {
    const r = list[i]
    r.index ??= i
    if (r.proxy.startsWith('route(') && r.proxy.endsWith(')')) r.proxy = r.proxy.slice(6, -1)
  }
  batch(() => {
    rules.value = list
    ruleProviders.value = Object.values(rpRes.providers ?? {})
    rulesLoaded.value = true
  })
}

export function clearRulesData(): void {
  ruleSession++
  rules.value = []
  ruleProviders.value = []
  rulesLoaded.value = false
}

export const updateOneRuleProvider = (name: string): Promise<boolean> =>
  runTask(
    `rule:${name}`,
    async () => {
      await api<void>(`/providers/rules/${enc(name)}`, { method: 'PUT', timeoutMs: 20000 })
      await fetchRulesData()
    },
    { done: `${name} 已更新`, failed: `${name} 更新失败` },
  )

export async function updateAllHttpRuleProviders(): Promise<void> {
  const targets = ruleProviders.value.filter((p) => p.vehicleType === 'HTTP').map((p) => p.name)
  if (!targets.length) return
  await runTask('rules:all', async () => {
    const queued = createLimiter()
    const results = await Promise.all(
      targets.map((name) =>
        runTask(`rule:${name}`, () =>
          queued(() => api<void>(`/providers/rules/${enc(name)}`, { method: 'PUT', timeoutMs: 20000 })),
        ),
      ),
    )
    await fetchRulesData()
    const failed = results.filter((ok) => !ok).length
    showToast(
      failed === 0
        ? `${targets.length} 个规则集已更新`
        : `规则集更新：${targets.length - failed} 成功，${failed} 失败`,
      failed === 0 ? 'ok' : 'warn',
    )
  })
}
