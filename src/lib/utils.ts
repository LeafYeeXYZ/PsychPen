import type { DataRow } from '../types.ts'

const MAX_VALUE = Number.MAX_SAFE_INTEGER / 10000
const MIN_VALUE = Number.MIN_SAFE_INTEGER / 10000
/**
 * 把数据转换为 DataRow
 * @param data 数据
 * @returns DataRow
 */
export function transformData(data: Record<string, unknown>): DataRow {
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => {
      if (value == null || (typeof value === 'string' && !value.trim())) {
        return [key, undefined]
      }
      if (typeof value === 'string' && /^[-+]?0\d+$/.test(value.trim())) return [key, value]
      if (typeof value === 'object')
        return [
          key,
          value instanceof Date
            ? value.toISOString()
            : JSON.stringify(value, (_k, v: unknown) => (typeof v === 'bigint' ? String(v) : v)),
        ]
      const num = Number(value)
      if (Number.isNaN(num) || num > MAX_VALUE || num < MIN_VALUE) {
        return [
          key,
          typeof value === 'bigint' || typeof value === 'string'
            ? String(value)
            : typeof value === 'number'
              ? String(value)
              : undefined,
        ]
      }
      return [key, num]
    }),
  )
}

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
  return crypto.randomUUID()
}

/**
 * 在指定时间后兑现
 * @param ms 时间 (毫秒)
 * @returns Promise
 */
export function sleep(ms = 100): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * 把二维数组转换为 R 的矩阵
 * @param arr 二维数组
 * @param transpose 是否转置 (默认不转置)
 * @returns R 的矩阵
 */
export function jsArrayToRMatrix(arr: number[][], transpose = false): string {
  const matrix = `matrix(c(${arr.flat().join(', ')}), nrow = ${arr.length}, byrow = TRUE)`
  return transpose ? `t(${matrix})` : matrix
}

/** 公式仅简化舍入误差范围内的尾数，保留大截距与微小斜率的有效精度。 */
export function formatCoefficient(value: number) {
  const simple = Number(value.toPrecision(12))
  const tolerance = Math.min(1e-12, Math.abs(value) * Number.EPSILON * 16)
  return String(Math.abs(simple - value) <= tolerance ? simple : value)
}

/** 表格仍用三位小数，但不能把很小的非零斜率或标准误显示为零。 */
export function markCoefficient(value: number, p?: number, hideZero = true) {
  if (value !== 0 && Math.abs(value) < 0.0005) return significant(value.toExponential(3), p)
  return markS(value, p, hideZero)
}

/**
 * 生成含 *, **, *** 的统计量
 * @param statistic 统计量
 * @param p 显著性水平
 * @param hideZero 是否隐藏统计量前的 0
 * @returns 统计量
 */
export function markS(statistic: unknown, p?: unknown, hideZero = true): string {
  if (typeof statistic !== 'number') {
    return '(无)'
  }
  if (Number.isNaN(statistic)) {
    return '(无)'
  }
  if (!Number.isFinite(statistic)) return statistic > 0 ? '+∞' : '−∞'
  // 先舍入再省略前导零，避免 .9999 被格式化成 .000。
  let formattedStat = statistic.toFixed(3)
  if (formattedStat === '-0.000') formattedStat = '0.000'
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
export function markP(p: unknown, hideZero = true): string {
  if (typeof p !== 'number') {
    return '(无)'
  }
  if (Number.isNaN(p)) {
    return '(无)'
  }
  // 处理极端情况
  if (p <= 0) {
    return hideZero ? '<i><.001***</i>' : '<i><0.001***</i>'
  }
  if (p >= 1) {
    return '<i>1</i>'
  }
  // 处理非常小的p值
  if (p < 0.001) {
    return hideZero ? '<i><.001***</i>' : '<i><0.001***</i>'
  }
  // 格式化p值
  let formattedP = p.toFixed(3)
  if (+formattedP === 1) {
    return '<i>1</i>'
  }
  if (hideZero) {
    formattedP = formattedP.slice(1)
  }
  // 添加显著性标记
  if (p < 0.01) {
    return `<i>${formattedP}**</i>`
  }
  if (p < 0.05) {
    return `<i>${formattedP}*</i>`
  }
  return `<i>${formattedP}</i>`
}

/**
 * 生成 Bonferroni 事后检验的 p 值
 * @param p 显著性水平
 * @param sig 显著水平临界值
 * @hideZero 是否隐藏 p 值前的 0
 * @returns p 值
 */
export function markBonferroniP(p: unknown, sig: number, hideZero = true): string {
  if (typeof p !== 'number' || !Number.isFinite(p)) return '(无)'
  const rounded = p.toFixed(4)
  // 先判断舍入后的整数位，避免将接近 1 的 p 值截成 .0000。
  let formattedP = +rounded >= 1 ? '1' : rounded
  if (p > 0 && p < 0.0001) formattedP = p.toExponential(3)
  if (hideZero) formattedP = formattedP.replace(/^0\./, '.')
  return p < sig ? `<span class="significant">${formattedP}</span>` : formattedP
}
