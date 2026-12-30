import { z } from 'zod'

import { datasetNames } from '../../../lib/sheet/datasets'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

export const openPublicDataset = defineTool(
  Funcs.OPEN_PUBLIC_DATASET,
  '打开公开数据集',
  '无数据时经用户确认后加载公开数据集，默认 bfi（大五人格量表）。',
  z.strictObject({
    dataset: z.enum(datasetNames).optional(),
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
