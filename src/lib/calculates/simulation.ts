import {
  samplingSimulation,
  type SamplingOptions,
  type SamplingPopulation,
  type SamplingResult,
} from 'psychpen/descriptive'

import type { PlaybackChange } from '../../components/tools/Playback'
import { TOOLS_VIEW_SUB_PAGES_LABELS, useNav } from '../../hooks/useNav'
import { showDemo, useUtility } from '../../hooks/useUtility'
import { tx } from '../locale'
import { menuName } from '../menu'

export interface SimulationOptions extends PlaybackChange, Partial<SamplingOptions> {
  demo: 'clt' | 'confidence'
  repetitions?: number
}

export interface SimulationState extends SamplingOptions {
  demo: SimulationOptions['demo']
  seed: number
  speed: number
  repetitions: number
  running: boolean
  advance: ReturnType<typeof samplingSimulation>
  result: SamplingResult
}

export const simulationPages = {
  clt: TOOLS_VIEW_SUB_PAGES_LABELS.CENTRAL_LIMIT,
  confidence: TOOLS_VIEW_SUB_PAGES_LABELS.CONFIDENCE,
}

export const populations = {
  normal: { kind: 'normal', mean: 0, std: 1 },
  exponential: { kind: 'exponential', rate: 1 },
  uniform: { kind: 'uniform', min: 0, max: 1 },
  binomial: { kind: 'binomial', trials: 10, p: 0.2 },
  proportion: { kind: 'proportion', p: 0.5 },
} satisfies Record<SamplingPopulation['kind'], SamplingPopulation>

export function simulationState(
  changes: SimulationOptions,
  previous?: SimulationState,
): SimulationState {
  const { demo } = changes
  const current = previous?.demo === demo ? previous : undefined
  const {
    n = current?.n ?? 30,
    seed = current?.seed ?? 42,
    population = current?.population ??
      (demo === 'clt' ? populations.exponential : populations.normal),
    confidence = current?.confidence ?? (demo === 'confidence' ? 0.95 : undefined),
    speed = current?.speed ?? 1,
    repetitions = current?.repetitions ?? 1000,
    samples = 0,
  } = changes
  if (demo === 'clt' && (confidence !== undefined || population.kind === 'proportion'))
    throw new RangeError(
      tx(
        '请为中心极限定理选择正态、均匀、指数或二项总体，并省略置信水平。',
        'For the central limit theorem, choose a normal, uniform, exponential or binomial population and omit confidence.',
      ),
    )
  const settings = { n, seed, population, confidence }
  const reset =
    !current ||
    changes.reset ||
    seed !== current.seed ||
    n !== current.n ||
    confidence !== current.confidence ||
    repetitions < current.result.count ||
    Object.entries(population).some(
      ([key, value]) => Reflect.get(current.population, key) !== value,
    )
  const advance = reset ? samplingSimulation(settings) : current.advance
  const count = reset ? 0 : current.result.count
  const result = advance(Math.min(repetitions - count, samples))
  const running = result.count < repetitions && (changes.running ?? (!reset && current.running))
  return { demo, ...settings, repetitions, speed, running, advance, result }
}

export function simulationNumber(x?: number, scale?: number) {
  if (x === undefined) return '—'
  const digits =
    scale && x ? Math.max(5, Math.min(15, 4 + Math.floor(Math.log10(Math.abs(x) / scale)))) : 5
  return String(Number(x.toPrecision(digits)))
}

export function coverageLabel(result: SamplingResult) {
  if (result.coverage === undefined) return '—'
  const percent = 100 * result.coverage
  const digits = (percent > 0 && percent < 0.01) || (percent > 99.99 && percent < 100) ? 3 : 2
  return percent.toFixed(digits) + '%'
}

export function showSimulation(options: SimulationOptions) {
  const current = useUtility.getState().simulation
  const { demo, samples, reset } = options
  const running =
    options.running ?? (samples || reset ? false : current?.demo === demo ? undefined : true)
  const state = simulationState({ ...options, running }, current)
  const page = simulationPages[demo]
  useNav.setState({ activeMainPage: '工具', activeToolsViewSubPage: page })
  showDemo({ simulation: state })
  const { result, n, seed } = state
  const heading = tx(
    '{0}（{1}），n = {2}，种子 {3}，已抽样 {4} / {5} 次。',
    '{0} ({1}), n = {2}, seed {3}, {4} / {5} draws.',
    menuName(page),
    state.running ? tx('抽样中', 'running') : tx('已暂停', 'paused'),
    n,
    seed,
    result.count,
    state.repetitions,
  )
  const summary =
    demo === 'clt'
      ? tx(
          '总体均值 {0}，当前样本均值 {1}，理论标准误 {2}，模拟标准误 {3}。',
          'Population mean {0}, current sample mean {1}, theoretical SE {2}, simulated SE {3}.',
          result.populationMean,
          simulationNumber(result.estimate, result.theoreticalSE),
          simulationNumber(result.theoreticalSE),
          simulationNumber(result.simulatedSE),
        )
      : tx(
          '{0}，置信水平 {1}，真值 {2}，覆盖 {3} 次，实际覆盖率 {4}。',
          '{0}, confidence level {1}, true value {2}, {3} intervals covered it, observed coverage {4}.',
          state.population.kind === 'normal'
            ? tx('均值 t 区间', 't interval for a mean')
            : tx('比例 Wilson 区间', 'Wilson interval for a proportion'),
          state.confidence,
          result.populationMean,
          result.covered,
          coverageLabel(result),
        )
  return heading + '\n\n' + summary
}
