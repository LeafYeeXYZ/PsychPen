import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS } from '../../../hooks/useNav'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const nav_to_statistics_view_type = z.strictObject({
  page: z.enum(STATISTICS_SUB_PAGES_LABELS),
})

export const nav_to_statistics_view_desc: Map<STATISTICS_SUB_PAGES_LABELS, string> = new Map([
  [
    STATISTICS_SUB_PAGES_LABELS.DESCRIPTION,
    '逐列统计选「被试内变量」，可选多个数值列。分组统计选「被试间变量」，指定一个数值列和一个分组列。选好所需统计量，点击「计算」。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.ONE_SAMPLE_T_TEST,
    '选择数值列，输入要比较的均值作为检验值，设置检验方向和显著性水平后点击「计算」。至少需要两条有效记录。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.PEER_SAMPLE_T_TEST,
    '选择同一批被试的两列数值 A 和 B，检验差值 A − B。输入检验值，核对方向和显著性水平后点击「计算」。至少需要两对完整记录。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.TWO_SAMPLE_T_TEST,
    '选择数值列和分组列。筛选后须有两个有效组别，每组至少两条有效记录。按页面提示核对均值相减顺序，设置检验值、方向和显著性水平后点击「计算」。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.WELCH_T_TEST,
    '选择数值列和分组列，须有两个有效组别，每组至少两条有效记录。按页面提示核对均值相减顺序，设置检验值、方向和显著性水平后点击「计算」。Welch 检验不要求两组方差相等。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.ONE_WAY_ANOVA,
    '选择数值型因变量和至少有两个有效组别的分组变量，点击「计算」。事后检验可留空或多选。选择 Tukey 时各组有效样本量须相等。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.PEER_ANOVA,
    '按测量顺序选择至少两个配对数值列，可选事后检验，点击「计算」。至少需要两名被试在所有测量上都有有效值。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.KOLMOGOROV_SMIRNOV_TEST,
    '选择一个或多个数值列，或按分组变量检验一个数值列，点击「计算」。每列或每组至少需要五个有效值且不能全相同。结果采用 Lilliefors 校正。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.LEVENE_TEST,
    '选择至少两个数值列，或选择一个数值列和一个分组列。每列或每组至少需要两个有效值。选择均值或中位数作为中心，点击「计算」比较方差。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.KURTOSIS_SKEWNESS,
    '选择一个或多个数值列，或指定数据列和分组列。每列或每组至少需要四个有效值且不能全相同。点击「计算」查看超额峰度、偏度及各自的 z 值和 p 值。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.PEARSON_CORRELATION_TEST,
    '选择至少两个数值列，设置显著性水平后点击「计算」。相关矩阵使用所选列均有值的完整记录。检验至少需要三条完整记录，置信区间至少需要四条。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.ONE_LINEAR_REGRESSION,
    '选择不同的数值列作为自变量 X 和因变量 Y，点击「计算」。至少需要三条完整记录，且 X 和 Y 都要有变异。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.MULTI_LINEAR_REGRESSION,
    '选择自变量 X 和一个因变量 Y，选好回归方式后点击「计算」。标准回归同时纳入所有自变量，序列回归按选择顺序逐个纳入，逐步回归可选向前、向后或双向。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.CORR_RELIABILITY,
    '选择同一批被试的两次测验得分列或两份复本得分列，点击「计算」。可按组分析，每组至少需要两对完整记录。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.HALF_RELIABILITY,
    '分别选择前后两半的题目列，两半题数须相等且题目不能重复。可选分组变量，点击「计算」查看修正后的分半信度。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.HOMO_RELIABILITY,
    '选择至少两道题的得分列，可按组分析。默认只计算 Alpha。如需 Omega，先在「Omega 系数」中选「计算」，按需指定因子数，再点击表单下方的「计算」。首次计算 Omega 需联网加载 R 包。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.SIMPLE_MEDIATOR_TEST,
    '用三个不同的数值列分别指定自变量 X、中介变量 M 和因变量 Y。设置 Bootstrap 抽样次数（100 至 100000，默认 5000），点击「计算」。至少需要四条完整记录。',
  ],
])

export const nav_to_statistics_view = defineTool(
  Funcs.NAV_TO_STATISTICS_VIEW,
  '打开统计页面',
  '仅导航到统计方法并返回操作说明。',
  nav_to_statistics_view_type,
)
