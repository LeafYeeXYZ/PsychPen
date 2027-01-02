import { structuralModel } from 'psychpen/sem'
import { alternatives } from 'psychpen/tests'
import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import { semSettings } from '../../../lib/calculates/advancedSem'
import {
  adjustments,
  cfaEstimators,
  invarianceLevels,
} from '../../../lib/calculates/analysisOptions'
import { seedSchema } from '../../../lib/calculates/seedSchema'
import { Funcs } from '../../enum'
import { analysis, column } from './analysis'
import { exploratoryTool } from './exploratory'

const correction = z.enum(adjustments).default('holm')
const alternative = z.enum(alternatives).default('two.sided')
const testOptions = { alternative, alpha: z.number().gt(0).lt(1).default(0.05) }
const count = column.optional().describe('汇总表指定非负整数频数列，原始记录省略')
const controls = z.array(column).optional().describe('数值型协变量，分类控制变量应先做虚拟编码')
const categorical = () => import('../../../lib/calculates/categoricalReports')
const omnibus = () => import('../../../lib/calculates/omnibusReports')
const parametric = () => import('../../../lib/calculates/parametricReports')
function byVariable<T extends { variable: string }>(values: T) {
  return { values, numeric: [values.variable] }
}
const associations = () => import('../../../lib/calculates/associationShortcuts')
const ranks = () => import('../../../lib/calculates/rankReports')
const anova = () => import('../../../lib/calculates/factorialReport')
const regression = () => import('../../../lib/calculates/regressionReports')
const factorial = () => import('../../../lib/calculates/runFactorial')
const followUp = {
  test: z.array(column).optional(),
  by: z.array(column).optional(),
  marginal: z.array(column).optional(),
  correction: z.enum(['none', ...adjustments]).default('holm'),
  x: column.optional(),
  line: column.optional(),
  facet: column.optional(),
  hold: z.array(z.strictObject({ name: column, level: column })).optional(),
  error: z.enum(['ci', 'se', 'none']).default('ci'),
}
const independent = { value: column, group: column }
function byGroup<T extends { value: string; group: string }>(values: T) {
  return { values, numeric: [values.value], group: values.group }
}
function byVariables<T extends { variables: string[] }>(values: T) {
  return { values, numeric: values.variables }
}

