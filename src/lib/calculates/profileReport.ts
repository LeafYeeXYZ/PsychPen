import type { DataRow } from '../../types'
import { estimateProfiles, type ProfileInput } from '../statistics/profiles'
import { coefficient, sampleSize, stat, table, type ReportChart } from './analysisResult'
import { uniqueVariables } from './groups'
import { reportLabel } from './reportLabel'

export interface ProfileOptions {
  variables: string[]
  maxClasses: number
  selected?: number
  starts: number
  seed: number
  variance: 'equal' | 'varying'
  scale: 'z' | 'raw'
}
export interface ProfileJob extends ProfileInput {
  variables: string[]
  rows: number
  indices: number[]
}

export function profileInput(rows: DataRow[], opt: ProfileOptions): ProfileJob {
  const { variables, maxClasses, selected, starts, seed, variance, scale } = opt
  uniqueVariables(variables)
  if (variables.length < 2 || variables.length > 30) throw new Error('请选择 2 至 30 个连续指标')
  if (!Number.isInteger(maxClasses) || maxClasses < 1 || maxClasses > 8)
    throw new Error('候选类别上限须为 1 至 8 的整数')
  if (selected != null && (!Number.isInteger(selected) || selected < 1 || selected > maxClasses))
    throw new Error('指定的类别数必须在候选范围内')
  if (!Number.isInteger(starts) || starts < 2 || starts > 100)
    throw new Error('多类模型的起点数须为 2 至 100 的整数')
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error('随机种子须为 0 至 2147483647 的整数')
  const indices: number[] = []
  rows.forEach((row, i) => {
    if (variables.every((v) => Number.isFinite(row[v]))) indices.push(i + 1)
  })
  const n = indices.length
  if (n < Math.max(10, maxClasses * 3)) throw new Error('完整样本不足，请增加记录或减少候选类别')
  if (
    n > 50000 ||
    n * variables.length > 500000 ||
    (n * variables.length * maxClasses * (maxClasses + 1) * starts) / 2 > 60_000_000
  )
    throw new Error('当前拟合规模过大，请减少样本、指标、起点或候选类别数')
  const columns = variables.map((v) => Float64Array.from(indices, (i) => Number(rows[i - 1][v])))
  return {
    columns,
    indices,
    rows: rows.length,
    variables,
    maxClasses,
    selected: selected ?? undefined,
    starts,
    seed,
    varying: variance === 'varying',
    standardized: scale === 'z',
  }
}

export function buildProfileReport(input: ProfileJob, progress?: (message: string) => void) {
  const { chosen, candidates, bestK, order, scales, counts, membership, average } =
    estimateProfiles(input, progress)
  const { variables, indices, rows, seed, varying, standardized } = input
  const n = indices.length,
    p = variables.length,
    k = chosen.k
  const model = candidates[k - 1]
  const names = order.map((_, i) => '类别 ' + (i + 1))
  const lines = [
    '## 潜在剖面分析（LPA）',
    sampleSize(n, rows) +
      `连续高斯混合模型，类内各指标的协方差固定为 0，${varying ? '同一指标的方差可随类别改变' : '同一指标的方差在各类间相等'}。似然与拟合指标基于${standardized ? '样本标准化后的指标' : '原始量尺'}。`,
    `EM 算法，随机种子 ${seed}，每个起点最多 500 次迭代。重复命中表示与该模型最佳对数似然相差不超过 0.0001 的起点数。单类模型只需一个起点。`,
    '### 候选模型',
    table(
      [
        '类别数',
        '参数',
        'log L',
        'AIC',
        'BIC',
        '调整 BIC',
        '相对熵',
        '最小类 n',
        '有效起点',
        '重复命中',
      ],
      candidates.map((c) => [
        c.k,
        c.parameters,
        stat(c.ll),
        stat(c.aic),
        stat(c.bic),
        stat(c.sabic),
        stat(c.entropy),
        Number.isFinite(c.minCount) ? c.minCount : '—',
        `${c.converged} / ${c.attempts}`,
        c.repeated,
      ]),
    ),
    `有效候选中 BIC 最小的是 ${bestK} 类模型。${input.selected ? '按指定类别数展示' : '按最小 BIC 展示'} ${k} 类解，最佳起点迭代 ${chosen.iterations} 次。比较时还需检查类别规模、稳定性和理论解释。相对熵仅适用于多类解。`,
  ]
  if (candidates.some((c) => c.converged < c.attempts))
    lines.push(
      '> 部分起点未收敛或解退化，已排除。每类后验期望人数须达到 2，标准化后的各项类内方差须大于 0.000001。',
    )
  if (k > 1 && model.repeated < 2)
    lines.push('> 最佳似然未能重复命中，建议增加起点并更换种子复核。')
  if (model.minCount < 0.05 * n || model.minCount < 3)
    lines.push('> 存在人数很少的类别。检查离群值、指标分布和其他候选解，谨慎解释。')
  if (k > 1 && counts.some((c) => c === 0))
    lines.push('> 有类别未获得任何最大后验归类，该类的平均归属概率不可用。')
  const raw = order.map((c) => scales.map(({ mean, sd }, j) => mean + sd * chosen.means[c * p + j]))
  const profiles = order.map((c) => scales.map((_, j) => chosen.means[c * p + j]))
  lines.push(
    '### 分类与不确定性',
    table(
      ['类别', '估计比例', '最大后验归类 n', '人数占比', '平均归属概率'],
      order.map((c, i) => [
        names[i],
        stat(chosen.prior[c]),
        counts[i],
        stat(counts[i] / n),
        stat(average[i]),
      ]),
    ),
    '按第一个指标的估计均值从低到高编号。平均归属概率为该类已分配个体对本类的后验概率均值。分配结果存在不确定性，不能直接视为真实分组。',
    '### 各类的指标分布',
    table(
      ['指标', '类别', '原始均值', '原始标准差', '标准化均值'],
      variables.flatMap((key, j) =>
        order.map((c, i) => [
          reportLabel(key),
          names[i],
          coefficient(raw[i][j]),
          coefficient(scales[j].sd * Math.sqrt(chosen.variances[c * p + j])),
          stat(profiles[i][j]),
        ]),
      ),
    ),
    '逐行后验概率仅供本次计算后在统计页下载，重新查看历史报告时需再次计算。行号从 1 开始，对应筛选后的数据顺序，已排除的记录不参与分类。',
  )
  const chart: ReportChart = {
    title: '剖面图',
    x: '指标',
    y: standardized ? '标准化均值' : '原始均值',
    categories: variables,
    series: names.map((name, i) => ({ name, data: standardized ? profiles[i] : raw[i] })),
  }
  const header = ['筛选后行号', '最可能类别', ...names.map((name) => name + ' 后验概率')].join(',')
  const csv = indices
    .map((index, i) =>
      [index, membership[i] + 1, ...order.map((c) => chosen.posterior[i * k + c])].join(','),
    )
    .join('\r\n')
  const attachment = new Blob(['\ufeff', header, '\r\n', csv, '\r\n'], {
    type: 'text/csv;charset=utf-8',
  })
  return { report: lines.join('\n\n'), chart, attachment }
}
