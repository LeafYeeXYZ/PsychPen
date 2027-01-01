import { expect, it } from 'vite-plus/test'

import {
  columnAt,
  headerHeight,
  layout,
  rowHeight,
  rowWindow,
  visibleColumns,
} from '../src/components/grid/layout'

function column(field: string) {
  return {
    field,
    headerName: field,
    minWidth: 100,
    value: (row: Record<string, string>) => row[field],
  }
}

it('显示顺序和手动列宽独立于原始列，固定列始终在首位', () => {
  const columns = [
    { ...column('name'), pinned: true, width: 185 },
    column('a.b'),
    column('__proto__'),
    column('new'),
  ]
  const grid = layout(
    columns,
    ['__proto__', 'name', 'deleted', 'a.b'],
    new Map([['a.b', 201]]),
    800,
  )
  expect(grid.items.map((c) => [c.col.field, c.left, c.width])).toEqual([
    ['name', 0, 185],
    ['__proto__', 185, 207],
    ['a.b', 392, 201],
    ['new', 593, 207],
  ])
  expect(columns.map((c) => c.field)).toEqual(['name', 'a.b', '__proto__', 'new'])
  expect(columnAt(grid.items, 391)).toBe(1)
  expect(columnAt(grid.items, 392)).toBe(2)
  expect(columnAt(grid.items, 800)).toBe(4)
})

it('宽表滚动时只取窗口附近的列，首末列均可用', () => {
  const columns = Array.from({ length: 16384 }, (_, i) => ({
    ...column(String(i)),
    pinned: i === 0,
  }))
  const grid = layout(columns, [], new Map(), 390)
  for (const x of [0, 395420, grid.width - 390]) {
    const visible = visibleColumns(grid, x, 390)
    expect(visible[0].index).toBe(0)
    expect(visible.length).toBeLessThan(15)
    expect(visible.at(-1)?.index).toBeGreaterThanOrEqual(columnAt(grid.items, x + 389))
  }
})

it.each([0, 12, 100000, 1000000, 2097152])(
  '%i 行的滚动窗口覆盖可见行，末行与容器底部对齐',
  (count) => {
    const height = 721
    const { track } = rowWindow(count, height, 0)
    const max = Math.max(0, track - height)
    for (const y of [0, Math.round(max * 0.7), max]) {
      const { first, end, shift } = rowWindow(count, height, y)
      expect(end - first).toBeLessThan(40)
      expect(first * rowHeight - shift).toBeLessThanOrEqual(y)
      expect(end * rowHeight + headerHeight - shift).toBeGreaterThanOrEqual(
        Math.min(track, y + height),
      )
      if (y === max) {
        expect(end).toBe(count)
        expect(end * rowHeight + headerHeight - shift).toBe(track)
      }
    }
  },
)
