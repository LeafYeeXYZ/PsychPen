import type { DataRow } from '../../types'
import { tx } from '../locale'

export function rowNumberLabel(indices?: number[]) {
  return indices ? tx('筛选前行号', 'Original row') : tx('筛选后行号', 'Filtered row')
}

/**
 * Map a filtered view to one-based positions before filtering. Older snapshots may lack the original row references.
 *
 * 将筛选后的记录映射至筛选前的行号，从 1 开始。旧快照可能缺少原始行引用。
 */
export function sourceRows(rows: DataRow[], unfiltered?: DataRow[]): number[] | undefined {
  if (!unfiltered) return
  const indices: number[] = []
  let index = 0
  for (const row of rows) {
    while (index < unfiltered.length && unfiltered[index] !== row) ++index
    if (index === unfiltered.length) return
    indices.push(++index)
  }
  return indices
}
