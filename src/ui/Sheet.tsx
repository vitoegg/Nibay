import type { ComponentChildren, TargetedPointerEvent } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../lib/icons'
import { isMobileViewport } from '../lib/visibility'
import { Toast } from './Toast'

const DISMISS_DRAG_PX = 80

interface Props {
  title: string
  sub: ComponentChildren
  /** Docks to the right edge instead of the center; on phones every sheet rises from the bottom */
  side?: boolean
  footer?: ComponentChildren
  onClose: () => void
  children: ComponentChildren
}

/** Modal surface. The native dialog brings Esc, the focus trap and the inert page behind it. */
export function Sheet({ title, sub, side, footer, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const dragFrom = useRef<number | null>(null)
  const [closing, setClosing] = useState(false)
  const dismiss = () => setClosing(true)

  useLayoutEffect(() => {
    ref.current!.showModal()
    // Not the close button, which would open with a focus ring
    ref.current!.focus()
  }, [])

  const startDrag = (e: TargetedPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' || !isMobileViewport.peek()) return
    if ((e.target as Element).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragFrom.current = e.clientY
    ref.current!.style.transition = 'none'
  }
  const drag = (e: PointerEvent) => {
    if (dragFrom.current === null) return
    ref.current!.style.translate = `0 ${Math.max(0, e.clientY - dragFrom.current)}px`
  }
  const endDrag = (e: PointerEvent) => {
    if (dragFrom.current === null) return
    const far = e.type === 'pointerup' && e.clientY - dragFrom.current > DISMISS_DRAG_PX
    dragFrom.current = null
    ref.current!.style.transition = ''
    if (far) dismiss()
    else ref.current!.style.translate = ''
  }

  return (
    <dialog
      ref={ref}
      class={`sheet ${side ? 'side' : ''} ${closing ? 'closing' : ''}`}
      aria-label={title}
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      onClose={onClose}
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) dismiss()
      }}
      onAnimationEnd={(e) => {
        if (closing && e.target === e.currentTarget) e.currentTarget.close()
      }}
    >
      <header
        class="sheet-head"
        onPointerDown={startDrag}
        onPointerMove={drag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div class="min-w-0">
          <h2 class="sheet-title">{title}</h2>
          <div class="sheet-sub">{sub}</div>
        </div>
        <button class="icon-btn" aria-label="关闭" onClick={dismiss}>
          <Icon name="close" sw={2.2} />
        </button>
      </header>
      <div class="sheet-body">{children}</div>
      {footer && <footer class="sheet-foot">{footer}</footer>}
      {/* The page's own toast is under the backdrop */}
      <Toast />
    </dialog>
  )
}

export const Fact = ({ label, children }: { label: string; children: ComponentChildren }) => (
  <div>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
)
