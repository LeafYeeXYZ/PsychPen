import { estimateProfiles, profileFitsMemory, type ProfileInput } from 'psychpen/profiles'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { posteriorHeader } from '../study/posteriorHeader'
import { sampleSize, type ReportChart } from './analysisResult'
import { uniqueVariables } from './groups'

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
  if (variables.length < 2 || variables.length > 30)
    throw new Error(tx('请选择 2 至 30 个连续指标', 'Choose 2 to 30 continuous indicators.'))
  if (!Number.isInteger(maxClasses) || maxClasses < 1 || maxClasses > 8)
    throw new Error(
      tx(
        '候选类别上限须为 1 至 8 的整数',
        'Enter an integer between 1 and 8 for the maximum class count.',
      ),
    )
  if (selected != null && (!Number.isInteger(selected) || selected < 1 || selected > maxClasses))
    throw new Error(
      tx('指定的类别数必须在候选范围内', 'Choose a class count within the candidate range.'),
    )
  if (!Number.isInteger(starts) || starts < 2 || starts > 100)
    throw new Error(
      tx('多类模型的起点数须为 2 至 100 的整数', 'Choose 2 to 100 starts for multiclass models.'),
    )
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error(
      tx('随机种子须为 0 至 2147483647 的整数', 'Enter an integer seed from 0 to 2147483647'),
    )
  const indices: number[] = []
  rows.forEach((row, i) => {
    if (variables.every((v) => Number.isFinite(row[v]))) indices.push(i + 1)
  })
  const n = indices.length
  if (n < Math.max(10, maxClasses * 3))
    throw new Error(
      tx(
        '完整样本不足，请增加记录或减少候选类别',
        'Too few complete cases. Add observations or reduce the maximum class count.',
      ),
    )
  if (!profileFitsMemory(n, variables.length, maxClasses))
    throw new Error(
      tx(
        '当前拟合规模过大，请减少样本、指标或候选类别数',
        'Reduce the sample size, indicators or candidate classes.',
      ),
    )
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
  return profileResult(input, estimateProfiles(input, progress))
}

