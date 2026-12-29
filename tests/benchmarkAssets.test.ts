import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { expect, it } from 'vite-plus/test'

import { rates } from './benchmarks/expanded/rates.ts'

it('公开基准的数值、双语精度表和性能图与 CSV 一致', () => {
  const output = execFileSync(process.execPath, ['tests/benchmarks/report.mjs', '--check'], {
    encoding: 'utf8',
  })
  expect(output).toContain('22 datasets, 79 cases, 726 values')
  expect(output).toContain('2130 results, all passed in 79/61/62 cases')
  expect(output).toContain(
    '39 differences above 1e-6, 39 closer to the independent reference in PsychPen',
  )
  expect(output).toContain('Within limits: PsychPen 726 100.00% R 457 62.95% adjusted R 474 65.29%')
  expect(output).toContain('Fastest 79 Median speedup vs R 21.9 vs webR 126')
  expect(output).toContain('Extended CFA 35 models, 260 loadings')
  expect(output).toContain('345 direct, 381 numeric, 353 rows, 0 above limits')
  expect(output).toContain('Refitted 145 results: 16 to 33 within limits, 581 unchanged')
})

it('两种语言都在柱尾显示相对耗时，webR 仅参与计时', () => {
  expect(readFileSync('docs/package-accuracy.csv', 'utf8')).not.toContain('webR')
  for (const dir of ['readme/', 'readme/en/']) {
    const bars = readFileSync(dir + 'performance.svg', 'utf8')
    expect(bars.match(/ms \(1x\)<\/text>/g)).toHaveLength(8)
    expect(bars.match(/ms \([\d.]+x\)<\/text>/g)).toHaveLength(24)
    expect(bars.match(/<title>R · /g)).toHaveLength(8)
    expect(bars.match(/<title>webR · /g)).toHaveLength(6)
    expect(bars).not.toMatch(/WLSMV\) · bfi|(?:潜在剖面分析|Latent profiles) · NeuroCog/)
    const big = bars.split(' · BIG5</title>').slice(1)
    expect(big).toHaveLength(2)
    for (const row of big) {
      expect(row).toMatch(/<title>PsychPen · [\d.]+ms \(1x\)<\/title>/)
      expect(row).toContain('<title>R · ')
      expect(row).toContain('<title>PsychPen (GPU) · ')
      expect(row).not.toContain('<title>webR · ')
    }
    expect(bars).toContain('>PsychPen (GPU)</text>')
    expect(bars.match(/<title>PsychPen \(GPU\) · /g)).toHaveLength(2)
    expect(bars.match(/<rect [^>]*fill="#dc2626"/g)).toHaveLength(3)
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
  for (const file of ['docs/benchmarks.md', 'docs/zh-CN/benchmarks.md']) {
    const text = readFileSync(file, 'utf8')
    const table = text
      .split('\n\n')
      .find((block) => /^\| (?:Method +\| Statistic|统计方法 +\| 统计量)/.test(block))
    const rows = table?.split('\n').slice(2) ?? []
    expect(rows).toHaveLength(353)
    expect(rows.find((line) => line.includes('BIG5') && /\| p +\|/.test(line))).toContain(
      '3.01 × 10⁻¹⁵⁴¹⁷',
    )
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
    for (const mark of 'abcdefgh') {
      expect(cells.some((c) => c[5].endsWith('<sup>' + mark + '</sup>'))).toBe(true)
      expect(text).toContain('- <sup>' + mark + '</sup>')
    }
  }
})

