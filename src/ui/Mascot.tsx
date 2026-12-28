import { useEffect, useRef } from 'preact/hooks'
import { activeTab } from '../state/backend'

const BODY =
  'M71.8 11.8c13.4-5.9 20.8 5.6 23.7 16.8 11.5 45.1 33.8 34 67.3 49.8 26.9 12.7 37.5 28.2 53 51.8 14.9 22.7 26.7 24.3 51.8 23.6 24.1-0.7 28.3 27.1 5.4 31.7-20.1 4.1-32.8-0.6-47.2 20-9.3 13.4-14.1 29-24.5 41.9-40.3 50.2-118.7 53.8-163.7 7.8-41-42-42-111.5-0.5-153.7 21-21.4 35.3-28.1 27.5-62.1-2.3-9.8-4.9-22.3 7.2-27.6z'

const HEIGHT = 252
const EYES = [105, 184.2]
const EYE_Y = 167
const VIEW_BOX = `0 0 292 ${HEIGHT}`
/** Glint offset in percent of the drawing, which is what a CSS translate understands */
const GAZE_X = (10 / 292) * 100
const GAZE_Y = (10 / HEIGHT) * 100
/** The gaze moves in 48 steps, under a pixel each, so most pointer moves change nothing */
const GAZE_STEP = Math.PI / 24
const AT_CONTENT = 18

const look = (step: number) =>
  `translate(${(Math.cos(step * GAZE_STEP) * GAZE_X).toFixed(2)}%, ${(Math.sin(step * GAZE_STEP) * GAZE_Y).toFixed(2)}%)`

const eyes = (r: number, fill: string) => EYES.map((x) => <circle key={x} cx={x} cy={EYE_Y} r={r} fill={fill} />)

/**
 * The axolotl from the app icon. Its body dissolves towards the bottom, so it rises out of the surface it sits on.
 * Body, eyes and glints are separate layers: the body is painted once and never again.
 */
export function Mascot() {
  const glints = useRef<SVGSVGElement>(null)

  // The eyes follow the pointer without forcing layout on every sample
  useEffect(() => {
    const el = glints.current!
    const stage = el.parentElement!
    let current = AT_CONTENT
    let dirty = true
    let cx = 0
    let cy = 0

    const markDirty = () => {
      dirty = true
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      if (dirty) {
        const box = stage.getBoundingClientRect()
        cx = box.left + box.width / 2
        cy = box.top + (box.height * EYE_Y) / HEIGHT
        dirty = false
      }
      const step = Math.round(Math.atan2(e.clientY - cy, e.clientX - cx) / GAZE_STEP)
      if (step === current) return
      current = step
      el.style.transform = look(step)
    }

    const observer = new ResizeObserver(markDirty)
    observer.observe(document.documentElement)
    if (stage.parentElement) observer.observe(stage.parentElement)
    window.addEventListener('scroll', markDirty, { capture: true, passive: true })
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', markDirty, true)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  return (
    <div class="stage-mascot" aria-hidden="true">
      <svg viewBox={VIEW_BOX}>
        <defs>
          <radialGradient id="mascot-skin" gradientUnits="userSpaceOnUse" cx="108" cy="88" r="238">
            <stop offset="0.2" stop-color="#fff" />
            <stop offset="0.65" stop-color="#ecebf8" />
            <stop offset="1" stop-color="#afb0e2" />
          </radialGradient>
          <linearGradient id="mascot-fade" gradientUnits="userSpaceOnUse" x1="0" y1="184" x2="0" y2="250">
            <stop offset="0" stop-color="#fff" />
            <stop offset="0.3" stop-color="#b4b4b4" />
            <stop offset="0.65" stop-color="#3c3c3c" />
            <stop offset="1" stop-color="#000" />
          </linearGradient>
          <mask id="mascot-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="292" height={HEIGHT}>
            <rect width="292" height={HEIGHT} fill="url(#mascot-fade)" />
          </mask>
        </defs>
        <g mask="url(#mascot-mask)">
          <path class="mascot-route" d="M144 144L222 51" />
          <path d={BODY} fill="url(#mascot-skin)" />
        </g>
      </svg>
      {/* A new page gets a blink */}
      <svg key={activeTab.value} class="mascot-eyes" viewBox={VIEW_BOX}>
        {eyes(22, '#14152b')}
      </svg>
      <svg ref={glints} class="mascot-glint" viewBox={VIEW_BOX} style={{ transform: look(AT_CONTENT) }}>
        {eyes(7.5, '#fff')}
      </svg>
    </div>
  )
}
