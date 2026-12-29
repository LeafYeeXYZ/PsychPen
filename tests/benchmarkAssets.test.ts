import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { expect, it } from 'vite-plus/test'

import { rates } from './benchmarks/expanded/rates.ts'

it('公开基准的数值、双语精度表和性能图与 CSV 一致', () => {
  const output = execFileSync(process.execPath, ['tests/benchmarks/report.mjs', '--check'], {
    encoding: 'utf8',
  })
  expect(output).toContain('21 datasets, 72 cases, 468 values')
  expect(output).toContain('1777 results, all passed in 72/59/60 cases')
  expect(output).toContain(
    '18 differences above 1e-6, 18 closer to the independent reference in PsychPen',
  )
  expect(output).toContain('Within limits: PsychPen 468 100.00% R 369 78.85% adjusted R 383 81.84%')
  expect(output).toContain('Extended CFA 35 models, 260 loadings')
  expect(output).toContain('224 direct, 244 numeric, 298 rows, 0 above limits')
  expect(output).toContain('Refitted 50 results: 14 to 28 within limits, 418 unchanged')
})

it('两种语言都在柱尾显示相对耗时，webR 仅参与计时', () => {
  expect(readFileSync('docs/package-accuracy.csv', 'utf8')).not.toContain('webR')
  for (const dir of ['readme/', 'readme/en/']) {
    const bars = readFileSync(dir + 'performance.svg', 'utf8')
    expect(bars.match(/ms \(1x\)<\/text>/g)).toHaveLength(8)
    expect(bars.match(/ms \([\d.]+x\)<\/text>/g)).toHaveLength(24)
    expect(bars).not.toMatch(/各组独立刻度|Separate scales|原生 R|native R/i)
  }
})

const lines = readFileSync('docs/package-accuracy.csv', 'utf8').trim().split('\n').slice(1)

it('CFA 的 SRMR、AIC、BIC 和有序题载荷均按默认输出计算绝对差', () => {
  const continuous = lines.filter((line) => /^CFA(ml)?,HS1939,301,(SRMR|AIC|BIC),/.test(line))
  expect(continuous).toHaveLength(6)
  const ordinal = lines.filter((line) => /^WLSMV,bfi,2694,N[2-5](SE)?,/.test(line))
  expect(ordinal).toHaveLength(8)
  for (const line of [...continuous, ...ordinal]) {
    const [, , , , x, r, diff] = line.split(',')
    expect(diff).not.toBe('')
    expect(Number(diff)).toBe(Math.abs(Number(x) - Number(r)))
  }
  expect(lines.filter((line) => line.includes(',std.'))).toHaveLength(28)
})

it('逐列取最大绝对差，保留双精度舍入以下的误差和调整设置', () => {
  for (const file of ['docs/benchmarks.md', 'docs/en/benchmarks.md']) {
    const text = readFileSync(file, 'utf8')
    const table = text
      .split('\n\n')
      .find((block) => /^\| (?:Method +\| Statistic|统计方法 +\| 统计量)/.test(block))
    const rows = table?.split('\n').slice(2) ?? []
    expect(rows).toHaveLength(298)
    const cells = rows.map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim()),
    )
    expect(new Set(cells.map(([method, stat]) => method + ' / ' + stat)).size).toBe(cells.length)
    const threshold = cells.find(([, stat]) => stat === '阈值' || stat === 'Threshold')
    expect(threshold?.slice(2)).toEqual([
      '–',
      '2.61 × 10⁻¹⁵',
      '1.13 × 10⁻⁵',
      '1.07 × 10⁻⁷<sup>b</sup>',
    ])
    expect(cells.find(([, stat]) => stat === 'ω')?.[3]).toBe('2.35 × 10⁻¹⁷')
    for (const mark of 'abcdef') {
      expect(cells.some((c) => c[5].endsWith('<sup>' + mark + '</sup>'))).toBe(true)
      expect(text).toContain('- <sup>' + mark + '</sup>')
    }
  }
})

it('72 组分别计分，组内全部通过才计入整组通过率，各组通过率按原值等权平均', () => {
  const groups = readFileSync('docs/package-pass-rates.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
  expect(groups).toHaveLength(72)
  expect(new Set(groups.map((row) => row[0])).size).toBe(72)
  const totals = [1, 2, 3, 4].map((i) => groups.reduce((sum, row) => sum + Number(row[i]), 0))
  expect(totals).toEqual([1777, 1777, 1544, 1580])
  for (const [i, all, average] of [
    [2, 72, 1],
    [3, 59, 0.8963603096805974],
    [4, 60, 0.91230074618555],
  ]) {
    const fractions = groups.map((row) => Number(row[i]) / Number(row[1]))
    expect(fractions.filter((v) => v === 1)).toHaveLength(all)
    expect(fractions.reduce((a, b) => a + b, 0) / groups.length).toBeCloseTo(average, 14)
  }
  for (const name of ['README.md', 'README.zh-CN.md']) {
    const readme = readFileSync(name, 'utf8').replaceAll(/ +/g, ' ')
    expect(readme).toContain('| 100.00% | 81.94% | 83.33% |')
    expect(readme).toContain('| 100.00% | 89.64% | 91.23% |')
  }
})

it('四组 CFA 的 RMSEA 区间直接对照 lavaan 默认输出和独立参考值', () => {
  const rows = readFileSync('docs/package-expanded.csv', 'utf8').trim().split('\n').slice(1)
  expect(rows).toHaveLength(1309)
  const bounds = rows.filter((line) => /^(CFAml|CFA|FIML|WLSMV),(low|high),/.test(line))
  expect(bounds).toHaveLength(8)
  for (const line of bounds) {
    const [, , x, r, source, adjusted, , gap] = line.split(',')
    expect(source).toBe('output')
    expect(adjusted).toBe('')
    expect(Math.abs(Number(x) - Number(r))).toBeLessThan(1e-8)
    expect(Number(gap)).toBeLessThan(1e-8)
  }
})

it('组大小不同也等权，保留未舍入的分数', () => {
  const result = rates(
    [
      { total: 1, passed: [1] },
      { total: 3, passed: [1] },
      { total: 7, passed: [2] },
    ],
    0,
  )
  expect(result.strict).toBe(1)
  expect(result.fraction).toBe(1 / 3)
  expect(result.mean).toBeCloseTo(34 / 63, 15)
})
