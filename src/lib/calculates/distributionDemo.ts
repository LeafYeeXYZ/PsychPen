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

/** 更换总体参数清空旧样本，暂停、调速和切换直方图保留同一批样本。 */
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
      throw new Error('抽样结果超出计算范围，请调整总体参数')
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
    [df ? '抽样次数' : '样本量', count],
    [df ? '样本均值的均值' : '样本均值', count ? summary.mean : undefined],
    [
      df ? '样本均值的标准差' : '样本标准差',
      count > 1 ? Math.sqrt(squaredDeviation / (count - 1)) : undefined,
    ],
  ]
  if (df)
    rows.push(
      ['估计标准误均值', count ? meanSem : undefined],
      ['真实标准误', std / Math.sqrt(df + 1)],
      ['单个样本量', df + 1],
      ['自由度', df],
    )
  rows.push(['总体均值', mean], ['总体标准差', std])
  return rows.map(([name, value]) => [
    name,
    value === undefined
      ? '—'
      : String(Number(Math.abs(value) < 1e-4 ? value.toPrecision(4) : value.toFixed(4))),
  ])
}
