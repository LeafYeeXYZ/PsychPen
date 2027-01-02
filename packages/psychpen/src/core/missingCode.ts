export const paddedInteger = /^[-+]?0\d+$/

/**
 * Match a value to a discrete missing code. A number can also match numeric text,
 * except that integer strings with leading zeros match only the identical string.
 *
 * 判断取值是否匹配指定的缺失码。数值也可匹配数字文本，但带前导零的整数字符串只匹配完全相同的文本。
 *
 * @param value - Observed value.
 *
 * 观测值。
 * @param code - Missing code to compare.
 *
 * 要比较的缺失码。
 */
export function matchesMissingCode(value: unknown, code: unknown): boolean {
  if (value === code) return true
  if (typeof value === 'string' && typeof code === 'number') return matchesMissingCode(code, value)
  if (typeof value !== 'number' || typeof code !== 'string') return false
  const text = code.trim()
  return text !== '' && Number(text) === value && !paddedInteger.test(text)
}
