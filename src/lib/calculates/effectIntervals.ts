import { effectSize } from 'psychpen/effects'

import { tx } from '../locale'
import { boundedCI } from '../publication/table'

// Use the model's signed standardized difference. Recomputing it from rounded means loses small differences at large offsets.
export function standardizedCI(d: number, n: number, alpha: number, nB?: number) {
  const estimates =
    nB === undefined
      ? effectSize({ kind: 'one', difference: d, sd: 1, n, alpha })
      : effectSize({ kind: 'independent', difference: d, sdA: 1, sdB: 1, nA: n, nB, alpha })
  return estimates.find((e) => e.measure === 'd')?.ci
}

export function standardizedNotes(kind: 'one' | 'paired' | 'independent' | 'welch', mu: number) {
  const notes = []
  if (kind === 'paired')
    notes.push(tx('dz 以配对差值的标准差为分母。', 'dz uses the SD of paired differences.'))
  if (kind === 'welch')
    notes.push(
      tx(
        'd 以合并标准差为分母，等方差区间不适用于 Welch 检验。',
        'd uses the pooled SD. Its equal-variance interval does not apply to Welch’s test.',
      ),
    )
  if (mu !== 0)
    notes.push(
      tx(
        '标准化前先减去检验值 {0}。',
        'The null value {0} was subtracted before standardization.',
        mu,
      ),
    )
  return notes
}

export function anovaIntervals(f: number, df1: number, df2: number, n: number, alpha = 0.05) {
  const estimates = effectSize({ kind: 'anova', fStatistic: f, df1, df2, n, alpha })
  return {
    eta2: estimates.find((e) => e.measure === 'eta2')?.ci,
    f: estimates.find((e) => e.measure === 'f')?.ci,
  }
}

export function partialEtaInterval(
  test: { f: number; df1: number; df2: number } | undefined,
  n: number,
) {
  if (!test || !Number.isFinite(test.f)) return '—'
  const { f: fStatistic, df1, df2 } = test
  const ci = effectSize({ kind: 'anova', fStatistic, df1, df2, n }).find(
    (e) => e.measure === 'partialEta2',
  )?.ci
  return ci ? boundedCI(...ci) : '—'
}

export const partialEtaNote = () =>
  tx(
    '偏 η² 的区间按固定设计计算，未作多重校正。',
    'Partial η² intervals assume a fixed design and are unadjusted for multiple comparisons.',
  )
