import type { WebR } from 'webr'
import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import { metricKeys, postHocKeys, regressionKeys } from '../../../lib/calculates/analysisOptions'
import { checkColumns } from '../../../lib/checkers'
import { alternatives } from '../../../lib/statistics/ttest/inference'
import type { DataRow, Variable } from '../../../types'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

interface Context {
  rows: DataRow[]
  cols: Variable[]
  signal: AbortSignal
  getR: () => Promise<WebR>
}

type Method = (typeof methods)[keyof typeof methods]

/** 保留已有工具参数名，在这里一次性映射到页面表单，计算和回填使用同一份值。 */
function analysis<N extends Funcs, S extends z.ZodObject, V extends object>(
  name: N,
  method: Method,
  help: string,
  schema: S,
  prepare: (input: z.output<S>) => { values: V; numeric: string[]; group?: string },
  calculate: (values: V, context: Context) => Promise<string>,
) {
  return {
    ...defineTool(name, method, method + '。' + help, schema),
    method,
    async execute(raw: unknown, context: Context) {
      const { values, numeric, group } = prepare(schema.parse(raw))
      checkColumns(context.cols, numeric, group ? [group] : [])
      if (new Set(numeric).size !== numeric.length || (group && numeric.includes(group)))
        throw new Error('请选择互不重复的数据变量和分组变量')
      context.signal.throwIfAborted()
      const report = await calculate(values, context)
      context.signal.throwIfAborted()
      return { method, values, report }
    },
  }
}

const column = z.string().min(1)
const alpha = z.number().gt(0).lt(1).describe('显著性水平，通常为 0.05')
const tFields = {
  expect: z.number().describe('检验值，通常为 0'),
  alternative: z.enum(alternatives).describe('默认 two.sided，单尾需先确认方向'),
  alpha,
}
const grouped = { dataVar: column, groupVar: column }
const groupTest = z.strictObject({ ...grouped, ...tFields })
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
  analysis(
    Funcs.DESCRIPTION,
    methods.DESCRIPTION,
    '筛选后各数值列的描述统计。按 group 分组时，variables 只填一个数值列。',
    z.strictObject({
      variables: z.array(column).min(1),
      group: column.optional(),
      statistic: z.array(z.enum(metricKeys)).min(1).optional(),
    }),
    ({ variables, group, statistic }) => {
      if (group && variables.length !== 1) throw new Error('分组描述统计每次请选择一个数据变量')
      const metrics = statistic ?? ['count', 'mean', 'std', 'median', 'min', 'max']
      return {
        values: group
          ? { type: 'independent' as const, variable: variables[0], group, statistic: metrics }
          : { type: 'peer' as const, variables, statistic: metrics },
        numeric: variables,
        group,
      }
    },
    async (values, { rows }) => (await reports()).descriptionReport(rows, values),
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
    z.strictObject({ variable1: column, variable2: column, ...tFields }),
    (values) => ({ values, numeric: [values.variable1, values.variable2] }),
    async (values, { rows }) => (await tTests()).tTestReport(rows, { ...values, kind: 'paired' }),
  ),
  ...([Funcs.TWO_SAMPLE_T_TEST, Funcs.WELCH_T_TEST] as const).map((name) => {
    const welch = name === Funcs.WELCH_T_TEST
    return analysis(
      name,
      welch ? methods.WELCH_T_TEST : methods.TWO_SAMPLE_T_TEST,
      'groupVar 须有两个有效水平，差值顺序与分组描述统计一致。',
      groupTest,
      (values) => ({ values, numeric: [values.dataVar], group: values.groupVar }),
      async (values, { rows }) =>
        (await tTests()).tTestReport(rows, { ...values, kind: welch ? 'welch' : 'independent' }),
    )
  }),
  analysis(
    Funcs.ONE_WAY_ANOVA,
    methods.ONE_WAY_ANOVA,
    '按 group 比较数值列 value。Tukey 要求各组等样本量。',
    z.strictObject({ value: column, group: column, method }),
    (values) => ({ values, numeric: [values.value], group: values.group }),
    async (values, { rows }) => (await reports()).oneWayAnovaReport(rows, values),
  ),
  analysis(
    Funcs.PEER_ANOVA,
    methods.PEER_ANOVA,
    'value 为按测量顺序排列的配对列。',
    z.strictObject({ value: z.array(column).min(2), method }),
    (values) => ({ values, numeric: values.value }),
    async (values, { rows }) => (await reports()).peerAnovaReport(rows, values),
  ),
  analysis(
    Funcs.KOLMOGOROV_SMIRNOV_TEST_FOR_INDEPENDENT_VARS,
    methods.KOLMOGOROV_SMIRNOV_TEST,
    '按组检验，每组至少五个有效值。',
    z.strictObject(grouped),
    byGroup,
    async (values, { rows }) => (await tests()).ksReport(rows, values),
  ),
  analysis(
    Funcs.KOLMOGOROV_SMIRNOV_TEST_FOR_PAIRED_VARS,
    methods.KOLMOGOROV_SMIRNOV_TEST,
    '逐列检验，每列至少五个有效值。',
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
    '按完整记录计算两两相关与相关矩阵。',
    z.strictObject({ variables: z.array(column).min(2), alpha }),
    (input) => ({
      values: { variable: input.variables, alpha: input.alpha },
      numeric: input.variables,
    }),
    async (values, { rows }) => (await reports()).pearsonReport(rows, values),
  ),
  analysis(
    Funcs.ONE_LINEAR_REGRESSION,
    methods.ONE_LINEAR_REGRESSION,
    '用 independent_var 预测 dependent_var。',
    z.strictObject({ independent_var: column, dependent_var: column }),
    ({ independent_var: x, dependent_var: y }) => ({ values: { x, y }, numeric: [x, y] }),
    async (values, { rows }) => (await tests()).oneLinearReport(rows, values),
  ),
  analysis(
    Funcs.MULTI_LINEAR_REGRESSION,
    methods.MULTI_LINEAR_REGRESSION,
    '用 x 预测 y，默认 standard，分层用 sequence，按 x 顺序进入。',
    z.strictObject({ x: z.array(column).min(1), y: column, method: z.enum(regressionKeys) }),
    (values) => ({ values, numeric: [...values.x, values.y] }),
    async (values, { rows }) => (await reports()).multiLinearReport(rows, values),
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
    '默认只计算 Alpha。用户要求 Omega 时才开启，首次需联网加载 webR 依赖。manualNFactors 为指定的因子数。',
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
    async (values, { rows, signal, getR }) =>
      (await reliability()).homoReliabilityReport(rows, values, signal, getR),
  ),
  analysis(
    Funcs.SIMPLE_MEDIATOR_TEST,
    methods.SIMPLE_MEDIATOR_TEST,
    'x 为自变量、m 为中介、y 为因变量，Bootstrap 次数 B 通常为 5000。',
    z.strictObject({ x: column, m: column, y: column, B: z.number().int().min(100).max(100000) }),
    (values) => ({ values, numeric: [values.x, values.m, values.y] }),
    async (values, { rows, signal }) => (await tests()).mediationReport(rows, values, signal),
  ),
]
