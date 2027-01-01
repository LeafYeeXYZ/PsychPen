import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { columnStep, rowStep, rowWindow } from './layout'

export function useViewport(count: number) {
  const box = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ width: 0, height: 0, x: 0, y: 0 })
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    let previous = { width: 0, height: 0, x: 0, y: 0 }
    const update = (scrolling: boolean) => {
      const width = el.clientWidth
      const height = el.clientHeight
      const { scale } = rowWindow(count, height, 0)
      // Small scrolls stay within the buffered rows and columns.
      const x = Math.floor(el.scrollLeft / columnStep) * columnStep
      const y = scale === 1 ? Math.floor(el.scrollTop / rowStep) * rowStep : el.scrollTop
      if (
        previous.x === x &&
        previous.y === y &&
        previous.width === width &&
        previous.height === height
      )
        return
      const jump =
        Math.abs(x - previous.x) > columnStep || Math.abs(y - previous.y) * scale > rowStep
      previous = { width, height, x, y }
      // A scrollbar jump can move beyond the mounted cells before the next paint.
      if (scrolling && jump) flushSync(() => setView(previous))
      else setView(previous)
    }
    const observer = new ResizeObserver(() => update(false))
    const onScroll = () => update(true)
    observer.observe(el)
    el.addEventListener('scroll', onScroll)
    update(false)
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', onScroll)
    }
  }, [count])
  return { box, ...view }
}
