import { runWorker } from '../calculates/task'
import { ImportTypes } from './formats'
import type { Sheet } from './index'

export const exampleNames = ['demo', 'mixed', 'profiles', 'questionnaire', 'practice'] as const
export type Example = (typeof exampleNames)[number]
export const examples: Record<Example, { label: string; hint: string }> = {
  practice: { label: '统计练习', hint: '240 行 · 三次测量、量表题目与评分模拟数据' },
  questionnaire: { label: '量表计分与追踪', hint: '12 行 · 6 名被试，含缺失、越界和重复时点' },
  demo: { label: '综合示例', hint: '85 行 · 描述统计、方差分析与回归' },
  mixed: { label: '多层与追踪', hint: '169 行 · 36 名被试的模拟长表' },
  profiles: { label: '潜在剖面', hint: '180 行 · 两个连续指标与活动文本模拟数据' },
}

export async function loadRows(file?: File, signal?: AbortSignal, example: Example = 'demo') {
  signal?.throwIfAborted()
  if (!file) {
    const name = example + '.csv'
    const response = await fetch('/' + name, { signal })
    if (!response.ok) throw new Error('示例数据加载失败')
    file = new File([await response.blob()], name)
  }
  const ext = file.name.split('.').pop()?.toLowerCase()
  const type = Object.values(ImportTypes).find((name) => name === ext)
  if (!type) throw new Error('不支持该文件格式，请选择下方列出的格式')
  const large = file.size > 1024 * 1024
  if (large && typeof Worker !== 'undefined') {
    const sheet = await runWorker<Sheet>(
      () => new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' }),
      { file, type },
      signal ?? new AbortController().signal,
    )
    return { ...sheet, large }
  }
  const [{ parseSheet }, buffer] = await Promise.all([import('./index'), file.arrayBuffer()])
  signal?.throwIfAborted()
  const sheet = await parseSheet(buffer, type)
  signal?.throwIfAborted()
  return { ...sheet, large }
}
