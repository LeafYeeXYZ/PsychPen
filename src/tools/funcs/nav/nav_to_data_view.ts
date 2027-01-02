import { z } from 'zod'

import { tx } from '../../../lib/locale'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

export const nav_to_data_view = defineTool(
  Funcs.NAV_TO_DATA_VIEW,
  '打开数据页',
  '查看当前数据或引导用户导入文件。按 ID 合并用 merge，按列名追加多批次用 append，均须用户在页面选择文件、核对预览并确认。',
  z.strictObject({ action: z.enum(['merge', 'append']).optional() }),
)

export function combineInstructions(action: 'merge' | 'append', loaded: boolean) {
  if (action === 'merge')
    return tx(
      '{0}在「数据操作」中选择「按 ID 合并」，选择另一张表和两表的 ID 列。核对重复、未匹配的 ID 和重名列后再确认。合并保留当前表的全部行。',
      '{0}Choose Data actions → Merge by ID. Select the other table and both ID columns. Check duplicate and unmatched IDs and column name conflicts before confirming. All rows in the current table are kept.',
      loaded ? '' : tx('请先导入主表。', 'Import the main table first. '),
    )
  return tx(
    '{0}按列名对齐，缺少的列留空。请核对预览后确认追加。',
    '{0}Columns are matched by name. Missing columns are left blank. Review the preview before confirming.',
    loaded
      ? tx(
          '在「数据操作」中选择「追加行」，选择要追加的文件。',
          'Choose Data actions → Append rows and select the files to append. ',
        )
      : tx('同时选择或拖入多个文件。', 'Select or drop multiple files together. '),
  )
}
