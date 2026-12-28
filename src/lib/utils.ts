import { tx } from './locale'
// 仅用于数据表及表达式预览，避免显示浮点尾差或将很小的非零数显示为 0。
export function displayValue(value: unknown, missing = '') {
  if (typeof value === 'number' && !Number.isInteger(value))
    return String(Number(value.toPrecision(12)))
  if (typeof value === 'number') return String(value)
  return typeof value === 'string' ? value : missing
}

/**
 * 生成随机 ID
 * @returns 随机 ID
 */
export function shortId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
  )
}

// 让进度提示先绘制一帧。切至后台后帧回调可能暂停，限定最长等待时间。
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

/** 公式仅简化舍入误差范围内的尾数，保留大截距与微小斜率的有效精度。 */
export function formatCoefficient(value: number) {
  const simple = Number(value.toPrecision(12))
  const tolerance = Math.min(1e-12, Math.abs(value) * Number.EPSILON * 16)
  return String(Math.abs(simple - value) <= tolerance ? simple : value)
}

/** 表格仍用三位小数，但不能把很小的非零斜率或标准误显示为零。 */
export function markCoefficient(value: number, p?: number, hideZero = true, digits = 3) {
  if (value !== 0 && Math.abs(value) < 0.5 * 10 ** -digits)
    return significant(value.toExponential(digits), p)
  return markS(value, p, hideZero, digits)
}

/**
 * 生成含 *, **, *** 的统计量
 * @param statistic 统计量
 * @param p 显著性水平
 * @param hideZero 是否隐藏统计量前的 0
 * @returns 统计量
 */
export function markS(statistic: unknown, p?: unknown, hideZero = true, digits = 3): string {
  if (typeof statistic !== 'number') {
    return tx('(无)', '—')
  }
  if (Number.isNaN(statistic)) {
    return tx('(无)', '—')
  }
  if (!Number.isFinite(statistic)) return statistic > 0 ? '+∞' : '−∞'
  // 先舍入再省略前导零，避免 .9999 被格式化成 .000。
  let formattedStat = statistic.toFixed(digits)
  if (+formattedStat === 0) formattedStat = (0).toFixed(digits)
  if (hideZero) formattedStat = formattedStat.replace(/^(-?)0\./, '$1.')
  return significant(formattedStat, p)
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
 * 生成含 *, **, *** 的 p 值
 * @param p 显著性水平
 * @param hideZero 是否隐藏 p 值前的 0
 * @returns p 值
 */
export function markP(p: unknown, hideZero = true, digits = 3, stars = true): string {
  if (typeof p !== 'number' || Number.isNaN(p)) return tx('(无)', '—')
  const places = Math.max(3, digits)
  if (p >= 1 || +p.toFixed(places) === 1) return '<i>1</i>'
  const bound = 10 ** -places
  const numeric = (p < bound ? bound : p).toFixed(places)
  return significant(
    (p < bound ? '<' : '') + (hideZero ? numeric.slice(1) : numeric),
    stars ? p : undefined,
  )
}

/**
 * 生成 Bonferroni 事后检验的 p 值
 * @param p 显著性水平
 * @param sig 显著水平临界值
 * @hideZero 是否隐藏 p 值前的 0
 * @returns p 值
 */
export function markBonferroniP(p: unknown, sig: number, hideZero = true): string {
  if (typeof p !== 'number' || !Number.isFinite(p)) return tx('(无)', '—')
  const rounded = p.toFixed(4)
  // 先判断舍入后的整数位，避免将接近 1 的 p 值截成 .0000。
  let formattedP = +rounded >= 1 ? '1' : rounded
  if (p > 0 && p < 0.0001) formattedP = p.toExponential(3)
  if (hideZero) formattedP = formattedP.replace(/^0\./, '.')
  return p < sig ? `<span class="significant">${formattedP}</span>` : formattedP
}
