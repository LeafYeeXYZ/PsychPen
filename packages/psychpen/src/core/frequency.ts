// 量表常有大量并列整数分。限制计数数组的长度，避免为稀疏取值分配大块内存。
export function integerCounts(values: ArrayLike<number>) {
  if (values.length < 32) return
  const limit = Math.min(values.length, 4096)
  let low = values[0],
    high = values[0]
  for (let i = 0; i < values.length; i++) {
    const v = values[i]
    if (!Number.isSafeInteger(v) || Object.is(v, -0)) return
    low = Math.min(low, v)
    high = Math.max(high, v)
    if (high - low >= limit) return
  }
  const bins = new Float64Array(high - low + 1)
  for (let i = 0; i < values.length; i++) bins[values[i] - low]++
  return { bins, low }
}
