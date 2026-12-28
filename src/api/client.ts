import type { BackendConfig, MihomoVersion } from './types'
import { joinHostPort } from '../lib/format'

export const enc = encodeURIComponent

export const baseUrl = (cfg: BackendConfig) => `${cfg.protocol}://${joinHostPort(cfg.host, cfg.port)}`

export function wsUrl(cfg: BackendConfig, path: string, params?: Record<string, string>): string {
  const url = new URL(baseUrl(cfg).replace(/^http/, 'ws') + path)
  if (cfg.secret) url.searchParams.set('token', cfg.secret)
  if (params) for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  return url.toString()
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export type ReqInit = RequestInit & { timeoutMs?: number }

export async function request<T>(cfg: BackendConfig, path: string, init: ReqInit = {}): Promise<T> {
  const { timeoutMs = 10000, signal: outerSignal, ...rest } = init
  const ctrl = new AbortController()
  const abort = () => ctrl.abort()
  if (outerSignal?.aborted) ctrl.abort()
  else outerSignal?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, timeoutMs)

  const headers: Record<string, string> = {}
  if (cfg.secret) headers.Authorization = `Bearer ${cfg.secret}`
  if (rest.body) headers['Content-Type'] = 'application/json'

  try {
    const res = await fetch(`${baseUrl(cfg)}${path}`, {
      ...rest,
      headers: rest.headers ? { ...headers, ...(rest.headers as Record<string, string>) } : headers,
      signal: ctrl.signal,
    })
    if (!res.ok) {
      const err = (await res.json().catch(() => null)) as { message?: string } | null
      throw new ApiError(res.status, err?.message || `HTTP ${res.status}`)
    }
    if (res.status === 204) return undefined as T
    const text = await res.text()
    return (text ? JSON.parse(text) : undefined) as T
  } finally {
    clearTimeout(timer)
    outerSignal?.removeEventListener('abort', abort)
  }
}

type ProbeResult = { ok: true; version: string } | { ok: false; message: string }

export async function probeBackend(
  cfg: BackendConfig,
  timeoutMs = 4000,
  signal?: AbortSignal,
): Promise<ProbeResult> {
  try {
    const data = await request<MihomoVersion>(cfg, '/version', { timeoutMs, signal })
    return typeof data?.version === 'string'
      ? { ok: true, version: data.version }
      : { ok: false, message: '目标地址不是 Mihomo 接口' }
  } catch (err) {
    if (err instanceof ApiError) {
      return {
        ok: false,
        message:
          err.status === 401
            ? cfg.secret
              ? '密码错误'
              : '需要输入密码'
            : `请求失败 (${err.status})`,
      }
    }
    return {
      ok: false,
      message:
        err instanceof DOMException && err.name === 'AbortError'
          ? '连接超时'
          : '无法连接，请检查地址、端口与内核状态',
    }
  }
}
