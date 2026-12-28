import { z } from 'zod'

import { TOOLS_VIEW_SUB_PAGES_LABELS } from '../../../hooks/useNav'
import { tx } from '../../../lib/locale'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const nav_to_tools_view_type = z.strictObject({
  page: z.enum(TOOLS_VIEW_SUB_PAGES_LABELS),
})

export const nav_to_tools_view_desc: Map<TOOLS_VIEW_SUB_PAGES_LABELS, () => string> = new Map([
  [
    TOOLS_VIEW_SUB_PAGES_LABELS.POWER,
    () =>
      tx(
        '选择研究设计和求解目标，输入显著性水平、假定效应量、有效人数或目标检验力。',
        'Choose the design and the quantity to solve for. Enter alpha, effect size and sample size or target power.',
      ),
  ],
  [
    TOOLS_VIEW_SUB_PAGES_LABELS.STATISTIC_TO_PVALUE,
    () =>
      tx(
        '在「统计量转 P 值」或「P 值转统计量」中找到对应分布和尾部方向，输入数值即可查看结果。t 和卡方分布需填自由度，F 分布需分别填分子和分母自由度。',
        'Select a direction, distribution and tail. Specify df for t or chi-square, and numerator and denominator df for F.',
      ),
  ],
  [
    TOOLS_VIEW_SUB_PAGES_LABELS.NORMAL_DISTRIBUTION,
    () =>
      tx(
        '设置总体均值和标准差，点击「手动抽样」下的次数，或设定每半秒的抽样次数后点击「开始」。可随时「暂停」查看直方图。修改总体参数或点击「清空数据」会清除本次抽样记录。',
        'Set the mean and SD. Draw a batch or set a speed and start sampling. Pause to review the histogram. Changing parameters resets the sample.',
      ),
  ],
  [
    TOOLS_VIEW_SUB_PAGES_LABELS.T_DISTRIBUTION,
    () =>
      tx(
        '设置总体均值、标准差和自由度 df，手动抽样或点击「开始」。每次抽取 df + 1 个观测。切换「t 值」和「样本均值」可查看同一批样本的两种分布。修改总体参数或自由度会清空抽样记录。',
        'Set the mean, SD and df. Each sample has df + 1 observations. Switch between t and sample means for the same samples. Parameter changes reset the samples.',
      ),
  ],
])

export const nav_to_tools_view = defineTool(
  Funcs.NAV_TO_TOOLS_VIEW,
  '打开工具页面',
  '仅导航到工具方法并返回操作说明。',
  nav_to_tools_view_type,
)
