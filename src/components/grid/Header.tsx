import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'

import { columnAt, type Item, type Layout } from './layout'

type Drag = {
  pointer: number
  index: number
  start: number
  width: number
  resize: boolean
  target: number
}

export function Header<T>({
  box,
  layout,
  visible,
  id,
  active,
  select,
  resize,
  move,
}: {
  box: RefObject<HTMLDivElement | null>
  layout: Layout<T>
  visible: Item<T>[]
  id: string
  active: number
  select: (index: number) => void
  resize: (index: number, width: number) => void
  move: (from: number, to: number) => void
}) {
  const drag = useRef<Drag | null>(null)
  const frame = useRef(0)
  const [marker, setMarker] = useState<number>()
  const { items, pinned } = layout
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary || !(event.target instanceof Element)) return
    const cell = event.target.closest('[role=columnheader]')
    if (!cell) return
    const index = Number(cell.getAttribute('aria-colindex')) - 1
    const item = items[index]
    const handle = event.target.classList.contains('grid-handle')
    box.current?.focus({ preventScroll: true })
    select(index)
    if (!handle && item.col.pinned) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      pointer: event.pointerId,
      index,
      start: event.clientX,
      width: item.width,
      resize: handle,
      target: index,
    }
  }

  function update(event: PointerEvent<HTMLDivElement>) {
    const action = drag.current
    const el = box.current
    if (!action || !el || event.pointerId !== action.pointer) return
    const delta = event.clientX - action.start
    if (action.resize) {
      resize(action.index, action.width + delta)
      return
    }
    cancelAnimationFrame(frame.current)
    if (Math.abs(delta) < 5 && marker === undefined) return
    const x = event.clientX - el.getBoundingClientRect().left
    const edge = x < pinned + 24 ? -14 : x > el.clientWidth - 24 ? 14 : 0
    const locate = () => {
      const before = el.scrollLeft
      if (edge) el.scrollLeft += edge
      const offset = el.scrollLeft + Math.max(pinned, x)
      const i = Math.min(items.length - 1, columnAt(items, offset))
      const item = items[i]
      const right = offset > item.left + item.width / 2
      const slot = i + Number(right)
      action.target = slot > action.index ? slot - 1 : slot
      setMarker(right ? item.left + item.width : item.left)
      if (el.scrollLeft !== before) frame.current = requestAnimationFrame(locate)
    }
    locate()
  }

  function stop(event: PointerEvent<HTMLDivElement>) {
    const action = drag.current
    if (!action || action.pointer !== event.pointerId) return
    drag.current = null
    cancelAnimationFrame(frame.current)
    setMarker(undefined)
    if (event.type === 'pointerup' && action.target !== action.index)
      move(action.index, action.target)
  }

  return (
    <div
      className="grid-heading"
      role="row"
      aria-rowindex={1}
      onPointerDown={start}
      onPointerMove={update}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
    >
      {visible.map(({ col, index, left, width }) => (
        <div
          key={col.field}
          id={id + '-0-' + index}
          role="columnheader"
          aria-colindex={index + 1}
          data-fixed={col.pinned}
          data-active={index === active}
          style={{ left, width }}
          title={col.headerName}
        >
          {col.headerName}
          <span className="grid-handle" aria-hidden="true" />
        </div>
      ))}
      {marker !== undefined && <span className="grid-marker" style={{ left: marker }} />}
    </div>
  )
}
