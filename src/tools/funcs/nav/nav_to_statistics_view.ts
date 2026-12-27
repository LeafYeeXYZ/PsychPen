import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS, statistics } from '../../../lib/methods'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const nav_to_statistics_view_type = z.strictObject({
  page: z.enum(STATISTICS_SUB_PAGES_LABELS),
})

export const nav_to_statistics_view_desc = new Map(
  Object.values(STATISTICS_SUB_PAGES_LABELS).map(
    (method) => [method, statistics[method].guide] as const,
  ),
)

export const nav_to_statistics_view = defineTool(
  Funcs.NAV_TO_STATISTICS_VIEW,
  '打开统计页面',
  '仅导航到统计方法并返回操作说明。',
  nav_to_statistics_view_type,
)
