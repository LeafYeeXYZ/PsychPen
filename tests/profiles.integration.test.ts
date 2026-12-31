import { describe, expect, it } from 'vite-plus/test'

import { buildProfileReport, profileInput } from '../src/lib/calculates/profileReport'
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
    const { report, attachment, chart } = buildProfileReport(job)
    expect(report).not.toMatch(/NaN|Infinity|undefined|Dx|Schizophrenia/)
    expect(report).toContain('排除 1 条')
    expect(chart.series[0].data[0]).toBeCloseTo(27.74076238, 3)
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
    expect(report).toContain('BIC 最小的是 1 类模型')
    expect(report).not.toContain('类别 2 |')
    expect(() => buildProfileReport(profileInput(binary, { ...settings, selected: 2 }))).toThrow(
      '有效解',
    )
  })
})
