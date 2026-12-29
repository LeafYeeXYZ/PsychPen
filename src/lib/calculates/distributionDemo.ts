import { tx } from '../locale'
import { accumulate, drawTrial, emptySummary, type Population, type Summary } from './sampling'

export interface Demo {
  population: Population
  summary: Summary
  scores: boolean
  running: boolean
  speed: number
}

export function initialDemo(student: boolean): Demo {
  return {
    population: { mean: 0, std: 2, df: student ? 30 : 0 },
    summary: emptySummary(),
    running: false,
    speed: 1,
    scores: student,
  }
}

interface Changes extends Partial<Population> {
  reset?: boolean
  samples?: number
  running?: boolean
  speed?: number
  display?: 't' | 'mean'
}

/**
 * Population changes reset the sample. Pausing or changing speed or view preserves it.
 * 更改总体参数会清空样本，暂停、调速或切换视图均保留样本。
 */
export function updateDemo(previous: Demo, changes: Changes): Demo {
  const old = previous.population
  const { mean = old.mean, std = old.std, df = old.df, samples = 0 } = changes
  const reset = changes.reset || mean !== old.mean || std !== old.std || df !== old.df
  const population = reset ? { mean, std, df } : old
  let summary = reset ? emptySummary() : previous.summary
  if (samples) {
    const trials = Array.from({ length: samples }, () => drawTrial(population))
    summary = accumulate(summary, trials, population)
    if (![summary.mean, summary.meanSem, summary.squaredDeviation].every(Number.isFinite))
      throw new Error(
        tx(
          '抽样结果超出计算范围，请调整总体参数',
          'Sample values exceed the numeric range. Adjust the population parameters.',
        ),
      )
  }
  return {
    population,
    summary,
    running: changes.running ?? (!reset && previous.running),
    speed: changes.speed ?? previous.speed,
    scores: changes.display ? changes.display === 't' : previous.scores,
  }
}

export function samplingRows(summary: Summary, population: Population) {
  const { mean, std, df } = population
  const { count, meanSem, squaredDeviation } = summary
  const rows: [string, number | undefined][] = [
    [df ? tx('抽样次数', 'Draws') : tx('样本量', 'Sample size'), count],
    [
      df ? tx('样本均值的均值', 'Mean of sample means') : tx('样本均值', 'Sample mean'),
      count ? summary.mean : undefined,
    ],
    [
      df ? tx('样本均值的标准差', 'SD of sample means') : tx('样本标准差', 'Sample SD'),
      count > 1 ? Math.sqrt(squaredDeviation / (count - 1)) : undefined,
    ],
  ]
  if (df)
    rows.push(
      [tx('估计标准误均值', 'Mean estimated SE'), count ? meanSem : undefined],
      [tx('真实标准误', 'True SE'), std / Math.sqrt(df + 1)],
      [tx('单个样本量', 'Sample size per draw'), df + 1],
      [tx('自由度', 'Degrees of freedom'), df],
    )
  rows.push([tx('总体均值', 'Population mean'), mean], [tx('总体标准差', 'Population SD'), std])
  return rows.map(([name, value]) => [
    name,
    value === undefined
      ? '—'
      : String(Number(Math.abs(value) < 1e-4 ? value.toPrecision(4) : value.toFixed(4))),
  ])
}
