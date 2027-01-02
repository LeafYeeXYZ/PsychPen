import { generator } from 'psychpen/distributions'
import { drawT, tTestObservation, tTestPower, type TTestDesign } from 'psychpen/power'

import { TOOLS_VIEW_SUB_PAGES_LABELS, useNav } from '../../hooks/useNav'
import { showDemo, useUtility } from '../../hooks/useUtility'
import { tx } from '../locale'
import { powerKinds } from './power'

export interface HypothesisState {
  design: TTestDesign
  observed: number
  manual: number
  source: 'null' | 'alternative'
  seed: number
  random: () => number
  count: number
  rejected: number
  running: boolean
  speed: number
}

type Changes = Partial<
  TTestDesign & Pick<HypothesisState, 'source' | 'observed' | 'seed' | 'running' | 'speed'>
> & {
  reset?: boolean
  samples?: number
}

export function initialHypothesis(): HypothesisState {
  return {
    design: { kind: 'one', number: 34, effect: 0.5, alpha: 0.05, alternative: 'two' },
    observed: 2.2,
    manual: 2.2,
    source: 'alternative',
    seed: 42,
    random: generator(42),
    count: 0,
    rejected: 0,
    running: false,
    speed: 1,
  }
}

export function changeHypothesis(previous: HypothesisState, changes: Changes) {
  const { design: old } = previous
  const {
    kind = old.kind,
    number = old.number,
    effect = old.effect,
    alpha = old.alpha,
    alternative = old.alternative,
    source = previous.source,
    seed = previous.seed,
    samples = 0,
    speed = previous.speed,
  } = changes
  const changed =
    kind !== old.kind ||
    number !== old.number ||
    effect !== old.effect ||
    alpha !== old.alpha ||
    alternative !== old.alternative
  const design = changed ? { kind, number, effect, alpha, alternative } : old
  const reset = changed || changes.reset || seed !== previous.seed || source !== previous.source
  const manual = changes.observed ?? previous.manual
  const next: HypothesisState = {
    design,
    source,
    seed,
    speed,
    manual,
    observed: reset ? manual : (changes.observed ?? previous.observed),
    count: reset ? 0 : previous.count,
    rejected: reset ? 0 : previous.rejected,
    random: reset ? generator(seed) : previous.random,
    running: changes.running ?? (!reset && changes.observed === undefined && previous.running),
  }
  if (samples) {
    const { df, ncp } = tTestPower(design)
    for (let i = 0; i < samples; i++) {
      next.observed = drawT(df, source === 'alternative' ? ncp : 0, next.random)
      next.count++
      if (tTestObservation(design, next.observed).reject) next.rejected++
    }
  }
  return next
}

export function formatProbability(label: string, p: number, exactOne = false) {
  if (p < 1e-6) return label + ' < 0.000001'
  if (p > 0.999999 && !exactOne) return label + ' > 0.999999'
  return label + ' = ' + Number(p.toPrecision(6))
}

export function showHypothesis(options: Changes) {
  const prev = useUtility.getState().hypothesis ?? initialHypothesis()
  const next = changeHypothesis(prev, {
    ...options,
    running: options.running ?? (options.samples ? false : undefined),
  })
  const { design, observed, count, rejected, source } = next
  const { critical, power, beta } = tTestPower(design)
  const { p, reject } = tTestObservation(design, observed)
  useNav.setState({
    activeMainPage: '工具',
    activeToolsViewSubPage: TOOLS_VIEW_SUB_PAGES_LABELS.HYPOTHESIS,
  })
  showDemo({ hypothesis: next })
  const two = design.alternative === 'two'
  return [
    tx(
      '{0}，{1}，{2} = {3}，d = {4}。',
      '{0}, {1}, {2} = {3}, d = {4}.',
      powerKinds()[design.kind],
      two ? tx('双尾', 'two-tailed') : tx('右尾', 'upper-tailed'),
      design.kind === 'independent' ? tx('每组 n', 'n per group') : 'n',
      design.number,
      design.effect,
    ),
    tx(
      'α = {0}，{1}，{2}。拒绝域为 {3} ≥ {4}。',
      'α = {0}, {1}, {2}. Reject for {3} ≥ {4}.',
      design.alpha,
      formatProbability('β', beta),
      formatProbability(tx('检验力', 'power'), power),
      two ? '|t|' : 't',
      Number(critical.toPrecision(6)),
    ),
    tx(
      't = {0}，{1}，{2}。',
      't = {0}, {1}. {2}.',
      Number(observed.toPrecision(6)),
      formatProbability('p', p, two && observed === 0),
      reject ? tx('拒绝 H₀', 'Reject H₀') : tx('不拒绝 H₀', 'Do not reject H₀'),
    ),
    tx(
      '{0}，按 {1} 抽样，种子 {2}，每半秒 {3} 次。',
      '{0} under {1}, seed {2}, {3} draws per half second.',
      next.running ? tx('抽样中', 'Sampling') : tx('已暂停', 'Paused'),
      source === 'null' ? 'H₀' : 'H₁',
      next.seed,
      next.speed,
    ),
    count
      ? tx('模拟 {0} 次，拒绝 H₀ 共 {1} 次。', 'Rejected H₀ in {1} of {0} draws.', count, rejected)
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')
}
