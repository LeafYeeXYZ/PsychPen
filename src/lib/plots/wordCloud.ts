import type { DataRow } from '../../types'
import { sleep } from '../utils'
import { wordFilters } from './options'

export async function wordCloudList(
  rows: DataRow[],
  { variable, filter, min, max }: { variable: string; filter?: string[]; min: number; max: number },
  signal: AbortSignal,
  tokenize?: (text: string) => string[],
) {
  signal.throwIfAborted()
  // 助手的 schema 只接受内置过滤器，手动输入仍支持自定义正则。
  const rules =
    filter?.map((f) => wordFilters.find((item) => item.value === f)?.reg ?? new RegExp(f)) ?? []
  const counts = new Map<string, number>()
  let nextPause = performance.now() + 40
  for (const row of rows) {
    // 避免大量文本的同步分词阻塞停止按钮和页面切换。
    if (performance.now() >= nextPause) {
      await sleep(0)
      signal.throwIfAborted()
      nextPause = performance.now() + 40
    }
    if (row[variable] === undefined) continue
    const text = String(row[variable])
    const words = tokenize ? tokenize(text) : [text]
    signal.throwIfAborted()
    for (const word of words) {
      if (!word.trim() || rules.some((reg) => reg.test(word))) continue
      counts.set(word, (counts.get(word) ?? 0) + 1)
    }
  }
  if (!counts.size) throw new Error('没有符合筛选条件的词语')
  const list = [...counts.entries()].toSorted((a, b) => b[1] - a[1])
  // 让 shrinkToFit 直接缩小字号。全是单次词时恒定的权重函数会导致无限重试。
  const largest = list[0][1]
  for (const item of list) {
    item[1] = largest === 1 ? min : min + ((max - min) * (item[1] - 1)) / (largest - 1)
  }
  return list
}
