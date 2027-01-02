import { describe, expect, it } from 'vite-plus/test'

import { logisticReport } from '../src/lib/calculates/logistic'
import { sheetText } from '../src/lib/publication/book'
import { tableMarkdown } from '../src/lib/publication/table'

const signal = new AbortController().signal
const options = { kind: 'binary' as const, y: 'y', factor: 'g' }
const rows = Array.from({ length: 80 }, (_, i) => ({
  g: i < 40 ? 'A' : 'B',
  y: Number(i % 40 < (i < 40 ? 10 : 30)),
  x: i % 7,
}))

describe('二元 Logistic', () => {
  it('分类、拟合与系数表均可复制，保留未舍入的系数、区间和原始标签', async () => {
    const data = rows.map(({ g, y }) => ({ y, 'g|1': g === 'A' ? 'A' : 'B|2' }))
    const { report, tables } = await logisticReport(data, { ...options, factor: 'g|1' }, signal)
    expect(tables).toHaveLength(3)
    for (const t of tables) expect(report).toContain(tableMarkdown(t))
    const b = sheetText(tables[1], true).split('\n')[2].split('\t')
    expect(tables[1].rows[0].slice(-2)).toEqual(['—', '—'])
    expect(b).toHaveLength(9)
    expect(b[1]).toBe('g|1 = B|2')
    expect(Number(b[2])).toBeCloseTo(Math.log(9), 12)
    expect(Number(b[7])).toBeCloseTo(Math.exp(Math.log(9) - 1.95996398454 * Math.sqrt(4 / 15)), 10)
    expect(Number(b[8])).toBeCloseTo(Math.exp(Math.log(9) + 1.95996398454 * Math.sqrt(4 / 15)), 10)
  })
  it('重新选择事件和参照组，报告排除缺失行、编码、区间和记录来源', async () => {
    const data = [...rows, { g: 'C', y: undefined }, { g: undefined, y: 0 }]
    const { report: first } = await logisticReport(data, options, signal)
    expect(first).toContain('纳入 80 条完整记录，因缺失排除 2 条')
    expect(first).toContain('事件为 1，对照为 0')
    expect(first).toContain('g = B')
    expect(first).toContain('预测概率为 .25')
    expect(first).not.toContain('数值预测变量')
    const { report: second } = await logisticReport(data, { ...options, reference: 'B' }, signal)
    expect(second).toContain('预测概率为 .75')
    expect(second).toContain('g = A')
    const { report: reversed } = await logisticReport(
      data,
      { ...options, reference: 'B', event: '0' },
      signal,
    )
    expect(reversed).toContain('事件为 0，对照为 1')
    expect(reversed).toContain('预测概率为 .25')
    expect(reversed).toContain('95% CI')
    await expect(logisticReport(data, { ...options, reference: 'C' }, signal)).rejects.toThrow(
      '参照水平',
    )
    await expect(logisticReport(data, { ...options, event: '2' }, signal)).rejects.toThrow(
      '指定事件',
    )
  })
  it('运行前及运行中取消报告，重试不复用旧状态', async () => {
    const controller = new AbortController()
    const job = logisticReport(rows, options, controller.signal)
    controller.abort()
    await expect(job).rejects.toBe(controller.signal.reason)
    await expect(logisticReport(rows, options, controller.signal)).rejects.toBe(
      controller.signal.reason,
    )
    expect((await logisticReport(rows, options, signal)).report).toContain('样本内分类')
  })
})
const levels = [-1, 2, 10]
const survey = Array.from({ length: 180 }, (_, i) => ({
  category: levels[(i + (i % 5) + Number(i % 7 === 1)) % 3],
  score: Math.sin(i * 0.31) + i / 150,
  group: i % 2 ? '乙' : '甲',
  id: i % 3,
}))

describe('有序与多项 Logistic', () => {
  it('有序报告按数值升序列出阈值和参照组', async () => {
    const { report: out, tables } = await logisticReport(
      survey,
      { kind: 'ordinal', y: 'category', x: ['score'], factor: 'group', reference: '乙' },
      signal,
    )
    expect(out).toContain('从低到高为 -1、2、10')
    expect(tables).toHaveLength(2)
    expect(tables[1].rows.at(-1)?.slice(-2)).toEqual(['—', '—'])
    expect(out).toContain('阈值 -1 / 2')
    expect(out).toContain('阈值 2 / 10')
    expect(out).toContain('参照水平为 乙')
    expect(out).not.toContain('样本内分类')
  })
  it('多项报告列出参照类别和相对风险比', async () => {
    const { report: out, tables } = await logisticReport(
      survey,
      { kind: 'multinomial', y: 'category', x: ['score'] },
      signal,
    )
    expect(out).toContain('以 -1 为参照类别')
    expect(tables).toHaveLength(2)
    expect(tables[1].rows.map((r) => r[0])).toEqual(['2', '2', '10', '10'])
    expect(out).toContain('相对风险比')
  })
  for (const ordered of [true, false]) {
    const kind = ordered ? 'ordinal' : 'multinomial'
    it(kind + ' 拒绝不合适的水平数', async () => {
      await expect(
        logisticReport(survey, { kind, y: 'group', x: ['score'] }, signal),
      ).rejects.toThrow('三个水平')
      await expect(logisticReport(survey, { kind, y: 'score', x: ['id'] }, signal)).rejects.toThrow(
        '最多支持',
      )
    })
    it(kind + ' 可取消报告生成', async () => {
      const controller = new AbortController()
      const job = logisticReport(survey, { kind, y: 'category', x: ['score'] }, controller.signal)
      controller.abort()
      await expect(job).rejects.toBe(controller.signal.reason)
    })
  }
  it('有序结果拒绝文字等级，多项允许类别名称和缺失行剔除', async () => {
    const text = survey.map((r) => ({ ...r, label: ['A', 'B', 'C'][r.id] }))
    const opts = { y: 'label', x: ['score'] }
    await expect(logisticReport(text, { kind: 'ordinal', ...opts }, signal)).rejects.toThrow('数值')
    const { report: result } = await logisticReport(
      [...text, { label: 'D' }],
      { kind: 'multinomial', ...opts },
      signal,
    )
    expect(result).toContain('因缺失排除 1 条')
    expect(result).toContain('以 A 为参照类别')
  })
})
