import { tx } from '../locale'
import { interval, probability, stat, table } from './analysisResult'

/**
 * Format fit indices in model order. Omit AIC and BIC for WLSMV.
 * 按模型输出顺序格式化拟合指标，WLSMV 不报告 AIC 和 BIC。
 */
export function fitColumns(ordinal: boolean) {
  const headers = ['χ²', 'df', 'p', 'CFI', 'TLI', 'RMSEA', '90% CI', 'SRMR']
  if (!ordinal) headers.push('AIC', 'BIC')
  function values([chi, df, p, cfi, tli, rmsea, low, high, srmr, aic, bic]: number[]) {
    const cells = [
      stat(chi),
      Number.isFinite(df) ? df : '—',
      probability(p),
      stat(cfi),
      stat(tli),
      stat(rmsea),
      interval(low, high),
      stat(srmr),
    ]
    if (!ordinal) cells.push(stat(aic), stat(bic))
    return cells
  }
  return { headers, values }
}

/**
 * Map one-based group numbers to labels for multigroup models only.
 * 仅在多组模型中将从 1 开始的组号转换为组名。
 */
export function parameterTable(groups: string[]) {
  return (headers: string[], rows: [number, ...(number | string)[]][]) => {
    const grouped = groups.length > 1
    return table(
      grouped ? [tx('组别', 'Group'), ...headers] : headers,
      rows.map(([g, ...cells]) => (grouped ? [groups[g - 1], ...cells] : cells)),
    )
  }
}
