import { describe, expect, it } from 'vite-plus/test'

import { buildProfileReport, profileInput } from '../src/lib/calculates/profileReport'

const rows = Array.from({ length: 180 }, (_, i) => {
  const g = Number(i > 69)
  return {
    secret: '不可传给 Worker',
    x: 1.65 * g + Math.sin(0.77 * i) + Math.cos(0.22 * i) * 0.55,
    y: 1.87 * g + Math.sin(0.55 * i) * 0.81 + Math.cos(0.13 * i) * 0.7,
  }
})
const opt = {
  variables: ['x', 'y'],
  starts: 12,
  seed: 80,
  maxClasses: 2,
  variance: 'equal' as const,
  scale: 'raw' as const,
}
describe('潜在剖面分析', () => {
  it('下载文件只含筛选后行号、类别及概率，按原序跳过缺失，每行后验和为 1', async () => {
    const job = profileInput([{ x: 1 }, ...rows], opt)
    expect(JSON.stringify(job)).not.toContain('secret')
    const { report, attachment, chart } = buildProfileReport(job)
    expect(report).not.toMatch(/NaN|Infinity|undefined|secret/)
    expect(report).toContain('排除 1 条')
    expect(chart.series[0].data[0]).toBeCloseTo(-0.05522, 3)
    const lines = (await attachment.text()).trim().split('\r\n')
    expect(lines.length).toBe(181)
    expect(lines[0]).toBe('筛选后行号,最可能类别,类别 1 后验概率,类别 2 后验概率')
    lines.slice(1).forEach((line, i) => {
      const [row, cls, a, b] = line.split(',').map(Number)
      expect(row).toBe(i + 2)
      expect(cls).toBe(a >= b ? 1 : 2)
      expect(a + b).toBeCloseTo(1, 11)
    })
  })
  it('退化解不会进入类别选择', () => {
    const binary = rows.map((_, i) => ({ x: i % 2, y: i % 2 }))
    const { report } = buildProfileReport(profileInput(binary, opt))
    expect(report).toContain('解退化')
    expect(report).toContain('BIC 最小的是 1 类模型')
    expect(report).not.toContain('类别 2 |')
    expect(() => buildProfileReport(profileInput(binary, { ...opt, selected: 2 }))).toThrow(
      '有效解',
    )
  })
})
