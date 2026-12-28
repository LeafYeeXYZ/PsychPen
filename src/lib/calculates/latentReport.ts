import { tx } from '../locale'
import { interval, probability, stat, table } from './analysisResult'

/** 拟合值次序与 measures 一致。WLSMV 不估计基于似然的信息准则。 */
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

/** 模型输出的首列是从 1 开始的组号。仅多组分析需要显示组名。 */
export function parameterTable(groups: string[]) {
  return (headers: string[], rows: [number, ...(number | string)[]][]) => {
    const grouped = groups.length > 1
    return table(
      grouped ? [tx('组别', 'Group'), ...headers] : headers,
      rows.map(([g, ...cells]) => (grouped ? [groups[g - 1], ...cells] : cells)),
    )
  }
}
