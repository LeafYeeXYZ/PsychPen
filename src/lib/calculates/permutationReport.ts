import {
  correlationPermutationTest,
  independentPermutationTest,
  pairedPermutationTest,
  type PermutationOptions,
  type PermutationResult,
} from 'psychpen/tests'

import { tx } from '../locale'
import * as pub from '../publication/table'
import { proportionLabel } from '../utils'
import { adjust, correlationCorrections, type Correction } from './adjust'
import type { MissingMode } from './analysisOptions'
import { reportLabel } from './reportLabel'

export type PermutationInput = {
  labels: string[]
  options: PermutationOptions
  alpha: number
} & (
  | {
      kind: 'independent'
      x: number[]
      y: number[]
      expect: number
      dataVar: string
      groupVar: string
    }
  | { kind: 'paired'; x: number[]; y: number[]; expect: number }
  | {
      kind: 'correlation'
      data: (number | undefined)[][]
      missing?: MissingMode
      correction?: Correction
    }
)

interface Comparison {
  a: string
  b: string
  n: number
  result?: PermutationResult
}

function comparisons(input: PermutationInput, progress?: (message: string) => void) {
  const { labels, options } = input
  if (input.kind !== 'correlation') {
    const { x, y, expect } = input
    const test = input.kind === 'paired' ? pairedPermutationTest : independentPermutationTest
    return [
      { a: labels[0], b: labels[1], n: x.length, result: test(x, y, { ...options, mu: expect }) },
    ]
  }
  const { data, missing } = input
  const pairwise = missing === 'pairwise'
  const complete = pairwise
    ? undefined
    : data[0].map((_, k) => data.every((c) => c[k] !== undefined))
  const pairs: Comparison[] = []
  const total = (labels.length * (labels.length - 1)) / 2
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) {
      if (total > 1)
        progress?.(
          tx('正在检验第 {0}/{1} 对变量', 'Testing pair {0} of {1}', pairs.length + 1, total),
        )
      const x: number[] = [],
        y: number[] = []
      for (let k = 0; k < data[i].length; k++) {
        const a = data[i][k],
          b = data[j][k]
        if (a === undefined || b === undefined || complete?.[k] === false) continue
        x.push(a)
        y.push(b)
      }
      // Only non-estimable pairs may be skipped. An infeasible exact test must still fail.
      const skip =
        pairwise && (x.length < 3 || x.every((v) => v === x[0]) || y.every((v) => v === y[0]))
      pairs.push({
        a: labels[i],
        b: labels[j],
        n: x.length,
        result: skip ? undefined : correlationPermutationTest(x, y, options),
      })
    }
  }
  return pairs
}

export function buildPermutation(input: PermutationInput, progress?: (message: string) => void) {
  const { kind, alpha, options } = input
  if (!(alpha > 0 && alpha < 1))
    throw new Error(
      tx('显著性水平须大于 0 且小于 1', 'The significance level must lie strictly between 0 and 1'),
    )
  const independent = kind === 'independent'
  const correlation = kind === 'correlation'
  const title = correlation
    ? tx('Pearson 相关置换检验', 'Pearson correlation permutation test')
    : independent
      ? tx('独立样本置换检验', 'Independent-samples permutation test')
      : tx('配对样本置换检验', 'Paired-samples permutation test')
  const sample = independent
    ? tx(
        '按“{0}”分组，用完整记录比较“{1}”。',
        'Compare “{1}” across groups in “{0}” using complete cases.',
        reportLabel(input.groupVar),
        reportLabel(input.dataVar),
      )
    : correlation
      ? input.missing === 'pairwise'
        ? tx('成对删除缺失值。', 'Pairwise deletion.')
        : tx('整行删除缺失值。', 'Listwise deletion.')
      : tx('仅纳入完整配对。', 'Complete pairs only.')
  const pairs: Comparison[] = comparisons(input, progress)
  const correction = correlation ? (input.correction ?? 'none') : 'none'
  const corrected = correction !== 'none'
  const name = correlationCorrections()[correction]
  const adjusted = adjust(
    pairs.map(({ result }) => result?.p ?? NaN),
    correction,
    'valid',
  )
  const direction = options.alternative ?? 'two.sided'
  const statistic = correlation ? 'Pearson r' : tx('均值差 (A − B)', 'Mean difference (A − B)')
  const level = proportionLabel(alpha)
  const hypothesis = correlation
    ? tx(
        '以两变量独立为原假设，采用{0}，α = {1}。',
        'The {0} assumes independence under the null. α = {1}.',
        {
          'two.sided': tx('双尾检验', 'two-tailed test'),
          less: tx('左尾检验', 'left-tailed test'),
          greater: tx('右尾检验', 'right-tailed test'),
        }[direction],
        level,
      )
    : tx(
        '备择假设为 {0} {1} {2}，α = {3}。',
        'The alternative is {0} {1} {2}. α = {3}.',
        statistic,
        { 'two.sided': '≠', less: '＜', greater: '＞' }[direction],
        input.expect,
        level,
      )
  const random = pairs.find(({ result }) => result?.method === 'random')?.result
  const notes: string[] = []
  if (random)
    notes.push(
      tx(
        '随机种子为 {0}，随机置换的 <i>p</i> 值另计原排列。',
        'Random seed = {0}. Random permutation <i>p</i> values include the original arrangement in addition to the draws.',
        random.seed,
      ),
    )
  if (pairs.some(({ result }) => !result))
    notes.push(
      tx(
        '横线表示有效记录不足或变量为常数。',
        'Dashes indicate too few cases or a constant variable.',
      ),
    )
  if (corrected)
    notes.push(
      tx('对可检验的变量对采用 {0} 校正。', 'The {0} adjustment covers all testable pairs.', name),
    )
  else if (pairs.length > 1) notes.push(tx('p 值未校正。', 'Unadjusted p values.'))
  const table: pub.ResultTable = {
    id: 'permutation',
    title,
    sample,
    repeat: 2,
    headers: [
      ...(independent
        ? [tx('组 A', 'Group A'), tx('组 B', 'Group B')]
        : [tx('变量 A', 'Variable A'), tx('变量 B', 'Variable B')]),
      ...(independent ? ['n A', 'n B'] : ['n']),
      statistic,
      tx('置换 p', 'Permutation p'),
      ...(corrected ? [name + ' p'] : []),
      tx('方法', 'Method'),
      tx('置换次数', 'Permutations'),
    ],
    rows: pairs.map(({ a, b, n, result }, i) => [
      a,
      b,
      n,
      ...(independent ? [input.y.length] : []),
      correlation && result ? pub.bounded(result.statistic) : pub.value(result?.statistic),
      pub.probability(result?.p ?? NaN, undefined, alpha),
      ...(corrected ? [pub.probability(adjusted[i], undefined, alpha)] : []),
      !result ? '—' : result.method === 'exact' ? tx('精确', 'Exact') : tx('随机', 'Random'),
      result?.permutations ?? '—',
    ]),
    notes,
  }
  const report = [
    '## ' + title,
    sample + tx('', ' ') + hypothesis,
    pub.tableMarkdown(table),
    ...notes,
  ].join('\n\n')
  return { report, tables: [table] }
}
