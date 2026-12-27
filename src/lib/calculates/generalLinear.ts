import type { DataRow } from '../../types'
import { ancova } from '../statistics/anova/ancova'
import { manova } from '../statistics/anova/manova'
import { mean } from '../statistics/base'
import { adjust } from './adjust'
import { adjustmentLabels } from './analysisOptions'
import { stat, interval, probability, sampleSize, table } from './analysisResult'
import { calculationBreaks, completeRows, encodeGroups, numericColumns } from './groups'
import { reportLabel } from './reportLabel'

interface AncovaOptions {
  value: string
  group: string
  controls: string[]
  correction: keyof typeof adjustmentLabels
}
export async function ancovaReport(
  rows: DataRow[],
  { value, group, controls, correction }: AncovaOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const pause = calculationBreaks(signal)
  if (!controls.length) throw new Error('至少选择一个协变量')
  const valid = completeRows(rows, [value, ...controls], [group])
  const { labels, codes } = encodeGroups(valid, group, 60)
  const names = labels.map(reportLabel)
  const [outcome, ...covariates] = numericColumns(valid, [value, ...controls])
  const fit = await ancova(codes, labels.length, covariates, outcome, pause)
  const p = fit.slope?.p ?? NaN
  const pairs = adjust(
    fit.pairs.map((v) => v.p),
    correction,
  )
  const simple = adjust(
    fit.simple.map((v) => v.p),
    correction,
  )
  signal.throwIfAborted()
  return [
    '## 协方差分析 ANCOVA',
    sampleSize(valid.length, rows.length) +
      `因变量为 ${reportLabel(value)}，分组为 ${reportLabel(group)}。协变量固定在全样本均值 ${controls.map((v, i) => reportLabel(v) + ' = ' + stat(mean(covariates[i]))).join('、')}。`,
    table(
      ['检验', 'df₁', 'df₂', 'F', 'p', '偏 η²'],
      [fit.main, fit.slope].map((test, i) => [
        i ? '组别 × 协变量（联合）' : '调整后组别效应',
        stat(test?.df1 ?? NaN),
        stat(test?.df2 ?? NaN),
        stat(test?.f ?? NaN),
        probability(test?.p ?? NaN),
        stat(test?.eta ?? NaN),
      ]),
    ),
    !Number.isFinite(p)
      ? '> 无法估计交互模型，斜率齐性尚未验证。'
      : p < 0.05
        ? '> 组间回归斜率可能不同。以下共同斜率模型的平均差异须谨慎解读，优先考察交互模型中有数据支持的条件差异。'
        : '未发现明确的斜率差异，仍需检查各组协变量的取值是否重叠。',
    '### 共同斜率模型',
    table(
      ['组别', 'n', '原始均值', '调整后均值', 'SE', '95% CI'],
      fit.means.map(({ n, raw, value: estimate, se, low, high }, i) => [
        names[i],
        n,
        stat(raw),
        stat(estimate),
        stat(se),
        interval(low, high),
      ]),
    ),
    `A 减 B。置信区间未作多重校正，各表内的 p 分别采用 ${adjustmentLabels[correction]} 校正。`,
    table(
      ['组 A', '组 B', '差值', 'SE', '95% CI', 'p', '校正 p'],
      fit.pairs.map(({ i, j, difference, se, low, high, p: q }, index) => [
        names[i],
        names[j],
        stat(difference),
        stat(se),
        interval(low, high),
        probability(q),
        probability(pairs[index]),
      ]),
    ),
    ...(fit.simple.length
      ? [
          '### 交互模型 · 共同取值范围的两端和中点',
          table(
            ['协变量', '组 A', '组 B', '差值', '95% CI', 'p', '校正 p'],
            fit.simple.map(({ point, i, j, difference, low, high, p: q }, index) => [
              stat(point),
              names[i],
              names[j],
              stat(difference),
              interval(low, high),
              probability(q),
              probability(simple[index]),
            ]),
          ),
        ]
      : controls.length === 1
        ? ['无可用的组间重叠区间或交互模型不可估计，不报告条件比较。']
        : []),
  ].join('\n\n')
}

export async function manovaReport(
  rows: DataRow[],
  { variables, group, controls = [] }: { variables: string[]; group: string; controls?: string[] },
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const pause = calculationBreaks(signal)
  if (variables.length < 2) throw new Error('请至少选择两个因变量')
  const valid = completeRows(rows, [...variables, ...controls], [group])
  const { labels, codes } = encodeGroups(valid, group, 60)
  const cols = numericColumns(valid, [...controls, ...variables])
  const { mult, uni } = await manova(
    codes,
    labels.length,
    cols.slice(0, controls.length),
    cols.slice(controls.length),
    pause,
  )
  const adjusted = adjust(
    uni.map((v) => v.p),
    'holm',
  )
  signal.throwIfAborted()
  return [
    controls.length ? '## 多元协方差分析 MANCOVA' : '## 多元方差分析 MANOVA',
    sampleSize(valid.length, rows.length) +
      `组别 ${reportLabel(group)}（${labels.map(reportLabel).join('、')}）。` +
      (controls.length
        ? '先控制 ' + controls.map(reportLabel).join('、') + '，假设各组回归斜率相同。'
        : ''),
    table(
      ['组别联合检验', '统计量', '近似 F', 'df₁', 'df₂', 'p'],
      mult.map(({ value: v, f, df1: d1, df2: d2, p }, i) => [
        ['Pillai', 'Wilks', 'Hotelling–Lawley', 'Roy'][i],
        stat(v),
        stat(f),
        stat(d1),
        stat(d2),
        probability(p),
      ]),
    ),
    ...(mult.some((test) => !Number.isFinite(test.df2))
      ? ['> 残差自由度不足，无法计算部分统计量的近似 F 检验，相关结果用“—”标记。']
      : []),
    '### 单变量后续检验',
    table(
      ['因变量', 'df₁', 'df₂', 'F', 'p', '偏 η²', 'Holm p'],
      uni.map(({ df1: d1, df2: d2, f, p, eta }, i) => [
        reportLabel(variables[i]),
        d1,
        d2,
        stat(f),
        probability(p),
        stat(eta),
        probability(adjusted[i]),
      ]),
    ),
  ].join('\n\n')
}
