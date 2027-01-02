import { normalSimulation } from 'psychpen/distributions'

import { tx } from '../locale'
import { type Population, type Summary } from './sampling'

export interface Demo {
  population: Population
  summary: Summary
  advance: ReturnType<typeof normalSimulation>
  seed: number
  scores: boolean
  running: boolean
  speed: number
}

export function initialDemo(student: boolean): Demo {
  const population = { mean: 0, std: 2, df: student ? 30 : 0 }
  const advance = normalSimulation(population)
  return {
    population,
    seed: 42,
    advance,
    summary: advance(0),
    running: false,
    speed: 1,
    scores: student,
  }
}

interface Changes extends Partial<Population> {
  seed?: number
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
  const { mean = old.mean, std = old.std, df = old.df, samples = 0, seed = previous.seed } = changes
  const reset =
    changes.reset || seed !== previous.seed || mean !== old.mean || std !== old.std || df !== old.df
  const population = reset ? { mean, std, df } : old
  const advance = reset ? normalSimulation(population, seed) : previous.advance
  const summary = reset || samples ? advance(samples) : previous.summary
  return {
    seed,
    advance,
    population,
    summary,
    running: changes.running ?? (!reset && previous.running),
    speed: changes.speed ?? previous.speed,
    scores: changes.display ? changes.display === 't' : previous.scores,
  }
}

export function samplingRows(summary: Summary, population: Population) {
  const { mean, std, df } = population
  const { count, meanSem, sd, theoreticalSE } = summary
  const rows: [string, number | undefined][] = [
    [df ? tx('抽样次数', 'Draws') : tx('样本量', 'Sample size'), count],
    [
      df ? tx('样本均值的均值', 'Mean of sample means') : tx('样本均值', 'Sample mean'),
      count ? summary.mean : undefined,
    ],
    [df ? tx('样本均值的标准差', 'SD of sample means') : tx('样本标准差', 'Sample SD'), sd],
  ]
  if (df)
    rows.push(
      [tx('估计标准误均值', 'Mean estimated SE'), count ? meanSem : undefined],
      [tx('真实标准误', 'True SE'), theoreticalSE],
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
