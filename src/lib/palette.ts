export const PALETTE = [
  'var(--g0)',
  'var(--g1)',
  'var(--g2)',
  'var(--g3)',
  'var(--g4)',
  'var(--g5)',
] as const

const PROTO_MAP: Record<string, string> = {
  Shadowsocks: PALETTE[0],
  Trojan: PALETTE[1],
  AnyTLS: PALETTE[2],
  VLESS: PALETTE[3],
  Hysteria2: PALETTE[4],
  VMess: PALETTE[5],
  WireGuard: PALETTE[2],
  TUIC: PALETTE[4],
  Direct: PALETTE[3],
}

export function protoColor(type: string): string {
  const direct = PROTO_MAP[type]
  if (direct) return direct
  let h = 0
  for (let i = 0; i < type.length; i++) h = (h * 31 + type.charCodeAt(i)) % PALETTE.length
  return PALETTE[Math.abs(h)]
}

export function specialTargetColor(name: string): string | null {
  const upper = name.toUpperCase()
  if (upper === 'DIRECT' || upper === 'PASS' || upper === 'PASS-RULE') return PALETTE[3]
  if (upper === 'REJECT' || upper === 'REJECT-DROP') return 'var(--red)'
  return null
}

export const FALLBACK_GROUP_COLOR = 'var(--accent)'
