import { z } from 'zod'

import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

export const get_user_stat_result = defineTool(
  Funcs.GET_USER_STAT_RESULT,
  '获取当前统计结果',
  '读取当前统计页或工具页上的报告。解读已有结果时先读取，不要切换页面。',
  z.strictObject({}),
)
