import { describe, expect, it } from 'vite-plus/test'

import { buildProfileReport, profileInput } from '../src/lib/calculates/profileReport'
import { sheetText } from '../src/lib/publication/book'
import { dataset } from './fixtures/datasets'

const { data: rows } = await dataset('NeuroCog')
const opt = {
  variables: ['Speed', 'Attention'],
  starts: 12,
  seed: 80,
  maxClasses: 2,
  variance: 'equal' as const,
  scale: 'raw' as const,
}
describe('潜在剖面分析', () => {
  it('下载文件只含筛选后行号、类别及概率，按原序跳过缺失，每行后验和为 1', async () => {
    const job = profileInput([{ Speed: 1 }, ...rows], opt)
    expect(JSON.stringify(job)).not.toMatch(/Dx|Schizophrenia/)
    const { report, attachment, chart, tables } = buildProfileReport(job)
    expect(report).not.toMatch(/NaN|Infinity|undefined|Dx|Schizophrenia/)
    expect(report).toContain('排除 1 条')
    expect(chart.series[0].data[0]).toBeCloseTo(27.74076238, 3)
    expect(tables.map((t) => t.rows.length)).toEqual([2, 2, 4])
    const candidates = sheetText(tables[0], true).split('\n')
    expect(candidates[0]).toContain('有效起点 收敛数\t有效起点 尝试数')
    expect(Number(candidates[2].split('\t')[9])).toBe(opt.starts)
    const exact = sheetText(tables[2], true).split('\n')[1].split('\t')
    expect(Number(exact[2])).toBe(chart.series[0].data[0])
    expect(sheetText(tables[2])).toContain('27.74')
    expect(JSON.stringify(tables)).not.toMatch(/筛选后行号|Dx|Schizophrenia/)
    const lines = (await attachment.text()).trim().split('\r\n')
    expect(lines.length).toBe(rows.length + 1)
    expect(lines[0]).toBe('筛选后行号,最可能类别,类别 1 后验概率,类别 2 后验概率')
    lines.slice(1).forEach((line, i) => {
      const [row, cls, a, b] = line.split(',').map(Number)
      expect(row).toBe(i + 2)
      expect(cls).toBe(a >= b ? 1 : 2)
      expect(a + b).toBeCloseTo(1, 11)
    })
  })
  it('退化解不会进入类别选择', () => {
    const binary = Array.from({ length: 12 }, (_, i) => ({ x: i % 2, y: i % 2 }))
    const settings = { ...opt, variables: ['x', 'y'] }
    const { report } = buildProfileReport(profileInput(binary, settings))
    expect(report).toContain('解退化')
    expect(report).toContain('无有效起点的模型不报告拟合指标')
    expect(report).toContain('单类模型的相对熵无定义')
    expect(report).toContain('BIC 最小的是 1 类模型')
    expect(report).not.toContain('类别 2 |')
    expect(() => buildProfileReport(profileInput(binary, { ...settings, selected: 2 }))).toThrow(
      '有效解',
    )
  })
})
