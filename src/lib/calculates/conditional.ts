import type { DataRow } from '../../types'
import { tx, type Translate } from '../locale.ts'
import * as pub from '../publication/table'
import { mean } from '../statistics/base'
import { stat, sampleSize } from './analysisResult'
import { completeRows, encodeGroups, numericColumns } from './groups'
import { probePoints } from './probes'
import type { ModerationOptions } from './regressionReports'
import { reportLabel } from './reportLabel'
import { runConditional } from './runBootstrap'

type ConditionalOptions = ModerationOptions & {
  m: string
  stage: 'first' | 'second'
  B: number
  seed: number
}
export const stageNames = (tr: Translate = tx) => ({
  first: tr('第一阶段 · X → M（模型 7）', 'First stage · X → M (Model 7)'),
  second: tr('第二阶段 · M → Y（模型 14）', 'Second stage · M → Y (Model 14)'),
})

const display = ([b, se, l, h]: number[]) => [pub.estimate(b), pub.estimate(se), pub.bounds(l, h)]

export async function conditionalAnalysis(
  rows: DataRow[],
  options: ConditionalOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const { x, m, y, w, stage, kind, reference, controls = [], points, B, seed } = options
  if (!Number.isInteger(B) || B < 100 || B > 100000)
    throw new Error('Bootstrap 次数须为 100 至 100000 的整数')
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error('随机种子须为 0 至 2147483647 的整数')
  const first = stage === 'first',
    categorical = kind === 'categorical'
  const numeric = [x, m, y, ...controls]
  const valid = completeRows(rows, categorical ? numeric : [...numeric, w], categorical ? [w] : [])
  if (valid.length <= controls.length + (first ? 4 : 5))
    throw new Error('完整样本不足以估计两条回归方程')
  const columns = numericColumns(valid, numeric)
  let values: number[], probes: { name: string; value: number }[], coding: string
  if (categorical) {
    const { labels, codes } = encodeGroups(valid, w, 2)
    const base = reference === undefined ? 0 : labels.indexOf(reference)
    if (base < 0) throw new Error('所选参照组不存在于完整样本')
    values = codes.map((i) => Number(i !== base))
    probes = [base, 1 - base].map((i, j) => ({ name: labels[i], value: j }))
    coding = `W 的编码为 0 = ${reportLabel(labels[base])}，1 = ${reportLabel(labels[1 - base])}。指数为第 1 组减第 0 组的间接效应差。`
  } else {
    const [data] = numericColumns(valid, [w]),
      avg = mean(data)
    values = data.map((v) => v - avg)
    probes = probePoints(data, points).map(({ name, value }) => ({ name, value: value - avg }))
    coding = `W 按均值 ${stat(avg)} 中心化。指数为 W 每增加一个原始单位时，间接效应的变化量。`
  }
  columns.splice(3, 0, values)
  const {
    a,
    b: outcome,
    used,
    effects,
  } = await runConditional(
    {
      columns: columns.map((v) => Float64Array.from(v)),
      first,
      probes: probes.map((p) => p.value),
      B,
      seed,
    },
    signal,
  )
  const other = controls
  const sample =
    '完整记录。X = ' +
    x +
    '，M = ' +
    m +
    '，Y = ' +
    y +
    '，W = ' +
    w +
    '。' +
    (controls.length ? '控制 ' + controls.join('、') + '。' : '')
  const direction = categorical
    ? 'W 的编码为 0 = ' +
      probes[0].name +
      '，1 = ' +
      probes[1].name +
      '。指数为第 1 组减第 0 组的间接效应差。'
    : 'W 按均值中心化。'
  const context = { sample, n: valid.length }
  const model = stageNames()[stage] + '。X 与作为预测变量的 M 按均值中心化。' + direction
  const boot = `按整行有放回抽样，固定原样本的探查点。随机种子 ${seed}，有效抽样 ${used} / ${B} 次${used === B ? '' : '，已排除无法估计的样本'}。报告非标准化效应和百分位法 95% Bootstrap 区间。`
  const tables: pub.ResultTable[] = []
  const equations = [
    ['截距', 'X', ...(first ? ['W', 'X × W'] : []), ...other],
    ['截距', 'X', 'M', ...(first ? [] : ['W', 'M × W']), ...other],
  ]
  const regressions = equations.map((names, i) => {
    const coefs = i ? outcome : a
    const equation = i ? 'Y' : 'M'
    const t: pub.ResultTable = {
      ...context,
      id: 'regression-' + equation,
      title: equation + ' 方程',
      notes: [model, '残差 df = ' + coefs[0][5] + '。'],
      headers: ['预测项', 'B', 'SE', 't', 'p', 'R²'],
      rows: coefs.map(([b, se, tValue, p], j) => [
        names[j],
        pub.estimate(b),
        pub.estimate(se),
        pub.value(tValue),
        pub.probability(p),
        j === 0 ? pub.value(coefs[0][4]) : '',
      ]),
    }
    tables.push(t)
    return [
      `### ${equation} 方程 · R² = ${stat(coefs[0][4])}，残差 df = ${coefs[0][5]}`,
      pub.tableMarkdown(t),
    ].join('\n\n')
  })

  const indirect = effects.slice(2 + probes.length)
  const sign = effects[0][2] > 0 || effects[0][3] < 0
  const inference = `指数 = ${first ? 'X × W 的系数乘以 M → Y 的系数' : 'X → M 的系数乘以 M × W 的系数'}。其区间${sign ? '不含 0，支持间接效应随 W 线性变化' : '包含 0，线性调节效应不显著'}。`
  tables.push(
    {
      ...context,
      id: 'levels',
      title: '条件间接效应',
      confidence: 95,
      notes: [model, boot],
      headers: [
        'W 水平',
        first ? 'X → M' : 'M → Y',
        'Boot SE',
        '95% CI',
        '间接效应',
        'Boot SE',
        '95% CI',
      ],
      rows: probes.map(({ name }, i) => [
        name,
        ...display(effects[2 + i]),
        ...display(indirect[i]),
      ]),
    },
    {
      ...context,
      id: 'index',
      title: '调节中介指数与直接效应',
      confidence: 95,
      notes: [model, boot, inference],
      headers: ['效应', '估计值', 'Boot SE', '95% CI'],
      rows: [
        ['调节中介指数', ...display(effects[0])],
        ['直接效应 X → Y', ...display(effects[1])],
      ],
    },
  )
  const report = [
    '## 有调节的中介 · ' + stageNames()[stage],
    sampleSize(valid.length, rows.length) +
      ['X', 'M', 'Y', 'W'].map((k, i) => k + ' = ' + reportLabel([x, m, y, w][i])).join('，') +
      '。',
    'X 与作为预测变量的 M 按全样本均值中心化。' +
      coding +
      (controls.length ? '两条方程均纳入控制变量。' : ''),
    ...regressions,
    '### 条件间接效应',
    boot,
    pub.tableMarkdown(tables[2]),
    pub.tableMarkdown(tables[3]),
    inference,
  ].join('\n\n')
  return { report, tables }
}
