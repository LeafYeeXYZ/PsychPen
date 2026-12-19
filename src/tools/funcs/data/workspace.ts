import { z } from 'zod'

import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

export const openExample = defineTool(
  Funcs.OPEN_EXAMPLE,
  '打开示例数据',
  '未导入数据时，确认后加载 PsychPen 内置示例以便继续分析。',
  z.strictObject({}),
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
  '确认后将当前统计报告保存为 Markdown（report）或当前图表保存为 PNG（plot）。须在对应工作区有结果。',
  z.strictObject({ target: z.enum(['report', 'plot']) }),
)
