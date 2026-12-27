import type { DataRow } from '../../types'
import { corr, mean, std, sum, vari } from '../statistics/base'
import { interval, probability, sampleSize, stat, table } from './analysisResult'
import { pairedCategories } from './associations'
import { numericColumns, uniqueVariables } from './groups'
import { runR } from './r/runtime'
import { reportLabel } from './reportLabel'

export type ItemOptions = { variables: string[]; reverse?: string[]; lower: number; upper: number }
export function itemReport(
  rows: DataRow[],
  { variables, reverse = [], lower, upper }: ItemOptions,
) {
  uniqueVariables(variables)
  if (variables.length < 2) throw new Error('每个分量表至少选两题')
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || !(upper > lower))
    throw new Error('请指定有效的计分上下限')
  if (reverse.some((v) => !variables.includes(v))) throw new Error('反向题必须在所选题目中')
  const items = numericColumns(rows, variables).map((col, i) => {
    if (col.some((v) => v < lower || v > upper))
      throw new Error('存在超出计分范围的值，请核对缺失编码及上下限')
    return reverse.includes(variables[i]) ? col.map((v) => lower + (upper - v)) : col
  })
  const n = items[0].length,
    k = items.length
  if (n < 3) throw new Error('至少需要三条完整记录')
  const total = items[0].map((_, i) => sum(items.map((col) => col[i])))
  const vt = vari(total)
  if (!(vt > 0)) throw new Error('总分没有变异，请检查计分方向')
  const vs = items.map((v) => vari(v)),
    sv = sum(vs)
  const alpha = (k / (k - 1)) * (1 - sv / vt)
  const order = total.map((_, i) => i).toSorted((a, b) => total[a] - total[b])
  const m = Math.max(1, Math.round(n * 0.27))
  // 在高低组边界按同分人数分配权重，避免输入顺序改变区分度。
  function tailWeights(sorted: number[]) {
    const cutoff = total[sorted[m - 1]]
    const tied = sorted.filter((i) => total[i] === cutoff).length
    const weight = (m - sorted.findIndex((i) => total[i] === cutoff)) / tied
    return sorted
      .map((index, j) => ({ index, w: total[index] === cutoff ? weight : j < m ? 1 : 0 }))
      .filter((v) => v.w > 0)
  }
  const low = tailWeights(order),
    high = tailWeights(order.toReversed())
  const details = items.map((col, i) => {
    const rest = total.map((v, j) => v - col[j])
    const vr = vari(rest)
    const deleted = k > 2 && vr > 0 ? ((k - 1) / (k - 2)) * (1 - (sv - vs[i]) / vr) : NaN
    const top = sum(high.map(({ index, w }) => col[index] * w)) / m
    const bottom = sum(low.map(({ index, w }) => col[index] * w)) / m
    return [
      reportLabel(variables[i]),
      reverse.includes(variables[i]) ? '反向' : '正向',
      stat(mean(col)),
      stat(std(col)),
      stat((mean(col) - lower) / (upper - lower)),
      stat((top - bottom) / (upper - lower)),
      stat(vs[i] > 0 && vr > 0 ? corr(col, rest) : NaN),
      stat(deleted),
    ]
  })
  const frequencies = items.flatMap((col, i) => {
    const counts = new Map<number, number>()
    col.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1))
    if (counts.size > 50) return []
    return Array.from(counts)
      .toSorted(([a], [b]) => a - b)
      .map(([v, c]) => [reportLabel(variables[i]), v, c, stat(c / n)])
  })
  return [
    '## 量表项目分析',
    sampleSize(n, rows.length) + `每题范围 ${lower} 至 ${upper}，指定题目已在本次计算内反向计分。`,
    table(
      ['题数', '总分均值', '总分 SD', '题均分', 'Cronbach’s α'],
      [[k, stat(mean(total)), stat(std(total)), stat(mean(total) / k), stat(alpha)]],
    ),
    '难度 P 为平均得分在量程中的相对位置，0/1 题对应通过率。区分度 D 为总分最高和最低约 27% 的题均差除以量程，分界同分者按比例加权。CITC 为本题与其余题目合计的相关。请结合题意决定是否删题。',
    table(['题目', '方向', '均值', 'SD', 'P', 'D', 'CITC', '删除后 α'], details),
    '### 计分后得分分布（每题至多 50 个不同值）',
    frequencies.length
      ? table(['题目', '得分', '人数', '比例'], frequencies)
      : '不同得分过多，已省略分布。',
  ].join('\n\n')
}

