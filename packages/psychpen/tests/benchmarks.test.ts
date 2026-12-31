import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { factorialAnova, factorialRepeatedMeasuresAnova } from 'psychpen'
import { expect, it } from 'vite-plus/test'

import { rates } from '../benchmarks/expanded/rates.ts'

it('公开基准与独立参考值和通过率一致', () => {
  const output = execFileSync(process.execPath, ['benchmarks/report.mjs', '--check'], {
    encoding: 'utf8',
  })
  expect(output).toContain('22 datasets, 81 cases, 798 values')
  expect(output).toContain('2202 results, all passed in 81/62/63 cases')
  expect(output).toContain(
    '39 differences above 1e-6, 39 closer to the independent reference in PsychPen',
  )
  expect(output).toContain('Within limits: PsychPen 798 100.00% R 528 66.17% adjusted R 545 68.30%')
  expect(output).toContain('Fastest 81 Median speedup vs R 21.9 vs webR 126')
  expect(output).toContain('Extended CFA 35 models, 260 loadings')
  expect(output).toContain('407 direct, 391 numeric, 371 rows, 0 above limits')
  expect(output).toContain('Refitted 145 results: 16 to 33 within limits, 653 unchanged')
})

const lines = readFileSync('benchmarks/results/package-accuracy.csv', 'utf8')
  .trim()
  .split('\n')
  .slice(1)

const sample = (name: string) =>
  readFileSync('benchmarks/datasets/' + name + '.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((row) => row.split(','))

it('用公开数据复算多因素模型，组间误差计一次，组内误差按效应分别计入', async () => {
  const students = sample('HS1939').filter((row) => row[5] !== '')
  const between = await factorialAnova(
    students.map((row) => Number(row[6])),
    {
      sex: students.map((row) => row[1]),
      school: students.map((row) => row[4]),
      grade: students.map((row) => row[5]),
    },
  )
  const words = sample('WordMemory')
  const subjects = [...new Set(words.map((row) => row[1]))]
  const levels = ['Yes', 'No']
  const within = await factorialRepeatedMeasuresAnova({
    within: ['Abstract', 'Frequent'].map((name) => ({ name, levels })),
    samples: levels.flatMap((a) =>
      levels.map((b) =>
        subjects.map((id) =>
          Number(words.find((row) => row[1] === id && row[2] === a && row[3] === b)?.[4]),
        ),
      ),
    ),
  })
  for (const [method, model, n, count] of [
    ['Factorial', between, 300, 45],
    ['FactorialRM', within, 10, 27],
  ] as const) {
    expect(model.n).toBe(n)
    const saved = new Map(
      lines
        .filter((line) => line.startsWith(method + ','))
        .map((line) => {
          const [, , size, key, value] = line.split(',')
          expect(Number(size)).toBe(n)
          return [key, Number(value)]
        }),
    )
    expect(saved.size).toBe(count)
    const check = (key: string, x: number) => {
      const ref = saved.get(key)
      if (ref === undefined) throw new Error(key)
      expect(Math.abs(x - ref)).toBeLessThanOrEqual(1e-12 * Math.max(1, Math.abs(ref)))
    }
    for (const e of model.main) {
      const prefix = e.names.join(':') + '.'
      for (const key of ['ss', 'df1', 'ms', 'f', 'p', 'eta'] as const)
        check(prefix + (key === 'f' ? 'F' : key), e[key])
      for (const key of ['errorSS', 'df2', 'mse'] as const)
        check((method === 'Factorial' ? '' : prefix) + key, e[key])
    }
  }
})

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

it('81 组分别计分，组内全部通过才计入整组通过率，各组通过率按原值等权平均', () => {
  const groups = readFileSync('benchmarks/results/package-pass-rates.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
  expect(groups).toHaveLength(81)
  expect(new Set(groups.map((row) => row[0])).size).toBe(81)
  const totals = [1, 2, 3, 4].map((i) => groups.reduce((sum, row) => sum + Number(row[i]), 0))
  expect(totals).toEqual([2202, 2202, 1721, 1761])
  for (const [i, all, average] of [
    [2, 81, 1],
    [3, 62, 0.8471707812355632],
    [4, 63, 0.8629330489691571],
  ]) {
    const fractions = groups.map((row) => Number(row[i]) / Number(row[1]))
    expect(fractions.filter((v) => v === 1)).toHaveLength(all)
    expect(fractions.reduce((a, b) => a + b, 0) / groups.length).toBeCloseTo(average, 14)
  }
})

const readFields = (name: string) =>
  readFileSync('benchmarks/results/package-' + name + '.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))

const big5 = readFileSync('benchmarks/results/big5-precision.csv', 'utf8')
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

it('默认差值比例覆盖所有精度测试', () => {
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
  expect(values).toHaveLength(2202)
  const remaining = values.filter(([, x, , v]) => Math.abs(Number(x) - Number(v)) > 0.00005)
  expect(remaining.map(([m, , , , f]) => [m, f])).toEqual([['WLSMVBig5', 'chiSquare']])
  const rate = (100 * (1 - above.length / values.length)).toFixed(2) + '%'
  expect(rate).toBe('98.18%')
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
  const rows = readFileSync('benchmarks/results/package-expanded.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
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