it('79 组分别计分，组内全部通过才计入整组通过率，各组通过率按原值等权平均', () => {
  const groups = readFileSync('docs/package-pass-rates.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
  expect(groups).toHaveLength(79)
  expect(new Set(groups.map((row) => row[0])).size).toBe(79)
  const totals = [1, 2, 3, 4].map((i) => groups.reduce((sum, row) => sum + Number(row[i]), 0))
  expect(totals).toEqual([2130, 2130, 1650, 1690])
  for (const [i, all, average] of [
    [2, 79, 1],
    [3, 61, 0.8435829810418082],
    [4, 62, 0.8597442935281514],
  ]) {
    const fractions = groups.map((row) => Number(row[i]) / Number(row[1]))
    expect(fractions.filter((v) => v === 1)).toHaveLength(all)
    expect(fractions.reduce((a, b) => a + b, 0) / groups.length).toBeCloseTo(average, 14)
  }
  for (const name of ['README.md', 'README.zh-CN.md']) {
    const readme = readFileSync(name, 'utf8').replaceAll(/ +/g, ' ')
    expect(readme).toContain('| 100.00% | 77.22% | 78.48% |')
    expect(readme).toContain('| 100.00% | 84.36% | 85.97% |')
  }
})

const readFields = (name: string) =>
  readFileSync('docs/package-' + name + '.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))

const big5 = readFileSync('docs/big5-precision.csv', 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((line) => line.split(','))

it('BIG5 两组各有一套独立参考值，CPU 和 GPU 分别核验，极小尾概率保留非零参考值', () => {
  expect(big5).toHaveLength(190)
  expect(new Set(big5.map(([m, f]) => m + '.' + f)).size).toBe(190)
  for (const [id, total, primary] of [
    ['WLSMVBig5', 159, 91],
    ['LPABig5', 31, 4],
  ] as const) {
    const rows = big5.filter(([m]) => m === id)
    expect(rows).toHaveLength(total)
    expect(rows.filter(([, , section]) => section === 'primary')).toHaveLength(primary)
    for (const [, field, , cpu, gpu, , , , , ref, drift, gap, gpuGap] of rows) {
      expect(Number(drift)).toBeLessThanOrEqual(1e-30)
      const discrete = ['df', 'count1', 'count2', 'one.parameters', 'parameters', 'bestK'].includes(
        field,
      )
      const limit = discrete ? 0 : 1e-12 * Math.max(1, Math.abs(Number(ref)))
      expect(Math.max(Number(gap), Number(gpuGap))).toBeLessThanOrEqual(limit)
      if (discrete) expect([Number(cpu), Number(gpu)]).toEqual([Number(ref), Number(ref)])
    }
  }
  const tails = big5.filter(([, f]) => /(^|\.)p$/.test(f))
  expect(tails).toHaveLength(28)
  for (const [, , , cpu, gpu, , , , , ref] of tails) {
    expect(Number(ref.split('e')[0])).toBeGreaterThan(0)
    expect([Number(cpu), Number(gpu), Number(ref)]).toEqual([0, 0, 0])
  }
})

it('两份 README 的默认差值比例覆盖所有精度测试', () => {
  const adjusted = new Map(readFields('precision').map(([m, f, , , , , v]) => [m + '.' + f, v]))
  const values = [
    ...big5.map(([m, f, , x, , r, v]) => [m, x, r, v, f]),
    ...lines.map((line) => {
      const [m, , , f, x, r] = line.split(',')
      return [m, x, r, adjusted.get(m + '.' + f) || r]
    }),
    ...readFields('expanded').map(([m, , x, r, , v]) => [m, x, r, v || r]),
  ]
  const above = values.filter(([, x, r]) => Math.abs(Number(x) - Number(r)) > 0.00005)
  expect(above.map(([m]) => m).toSorted()).toEqual([
    ...Array<string>(8).fill('LMM'),
    'LPABig5',
    'Logistic',
    'Logistic',
    'Ordinal',
    'Ordinal',
    ...Array<string>(27).fill('WLSMVBig5'),
  ])
  expect(values).toHaveLength(2130)
  const remaining = values.filter(([, x, , v]) => Math.abs(Number(x) - Number(v)) > 0.00005)
  expect(remaining.map(([m, , , , f]) => [m, f])).toEqual([['WLSMVBig5', 'chiSquare']])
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