export function kappaReport(
  rows: DataRow[],
  { variables, weight }: { variables: string[]; weight: 'none' | 'linear' | 'quadratic' },
) {
  const { counts, n, numeric, summary } = pairedCategories(rows, variables, 60)
  if (weight !== 'none' && !numeric) throw new Error('加权 Kappa 需要两列按等级顺序编码的数值')
  const k = counts.length
  const a = counts.map((row) => sum(row) / n),
    b = counts.map((_, j) => sum(counts.map((r) => r[j])) / n)
  const dis = counts.map((row, i) =>
    row.map((_, j) =>
      weight === 'none'
        ? Number(i !== j)
        : (Math.abs(i - j) / (k - 1)) ** (weight === 'linear' ? 1 : 2),
    ),
  )
  const obs = sum(counts.map((row, i) => sum(row.map((x, j) => (x / n) * dis[i][j]))))
  const expectedA = dis.map((row) => sum(row.map((d, j) => d * b[j])))
  const expectedB = dis.map((_, j) => sum(dis.map((row, i) => row[j] * a[i])))
  const exp = sum(expectedA.map((d, i) => d * a[i]))
  if (!(exp > 0)) throw new Error('两列没有可比较的类别变化')
  const value = 1 - obs / exp
  // 多项分布的 delta 法，两个边际均由同一张表估计。
  const influence = counts.flatMap((row, i) =>
    row.map((x, j) => ({
      p: x / n,
      d: -dis[i][j] / exp + (obs * (expectedA[i] + expectedB[j])) / exp ** 2,
    })),
  )
  const avg = sum(influence.map(({ p, d }) => p * d))
  const se = Math.sqrt(sum(influence.map(({ p, d }) => p * (d - avg) ** 2)) / n)
  const name = { none: '未加权', linear: '线性加权', quadratic: '二次加权' }[weight]
  return [
    '## Cohen’s Kappa',
    sampleSize(n, rows.length) +
      name +
      '。' +
      (weight === 'none' ? '' : '按观察到的数值等级升序计算等级距离。'),
    summary,
    table(
      ['观察一致度', '随机期望一致度', 'κ', 'SE', '近似 95% CI'],
      [
        [
          stat(1 - obs),
          stat(1 - exp),
          stat(value),
          stat(se),
          se > 0 ? interval(Math.max(-1, value - 1.96 * se), Math.min(1, value + 1.96 * se)) : '—',
        ],
      ],
    ),
    '区间使用大样本 delta 法，稀疏表请谨慎解释。',
  ].join('\n\n')
}

export async function iccReport(
  rows: DataRow[],
  { variables }: { variables: string[] },
  signal: AbortSignal,
) {
  uniqueVariables(variables)
  if (variables.length < 2) throw new Error('至少选择两列评分')
  const columns = numericColumns(rows, variables)
  const n = columns[0].length
  if (n < 3 || columns.every((c) => c.every((v) => v === c[0])))
    throw new Error('至少三名对象且评分须有变异')
  const result = await runR(
    {
      columns,
      params: {},
      dependency: 'psych',
      script:
        'res <- psych::ICC(dat, lmer=FALSE, check.keys=FALSE)$results; output <- list(test=as.matrix(res[,2:8]))',
      failure: 'ICC 估计失败，请检查评分是否存在变异',
    },
    signal,
  )
  const labels = ['单向随机 · 绝对一致', '双向随机 · 绝对一致', '双向混合 · 一致性']
  const results = result.matrix('test')
  if (!results.some((row) => Number.isFinite(row[0])))
    throw new Error('无法估计 ICC，请检查评分和残差变异')
  return [
    '## 组内相关系数 ICC',
    sampleSize(n, rows.length) +
      `评分列为 ${variables.map(reportLabel).join('、')}。webR · psych，使用完整配对的方差分析。`,
    table(
      ['类型', '设计', '计分', 'ICC', '95% CI', 'F', 'df₁', 'df₂', 'p'],
      results.map(([v, f, d1, d2, p, l, h], i) => [
        `ICC(${1 + (i % 3)},${i < 3 ? '1' : 'k'})`,
        labels[i % 3],
        i < 3 ? '单人' : '平均',
        stat(v),
        interval(l, h),
        stat(f),
        d1,
        d2,
        probability(p),
      ]),
    ),
    '每名对象由不同的随机评分者评定时可选单向。所有对象由同一批评分者评定时选双向，需推广到其他评分者并关注分值相等时看 ICC(2)，仅关注固定评分者的相对一致时看 ICC(3)。依据实际使用单人或平均分选行。',
  ].join('\n\n')
}
