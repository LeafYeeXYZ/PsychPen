import type { DataRow } from '../../types'
import { mean } from '../statistics/base'
import { adjustmentLabels } from './analysisOptions'
import { stat, interval, probability, sampleSize, table } from './analysisResult'
import { completeRows, encodeGroups, numericColumns } from './groups'
import ancova from './r/ancova.R?raw'
import manova from './r/manova.R?raw'
import { runR } from './r/runtime'
import { reportLabel } from './reportLabel'

export interface AncovaOptions {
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
  if (!controls.length) throw new Error('至少选择一个协变量')
  const valid = completeRows(rows, [value, ...controls], [group])
  const { labels, codes } = encodeGroups(valid, group, 60)
  const names = labels.map(reportLabel)
  const cols = numericColumns(valid, [value, ...controls])
  const fit = await runR(
    {
      script: ancova,
      columns: [codes, ...cols],
      params: { correction },
      failure: '无法估计协方差模型，请检查共线性、残差变异和组内样本量',
    },
    signal,
  )
  const tests = fit.matrix('test')
  const p = tests[1][3]
  return [
    '## 协方差分析 ANCOVA',
    sampleSize(valid.length, rows.length) +
      `因变量为 ${reportLabel(value)}，分组为 ${reportLabel(group)}。协变量固定在全样本均值 ${controls.map((v, i) => reportLabel(v) + ' = ' + stat(mean(cols[i + 1]))).join('、')}。`,
    table(
      ['检验', 'df₁', 'df₂', 'F', 'p', '偏 η²'],
      tests.map(([d1, d2, f, q, e], i) => [
        i ? '组别 × 协变量（联合）' : '调整后组别效应',
        stat(d1),
        stat(d2),
        stat(f),
        probability(q),
        stat(e),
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
      fit
        .matrix('means')
        .map(([n, m, e, s, l, h], i) => [names[i], n, stat(m), stat(e), stat(s), interval(l, h)]),
    ),
    `A 减 B。置信区间未作多重校正，各表内的 p 分别采用 ${adjustmentLabels[correction]} 校正。`,
    table(
      ['组 A', '组 B', '差值', 'SE', '95% CI', 'p', '校正 p'],
      fit
        .matrix('pairs')
        .map(([a, b, d, s, l, h, q, r]) => [
          names[a - 1],
          names[b - 1],
          stat(d),
          stat(s),
          interval(l, h),
          probability(q),
          probability(r),
        ]),
    ),
    ...(fit.has('simple')
      ? [
          '### 交互模型 · 共同取值范围的两端和中点',
          table(
            ['协变量', '组 A', '组 B', '差值', '95% CI', 'p', '校正 p'],
            fit
              .matrix('simple')
              .map(([x, a, b, d, l, h, q, r]) => [
                stat(x),
                names[a - 1],
                names[b - 1],
                stat(d),
                interval(l, h),
                probability(q),
                probability(r),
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
  if (variables.length < 2) throw new Error('请至少选择两个因变量')
  const valid = completeRows(rows, [...variables, ...controls], [group])
  const { labels, codes } = encodeGroups(valid, group, 60)
  const fit = await runR(
    {
      script: manova,
      columns: [codes, ...numericColumns(valid, [...variables, ...controls])],
      params: { k: variables.length },
      failure: '多元方差模型无法估计，请检查样本量、因变量相关和残差秩',
    },
    signal,
  )
  return [
    controls.length ? '## 多元协方差分析 MANCOVA' : '## 多元方差分析 MANOVA',
    sampleSize(valid.length, rows.length) +
      `组别 ${reportLabel(group)}（${labels.map(reportLabel).join('、')}）。` +
      (controls.length
        ? '先控制 ' + controls.map(reportLabel).join('、') + '，假设各组回归斜率相同。'
        : ''),
    table(
      ['组别联合检验', '统计量', '近似 F', 'df₁', 'df₂', 'p'],
      fit
        .matrix('mult')
        .map(([v, f, d1, d2, p], i) => [
          ['Pillai', 'Wilks', 'Hotelling–Lawley', 'Roy'][i],
          stat(v),
          stat(f),
          stat(d1),
          stat(d2),
          probability(p),
        ]),
    ),
    '### 单变量后续检验',
    table(
      ['因变量', 'df₁', 'df₂', 'F', 'p', '偏 η²', 'Holm p'],
      fit
        .matrix('uni')
        .map(([d1, d2, f, p, e, q], i) => [
          reportLabel(variables[i]),
          d1,
          d2,
          stat(f),
          probability(p),
          stat(e),
          probability(q),
        ]),
    ),
  ].join('\n\n')
}
