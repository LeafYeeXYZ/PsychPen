import type { SemFit } from 'psychpen/sem'

import { tx } from '../locale'
import * as pub from '../publication/table'
import type { AdvancedSemResult } from './advancedSemTask'
import { sampleSize } from './analysisResult'
import { fitColumns, justIdentified, type ModelTable } from './latentReport'

export type Extension = NonNullable<AdvancedSemResult['extension']>
export type Analysis<K extends Extension['kind']> = Extract<Extension, { kind: K }>

export type Estimate = Pick<
  SemFit['parameters'][number],
  'estimate' | 'se' | 'z' | 'p' | 'lower' | 'upper'
>

export function cells(v: Estimate) {
  return [
    pub.estimate(v.estimate),
    pub.estimate(v.se),
    pub.value(v.z),
    pub.probability(v.p),
    pub.bounds(v.lower, v.upper),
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
  table: ModelTable,
  { estimator, fit, n }: Pick<SemFit, 'estimator' | 'fit' | 'n'>,
  total: number,
) {
  const metrics = fitMetrics(estimator)
  return [
    tx('### 模型拟合', '### Model fit'),
    table(tx('模型拟合', 'Model fit'), metrics.headers, [metrics.values(fit)]),
    fit.df === 0 ? justIdentified() : '',
    sampleNote(estimator, n, total),
    estimator === 'ML'
      ? ''
      : tx('报告校正 χ² 和缩放拟合指标。', 'The report shows adjusted χ² and scaled fit indices.'),
  ]
}

export { correction } from './latentReport'
