import { tx } from './locale'
// Significant digits suppress floating-point noise in previews without hiding tiny nonzero values.
export function displayValue(value: unknown, missing = '') {
  if (typeof value === 'number' && !Number.isInteger(value))
    return String(Number(value.toPrecision(12)))
  if (typeof value === 'number') return String(value)
  return typeof value === 'string' ? value : missing
}

export function dateSeed() {
  const today = new Date()
  return today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate()
}

export function shortId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
  )
}

// A background tab can suspend the pending frame, so the timeout must also resume the task.
export function yieldToPaint(signal?: AbortSignal) {
  if (signal?.aborted || typeof requestAnimationFrame !== 'function' || document.hidden)
    return Promise.resolve()
  return new Promise<void>((resolve) => {
    const frame = requestAnimationFrame(() => {
      clearTimeout(timer)
      timer = setTimeout(finish, 0)
    })
    let timer = setTimeout(finish, 50)
    signal?.addEventListener('abort', finish, { once: true })
    function finish() {
      signal?.removeEventListener('abort', finish)
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      resolve()
    }
  })
}

/** Shorten a coefficient only within rounding tolerance. 仅在舍入容差内缩短系数的显示位数。 */
export function formatCoefficient(value: number) {
  const simple = Number(value.toPrecision(12))
  const tolerance = Math.min(1e-12, Math.abs(value) * Number.EPSILON * 16)
  return String(Math.abs(simple - value) <= tolerance ? simple : value)
}

/**
 * Use scientific notation when a nonzero coefficient would round to zero.
 * 非零系数若会被舍入为零，则改用科学记数法。
 */
export function markCoefficient(value: number, p?: number) {
  if (value !== 0 && Math.abs(value) < 0.0005) return significant(value.toExponential(3), p)
  return markS(value, p)
}

/**
 * Format a statistic with significance stars based on the unrounded p-value.
 * 格式化统计量，按未舍入的 p 值标注显著性星号。
 */
export function markS(statistic: unknown, p?: unknown): string {
  if (typeof statistic !== 'number' || Number.isNaN(statistic)) return tx('(无)', '—')
  if (!Number.isFinite(statistic)) return statistic > 0 ? '+∞' : '−∞'
  // Round before dropping the leading zero so 0.9999 becomes 1.000.
  const rounded = statistic.toFixed(3)
  return significant(+rounded === 0 ? '.000' : rounded.replace(/^(-?)0\./, '$1.'), p)
}

function significant(formattedStat: string, p: unknown) {
  if (typeof p === 'number' && !Number.isNaN(p)) {
    if (p < 0.001) {
      return `<i>${formattedStat}***</i>`
    }
    if (p < 0.01) {
      return `<i>${formattedStat}**</i>`
    }
    if (p < 0.05) {
      return `<i>${formattedStat}*</i>`
    }
  }
  return `<i>${formattedStat}</i>`
}

/**
 * Report very small p-values as upper bounds.
 * 用上界表示过小的 p 值。
 */
export function markP(p: unknown): string {
  if (typeof p !== 'number' || Number.isNaN(p)) return tx('(无)', '—')
  if (p < 0.001) return significant('<.001', p)
  const rounded = p.toFixed(3)
  return +rounded >= 1 ? '<i>1</i>' : significant(rounded.slice(1), p)
}

/**
 * Highlight p-values strictly below the Bonferroni threshold `sig`.
 * 突出显示严格小于 Bonferroni 校正阈值 `sig` 的 p 值。
 */
export function markBonferroniP(p: unknown, sig: number, hideZero = true): string {
  if (typeof p !== 'number' || !Number.isFinite(p)) return tx('(无)', '—')
  const rounded = p.toFixed(4)
  let formattedP = +rounded >= 1 ? '1' : rounded
  if (p > 0 && p < 0.0001) formattedP = p.toExponential(3)
  if (hideZero) formattedP = formattedP.replace(/^0\./, '.')
  return p < sig ? `<span class="significant">${formattedP}</span>` : formattedP
}
