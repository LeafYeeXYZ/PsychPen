import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { expect, it } from 'vite-plus/test'

import { rates } from './benchmarks/expanded/rates.ts'

it('公开基准的数值、双语精度表和性能图与 CSV 一致', () => {
  const output = execFileSync(process.execPath, ['tests/benchmarks/report.mjs', '--check'], {
    encoding: 'utf8',
  })
  expect(output).toContain('21 datasets, 77 cases, 631 values')
  expect(output).toContain('1940 results, all passed in 77/61/62 cases')
  expect(output).toContain(
    '20 differences above 1e-6, 20 closer to the independent reference in PsychPen',
  )
  expect(output).toContain('Within limits: PsychPen 631 100.00% R 455 72.11% adjusted R 469 74.33%')
  expect(output).toContain('Extended CFA 35 models, 260 loadings')
  expect(output).toContain('344 direct, 287 numeric, 339 rows, 0 above limits')
  expect(output).toContain('Refitted 50 results: 14 to 28 within limits, 581 unchanged')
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
    expect(rows).toHaveLength(339)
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

it('77 组分别计分，组内全部通过才计入整组通过率，各组通过率按原值等权平均', () => {
  const groups = readFileSync('docs/package-pass-rates.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
  expect(groups).toHaveLength(77)
  expect(new Set(groups.map((row) => row[0])).size).toBe(77)
  const totals = [1, 2, 3, 4].map((i) => groups.reduce((sum, row) => sum + Number(row[i]), 0))
  expect(totals).toEqual([1940, 1940, 1612, 1648])
  for (const [i, all, average] of [
    [2, 77, 1],
    [3, 61, 0.8593551036954644],
    [4, 62, 0.8742604469208748],
  ]) {
    const fractions = groups.map((row) => Number(row[i]) / Number(row[1]))
    expect(fractions.filter((v) => v === 1)).toHaveLength(all)
    expect(fractions.reduce((a, b) => a + b, 0) / groups.length).toBeCloseTo(average, 14)
  }
  for (const name of ['README.md', 'README.zh-CN.md']) {
    const readme = readFileSync(name, 'utf8').replaceAll(/ +/g, ' ')
    expect(readme).toContain('| 100.00% | 79.22% | 80.52% |')
    expect(readme).toContain('| 100.00% | 85.94% | 87.43% |')
  }
})

const readFields = (name: string) =>
  readFileSync('docs/package-' + name + '.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))

it('两份 README 的默认差值比例覆盖所有精度测试', () => {
  const adjusted = new Map(readFields('precision').map(([m, f, , , , , v]) => [m + '.' + f, v]))
  const values = [
    ...lines.map((line) => {
      const [m, , , f, x, r] = line.split(',')
      return [m, x, r, adjusted.get(m + '.' + f) || r]
    }),
    ...readFields('expanded').map(([m, , x, r, , v]) => [m, x, r, v || r]),
  ]
  const above = values.filter(([, x, r]) => Math.abs(Number(x) - Number(r)) > 0.00005)
  expect(above.map(([m]) => m).toSorted()).toEqual([
    ...Array<string>(8).fill('LMM'),
    'Logistic',
    'Logistic',
    'Ordinal',
    'Ordinal',
  ])
  expect(values.every(([, x, , v]) => Math.abs(Number(x) - Number(v)) < 0.00005)).toBe(true)
  const rate = (100 * (1 - above.length / values.length)).toFixed(2) + '%'
  for (const file of ['README.md', 'README.zh-CN.md'])
    expect(readFileSync(file, 'utf8')).toContain(rate)
})

it('结构方程模型覆盖潜变量路径、串联中介和跨组约束', () => {
  const counts = new Map<string, number>()
  for (const line of lines) {
    const [method] = line.split(',')
    if (method.startsWith('SEM')) counts.set(method, (counts.get(method) ?? 0) + 1)
  }
  expect(Object.fromEntries(counts)).toEqual({
    SEM: 8,
    SEMABC: 22,
    SEMACB: 22,
    SEMSerial: 34,
    SEMGrowth: 34,
    SEMGroups: 51,
  })
  expect(
    lines.some((line) => line.startsWith('SEMSerial,NeuroCog,242,indirect.x0.x1.x2.x3.se,')),
  ).toBe(true)
  expect(
    lines.some((line) => line.startsWith('SEMGroups,NeuroCog,242,difference.path.x0.x2.z,')),
  ).toBe(true)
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
    expect(Number(gap)).toBeLessThanOrEqual(1e-12)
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
