import { useLayoutEffect, useState } from 'preact/hooks'

// Fixed-height row or CSS-grid window. Clamping `first` keeps a shrinking list from
// rendering empty while scrolled; containers need `overflow-anchor: none`.
export function useVirtualRows(total: number, rowHeight: number, gridGap = 0) {
  const isGrid = gridGap > 0
  const overscan = isGrid ? 3 : 8
  const [el, ref] = useState<HTMLDivElement | null>(null)
  const [firstRow, setFirstRow] = useState(0)
  const [cols, setCols] = useState(isGrid ? 6 : 1)
  const [viewportRows, setViewportRows] = useState(isGrid ? 6 : 20)

  // Before paint: the first frame needs the real size, and a removed list must not be measured as empty
  useLayoutEffect(() => {
    if (!el) return
    const measure = () => {
      if (isGrid) setCols(Math.max(1, getComputedStyle(el).gridTemplateColumns.split(' ').length))
      setViewportRows(Math.ceil(el.clientHeight / rowHeight) + 1)
    }
    const onScroll = () => setFirstRow(Math.floor(el.scrollTop / rowHeight))
    measure()
    onScroll()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      ro.disconnect()
      el.removeEventListener('scroll', onScroll)
    }
  }, [el, rowHeight, isGrid])

  const totalRows = isGrid ? Math.ceil(total / cols) : total
  const first = Math.min(firstRow, Math.max(0, totalRows - viewportRows))
  const startRow = Math.max(0, first - overscan)
  const endRow = Math.min(totalRows, first + viewportRows + overscan)
  return {
    ref,
    start: startRow * cols,
    end: Math.min(total, endRow * cols),
    padTop: startRow > 0 ? startRow * rowHeight - gridGap : 0,
    padBottom: endRow < totalRows ? (totalRows - endRow) * rowHeight - gridGap : 0,
  }
}
