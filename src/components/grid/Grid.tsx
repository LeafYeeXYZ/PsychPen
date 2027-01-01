import { useId, useMemo, useState, type KeyboardEvent } from 'react'

import { Header } from './Header'
import {
  headerHeight,
  layout,
  rowHeight,
  rowWindow,
  visibleColumns,
  type Column,
  type Item,
} from './layout'
import { useViewport } from './useViewport'

import './grid.css'

function Row<T>({
  row,
  number,
  columns,
  active,
  id,
}: {
  row: T
  number: number
  columns: Item<T>[]
  active: number
  id: string
}) {
  return (
    <div role="row" className="grid-record" aria-rowindex={number + 1}>
      {columns.map(({ col, index, left, width }) => {
        const text = col.value(row)
        return (
          <div
            key={col.field}
            role="gridcell"
            aria-colindex={index + 1}
            id={id + '-' + number + '-' + index}
            data-active={active === index}
            data-fixed={col.pinned}
            style={{ left, width }}
            title={typeof text === 'string' ? text : undefined}
          >
            {text}
          </div>
        )
      })}
    </div>
  )
}

export function Grid<T>({
  rows,
  columns,
  label,
  empty,
}: {
  rows: readonly T[]
  columns: readonly Column<T>[]
  label: string
  empty?: string
}) {
  const id = useId()
  const { box, x, y, width, height } = useViewport(rows.length)
  const [widths, setWidths] = useState(new Map<string, number>())
  const [order, setOrder] = useState<string[]>([])
  const [cursor, setCursor] = useState({ row: 1, column: 0 })
  const grid = useMemo(() => layout(columns, order, widths, width), [columns, order, widths, width])
  const visible = useMemo(() => visibleColumns(grid, x, width), [grid, x, width])
  const { first, end, track, shift, scale } = rowWindow(rows.length, height, y)
  const row = Math.min(cursor.row, rows.length)
  const column = Math.min(cursor.column, grid.items.length - 1)
  const active =
    (!row || (row > first && row <= end)) && visible.some((item) => item.index === column)

  function resize(index: number, size: number) {
    const item = grid.items[index]
    const max = item.col.pinned ? width - 80 : Math.max(4096, width)
    const next = Math.max(item.min, Math.min(max, Math.round(size)))
    if (next !== item.width) setWidths((prev) => new Map(prev).set(item.col.field, next))
  }

  function move(from: number, to: number) {
    const items = grid.items
    if (!items[to] || items[from].col.pinned || items[to].col.pinned) return
    const names = items.map((item) => item.col.field)
    names.splice(to, 0, ...names.splice(from, 1))
    setOrder(names)
    setCursor({ row: 0, column: to })
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    const el = event.currentTarget
    if (column < 0) return
    const jump = event.ctrlKey || event.metaKey
    const last = grid.items.length - 1
    const page = Math.max(1, Math.floor((height - headerHeight) / rowHeight))
    let r = row
    let c = column
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight': {
        const direction = event.key === 'ArrowLeft' ? -1 : 1
        if (!row && (event.altKey || event.shiftKey)) {
          event.preventDefault()
          if (event.altKey) resize(c, grid.items[c].width + direction * 16)
          else move(c, c + direction)
          return
        }
        c = jump ? (direction < 0 ? 0 : last) : c + direction
        break
      }
      case 'ArrowDown':
        r = jump ? rows.length : r + 1
        break
      case 'ArrowUp':
        r = jump ? 1 : r - 1
        break
      case 'PageDown':
        r += page
        break
      case 'PageUp':
        r = Math.max(1, r - page)
        break
      case 'Home':
        el.scrollLeft = 0
        c = 0
        if (jump) r = 1
        break
      case 'End':
        c = last
        if (jump) r = rows.length
        break
      default:
        return
    }
    event.preventDefault()
    c = Math.min(last, Math.max(0, c))
    r = Math.min(rows.length, Math.max(0, r))
    const item = grid.items[c]
    if (!item.col.pinned) {
      if (item.left < el.scrollLeft + grid.pinned) el.scrollLeft = item.left - grid.pinned
      else if (item.left + item.width > el.scrollLeft + width)
        el.scrollLeft = item.left + Math.min(item.width, width - grid.pinned) - width
    }
    if (r) {
      const top = (r - 1) * rowHeight
      if (top < el.scrollTop * scale) el.scrollTop = Math.floor(top / scale)
      else if (top + rowHeight + headerHeight > el.scrollTop * scale + height)
        el.scrollTop = Math.ceil((top + rowHeight + headerHeight - height) / scale)
    }
    setCursor({ row: r, column: c })
  }

  const body = []
  for (let i = first; i < end; i++) {
    body.push(
      <Row
        key={i}
        id={id}
        row={rows[i]}
        number={i + 1}
        columns={visible}
        active={row === i + 1 ? column : -1}
      />,
    )
  }
  return (
    <div
      ref={box}
      role="grid"
      className="preview-grid"
      tabIndex={0}
      aria-label={label}
      aria-readonly="true"
      aria-rowcount={rows.length + 1}
      aria-colcount={columns.length}
      aria-activedescendant={active ? id + '-' + row + '-' + column : undefined}
      onKeyDown={keyDown}
      onClick={(event) => {
        if (!(event.target instanceof Element)) return
        const cell = event.target.closest('[role=gridcell]')
        if (cell)
          setCursor({
            row: Number(cell.parentElement?.getAttribute('aria-rowindex')) - 1,
            column: Number(cell.getAttribute('aria-colindex')) - 1,
          })
      }}
    >
      <div className="grid-track" style={{ width: grid.width, height: track }}>
        <Header
          id={id}
          box={box}
          layout={grid}
          visible={visible}
          active={row === 0 ? column : -1}
          select={(index) => setCursor({ row: 0, column: index })}
          resize={resize}
          move={move}
        />
        <div
          className="grid-window"
          role="rowgroup"
          style={{ top: headerHeight + first * rowHeight - shift }}
        >
          {body}
        </div>
      </div>
      {!rows.length && empty && (
        <div className="grid-empty" role="status">
          {empty}
        </div>
      )}
    </div>
  )
}
