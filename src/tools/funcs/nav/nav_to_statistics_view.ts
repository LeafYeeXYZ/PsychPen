import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS } from '../../../hooks/useNav'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const nav_to_statistics_view_type = z.strictObject({
  page: z.enum(STATISTICS_SUB_PAGES_LABELS),
})

export const nav_to_statistics_view_desc: Map<STATISTICS_SUB_PAGES_LABELS, string> = new Map([
  [
    STATISTICS_SUB_PAGES_LABELS.MULTILEVEL_MODEL,
    '指定二层 ID 和连续因变量即可拟合零模型。可增加组内和组间数值预测、二层分类变量、随机斜率与跨层交互。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.LINEAR_MIXED_MODEL,
    '长表中每行一次测量。指定被试 ID、数值时间与连续结果。可比较时间与组别交互、设置随机斜率和 AR(1) 残差。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.LATENT_PROFILE,
    '选择至少两项连续指标，比较不同类别数的高斯混合模型。查看类别规模、后验概率、似然重复命中次数和剖面图。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.MODERATED_MEDIATION,
    '选择 X、M、Y 和连续或二分类 W。选择第一或第二阶段，设置探查点、Bootstrap 次数和随机种子，检查调节中介指数与区间。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.STRUCTURAL_EQUATION_MODEL,
    '用因变量和预测变量列表指定各条回归方程。可先创建潜变量及其指标，或直接拟合观测变量模型。支持残差相关、间接效应、组间路径差异及 ML 重抽样。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.WELCH_ANOVA,
    '选择一个数值因变量和一个分组变量。报告 Welch 总体检验与 Games–Howell 两两比较。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.ANCOVA,
    '选择因变量、组别和数值协变量。先看组别与协变量交互检验，再解释调整后均值。',
  ],
  [STATISTICS_SUB_PAGES_LABELS.MANOVA, '多个因变量联合检验，加入协变量时拟合 MANCOVA。'],
  [
    STATISTICS_SUB_PAGES_LABELS.SHAPIRO,
    '按组仅选一列，逐列时可多选。每组须有 3 至 5000 个有效值。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.PARTIAL_CORRELATION,
    '选择至少两个相关变量及一组独立的数值控制变量。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.CORRELATION_DIFFERENCE,
    '选择两个数值变量和一个两组分类变量，比较独立组的相关系数。',
  ],
  [STATISTICS_SUB_PAGES_LABELS.MCNEMAR, '两列为同一批对象的二分类观测，编码需一致。'],
  [STATISTICS_SUB_PAGES_LABELS.KAPPA, '选择两个分类评分列，加权需有序数值编码。'],
  [STATISTICS_SUB_PAGES_LABELS.ICC, '选择两列或更多数值评分记录，每行一名对象。'],
  [
    STATISTICS_SUB_PAGES_LABELS.ITEM_ANALYSIS,
    '一次选择一个分量表，指定计分上下限和未处理的反向题。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.LOGISTIC,
    '选择分类结果和预测变量。二元可指定事件。有序结果按数字升序，多项以首个有效组为参照。',
  ],
  [STATISTICS_SUB_PAGES_LABELS.ROC, '选择二分类结果和数值分数，指定目标事件、阳性方向和可选阈值。'],
  [
    STATISTICS_SUB_PAGES_LABELS.FREQUENCY,
    '选择分类变量，逐行数据留空频数列。可只看频数或按等比例、自定义权重做卡方拟合优度检验。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.CROSS_TAB,
    '选行变量和列变量。汇总数据需另选频数列。2 × 2 表自动输出双侧 Fisher 精确检验。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.SPEARMAN,
    '选择至少两列按等级顺序编码的数值，查看相关矩阵和双侧检验。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.MANN_WHITNEY,
    '选择一个数值列与一个有两组的分类变量，设定检验方向。',
  ],
  [STATISTICS_SUB_PAGES_LABELS.WILCOXON, '按第一项减第二项的顺序选择两列配对数据，设定检验方向。'],
  [
    STATISTICS_SUB_PAGES_LABELS.KRUSKAL_WALLIS,
    '选择一个数值列和至少三组的分类变量，设置两两比较校正。',
  ],
  [STATISTICS_SUB_PAGES_LABELS.FRIEDMAN, '按顺序选择同一批被试的至少三列测量，设置两两比较校正。'],
  [
    STATISTICS_SUB_PAGES_LABELS.TWO_WAY_ANOVA,
    '选择一个因变量和两个组间因素，确保各组合有观测。查看主效应、交互效应和简单效应。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.MIXED_ANOVA,
    '选择组别列，再按时间顺序选择至少两列重复测量，每名被试占一行。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.BLOCK_REGRESSION,
    '选择因变量，依次添加区块并指定每步新加入的变量。使用箭头调整区块顺序。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.MODERATION,
    '选择自变量、因变量和调节变量。分类调节可指定参照组，控制变量可选。交互项自动生成。连续 W 可以指定原始量尺探查点，并报告 Johnson–Neyman 区间。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.MULTIPLE_MEDIATION,
    '选择 X、Y 和一个或多个中介变量，链式按选择顺序拟合。可加控制变量和分组变量。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.EFA,
    '选择同一量表的数值题目、题目类型、提取方法和旋转方法。因子数留空使用平行分析，可增加候选模型。',
  ],
  [
    STATISTICS_SUB_PAGES_LABELS.CFA,
    '为每个因子命名并指定所属题目，选择估计方法和缺失处理。可查看 CR、AVE、HTMT，比较单因子或做多组测量等价性。强等价模型可比较潜均值。',
  ],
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
    '选择数值型因变量和至少有两个有效组别的分组变量，点击「计算」。事后检验可留空或多选。样本量不等时使用 Tukey–Kramer。',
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
