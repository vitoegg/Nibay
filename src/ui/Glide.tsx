import { useLayoutEffect, useRef } from 'preact/hooks'

/** Highlight that slides to the sibling marked `.active`. Goes first inside a `glide-box`. */
export function Glide() {
  const ref = useRef<HTMLSpanElement>(null)
  const st = useRef<{ target: HTMLElement | null; ro: ResizeObserver | null; box: string }>({
    target: null,
    ro: null,
    box: '',
  })

  const sync = (allowAnimate: boolean) => {
    const el = ref.current!
    const s = st.current
    const prev = s.target
    const target = el.parentElement!.querySelector<HTMLElement>(':scope > .active')
    const switched = target !== prev
    if (switched) {
      if (prev) s.ro?.unobserve(prev)
      if (target) s.ro?.observe(target)
      s.target = target
    }
    if (!target) {
      el.style.visibility = 'hidden'
      s.box = ''
      return
    }
    const x = target.offsetLeft
    const y = target.offsetTop
    const w = target.offsetWidth
    const h = target.offsetHeight
    const box = `${x},${y},${w},${h}`
    if (!switched && box === s.box) return
    s.box = box
    el.style.visibility = 'visible'
    el.style.transition = allowAnimate && switched && prev ? '' : 'none'
    el.style.transform = `translate(${x}px, ${y}px)`
    el.style.width = `${w}px`
    el.style.height = `${h}px`
  }

  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => sync(false))
    st.current.ro = ro
    ro.observe(ref.current!.parentElement!)
    return () => ro.disconnect()
  }, [])

  useLayoutEffect(() => {
    sync(true)
  })

  return <span ref={ref} class="glide" aria-hidden="true" />
}