export const additionalTools = [
  analysis(
    Funcs.ONE_SAMPLE_Z,
    methods.ONE_SAMPLE_Z,
    '检验均值。sigma 为已知总体标准差，expect 为假设均值。',
    z.strictObject({
      variable: column,
      sigma: z.number().positive(),
      expect: z.number().default(0),
      ...testOptions,
    }),
    byVariable,
    async (values, { rows }) => (await parametric()).oneSampleZReport(rows, values),
  ),
  analysis(
    Funcs.INDEPENDENT_Z,
    methods.INDEPENDENT_Z,
    '按组序指定两个已知总体标准差，expect 为假设均值差（第一组减第二组）。',
    z.strictObject({
      ...independent,
      sigma1: z.number().positive(),
      sigma2: z.number().positive(),
      expect: z.number().default(0),
      ...testOptions,
    }),
    byGroup,
    async (values, { rows }) => (await parametric()).independentZReport(rows, values),
  ),
  analysis(
    Funcs.VARIANCE_TEST,
    methods.VARIANCE_TEST,
    '检验正态总体方差，expect 为假设方差。',
    z.strictObject({ variable: column, expect: z.number().positive(), ...testOptions }),
    byVariable,
    async (values, { rows }) => (await parametric()).varianceReport(rows, values),
  ),
  analysis(
    Funcs.VARIANCE_RATIO,
    methods.VARIANCE_RATIO,
    '比较两个独立正态总体的方差，expect 为假设方差比（第一组除以第二组）。',
    z.strictObject({ ...independent, expect: z.number().positive().default(1), ...testOptions }),
    byGroup,
    async (values, { rows }) => (await parametric()).varianceRatioReport(rows, values),
  ),
  analysis(
    Funcs.MEDIAN_TEST,
    methods.MEDIAN_TEST,
    '比较独立组高于合并中位数的比例。相等值默认计入下方，也可计入上方或剔除。',
    z.strictObject({ ...independent, ties: z.enum(['below', 'above', 'omit']).default('below') }),
    byGroup,
    async (values, { rows }) => (await omnibus()).medianReport(rows, values),
  ),
  analysis(
    Funcs.TWO_SAMPLE_KS,
    methods.TWO_SAMPLE_KS,
    '比较两个独立样本的累积分布。greater 表示第一组的累积分布函数更大。',
    z.strictObject({ ...independent, alternative }),
    byGroup,
    async (values, { rows }) => (await omnibus()).twoSampleKSReport(rows, values),
  ),
  analysis(
    Funcs.COCHRAN_Q,
    methods.COCHRAN_Q,
    '至少三列配对二分类数据，event 填目标事件的原始值。',
    z.strictObject({ variables: z.array(column).min(3), event: column }),
    (values) => ({ values, numeric: [], groups: values.variables }),
    async (values, { rows }) => (await omnibus()).cochranReport(rows, values),
  ),
  analysis(
    Funcs.POINT_BISERIAL,
    methods.POINT_BISERIAL,
    '连续得分与二分类变量的 Pearson 相关。报告编码和两组均值。',
    z.strictObject({ ...independent, alpha: testOptions.alpha }),
    byGroup,
    async (values, { rows }) => (await associations()).pointBiserialReport(rows, values),
  ),
  analysis(
    Funcs.PHI,
    methods.PHI,
    '两个二分类变量，每行一对观测。返回有向 φ、Pearson 卡方和 Fisher 双侧检验。',
    z.strictObject({ row: column, column }),
    (values) => ({ values, numeric: [], groups: [values.row, values.column] }),
    async (values, { rows }) => (await associations()).phiReport(rows, values),
  ),
  analysis(
    Funcs.KENDALL_W,
    methods.KENDALL_W,
    '每行一个对象，每列一名评分者，比较多名评分者的排序一致性。',
    z.strictObject({ variables: z.array(column).min(2) }),
    byVariables,
    async (values, { rows }) => (await associations()).kendallWReport(rows, values),
  ),
  analysis(
    Funcs.FREQUENCY,
    methods.FREQUENCY,
    '分类变量的频数和百分比。uniform 检验等比例，custom 使用每个类别的正权重，未出现的类别也可指定。',
    z.strictObject({
      variable: column,
      kind: z.enum(['frequency', 'uniform', 'custom']).default('frequency'),
      expected: z
        .array(z.strictObject({ category: column, weight: z.number().positive() }))
        .optional(),
      count,
    }),
    (values) => ({ values, numeric: values.count ? [values.count] : [], group: values.variable }),
    async (values, { rows }) => (await categorical()).frequencyReport(rows, values),
  ),
  analysis(
    Funcs.BINOMIAL,
    methods.BINOMIAL,
    '二分类结果的单样本比例精确检验。event 填目标类别的原始值，proportion 填假设比例。',
    z.strictObject({
      variable: column,
      event: column,
      count,
      proportion: z.number().min(0).max(1).default(0.5),
      ...testOptions,
    }),
    (values) => ({ values, numeric: values.count ? [values.count] : [], group: values.variable }),
    async (values, { rows }) => (await categorical()).binomialReport(rows, values),
  ),
  analysis(
    Funcs.SIGN_TEST,
    methods.SIGN_TEST,
    '一列与检验值 expect 比较，或配对两列按第一列减第二列比较。剔除相等的记录。',
    z.strictObject({
      variables: z.array(column).min(1).max(2),
      expect: z.number().optional(),
      ...testOptions,
    }),
    byVariables,
    async (values, { rows }) => (await categorical()).signReport(rows, values),
  ),
  analysis(
    Funcs.SIGNAL_DETECTION,
    methods.SIGNAL_DETECTION,
    '根据刺激 stimulus 和反应 response 统计四率、d′、c 和 β。signal 和 yes 填有信号、回答有的原值。groups 可按被试、条件分组。默认仅校正极端比例，loglinear 为各格加 0.5，none 不校正。',
    z.strictObject({
      stimulus: column,
      signal: column,
      response: column,
      yes: column,
      groups: z.array(column).optional(),
      count,
      correction: z.enum(['extreme', 'loglinear', 'none']).default('extreme'),
    }),
    (values) => ({
      values,
      numeric: values.count ? [values.count] : [],
      groups: [values.stimulus, values.response, ...(values.groups ?? [])],
    }),
    async (values, { rows }) =>
      (await import('../../../lib/calculates/signalDetection')).signalDetectionReport(rows, values),
  ),
  analysis(
    Funcs.TWO_PROPORTIONS,
    methods.TWO_PROPORTIONS,
    '比较两个独立组的事件比例，event 填原始值。按组别升序，比例差为第一组减第二组。',
    z.strictObject({
      variable: column,
      group: column,
      event: column,
      count,
      correct: z.boolean().default(true),
      ...testOptions,
    }),
    (values) => ({
      values,
      numeric: values.count ? [values.count] : [],
      groups: [values.variable, values.group],
    }),
    async (values, { rows }) =>
      (await import('../../../lib/calculates/proportionReport')).proportionReport(rows, values),
  ),
  analysis(
    Funcs.KENDALL,
    methods.KENDALL,
    'Kendall τ-b 等级相关矩阵及双侧检验。默认整行删除，pairwise 为成对删除。',
    z.strictObject({
      variables: z.array(column).min(2),
      missing: z.enum(['listwise', 'pairwise']).default('listwise'),
      correction: z.enum(['none', ...adjustments]).default('none'),
    }),
    byVariables,
    async (values, { rows, signal }) => (await categorical()).kendallAnalysis(rows, values, signal),
  ),
  analysis(
    Funcs.CROSS_TAB,
    methods.CROSS_TAB,
    '两个分类变量，输出期望频数、效应量，2×2 表附双侧 Fisher 精确检验。',
    z.strictObject({ row: column, column, count }),
    (values) => ({
      values,
      numeric: values.count ? [values.count] : [],
      groups: [values.row, values.column],
    }),
    async (values, { rows }) => (await categorical()).crossReport(rows, values),
  ),
  analysis(
    Funcs.SPEARMAN,
    methods.SPEARMAN,
    '至少两个按等级编码的数值列。默认整行删除，pairwise 为成对删除，最多 10000 对。',
    z.strictObject({
      variables: z.array(column).min(2),
      missing: z.enum(['listwise', 'pairwise']).default('listwise'),
      correction: z.enum(['none', ...adjustments]).default('none'),
    }),
    (values) => ({ values, numeric: values.variables }),
    async (values, { rows, signal }) =>
      (await categorical()).spearmanAnalysis(rows, values, signal),
  ),
  analysis(
    Funcs.MANN_WHITNEY,
    methods.MANN_WHITNEY,
    '两独立样本，按组别升序确定第一组。单尾方向须明确。',
    z.strictObject({ ...independent, alternative }),
    byGroup,
    async (values, { rows, signal }) => (await ranks()).rankReport(rows, values, 'mann', signal),
  ),
  analysis(
    Funcs.WILCOXON,
    methods.WILCOXON,
    '两列配对测量，差值为第一列减第二列。',
    z.strictObject({ variables: z.array(column).length(2), alternative }),
    byVariables,
    async (values, { rows, signal }) =>
      (await ranks()).rankReport(rows, values, 'wilcoxon', signal),
  ),
  analysis(
    Funcs.KRUSKAL_WALLIS,
    methods.KRUSKAL_WALLIS,
    '至少三组独立样本，附秩和检验两两比较。',
    z.strictObject({ ...independent, correction }),
    byGroup,
    async (values, { rows, signal }) => (await ranks()).rankReport(rows, values, 'kruskal', signal),
  ),
  analysis(
    Funcs.FRIEDMAN,
    methods.FRIEDMAN,
    '按顺序选择至少三列配对测量，附符号秩检验两两比较。',
    z.strictObject({ variables: z.array(column).min(3), correction }),
    byVariables,
    async (values, { rows, signal }) =>
      (await ranks()).rankReport(rows, values, 'friedman', signal),
  ),
  analysis(
    Funcs.TWO_WAY_ANOVA,
    methods.TWO_WAY_ANOVA,
    '两个组间因素，一个数值因变量。III 型平方和，附简单效应和交互图。',
    z.strictObject({ factorA: column, factorB: column, value: column, correction }),
    (values) => ({ values, numeric: [values.value], groups: [values.factorA, values.factorB] }),
    async (values, { rows, signal }) => (await anova()).factorialReport(rows, values, signal),
  ),
  analysis(
    Funcs.FACTORIAL_ANOVA,
    methods.FACTORIAL_ANOVA,
    '多因素组间设计，between 为组间因素列，test 为检验因素，by 为固定因素，marginal 为边际均值因素。',
    z.strictObject({ value: column, between: z.array(column).min(2), ...followUp }),
    (values) => ({ values, numeric: [values.value], groups: values.between }),
    async (values, { rows, signal }) => (await factorial()).runFactorial(rows, values, signal),
  ),
  analysis(
    Funcs.FACTORIAL_REPEATED_ANOVA,
    methods.FACTORIAL_REPEATED_ANOVA,
    '宽表。within 指定组内因素和水平，variables 按最后一个因素变化最快的顺序排列。混合设计另选 between 组间列。',
    z.strictObject({
      within: z.array(z.strictObject({ name: column, levels: z.array(column).min(2) })).min(1),
      variables: z.array(column).min(2),
      between: z.array(column).optional(),
      ...followUp,
    }),
    (values) => ({ values, numeric: values.variables, groups: values.between }),
    async (values, { rows, signal }) => (await factorial()).runFactorial(rows, values, signal),
  ),
  analysis(
    Funcs.MIXED_ANOVA,
    methods.MIXED_ANOVA,
    '组别 × 时间。每行一名被试，variables 按测量顺序排列。',
    z.strictObject({ group: column, variables: z.array(column).min(2), correction }),
    (values) => ({ values, numeric: values.variables, group: values.group }),
    async (values, { rows, signal }) => (await anova()).factorialReport(rows, values, signal),
  ),
  analysis(
    Funcs.BLOCK_REGRESSION,
    methods.BLOCK_REGRESSION,
    '分层回归。各块共用完整样本，按顺序累积进入，每块只列新增自变量。',
    z.strictObject({ blocks: z.array(z.array(column).min(1)).min(1), y: column }),
    (values) => ({ values, numeric: [...values.blocks.flat(), values.y] }),
    async (values, { rows }) => (await regression()).blockReport(rows, values),
  ),
  analysis(
    Funcs.MODERATION,
    methods.MODERATION,
    '自动中心化连续的 x、w，检验交互项、简单斜率及 Johnson–Neyman 区间。points 为原量尺探查值，用逗号分隔。分类 w 可指定参照组。',
    z.strictObject({
      x: column,
      w: column,
      y: column,
      kind: z.enum(['continuous', 'categorical']),
      reference: column.optional(),
      points: z.string().optional(),
      controls,
    }),
    (values) => ({
      values,
      numeric: [
        values.x,
        values.y,
        ...(values.controls ?? []),
        ...(values.kind === 'continuous' ? [values.w] : []),
      ],
      group: values.kind === 'categorical' ? values.w : undefined,
    }),
    async (values, { rows }) => (await regression()).moderationReport(rows, values),
  ),
  analysis(
    Funcs.MODERATED_MEDIATION,
    methods.MODERATED_MEDIATION,
    'stage=first 时 W 调节 X → M，stage=second 时 W 调节 M → Y。W 可连续或二分类。points 为逗号分隔的原始取值。报告条件间接效应及调节中介指数的 Bootstrap 区间。',
    z.strictObject({
      x: column,
      m: column,
      y: column,
      w: column,
      stage: z.enum(['first', 'second']),
      kind: z.enum(['continuous', 'categorical']).default('continuous'),
      points: z.string().optional(),
      reference: column.optional(),
      controls,
      B: z.number().int().min(100).max(100000).default(5000),
      seed: seedSchema,
    }),
    (v) => ({
      values: v,
      numeric: [v.x, v.m, v.y, ...(v.controls ?? []), ...(v.kind === 'continuous' ? [v.w] : [])],
      group: v.kind === 'categorical' ? v.w : undefined,
    }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/conditional')).conditionalAnalysis(rows, v, signal),
  ),
  analysis(
    Funcs.STRUCTURAL_EQUATION_MODEL,
    methods.STRUCTURAL_EQUATION_MODEL,
    '自定义无环结构方程。factors 为空时做观测变量路径分析。每条 equation 用 predictors 预测 outcome，可填潜变量名。covariances 每对为两个残差相关项。多组假定载荷等价。equalPaths 每个子数组内的非标准化路径系数相等，每条路径填 [起点,终点,组名]，省略组名即所有组。indirectContrasts 的 first 和 second 为起终点相同的两条间接路径，按顺序列出变量名，计算前者减后者，firstGroup 和 secondGroup 同时指定或都省略以逐组比较。ML 和 MLR 可选 fiml。WLSMV 须用 listwise，测量指标和 orderedOutcomes 指定的观测因变量按有序或二分类处理（各组 2–8 级一致），多组还假定测量指标阈值等价。ML 可设 B=100 至 10000 次重抽样，默认 0。',
    z.strictObject({
      factors: z.array(z.strictObject({ name: column, items: z.array(column).min(2) })).default([]),
      equations: z
        .array(z.strictObject({ outcome: column, predictors: z.array(column).min(1) }))
        .min(1),
      covariances: z.array(z.array(column).length(2)).default([]),
      orderedOutcomes: z.array(column).optional(),
      equalPaths: z
        .array(
          z
            .array(
              z
                .array(column)
                .min(2)
                .max(3)
                .transform(([from, to, group]) =>
                  group === undefined ? ([from, to] as const) : ([from, to, group] as const),
                ),
            )
            .min(1),
        )
        .optional(),
      indirectContrasts: z
        .array(
          z.strictObject({
            first: z.array(column).min(3),
            second: z.array(column).min(3),
            firstGroup: column.optional(),
            secondGroup: column.optional(),
          }),
        )
        .optional(),
      estimator: z.enum(cfaEstimators).default('MLR'),
      missing: z.enum(['listwise', 'fiml']).default('listwise'),
      group: column.optional(),
      B: z.number().int().min(0).max(10000).default(0),
      seed: seedSchema,
    }),
    (v) => ({ values: v, numeric: structuralModel(v).observed, group: v.group }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/structural')).structuralReport(rows, v, signal),
  ),
  analysis(
    Funcs.ADVANCED_SEM,
    methods.ADVANCED_SEM,
    '单组自定义模型的 terms 用 =~ 载荷、~ 回归、~~ 方差协方差、~1 均值截距（省略 rhs）、| 阈值（rhs 如 t1）。fixed 固定，start 初值，重复 label 约束相等。ML/MLR 用 constraints 如 {"c":"a*b"} 在拟合时约束参数，defined 拟合后计算。scaling 选 marker 或 variance，orthogonal 控制正交。ML 支持 MI、EPC 和 Score。默认 MLR，有序题用 WLSMV。比较时观测变量、估计方法、均值结构须一致。' +
      '带 kind 的模型每次一个。cfa、secondOrder、bifactor、method、mtmm 用 factors 按因子列题，general 指二阶或一般因子，methods 按方法列题，residuals 指残差相关题对。报告信效度，双因子含 ωH、ωHS、ECV、I-ECV、PUC。原始记录可设 bootstrap 100 至 10000 及 seed 求 CR、AVE、HTMT 区间。esem 选连续 items，factors 填因子数，可加 outcome，rotation 选 varimax 或 biquartimin（含一般因子）。' +
      '以下仅用原始记录。longitudinal 按波次填 waves 如 {"Pre":{"F":["a","b","c"]},"Post":{"F":["d","e","f"]}}，同题同序，reference 指参照波次。secondOrderInvariance 填 factors、group，可选 general 和 referenceGroup。两者可用 release 如 [{"item":"e","parameter":"intercept"}]，多组逐项加 group 标签。mimic 填 factors、causes，可用 dif 如 [{"item":"b","cause":"x"}]，每因子每原因留锚题。interaction 填 factors、predictor、moderator、outcome，可加 mediator、stage（first 或 second）及中心化调节值 values。乘积指标按题序配对。纵向等价、二阶等价和 MIMIC 的有序题用 WLSMV，交互仅用 ML 或 MLR。',
    z.strictObject({
      models: z
        .string()
        .min(1)
        .describe(
          'JSON 数组字符串。示例 [{"estimator":"ML","factors":{"F":["x","y","z"]},"terms":[{"lhs":"F","op":"=~","rhs":"y","label":"a"}],"defined":{"twice":"2*a"},"wald":["a-1"]}]。',
        ),
      moments: z
        .string()
        .optional()
        .describe(
          '仅用 ML 拟合样本矩时填写 JSON 对象字符串，含 variables、covariance、n，可选 means 和 divisor（n 或 n-1）。原始数据请省略。',
        ),
    }),
    (values) => {
      const { numeric, groups } = semSettings(values)
      return { values, numeric, groups }
    },
    async (values, { rows, signal }) =>
      (await import('../../../lib/calculates/advancedSemReport')).advancedSemReport(
        rows,
        values,
        signal,
      ),
  ),
  analysis(
    Funcs.MULTIPLE_MEDIATION,
    methods.MULTIPLE_MEDIATION,
    '含控制变量、分组差异的中介模型，支持一个或多个中介。parallel 并行，serial 按 mediators 的顺序构建链式路径。各组独立重抽样。',
    z.strictObject({
      x: column,
      y: column,
      mediators: z.array(column).min(1),
      model: z.enum(['parallel', 'serial']),
      controls,
      group: column.optional(),
      B: z.number().int().min(100).max(100000).default(5000),
      seed: seedSchema,
    }),
    (values) => ({
      values,
      numeric: [values.x, values.y, ...values.mediators, ...(values.controls ?? [])],
      group: values.group,
    }),
    async (values, { rows, signal }) =>
      (await import('../../../lib/calculates/multipleMediation')).multipleMediationAnalysis(
        rows,
        values,
        signal,
      ),
  ),
  exploratoryTool,
  analysis(
    Funcs.CFA,
    methods.CFA,
    '每题只归属一个因子。报告 CR、AVE 和 HTMT。compare 比较单因子，group 检验测量等价性，referenceGroup 指定参照组标签。release 按非参照组和题目释放约束，threshold 序号从 1 起，省略表示全部阈值。每因子保留至少两道锚题。强等价时两两比较潜均值，以参照组潜标准差计算效应量。ML 和 MLR 可选 fiml。WLSMV 用于有序题，须用 listwise。含二分类题时联合约束阈值、载荷和截距，不单独检验 metric。',
    z.strictObject({
      factors: z.array(z.strictObject({ name: column, items: z.array(column).min(2) })).min(1),
      estimator: z.enum(cfaEstimators).default('MLR'),
      missing: z.enum(['listwise', 'fiml']).default('listwise'),
      compare: z.boolean().default(false),
      group: column.optional(),
      invariance: z.enum(invarianceLevels).default('strict'),
      referenceGroup: column.optional(),
      release: z
        .array(
          z.strictObject({
            group: column,
            item: column,
            parameter: z.enum(['loading', 'intercept', 'threshold', 'residual']),
            threshold: z.int().min(1).max(7).optional(),
          }),
        )
        .optional(),
    }),
    (values) => ({
      values,
      numeric: values.factors.flatMap((item) => item.items),
      group: values.group,
    }),
    async (values, { rows, signal }) =>
      (await import('../../../lib/calculates/cfaReport')).cfaReport(rows, values, signal),
  ),
]
