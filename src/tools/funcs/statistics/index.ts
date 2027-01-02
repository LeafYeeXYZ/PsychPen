import { alternatives, permutationDefaults } from 'psychpen/tests'
import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import {
  contrastKeys,
  descriptionKeys,
  postHocKeys,
  regressionKeys,
  validateContrasts,
} from '../../../lib/calculates/analysisOptions'
import type { PermutationSettings } from '../../../lib/calculates/runPermutation'
import { seedSchema, seedValueSchema } from '../../../lib/calculates/seedSchema'
import { tx } from '../../../lib/locale'
import { Funcs } from '../../enum'
import { additionalTools } from './advanced'
import { analysis, column } from './analysis'
import { clusterTools } from './cluster'
import { correlationTableTool } from './correlationTable'
import { demographicsTool } from './demographics'
import { missingDataTool } from './missingData'
import { multivariateTools } from './multivariate'
import { outliersTool } from './outliers'
import { researchTools } from './research'
import { screeningTool } from './screening'

const alpha = z.number().gt(0).lt(1).describe('显著性水平，通常为 0.05')
const tFields = {
  expect: z.number().describe('检验值，通常为 0'),
  alternative: z
    .enum(alternatives)
    .describe('默认 two.sided。单尾 less 为左尾，greater 为右尾，方向不明先问'),
  alpha,
}
const grouped = { dataVar: column, groupVar: column }
const groupOrder = 'groupVar 须有两个有效水平。数值按升序、文本按中文自然顺序排列，第一组减第二组。'
const permutationFields = {
  permutation: z
    .enum(['none', 'auto', 'exact', 'random'])
    .optional()
    .describe('默认 none。置换检验选 auto（可行时精确枚举）、exact（仅枚举）或 random（随机置换）'),
  permutations: z
    .int()
    .min(1)
    .max(permutationDefaults.limit)
    .optional()
    .describe('随机置换次数，默认 9999'),
  seed: seedValueSchema.optional().describe('随机置换种子，默认本地日期 YYYYMMDD'),
}
function permutationSettings({ permutation, permutations, seed }: PermutationSettings) {
  if (permutation === 'auto' || permutation === 'random')
    return {
      permutations: permutations ?? permutationDefaults.permutations,
      seed: seedSchema.parse(seed),
    }
  if (permutations !== undefined || seed !== undefined)
    throw new Error(
      tx(
        '仅自动或随机置换可设置次数和种子。',
        'Set draws and seed only for automatic or random permutation.',
      ),
    )
  return {}
}
const center = z.enum(['mean', 'median']).describe('默认 mean')
const method = z.array(z.enum(postHocKeys)).optional().describe('事后检验，可多选')
const tests = () => import('../../../lib/calculates/testReports')
const reports = () => import('../../../lib/calculates/analysisReports')
const reliability = () => import('../../../lib/calculates/reliabilityReports')
const tTests = () => import('../../../lib/calculates/tTest')

function byGroup({ dataVar, groupVar }: { dataVar: string; groupVar: string }) {
  return {
    values: { type: 'independent' as const, variable: dataVar, group: groupVar },
    numeric: [dataVar],
    group: groupVar,
  }
}
function byColumn({ variables }: { variables: string[] }) {
  return { values: { type: 'paired' as const, variables }, numeric: variables }
}

