import { correlationPairs } from 'psychpen/correlation'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { proportionLabel } from '../utils'
import { adjust, correlationCorrections, type Correction } from './adjust'
import type { MissingMode } from './analysisOptions'
import { sampleSize } from './analysisResult'
import { buildCorrelationTable, type TableInput } from './correlationTable'
import { checkPairCount, uniqueVariables } from './groups'
import { reportLabel } from './reportLabel'

export type CorrelationOptions = {
  variables: string[]
  missing?: MissingMode
  correction?: Correction
}
export type MatrixOptions = CorrelationOptions &
  import('./runPermutation').PermutationSettings & {
    method: 'pearson' | 'spearman' | 'kendall' | 'partial'
    controls?: string[]
    alpha?: number
  }
type Pair = ReturnType<typeof correlationPairs> extends Iterable<infer P> ? P : never

export function matrixInput(rows: DataRow[], options: MatrixOptions) {
  const { method, variables, controls, alpha } = options
  if (method === 'pearson' && alpha !== undefined && !(alpha > 0 && alpha < 1))
    throw new Error(
      tx('显著性水平须大于 0 且小于 1', 'The significance level must lie strictly between 0 and 1'),
    )
  if (variables.length < 2 || new Set(variables).size !== variables.length)
    throw new Error(tx('请选择至少两个互不重复的变量', 'Select at least two distinct variables.'))
  if (method === 'partial' && !controls?.length)
    throw new Error(tx('请至少选择一个控制变量', 'Select at least one control.'))
  uniqueVariables([...variables, ...(controls ?? [])])
  checkPairCount(variables.length)
  const column = (name: string) =>
    rows.map((row) => {
      const value = row[name]
      return typeof value === 'number' && Number.isFinite(value) ? value : undefined
    })
  return { data: variables.map(column), controls: controls?.map(column), options }
}

type MatrixInput = ReturnType<typeof matrixInput>

function pairs({ data, controls, options }: MatrixInput) {
  const { method, missing, alpha } = options
  return [...correlationPairs(data, { method, controls, missing, alpha })]
}

function adjusted(results: Pair[], correction: Correction = 'none') {
  return adjust(
    results.map(({ test }) => test?.p ?? NaN),
    correction,
    'valid',
  )
}

export function heatmapPairs(
  rows: DataRow[],
  options: CorrelationOptions & { method: 'pearson' | 'spearman' },
) {
  const results = pairs(matrixInput(rows, options))
  const probabilities = adjusted(results, options.correction)
  return results.map(({ i, j, n, test }, k) => ({ i, j, n, r: test?.r, p: probabilities[k] }))
}

