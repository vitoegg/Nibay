import type { ReadonlySignal } from '@preact/signals'
import { useEffect, useRef } from 'preact/hooks'

export interface SparkSeries {
  data: Float64Array
  color: string
  fill?: string
}

function drawSparkline(
  canvas: HTMLCanvasElement,
  series: SparkSeries[],
  width: number,
  height: number,
  zeroBase: boolean,
): void {
  if (width <= 0 || height <= 0) return
  const dpr = window.devicePixelRatio || 1
  const w = Math.round(width * dpr)
  const h = Math.round(height * dpr)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }

  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, w, h)

  let minV = zeroBase ? 0 : Infinity
  let maxV = zeroBase ? 1 : -Infinity
  for (const s of series) {
    for (let i = 0; i < s.data.length; i++) {
      const v = s.data[i]
      if (v > maxV) maxV = v
      if (!zeroBase && v < minV) minV = v
    }
  }

  if (!zeroBase) {
    if (!Number.isFinite(minV)) minV = 0
    if (!Number.isFinite(maxV) || maxV <= 0) maxV = 1
    const span = Math.max(maxV * 0.08, maxV - minV)
    minV = Math.max(0, minV - span * 0.35)
    maxV += span * 0.35
  } else {
    maxV = Math.max(1, maxV * 1.15)
  }

  const range = Math.max(1e-6, maxV - minV)
  const pad = 2 * dpr
  const innerH = h - pad * 2

  for (const s of series) {
    const len = s.data.length
    if (len < 2) continue
    const step = w / (len - 1)
    ctx.beginPath()
    for (let i = 0; i < len; i++) {
      const x = i * step
      const y = h - pad - ((s.data[i] - minV) / range) * innerH
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = s.color
    ctx.lineWidth = 1.5 * dpr
    ctx.lineJoin = 'round'
    ctx.stroke()

    if (s.fill) {
      ctx.lineTo(w, h)
      ctx.lineTo(0, h)
      ctx.closePath()
      const grad = ctx.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0, s.fill)
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = grad
      ctx.fill()
    }
  }
}

export function SparkCanvas({
  series,
  tick,
  class: className,
  width,
  height,
  zeroBase = true,
}: {
  series: SparkSeries[]
  tick: ReadonlySignal<number>
  class: string
  width?: number
  height: number
  zeroBase?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const curTick = tick.value

  const paint = () => {
    const el = ref.current
    if (!el) return
    const w = width ?? el.clientWidth
    if (w > 0 && el.clientHeight > 0) drawSparkline(el, series, w, height, zeroBase)
  }

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(paint)
    ro.observe(el)
    return () => ro.disconnect()
  }, [series, width, height, zeroBase])

  useEffect(paint, [curTick, series, width, height, zeroBase])

  return <canvas ref={ref} class={className} />
}
