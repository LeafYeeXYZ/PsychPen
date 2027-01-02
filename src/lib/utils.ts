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

export function proportionLabel(value: number) {
  return String(value).replace(/^(-?)0\./, '$1.')
}

// A displayed estimate and its unrounded value must stay on the same side of a decision boundary.
export function formatStatistic(
  value: number,
  digits = 2,
  bounded = false,
  thresholds: readonly number[] = [],
) {
  if (Number.isNaN(value)) return '—'
  if (!Number.isFinite(value)) return value > 0 ? '+∞' : '−∞'
  const nearUnit = Math.abs(Math.abs(value) - 1) < 1e-12
  let text = value.toFixed(digits)
  const crosses = (cut: number) => Math.sign(+text - cut) !== Math.sign(value - cut)
  while (crosses(0) || (!nearUnit && (crosses(1) || crosses(-1))) || thresholds.some(crosses)) {
    if (++digits > 8 || Math.abs(value) < 0.00001) {
      text = value.toExponential(3)
      if (thresholds.some(crosses) || crosses(1) || crosses(-1)) text = String(value)
      break
    }
    text = value.toFixed(digits)
  }
  return bounded ? text.replace(/^(-?)0\./, '$1.') : text
}

// A narrow interval or two values being compared can round to the same number.
export function formatPair(a: number, b: number, digits = 3, bounded = false) {
  for (; digits <= 8; digits++) {
    const left = formatStatistic(a, digits, bounded)
    const right = formatStatistic(b, digits, bounded)
    if (a === b || Number(left) !== Number(right)) return [left, right]
  }
  return [a, b].map(bounded ? proportionLabel : String)
}

function significant(text: string, p?: number) {
  if (p == null || !(p >= 0 && p < 0.05)) return text
  return text + '<sup>' + (p < 0.001 ? '***' : p < 0.01 ? '**' : '*') + '</sup>'
}

export function markCoefficient(value: number, p?: number) {
  return significant(formatStatistic(value, 3), p)
}

export function markS(value: number, p?: number) {
  return significant(formatStatistic(value), p)
}

export function markBounded(value: number | undefined, p?: number, digits = 2) {
  return value == null ? '—' : significant(formatStatistic(value, digits, true), p)
}

export function markP(p: number, alpha = 0.05) {
  if (!(p >= 0 && p <= 1)) return '—'
  if (p < 0.001 && alpha >= 0.001) return '< .001'
  if (p === 0) return '< ' + proportionLabel(alpha)
  if (p === 1) return '1'
  return formatStatistic(p, 3, true, [alpha, 0.05, 0.01, 0.001])
}

export function inlineP(p: number, alpha?: number) {
  const text = markP(p, alpha)
  return '<i>p</i> ' + (text.startsWith('<') ? '' : '= ') + text
}

export function markBonferroniP(p: number, sig: number) {
  const text = markP(p, sig)
  return p < sig ? '<strong>' + text + '</strong>' : text
}
