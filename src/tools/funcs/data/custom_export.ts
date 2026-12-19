import { z } from 'zod'

import { SANDBOX_LIMITS } from '../../../agent/sandbox/limits'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

export const custom_export = defineTool(
  Funcs.CUSTOM_EXPORT,
  '自定义导出',
  '仅在普通导出无法满足需求时使用。用户检查并确认后才执行。function_code 是没有网络和 DOM 的隔离 JavaScript 函数体，须 return 目标格式的字符串。data 是筛选后的行对象数组（键为列名，值为数值、文本或缺失），vars 是筛选前变量摘要数组（name、type、count、valid、missing、unique、mean、std、min、max 等）。',
  z.strictObject({
    file_name: z.string().describe('不含扩展名'),
    file_type: z.enum(['json', 'txt', 'csv', 'md']),
    function_code: z.string().min(1).max(SANDBOX_LIMITS.codeLength),
  }),
)
