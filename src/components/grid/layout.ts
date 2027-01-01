export const headerHeight = 41
export const rowHeight = 35
export const rowStep = 4 * rowHeight
export const columnStep = 120
// Keep the scroll track within browser layout limits even for a million rows.
const maxHeight = 8_000_000

export type Column<T> = {
  field: string
  headerName: string
  width?: number
  minWidth?: number
  pinned?: boolean
  value: (row: T) => string | number | undefined
}

export function layout<T>(
  columns: readonly Column<T>[],
  order: readonly string[],
  widths: ReadonlyMap<string, number>,
  viewport: number,
) {
  let list = columns
  if (order.length) {
    const remaining = new Map(columns.map((col) => [col.field, col]))
    const sorted: Column<T>[] = []
    for (const name of order) {
      const col = remaining.get(name)
      if (col && !col.pinned) {
        sorted.push(col)
        remaining.delete(name)
      }
    }
    if (columns[0]?.pinned) {
      sorted.unshift(columns[0])
      remaining.delete(columns[0].field)
    }
    list = sorted.concat([...remaining.values()])
  }
  let spare = viewport
  let flexible = 0
  const items = list.map((col, index) => {
    const min = col.minWidth ?? 50
    const fixed = widths.get(col.field) ?? col.width
    let width = Math.max(min, fixed ?? min)
    if (col.pinned) width = Math.min(width, Math.max(min, viewport - 80))
    spare -= width
    if (!fixed) flexible++
    return { col, index, width, min, flex: !fixed, left: 0 }
  })
  let width = 0
  for (const item of items) {
    if (item.flex && spare > 0) {
      const extra = Math.floor(spare / flexible--)
      item.width += extra
      spare -= extra
    }
    item.left = width
    width += item.width
  }
  return { items, width, pinned: items[0]?.col.pinned ? items[0].width : 0 }
}

export type Layout<T> = ReturnType<typeof layout<T>>
export type Item<T> = Layout<T>['items'][number]

export function columnAt(items: readonly { left: number; width: number }[], x: number) {
  let low = 0
  let high = items.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (items[mid].left + items[mid].width <= x) low = mid + 1
    else high = mid
  }
  return low
}

export function visibleColumns<T>({ items, pinned }: Layout<T>, x: number, width: number) {
  const start = columnAt(items, x + pinned - 2 * columnStep)
  const end = columnAt(items, x + width + 3 * columnStep)
  const visible = items.slice(start, end + 1)
  if (pinned && start > 0) visible.unshift(items[0])
  return visible
}

export function rowWindow(count: number, height: number, scrollTop: number) {
  const total = headerHeight + count * rowHeight
  const track = Math.min(total, maxHeight)
  const maxScroll = Math.max(0, track - height)
  const top = Math.max(0, Math.min(scrollTop, maxScroll))
  const shift = maxScroll ? Math.round((top / maxScroll) * (total - track)) : 0
  const first = Math.max(0, Math.floor((top + shift - 2 * rowStep) / rowHeight))
  const end = Math.min(count, Math.ceil((top + shift + height + 2 * rowStep) / rowHeight))
  return { first, end, track, shift, scale: maxScroll ? (total - height) / maxScroll : 1 }
}
