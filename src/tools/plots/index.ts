import { z } from 'zod'

import { plotSchema } from '../../lib/plots/schema'
import { defineTool } from '../defineTool'
import { Funcs } from '../enum'

export const plotTool = defineTool(
  Funcs.CREATE_PLOT,
  '绘制图表',
  '按筛选后的数据绘图，数据或设置变化后需重绘。箱线、小提琴、基础柱状和折线图传 variables 或 groupVar + dataVar，分组折线另传 stackVar。雨云图选小提琴图并设 rain=true。gLabel、iLabel 按原组序和变量序填写。error 可用 SD 倍数（柱图默认 1，0 关闭）、se、ci。分组热图 xVar、yVar 分类，zVar 数值。band 仅限线性回归。bins 与 binWidth 互斥，kernel 需 density。',
  z.strictObject({
    plot: plotSchema,
    reuse_current: z
      .boolean()
      .describe('读取当前图后设 true，保留同一 page、变量和未指定的设置。')
      .optional(),
  }),
)
