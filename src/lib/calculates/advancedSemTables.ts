import type { SemFit } from 'psychpen/sem'

import { tx } from '../locale'
import type { AdvancedSemResult } from './advancedSemTask'
import { coefficient, interval, probability, sampleSize, stat, table } from './analysisResult'
import { fitColumns } from './latentReport'

export type Extension = NonNullable<AdvancedSemResult['extension']>
export type Analysis<K extends Extension['kind']> = Extract<Extension, { kind: K }>

export type Estimate = Pick<
  SemFit['parameters'][number],
  'estimate' | 'se' | 'z' | 'p' | 'lower' | 'upper'
>

export function cells(v: Estimate) {
  return [
    coefficient(v.estimate),
    coefficient(v.se),
    stat(v.z),
    probability(v.p),
    interval(v.lower, v.upper),
  ]
}

export function estimateHeaders() {
  return [tx('估计值', 'Estimate'), 'SE', 'z', 'p', '95% CI']
}

export function fitMetrics(estimator: SemFit['estimator']) {
  const metrics = fitColumns(estimator === 'WLSMV')
  return {
    headers: metrics.headers,
    values: (f: SemFit['fit']) =>
      metrics.values([
        f.chi,
        f.df,
        f.p,
        f.cfi,
        f.tli,
        f.rmsea,
        f.rmseaLower,
        f.rmseaUpper,
        f.srmr,
        f.aic,
        f.bic,
      ]),
  }
}

export function sampleNote(estimator: SemFit['estimator'], n: number, total: number) {
  return tx(
    '采用 {0} 估计，整行删除缺失记录。{1}',
    '{0} with listwise deletion. {1}',
    estimator,
    sampleSize(n, total).trim(),
  )
}

export function fitTable(
  { estimator, fit, n }: Pick<SemFit, 'estimator' | 'fit' | 'n'>,
  total: number,
) {
  const metrics = fitMetrics(estimator)
  return [
    tx('### 模型拟合', '### Model fit'),
    table(metrics.headers, [metrics.values(fit)]),
    sampleNote(estimator, n, total),
    estimator === 'ML'
      ? ''
      : tx('报告校正 χ² 和缩放拟合指标。', 'The report shows adjusted χ² and scaled fit indices.'),
  ]
}

export { correction } from './latentReport'