export const analysisTools = [
  screeningTool,
  missingDataTool,
  outliersTool,
  correlationTableTool,
  demographicsTool,
  ...additionalTools,
  ...clusterTools,
  ...multivariateTools,
  ...researchTools,
  analysis(
    Funcs.DESCRIPTION,
    methods.DESCRIPTION,
    '按 group 分组时只选一列。percentiles 指定百分位（0–100），percentileRanks 需用 scores 指定原始分数，ci 为均值的双侧 t 区间。',
    z.strictObject({
      variables: z.array(column).min(1),
      group: column.optional(),
      statistic: z.array(z.enum(descriptionKeys)).min(1).optional(),
      percentiles: z.array(z.number().min(0).max(100)).min(1).optional(),
      scores: z.array(z.number()).min(1).optional(),
      alpha: alpha.optional(),
    }),
    ({ variables, group, statistic, ...options }) => {
      if (group && variables.length !== 1) throw new Error('分组描述统计每次请选择一个数据变量')
      const metrics = statistic ?? ['count', 'mean', 'std', 'median', 'min', 'max']
      if (options.percentiles && !metrics.includes('percentiles')) metrics.push('percentiles')
      if (options.scores && !metrics.includes('percentileRanks')) metrics.push('percentileRanks')
      if (metrics.includes('percentiles') && !options.percentiles)
        throw new Error(tx('请指定百分位', 'Specify percentile levels.'))
      if (metrics.includes('percentileRanks') && !options.scores)
        throw new Error(tx('请指定原始分数', 'Specify scores for percentile ranks.'))
      return {
        values: group
          ? {
              type: 'independent' as const,
              variable: variables[0],
              group,
              statistic: metrics,
              ...options,
            }
          : { type: 'peer' as const, variables, statistic: metrics, ...options },
        numeric: variables,
        group,
      }
    },
    async (values, { rows }) => (await reports()).descriptionAnalysis(rows, values),
  ),
  analysis(
    Funcs.ONE_SAMPLE_T_TEST,
    methods.ONE_SAMPLE_T_TEST,
    '检验一个数值列的均值。',
    z.strictObject({ variable: column, ...tFields }),
    (values) => ({ values, numeric: [values.variable] }),
    async (values, { rows }) => (await tTests()).tTestReport(rows, { ...values, kind: 'one' }),
  ),
  analysis(
    Funcs.PEER_SAMPLE_T_TEST,
    methods.PEER_SAMPLE_T_TEST,
    '差值为 variable1 减 variable2。',
    z.strictObject({ variable1: column, variable2: column, ...tFields, ...permutationFields }),
    (input) => ({
      values: { ...input, ...permutationSettings(input) },
      numeric: [input.variable1, input.variable2],
    }),
    async (values, { rows, signal }) =>
      (await tTests()).tTestAnalysis(rows, { ...values, kind: 'paired' }, signal),
  ),
  analysis(
    Funcs.TWO_SAMPLE_T_TEST,
    methods.TWO_SAMPLE_T_TEST,
    groupOrder,
    z.strictObject({ ...grouped, ...tFields, ...permutationFields }),
    (input) => ({
      values: { ...input, ...permutationSettings(input) },
      numeric: [input.dataVar],
      group: input.groupVar,
    }),
    async (values, { rows, signal }) =>
      (await tTests()).tTestAnalysis(rows, { ...values, kind: 'independent' }, signal),
  ),
  analysis(
    Funcs.WELCH_T_TEST,
    methods.WELCH_T_TEST,
    groupOrder,
    z.strictObject({ ...grouped, ...tFields }),
    (values) => ({ values, numeric: [values.dataVar], group: values.groupVar }),
    async (values, { rows }) => (await tTests()).tTestReport(rows, { ...values, kind: 'welch' }),
  ),
  analysis(
    Funcs.ONE_WAY_ANOVA,
    methods.ONE_WAY_ANOVA,
    '按 group 比较 value。Tukey 在不等组时用 Tukey–Kramer。planned、orthogonal 按 levels 指定系数，polynomial 按 levels 指定趋势，dunnett 指定对照组。方差不齐可选 welch_anova。',
    z.strictObject({
      value: column,
      group: column,
      method,
      contrast: z.enum(contrastKeys).optional(),
      levels: z
        .array(z.string())
        .min(2)
        .optional()
        .describe('除 Dunnett 外的对比须列出所有有效组名，数字用字符串'),
      coefficients: z
        .array(z.array(z.number()).min(2))
        .min(1)
        .optional()
        .describe('每行一组对比系数，按 levels 顺序，和为 0'),
      scores: z
        .array(z.number())
        .min(2)
        .optional()
        .describe('按 levels 顺序的互异趋势分数，默认 1, 2, …'),
      degree: z.int().positive().optional().describe('最高阶数，默认组数减一'),
      control: z.string().optional().describe('Dunnett 对照组名称，数字用字符串'),
    }),
    (values) => {
      validateContrasts(values)
      return { values, numeric: [values.value], group: values.group }
    },
    async (values, { rows, signal }) =>
      (await import('../../../lib/calculates/runOneWay')).runOneWay(rows, values, signal),
  ),
  analysis(
    Funcs.PEER_ANOVA,
    methods.PEER_ANOVA,
    'value 按测量顺序列出配对列，使用完整行。至少三次测量时报告球形性检验和校正。',
    z.strictObject({ value: z.array(column).min(2), method }),
    (values) => ({ values, numeric: values.value }),
    async (values, { rows, signal }) =>
      (await import('../../../lib/calculates/robustAnova')).repeatedAnalysis(rows, values, signal),
  ),
  analysis(
    Funcs.KOLMOGOROV_SMIRNOV_TEST_FOR_INDEPENDENT_VARS,
    methods.KOLMOGOROV_SMIRNOV_TEST,
    '按组检验，每组至少五个有效值，使用 Lilliefors 校正。',
    z.strictObject(grouped),
    byGroup,
    async (values, { rows }) => (await tests()).ksReport(rows, values),
  ),
  analysis(
    Funcs.KOLMOGOROV_SMIRNOV_TEST_FOR_PAIRED_VARS,
    methods.KOLMOGOROV_SMIRNOV_TEST,
    '逐列检验，每列至少五个有效值，使用 Lilliefors 校正。',
    z.strictObject({ variables: z.array(column).min(1) }),
    byColumn,
    async (values, { rows }) => (await tests()).ksReport(rows, values),
  ),
  analysis(
    Funcs.KURTOSIS_SKEWNESS_TEST_FOR_INDEPENDENT_VARS,
    methods.KURTOSIS_SKEWNESS,
    '按组检验。',
    z.strictObject(grouped),
    byGroup,
    async (values, { rows }) => (await tests()).kurtosisReport(rows, values),
  ),
  analysis(
    Funcs.KURTOSIS_SKEWNESS_TEST_FOR_PAIRED_VARS,
    methods.KURTOSIS_SKEWNESS,
    '逐列检验。',
    z.strictObject({ variables: z.array(column).min(1) }),
    byColumn,
    async (values, { rows }) => (await tests()).kurtosisReport(rows, values),
  ),
  analysis(
    Funcs.LEVENE_TEST_FOR_INDEPENDENT_VARS,
    methods.LEVENE_TEST,
    '比较各组方差。',
    z.strictObject({ ...grouped, center }),
    (input) => {
      const config = byGroup(input)
      return { ...config, values: { ...config.values, center: input.center } }
    },
    async (values, { rows }) => (await tests()).leveneReport(rows, values),
  ),
  analysis(
    Funcs.LEVENE_TEST_FOR_PAIRED_VARS,
    methods.LEVENE_TEST,
    '比较多列方差。',
    z.strictObject({ variables: z.array(column).min(2), center }),
    (input) => {
      const config = byColumn(input)
      return { ...config, values: { ...config.values, center: input.center } }
    },
    async (values, { rows }) => (await tests()).leveneReport(rows, values),
  ),
  analysis(
    Funcs.PEARSON_CORRELATION_TEST,
    methods.PEARSON_CORRELATION_TEST,
    '默认整行删除，pairwise 按每对变量删除缺失值，最多 10000 对。',
    z.strictObject({
      variables: z.array(column).min(2),
      alpha,
      correction: z.enum(['none', 'holm', 'bonferroni', 'BH']).default('none'),
      missing: z.enum(['listwise', 'pairwise']).default('listwise'),
      ...permutationFields,
      alternative: z.enum(alternatives).optional().describe('仅置换检验可选单尾，默认 two.sided'),
    }),
    ({ variables, alternative, ...input }) => {
      const enabled = input.permutation && input.permutation !== 'none'
      if (!enabled && alternative && alternative !== 'two.sided')
        throw new Error(
          tx(
            '仅置换检验支持单尾相关检验。',
            'For a one-sided correlation test, select permutation.',
          ),
        )
      return {
        values: {
          variable: variables,
          ...input,
          ...permutationSettings(input),
          ...(enabled && { alternative: alternative ?? 'two.sided' }),
        },
        numeric: variables,
      }
    },
    async (values, { rows, signal }) => (await reports()).pearsonAnalysis(rows, values, signal),
  ),
  analysis(
    Funcs.ONE_LINEAR_REGRESSION,
    methods.ONE_LINEAR_REGRESSION,
    '用 independent_var 预测 dependent_var。',
    z.strictObject({ independent_var: column, dependent_var: column }),
    ({ independent_var: x, dependent_var: y }) => ({ values: { x, y }, numeric: [x, y] }),
    async (values, { rows }) => (await tests()).oneLinearAnalysis(rows, values),
  ),
  analysis(
    Funcs.MULTI_LINEAR_REGRESSION,
    methods.MULTI_LINEAR_REGRESSION,
    '用 x 预测 y，默认 standard，sequence 按 x 顺序逐个进入。每层多个变量用 block_regression。',
    z.strictObject({ x: z.array(column).min(1), y: column, method: z.enum(regressionKeys) }),
    (values) => ({ values, numeric: [...values.x, values.y] }),
    async (values, { rows }) =>
      (await import('../../../lib/calculates/multiLinearReport')).multiLinearAnalysis(rows, values),
  ),
  analysis(
    Funcs.CORR_RELIABILITY,
    methods.CORR_RELIABILITY,
    '前后测或两份复本，可分组。',
    z.strictObject({ variables: z.array(column).length(2), group: column.optional() }),
    ({ variables, group }) => ({
      values: { variables: [variables[0], variables[1]] as [string, string], group },
      numeric: variables,
      group,
    }),
    async (values, { rows }) => (await reliability()).corrReliabilityReport(rows, values),
  ),
  analysis(
    Funcs.HALF_RELIABILITY,
    methods.HALF_RELIABILITY,
    '两半题数相等且不重复，可分组。',
    z.strictObject({
      variablesA: z.array(column).min(1),
      variablesB: z.array(column).min(1),
      group: column.optional(),
    }),
    (values) => ({
      values,
      numeric: [...values.variablesA, ...values.variablesB],
      group: values.group,
    }),
    async (values, { rows }) => (await reliability()).halfReliabilityReport(rows, values),
  ),
  analysis(
    Funcs.HOMO_RELIABILITY,
    methods.HOMO_RELIABILITY,
    '默认只计算 Alpha。用户要求 Omega 时才开启。manualNFactors 须小于题目数，单维量表可指定 1。',
    z.strictObject({
      variables: z.array(column).min(2),
      group: column.optional(),
      calculateOmega: z.boolean().optional(),
      manualNFactors: z.number().int().positive().optional(),
    }),
    (input) => ({
      values: { calculateOmega: false, ...input },
      numeric: input.variables,
      group: input.group,
    }),
    async (values, { rows, signal }) =>
      (await reliability()).homoReliabilityReport(rows, values, signal),
  ),
  analysis(
    Funcs.SIMPLE_MEDIATOR_TEST,
    methods.SIMPLE_MEDIATOR_TEST,
    'x 为自变量、m 为中介、y 为因变量，Bootstrap 次数 B 通常为 5000。',
    z.strictObject({
      x: column,
      m: column,
      y: column,
      B: z.number().int().min(100).max(100000),
      seed: seedSchema,
    }),
    (values) => ({ values, numeric: [values.x, values.m, values.y] }),
    async (values, { rows, signal }) => (await tests()).mediationAnalysis(rows, values, signal),
  ),
]
