/**
 * Return the default factor count for total ω with `p` items. Use one for up to four items, two for five and three for six or more.
 *
 * 根据题数 `p` 返回估计总 ω 时的默认因子数。四题及以下取一个，五题取两个，六题及以上取三个。
 */
export function defaultOmega(p: number) {
  return p >= 6 ? 3 : p === 5 ? 2 : 1
}

/**
 * List factor counts that give nonnegative model degrees of freedom for `p` items.
 *
 * 列出题数为 `p` 时模型自由度非负的因子数。
 */
export function possibleFactors(p: number) {
  return Array.from({ length: p }, (_, i) => i + 1).filter((k) => (p - k) ** 2 >= p + k)
}
