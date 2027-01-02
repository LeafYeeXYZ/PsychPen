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
    TOOLS_VIEW_SUB_PAGES_LABELS.SUMMARY,
    () =>
      tx(
        '选择检验或区间，填写汇总数据。配对检验需提供差值标准差，或两次测量的标准差和相关系数。',
        'Choose a test or interval and enter the summaries. Paired tests require the SD of differences or both SDs and their correlation.',
      ),
  ],
  [
    TOOLS_VIEW_SUB_PAGES_LABELS.EFFECTS,
    () =>
      tx(
        '按研究设计填写汇总数据，计算效应量和区间。换算已有的效应量时，先选择原指标。',
        'Choose a design and enter summaries for effect sizes and intervals. For conversions, select the original measure.',
      ),
  ],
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
        '选择分布和概率区域，拖动或输入端点，也可输入概率反求端点。换算表保留常用检验的统计量与 p 值互转。',
        'Choose a distribution and region. Drag or enter cutoffs, or enter a probability to find them. Use the conversion table for common tests.',
      ),
  ],
  [
    TOOLS_VIEW_SUB_PAGES_LABELS.CENTRAL_LIMIT,
    () =>
      tx(
        '选择总体、样本量与重复次数，比较样本均值的模拟标准误与理论值。',
        'Choose a population, sample size and number of repetitions to compare simulated and theoretical standard errors.',
      ),
  ],
  [
    TOOLS_VIEW_SUB_PAGES_LABELS.CONFIDENCE,
    () =>
      tx(
        '选择均值或比例，调整置信水平和样本量，查看覆盖真值的区间占比。',
        'Choose a mean or proportion, confidence level and sample size to see how often intervals cover the true value.',
      ),
  ],
  [
    TOOLS_VIEW_SUB_PAGES_LABELS.HYPOTHESIS,
    () =>
      tx(
        '选择 t 检验设计，调整效应量、样本量、显著性水平和尾部方向，对照拒绝域与观测 p 值。',
        'Choose a t-test design, effect size, sample size, significance level and tails. Compare the rejection region with the observed p-value.',
      ),
  ],
  [
    TOOLS_VIEW_SUB_PAGES_LABELS.NORMAL_DISTRIBUTION,
    () =>
      tx(
        '设置总体均值和标准差，单次或连续抽样。修改总体参数或种子会清空样本。',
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
