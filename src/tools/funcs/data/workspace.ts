import { z } from 'zod'

import { exampleNames } from '../../../lib/sheet/load'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

export const openExample = defineTool(
  Funcs.OPEN_EXAMPLE,
  '打开示例数据',
  '未导入数据时，确认后加载内置数据。demo 为阅读与学习综合模拟数据，mixed 为多层与追踪模拟长表，profiles 为潜在剖面，questionnaire 为量表计分与追踪，practice 为统计练习。',
  z.strictObject({
    example: z.enum(exampleNames).optional(),
  }),
)
export const getCurrentPlot = defineTool(
  Funcs.GET_CURRENT_PLOT,
  '查看绘图参数',
  '读取用户当前已生成图表的变量和绘图设置，便于调整或重绘。无法读取图像或原始观测。',
  z.strictObject({}),
)
export const exportResult = defineTool(
  Funcs.EXPORT_RESULT,
  '下载当前结果',
  '确认后下载当前报告（report，Markdown）或图表（plot，默认 PNG 300 dpi）。仅图表可指定 format。',
  z.strictObject({
    target: z.enum(['report', 'plot']),
    format: z.enum(['png300', 'png600', 'svg']).optional(),
  }),
)
