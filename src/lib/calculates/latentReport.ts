import type { Estimator } from 'psychpen/sem'

import { tx } from '../locale'
import * as pub from '../publication/table'

export type ModelTable = ReturnType<typeof pub.createTables>['table']

export function correction(estimator: Estimator) {
  switch (estimator) {
    case 'MLR':
      return tx(
        '差异 χ² 采用 Satorra–Bentler (2001) 校正。',
        ' Δχ² uses the Satorra–Bentler (2001) correction.',
      )
    case 'WLSMV':
      return tx(
        '差异 χ² 采用 Satorra (2000) 均值和方差校正。',
        ' Δχ² uses the Satorra (2000) mean and variance adjustment.',
      )
    case 'ML':
      return ''
  }
}

/**
 * Format fit indices in model order. Omit AIC and BIC for WLSMV.
 * 按模型输出顺序格式化拟合指标，WLSMV 不报告 AIC 和 BIC。
 */
export function fitColumns(ordinal: boolean) {
  const headers = ['χ²', 'df', 'p', 'CFI', 'TLI', 'RMSEA', '90% CI', 'SRMR']
  if (!ordinal) headers.push('AIC', 'BIC')
  function values([chi, df, p, cfi, tli, rmsea, low, high, srmr, aic, bic]: number[]) {
    const cells = [
      pub.value(chi),
      Number.isFinite(df) ? df : '—',
      pub.probability(p),
      pub.value(cfi),
      pub.value(tli),
      pub.value(rmsea),
      pub.bounds(low, high),
      pub.value(srmr),
    ]
    if (!ordinal) cells.push(pub.value(aic), pub.value(bic))
    return cells
  }
  return { headers, values }
}

/**
 * Map one-based group numbers to labels for multigroup models only.
 * 仅在多组模型中将从 1 开始的组号转换为组名。
 */
export function parameterTable(table: ModelTable, groups: string[]) {
  return (title: string, headers: string[], rows: [number, ...pub.Cell[]][]) => {
    const grouped = groups.length > 1
    return table(
      title,
      grouped ? [tx('组别', 'Group'), ...headers] : headers,
      rows.map(([g, ...cells]) => (grouped ? [groups[g - 1], ...cells] : cells)),
    )
  }
}
