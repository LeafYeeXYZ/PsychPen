import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { factorialAnova, factorialRepeatedMeasuresAnova } from 'psychpen'
import { expect, it } from 'vite-plus/test'

import { rates } from '../benchmarks/expanded/rates.ts'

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

const accuracy = readFields('accuracy')
const lines = accuracy.map((row) => row.join(','))
const groups = readFields('pass-rates')
const output = execFileSync(process.execPath, ['benchmarks/report.mjs', '--check'], {
  encoding: 'utf8',
})
const total = groups.reduce((sum, row) => sum + Number(row[1]), 0)

it('逐项复算公开数据的 CPU 结果并与独立参考值比较', { timeout: 90000 }, () => {
  const replay = execFileSync(
    process.execPath,
    ['--conditions=psychpen-source', 'benchmarks/offline.mjs'],
    {
      encoding: 'utf8',
      timeout: 85000,
    },
  )
  expect(replay).toContain(groups.length + ' public CPU cases, ' + total + ' results within limits')
})

it('单独计时只替换所选用例的 PsychPen 耗时，无需 R 或 webR', () => {
  const folder = mkdtempSync(join(tmpdir(), 'psychpen-timing-'))
  try {
    execFileSync(
      process.execPath,
      ['--conditions=psychpen-source', 'benchmarks/run.mjs', folder, '--only', 'CFA'],
      { env: { ...process.env, PATH: '', NODE_PATH: '' } },
    )
    const file = 'package-benchmarks.csv'
    expect(readdirSync(folder)).toEqual([file])
    const before = readFileSync(join('benchmarks/results', file), 'utf8').split('\n')
    const after = readFileSync(join(folder, file), 'utf8').split('\n')
    const changed = after.filter((line, i) => line !== before[i])
    expect(after).toHaveLength(before.length)
    expect(changed).toHaveLength(1)
    expect(changed[0]).toMatch(/^CFA,HS1939,301,psychpen,/)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

it('公开基准与独立参考值和通过率一致', () => {
  const bigPrimary = big5.filter((row) => row[2] === 'primary')
  const primary = lines.length + bigPrimary.length
  const data = new Set(accuracy.map((row) => row[1]))
  data.add('BIG5')
  expect(output).toContain(
    data.size + ' datasets, ' + groups.length + ' cases, ' + primary + ' values',
  )
  expect(output).toContain('Fastest ' + groups.length + ' Median speedup')
  expect(output).toContain('Within limits: PsychPen ' + primary + ' 100.00%')
  expect(output).toContain('Extended CFA 35 models, 260 loadings')
  expect(output).toContain(', 0 above limits')
  const differences =
    accuracy.filter((row) => Number(row[6]) > 1e-6).length +
    bigPrimary.filter((row) => Math.abs(Number(row[3]) - Number(row[5])) > 1e-6).length
  expect(output).toContain(
    differences +
      ' differences above 1e-6, ' +
      differences +
      ' closer to the independent reference in PsychPen',
  )
  const adjusted =
    readFields('precision').filter((row) => row[6]).length +
    bigPrimary.filter((row) => row[6]).length
  expect(output).toContain('Refitted ' + adjusted + ' results:')
  expect(output).toContain(', ' + (primary - adjusted) + ' unchanged')
  const strict = [2, 3, 4].map((i) => groups.filter((row) => row[1] === row[i]).length)
  expect(output).toContain(total + ' results, all passed in ' + strict.join('/') + ' cases')
  expect(strict[0]).toBe(groups.length)
})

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

it('保留历史基准覆盖，新增统计量不影响既有用例', () => {
  // Keep the reviewed field counts from 7a0ab7e as floors so deleting a case and its CSVs still fails.
  const baseline = `
  Describe:13 Box:6 QQ:6 KMeans:6 Frequency:11 Independence:16 Fisher:1
  McNemar:3 OneSample:10 Student:15 Paired:14 Welch:15 ANOVA:28 WelchANOVA:16
  Tukey:12 GamesHowell:18 Adjustment:6 Repeated:64 TwoWay:119 Jury:119 Factorial:45
  FactorialRM:27 MixedANOVA:119 ANCOVA:91 MANOVA:35 Grades:30 MannWhitney:4 Wilcoxon:5
  Kruskal:6 Friedman:7 Shapiro:2 Lilliefors:5 Moments:6 Levene:20 Pearson:7
  Spearman:2 Partial:6 CompareR:9 Logistic:26 Ordinal:35 Multinomial:33 ROC:14
  SimpleOLS:18 Quadratic:3 OLS:35 Stepwise:29 Blocks:39 Mediation:5 Parallel:45
  Moderation:62 Conditional:67 HLM:28 LMM:31 ICC:26 Scoring:26 Kappa:7
  Weighted:13 Items:36 Reverse:42 Retest:1 Split:1 Alpha:1 Dichotomous:1
  Omega:1 EFA:44 CFA:56 CFAml:56 FIML:34 WLSMV:32 SEM:39
  SEMABC:22 SEMACB:22 SEMSerial:34 SEMGrowth:34 SEMGroups:51 LPA:28 Power:2
  SpearmanLarge:2 PearsonLarge:7 WLSMVBig5:159 LPABig5:31
  `
  const counts = new Map(groups.map(([id, n]) => [id, Number(n)]))
  expect(counts.size).toBe(groups.length)
  for (const pair of baseline.trim().split(/\s+/)) {
    const [id, n] = pair.split(':')
    expect(counts.get(id), id).toBeGreaterThanOrEqual(Number(n))
  }
  expect(total).toBe(lines.length + readFields('expanded').length + big5.length)
})

it('BIG5 两组各有一套独立参考值，CPU 和 GPU 分别核验，极小尾概率保留非零参考值', () => {
  expect(big5).toHaveLength(190)
  expect(new Set(big5.map(([m, f]) => m + '.' + f)).size).toBe(190)
  for (const [id, count, primary] of [
    ['WLSMVBig5', 159, 91],
    ['LPABig5', 31, 4],
  ] as const) {
    const rows = big5.filter(([m]) => m === id)
    expect(rows).toHaveLength(count)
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
  expect(values).toHaveLength(total)
  const remaining = values.filter(([, x, , v]) => Math.abs(Number(x) - Number(v)) > 0.00005)
  expect(remaining.map(([m, , , , f]) => [m, f])).toEqual([['WLSMVBig5', 'chiSquare']])
  const rate = (100 * (1 - above.length / values.length)).toFixed(2) + '%'
  expect(output).toContain('of ' + total.toLocaleString('en-US') + ' ' + rate)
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
