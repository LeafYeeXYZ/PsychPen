import { exportFormats } from 'psychpen/sheet'
import { z } from 'zod'

import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

export const export_data = defineTool(
  Funcs.EXPORT_DATA,
  '导出数据',
  '确认后导出当前筛选结果（含缺失处理和生成的变量）。',
  z.strictObject({
    file_name: z.string().describe('不含扩展名'),
    file_type: z.enum(exportFormats),
  }),
)