function reportMatrix(
  results: Pair[],
  total: number,
  { method, variables, controls = [], correction = 'none', alpha = 0.05, missing }: MatrixOptions,
) {
  const pearson = method === 'pearson'
  const partial = method === 'partial'
  const kendall = method === 'kendall'
  const pairwise = missing === 'pairwise'
  const corrected = correction !== 'none'
  const name = kendall ? 'Kendall τ-b' : 'Spearman'
  const symbol = partial ? tx('偏相关', 'Partial correlation') : kendall ? 'τ-b' : 'ρ'
  const confidence = pearson ? Number(((1 - alpha) * 100).toPrecision(12)) : 95
  const correctionName = correlationCorrections()[correction]
  const n = pairwise ? undefined : results[0].n
  const sample =
    n == null
      ? tx(
          '成对删除缺失值，n 为每对变量的有效样本量。',
          'Pairwise deletion. Each n counts valid cases for that pair.',
        )
      : tx('所有所选变量均有效的记录。', 'Complete cases across all selected variables.')
  const notes: string[] = []
  if (partial) {
    const first = results[0].test
    if (!pairwise && first?.method === 'partial')
      notes.push(tx('df = {0}。', 'df = {0}.', first.df))
    notes.push(
      tx('共同控制 {0}。', 'Controlling for {0}.', controls.map(reportLabel).join(tx('、', ', '))),
      tx(
        '逐对采用 Fisher z 近似计算 95% 区间，要求 df > 1 且 |r| < 1。',
        'Pairwise 95% CIs use Fisher’s z approximation when df > 1 and |r| < 1.',
      ),
    )
  }
  if (results.some(({ test }) => test && 'tied' in test && test.tied))
    notes.push(
      kendall
        ? tx(
            '有并列值的变量对采用并列校正的正态近似。',
            'Pairs with ties use a tie-adjusted normal approximation.',
          )
        : tx('并列值取平均秩。', 'Ties use average ranks.'),
    )
  if (
    method === 'spearman' &&
    results.some(({ test }) => test?.method === 'spearman' && !test.exact)
  )
    notes.push(tx('t 近似的自由度为 n − 2。', 'The t approximation uses n − 2 degrees of freedom.'))
  if (results.some(({ test }) => !test))
    notes.push(
      partial
        ? tx(
            '有效样本不足、控制变量共线或残差无变异的变量对以横线标出。',
            'Dashes mark pairs with too few cases, collinear controls or constant residuals.',
          )
        : tx(
            '有效样本不足或变量为常数的变量对以横线标出。',
            'Dashes mark pairs with too few cases or a constant variable.',
          ),
    )
  if (corrected) {
    notes.push(
      tx(
        '对可检验的变量对采用 {0} 校正。',
        'The {0} adjustment covers all testable pairs.',
        correctionName,
      ),
    )
    if (pearson || partial)
      notes.push(
        tx('置信区间为未校正的逐对区间。', 'Pairwise confidence intervals are unadjusted.'),
      )
  } else if (results.length > 1)
    notes.push(
      pearson || partial
        ? tx(
            '逐对检验和区间未作多重校正。',
            'Pairwise tests and confidence intervals are unadjusted.',
          )
        : tx('p 值未校正。', 'Unadjusted p values.'),
    )

  const matrix: pub.Cell[][] = variables.map(() => variables.map(() => '—'))
  const probabilities = adjusted(results, correction)
  const headers = [
    tx('变量 A', 'Variable A'),
    tx('变量 B', 'Variable B'),
    ...(pearson
      ? [
          'r',
          'r²',
          tx('{0}% Fisher 置信区间', '{0}% Fisher CI', confidence),
          't',
          tx('双侧 p', 'Two-tailed p'),
          'df',
        ]
      : partial
        ? [symbol, '95% CI', 't', tx('双侧 p', 'Two-tailed p')]
        : [symbol, tx('双侧 p', 'Two-tailed p'), tx('检验方法', 'Test')]),
  ]
  const width = headers.length
  if (corrected) headers.push(correctionName + ' p')
  headers.push('n')
  if (partial && pairwise) headers.push('df')
  const rows = results.map(({ i, j, n: count, test }, k) => {
    const r = pub.bounded(test?.r)
    if (test) matrix[i][i] = matrix[j][j] = '1'
    matrix[i][j] = matrix[j][i] = r
    const row: pub.Cell[] = [variables[i], variables[j], r]
    if (!test) {
      while (row.length < width) row.push('—')
    } else if (test.method === 'pearson') {
      row.push(
        pub.bounded(test.r2),
        test.ci
          ? pub.boundedCI(...test.ci)
          : count < 4
            ? tx('需至少四对', 'At least four pairs required')
            : tx('需 |r| < 1', 'Requires |r| < 1'),
        pub.value(test.t),
        pub.probability(test.p, '—', alpha),
        test.df,
      )
    } else if (test.method === 'partial') {
      row.push(
        test.ci ? pub.boundedCI(...test.ci) : '—',
        pub.value(test.t),
        pub.probability(test.p),
      )
    } else {
      row.push(
        pub.probability(test.p),
        test.exact
          ? tx('精确置换', 'Exact permutation')
          : kendall
            ? tx('正态近似', 'Normal approximation')
            : tx('t 近似', 't approximation'),
      )
    }
    if (corrected) row.push(pub.probability(probabilities[k], '—', alpha))
    row.push(count)
    if (partial && pairwise) row.push(test?.method === 'partial' ? test.df : '—')
    return row
  })
  const common = { n, sample, correction: correctionName }
  const coefficients: pub.ResultTable = {
    ...common,
    id: 'matrix',
    title: pearson
      ? tx('Pearson 相关系数矩阵', 'Pearson correlation matrix')
      : partial
        ? tx('Pearson 偏相关矩阵', 'Pearson partial correlation matrix')
        : tx('{0} 等级相关矩阵', '{0} rank correlation matrix', name),
    headers: [pearson ? '' : symbol, ...variables],
    rows: matrix.map((row, i) => [variables[i], ...row]),
  }
  const tests: pub.ResultTable = {
    ...common,
    id: 'pairs',
    title: pearson
      ? tx('Pearson 相关系数检验结果', 'Pearson correlation tests')
      : partial
        ? tx('偏相关检验', 'Partial correlation tests')
        : tx('{0} 等级相关检验', '{0} rank correlation tests', name),
    headers,
    rows,
    notes,
    confidence: pearson || partial ? confidence : undefined,
  }
  const tables = pearson ? [tests, coefficients] : [coefficients, tests]
  const report = [
    pearson
      ? tx('## Pearson 相关检验', '## Pearson correlation')
      : partial
        ? '## ' + coefficients.title
        : tx('## {0} 等级相关', '## {0} rank correlation', name),
    [
      n == null ? sample : sampleSize(n, total).trimEnd(),
      pearson ? tx('α = {0}。', 'α = {0}.', proportionLabel(alpha)) : '',
      ...notes,
    ]
      .filter(Boolean)
      .join(tx('', ' ')),
    pub.tableMarkdown(tables[0]),
    '### ' + tables[1].title,
    pub.tableMarkdown(tables[1]),
  ].join('\n\n')
  return { report, tables }
}

export function buildMatrix(input: MatrixInput | TableInput) {
  if ('stars' in input) return buildCorrelationTable(input)
  return reportMatrix(pairs(input), input.data[0].length, input.options)
}