export function profileResult(input: ProfileJob, result: ReturnType<typeof estimateProfiles>) {
  const { chosen, candidates, bestK, order, scales, counts, membership, average } = result
  const { variables, indices, rows, seed, varying, standardized } = input
  const n = indices.length,
    p = variables.length,
    k = chosen.k
  const model = candidates[k - 1]
  const names = order.map((_, i) => tx('类别 {0}', 'Class {0}', i + 1))
  const { table, tables } = pub.createTables()
  const lines = [
    tx('## 潜在剖面分析（LPA）', '## Latent profile analysis (LPA)'),
    sampleSize(n, rows) +
      tx(
        '连续高斯混合模型，类内各指标的协方差固定为 0，{0}。似然与拟合指标基于{1}。',
        'Gaussian mixture with zero within-class covariances. {0}. Likelihood and fit use {1}.',
        varying
          ? tx('同一指标的方差可随类别改变', 'Indicator variances may differ by class')
          : tx('同一指标的方差在各类间相等', 'Each indicator has equal variance across classes'),
        standardized
          ? tx('样本标准化后的指标', 'sample-standardized indicators')
          : tx('原始量尺', 'original units'),
      ),
    tx(
      'EM 算法，随机种子 {0}，每个起点最多 500 次迭代。重复命中表示与该模型最佳对数似然相差不超过 0.0001 的起点数。',
      'EM estimation, seed {0}, up to 500 iterations per start. Replications count starts within 0.0001 of the best log-likelihood for each model.',
      seed,
    ),
    tx('### 候选模型', '### Candidate models'),
    table(
      tx('候选模型', 'Candidate models'),
      [
        tx('类别数', 'Classes'),
        tx('参数', 'Parameter'),
        'log L',
        'AIC',
        'BIC',
        tx('调整 BIC', 'Adjusted BIC'),
        tx('相对熵', 'Relative entropy'),
        tx('最小类 n', 'Smallest class n'),
        tx('有效起点', 'Valid starts'),
        tx('重复命中', 'Replications'),
      ],
      candidates.map((c) => [
        c.k,
        c.parameters,
        pub.value(c.ll),
        pub.value(c.aic),
        pub.value(c.bic),
        pub.value(c.sabic),
        pub.value(c.entropy),
        Number.isFinite(c.minCount) ? c.minCount : '—',
        pub.compound(
          [c.converged, c.attempts],
          [tx('收敛数', 'Converged'), tx('尝试数', 'Attempted')],
          `${c.converged} / ${c.attempts}`,
        ),
        c.repeated,
      ]),
    ),
    input.selected
      ? tx(
          'BIC 最小的是 {0} 类模型。按指定类别数展示 {1} 类解，最佳起点迭代 {2} 次。',
          'Minimum BIC: {0}-class model. Showing the requested {1}-class solution. Best start: {2} iterations.',
          bestK,
          k,
          chosen.iterations,
        )
      : tx(
          'BIC 最小的是 {0} 类模型，最佳起点迭代 {1} 次。',
          'Selected the {0}-class model by minimum BIC. Best start: {1} iterations.',
          bestK,
          chosen.iterations,
        ),
  ]
  if (candidates.some((c) => c.converged < c.attempts))
    lines.push(
      tx(
        '> 部分起点未收敛或解退化，已排除。每类后验期望人数须达到 2，标准化后的各项类内方差须大于 0.000001。',
        '> Nonconvergent or degenerate fits excluded. Each class needs an expected count ≥ 2 and standardized within-class variances > 0.000001.',
      ),
    )
  if (k > 1 && model.repeated < 2)
    lines.push(
      tx(
        '> 最佳似然未能重复命中，建议增加起点并更换种子复核。',
        '> The best likelihood appeared only once. Try more starts and a different seed.',
      ),
    )
  if (model.minCount < 0.05 * n || model.minCount < 3)
    lines.push(
      tx(
        '> 存在人数很少的类别。检查离群值、指标分布和其他候选解。',
        '> Small classes detected. Check outliers, indicator distributions and alternative solutions.',
      ),
    )
  if (k > 1 && counts.some((c) => c === 0))
    lines.push(
      tx(
        '> 有类别未获得任何最大后验归类，该类的平均归属概率不可用。',
        '> At least one class has no modal assignments, so its mean posterior probability is unavailable.',
      ),
    )
  const raw = order.map((c) => scales.map(({ mean, sd }, j) => mean + sd * chosen.means[c * p + j]))
  const profiles = order.map((c) => scales.map((_, j) => chosen.means[c * p + j]))
  lines.push(
    tx('### 分类与不确定性', '### Classification and uncertainty'),
    table(
      tx('分类与不确定性', 'Classification and uncertainty'),
      [
        tx('类别', 'Class'),
        tx('估计比例', 'Estimated proportion'),
        tx('最大后验归类 n', 'Modal assignments (n)'),
        tx('人数占比', 'Assigned proportion'),
        tx('平均归属概率', 'Mean posterior probability'),
      ],
      order.map((c, i) => [
        names[i],
        pub.value(chosen.prior[c]),
        counts[i],
        pub.value(counts[i] / n),
        pub.value(average[i]),
      ]),
    ),
    tx(
      '类别按首个指标的估计均值升序编号。平均归属概率为分入该类的个体对本类的平均后验概率。',
      'Classes are ordered by increasing mean of the first indicator. Mean posterior probability is averaged over cases assigned to each class.',
    ),
    tx('### 各类的指标分布', '### Indicator distributions by class'),
    table(
      tx('各类的指标分布', 'Indicator distributions by class'),
      [
        tx('指标', 'Indicator'),
        tx('类别', 'Class'),
        tx('原始均值', 'Original mean'),
        tx('原始标准差', 'Original SD'),
        tx('标准化均值', 'Standardized mean'),
      ],
      variables.flatMap((key, j) =>
        order.map((c, i) => [
          key,
          names[i],
          pub.estimate(raw[i][j]),
          pub.estimate(scales[j].sd * Math.sqrt(chosen.variances[c * p + j])),
          pub.value(profiles[i][j]),
        ]),
      ),
    ),
    tx(
      '逐行文件的行号对应筛选后的数据，从 1 开始。',
      'Row numbers in the download start at 1 after filtering.',
    ),
  )
  const chart: ReportChart = {
    title: tx('剖面图', 'Profile plot'),
    x: tx('指标', 'Indicator'),
    y: standardized ? tx('标准化均值', 'Standardized mean') : tx('原始均值', 'Original mean'),
    categories: variables,
    series: names.map((name, i) => ({ name, data: standardized ? profiles[i] : raw[i] })),
  }
  const header = posteriorHeader(names.length)
  const chunks: BlobPart[] = ['\ufeff', header, '\r\n']
  for (let start = 0; start < n; start += 4096) {
    const batch = []
    for (let i = start; i < Math.min(n, start + 4096); i++) {
      batch.push(
        [indices[i], membership[i] + 1, ...order.map((c) => chosen.posterior[i * k + c])].join(','),
      )
    }
    chunks.push(new Blob([batch.join('\r\n'), '\r\n']))
  }
  const attachment = new Blob(chunks, { type: 'text/csv;charset=utf-8' })
  return { report: lines.join('\n\n'), tables, chart, attachment }
}
