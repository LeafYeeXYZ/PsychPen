import type { SamplingBins, SamplingPopulation, SamplingResult } from 'psychpen/descriptive'
import { useState } from 'react'

import { useLanguage, useText } from '../../hooks/useLanguage'
import { useUtility } from '../../hooks/useUtility'
import {
  coverageLabel,
  populations,
  simulationNumber as fmt,
  simulationPages,
  simulationState,
  type SimulationOptions,
} from '../../lib/calculates/simulation'
import { menuName } from '../../lib/menu'
import { Select } from '../controls/Select'
import { Playback, useDemoFields } from './Playback'

import '../../styles/simulation.css'

function edge(x: number, width: number) {
  const digits = Math.max(0, Math.min(14, 1 - Math.floor(Math.log10(width))))
  return String(Number(x.toFixed(digits)))
}

function Histogram({
  bins,
  title,
  total,
  summary,
  probabilities = false,
}: {
  bins: SamplingBins
  title: string
  total: number
  summary: string
  probabilities?: boolean
}) {
  const tr = useText()
  const { start, width, values } = bins
  const max = Math.max(...values)
  const x = (i: number) => edge(start + i * width, width / 10)
  const share = (v: number) => (total ? fmt((100 * v) / total) + '%' : '—')
  return (
    <figure>
      <figcaption>
        <strong>{title}</strong>
        <span>{summary}</span>
      </figcaption>
      <div className="simulation-histogram" aria-hidden>
        <span>{total ? Number(((100 * max) / total).toPrecision(3)) + '%' : '—'}</span>
        <span>0</span>
        {values.map((v, i) => (
          <div key={i} style={{ height: (max ? (100 * v) / max : 0) + '%' }} />
        ))}
        {!total && <p>{tr('等待抽样', 'Awaiting samples')}</p>}
      </div>
      <div className="simulation-axis" aria-hidden>
        <span>{x(0)}</span>
        <span>{x(values.length / 2)}</span>
        <span>{x(values.length)}</span>
      </div>
      <details className="plot-data">
        <summary>{tr('查看图表数据', 'View figure data')}</summary>
        <div className="overflow-auto">
          <table className="three-line-table">
            <caption>{title}</caption>
            <thead>
              <tr>
                <th scope="col">{tr('区间', 'Interval')}</th>
                {!probabilities && <th scope="col">{tr('频数', 'Count')}</th>}
                <th scope="col">
                  {probabilities ? tr('概率', 'Probability') : tr('占比', 'Share')}
                </th>
              </tr>
            </thead>
            <tbody>
              {values.map((v, i) => (
                <tr key={i}>
                  <td>
                    {i === 0
                      ? ' < ' + x(1)
                      : i === values.length - 1
                        ? '≥ ' + x(i)
                        : '[' + x(i) + ', ' + x(i + 1) + ')'}
                  </td>
                  {!probabilities && <td>{v}</td>}
                  <td>{share(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}

function SamplingCharts({ result }: { result: SamplingResult }) {
  const tr = useText()
  return (
    <>
      <dl className="simulation-metrics">
        <div>
          <dt>{tr('理论标准误', 'Theoretical SE')}</dt>
          <dd>{fmt(result.theoreticalSE)}</dd>
        </div>
        <div>
          <dt>{tr('模拟标准误', 'Simulated SE')}</dt>
          <dd>{fmt(result.simulatedSE)}</dd>
        </div>
        <div>
          <dt>{tr('样本均值的均值', 'Mean of sample means')}</dt>
          <dd>{fmt(result.mean, result.theoreticalSE)}</dd>
        </div>
      </dl>
      <div className="simulation-charts">
        <Histogram
          bins={result.population}
          probabilities
          title={tr('总体', 'Population')}
          total={1}
          summary={
            'μ = ' +
            fmt(result.populationMean, result.theoreticalSE) +
            ' · σ = ' +
            fmt(result.populationSD)
          }
        />
        <Histogram
          bins={result.observed}
          title={tr('当前样本', 'Current sample')}
          total={result.sample.length}
          summary={tr('均值 {0}', 'Mean {0}', fmt(result.estimate, result.theoreticalSE))}
        />
        <Histogram
          bins={result.means}
          title={tr('样本均值的抽样分布', 'Sampling distribution of the mean')}
          total={result.count}
          summary={tr('{0} 次抽样', '{0} draws', result.count)}
        />
      </div>
      <p className="sampling-note">
        {tr(
          '纵轴为各组占比，首尾两组含超出范围的值。样本均值的横轴随标准误调整。',
          'Heights show the share in each bin. End bins include values beyond the displayed range. The axis for sample means scales with the SE.',
        )}
      </p>
      {!!result.count && (
        <details className="plot-data">
          <summary>{tr('当前样本观测值', 'Current observations')}</summary>
          <p>{result.sample.map((v) => fmt(v, result.populationSD)).join(', ')}</p>
        </details>
      )}
    </>
  )
}

function CoverageChart({ result, proportion }: { result: SamplingResult; proportion: boolean }) {
  const tr = useText()
  const { intervals, count, populationMean: truth, theoreticalSE } = result
  const span = Math.max(
    4 * theoreticalSE,
    ...intervals.map((row) => Math.max(truth - row.lower, row.upper - truth) * 1.04),
  )
  const min = proportion ? 0 : truth - span,
    max = proportion ? 1 : truth + span
  const position = (x: number) => (100 * (x - min)) / (max - min) + '%'
  const last = intervals.at(-1)
  const covered = tr('覆盖', 'Covered'),
    missed = tr('未覆盖', 'Missed')
  const intervalName = proportion
    ? tr('比例 Wilson 区间', 'Wilson interval for a proportion')
    : tr('均值 t 区间', 't interval for a mean')
  const describe = (x: number) => fmt(x, proportion ? undefined : theoreticalSE)
  return (
    <>
      <dl className="simulation-metrics">
        <div>
          <dt>{tr('实际覆盖率', 'Observed coverage')}</dt>
          <dd>{coverageLabel(result)}</dd>
        </div>
        <div>
          <dt>{tr('覆盖次数 / 总次数', 'Covered / total')}</dt>
          <dd>
            {result.covered} / {count}
          </dd>
        </div>
        <div>
          <dt>{tr('当前区间', 'Current interval')}</dt>
          <dd>
            {last ? '[' + describe(last.lower) + ', ' + describe(last.upper) + ']' : '—'}
            {last && <span className="sr-only">{last.covers ? covered : missed}</span>}
          </dd>
        </div>
      </dl>
      <figure className="simulation-coverage">
        <figcaption>
          <strong>{intervalName}</strong>
          <span>{tr('真值 {0}', 'True value {0}', truth)}</span>
          <span className="interval-hit">● {covered}</span>
          <span className="interval-miss">◆ {missed}</span>
        </figcaption>
        <div className="interval-plot" aria-hidden>
          <div className="interval-truth" style={{ left: position(truth) }} />
          {!count && <p>{tr('单步抽样或开始演示', 'Step or start the simulation')}</p>}
          {intervals.map(({ lower, upper, estimate, covers }, i) => (
            <div
              key={count - intervals.length + i}
              className={covers ? 'interval-hit' : 'interval-miss'}
              style={{ top: (100 * (intervals.length - i - 0.5)) / 24 + '%' }}
            >
              <div
                className="interval-range"
                style={{
                  left: position(lower),
                  width: (100 * (upper - lower)) / (max - min) + '%',
                }}
              />
              <div className="interval-point" style={{ left: position(estimate) }} />
            </div>
          ))}
        </div>
        <div className="simulation-axis" aria-hidden>
          <span>{describe(min)}</span>
          <span>{describe((min + max) / 2)}</span>
          <span>{describe(max)}</span>
        </div>
        <p className="sampling-note">
          {tr(
            '竖线为真值，点为样本估计值。图中最多保留最近 24 次，最新一次在最上方。覆盖率按全部抽样计算。',
            'The line marks the true value and points show estimates. Up to 24 intervals appear, newest first. Coverage includes all draws.',
          )}
        </p>
        {!!count && (
          <details className="plot-data">
            <summary>{tr('查看图表数据', 'View figure data')}</summary>
            <div className="overflow-auto">
              <table className="three-line-table">
                <caption>{intervalName}</caption>
                <thead>
                  <tr>
                    {[
                      tr('抽样序号', 'Draw'),
                      tr('估计值', 'Estimate'),
                      tr('下限', 'Lower'),
                      tr('上限', 'Upper'),
                      tr('覆盖情况', 'Coverage'),
                    ].map((label) => (
                      <th key={label} scope="col">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {intervals.toReversed().map(({ estimate, lower, upper, covers }, i) => (
                    <tr key={count - i}>
                      <td>{count - i}</td>
                      <td>{describe(estimate)}</td>
                      <td>{describe(lower)}</td>
                      <td>{describe(upper)}</td>
                      <td>{covers ? covered : missed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </figure>
    </>
  )
}

function Sampling({ demo }: { demo: SimulationOptions['demo'] }) {
  const tr = useText()
  const language = useLanguage()
  const [initial] = useState(() => simulationState({ demo }))
  const simulation = useUtility((s) => s.simulation)
  const state = simulation?.demo === demo ? simulation : initial
  const { population, n, confidence, result, seed, speed, running, repetitions } = state
  const ci = demo === 'confidence'
  const { field, invalid, clearDrafts } = useDemoFields(() => {
    if (running) update({ running: false })
  })
  function update(changes: Omit<SimulationOptions, 'demo'>) {
    if (useUtility.getState().simulation !== simulation) return
    if (changes.reset) clearDrafts()
    useUtility.setState({ simulation: simulationState({ demo, ...changes }, state) })
  }
  function configure(next: SamplingPopulation) {
    update({ population: next })
  }
  return (
    <Playback
      title={menuName(simulationPages[demo], language)}
      count={result.count}
      seed={seed}
      running={running}
      speed={speed}
      disabled={invalid}
      repetitions={repetitions}
      onRepetitions={(value) => update({ repetitions: value })}
      onChange={update}
    >
      <div className="playback-settings simulation-parameters">
        <label htmlFor="simulation-population">
          {ci ? tr('估计对象', 'Parameter') : tr('总体分布', 'Population')}
          <Select<SamplingPopulation['kind']>
            id="simulation-population"
            options={
              ci
                ? [
                    { value: 'normal', label: tr('正态总体均值', 'Normal mean') },
                    { value: 'proportion', label: tr('总体比例', 'Proportion') },
                  ]
                : [
                    { value: 'normal', label: tr('正态分布', 'Normal') },
                    { value: 'uniform', label: tr('均匀分布', 'Uniform') },
                    { value: 'exponential', label: tr('指数分布', 'Exponential') },
                    { value: 'binomial', label: tr('二项分布', 'Binomial') },
                  ]
            }
            value={population.kind}
            onChange={(kind) => {
              clearDrafts()
              update({
                population: populations[kind],
                n: ci && kind === 'normal' ? Math.max(2, n) : n,
              })
            }}
          />
        </label>
        {field(
          'simulation-n',
          tr('样本量 n', 'Sample size n'),
          n,
          ci && population.kind === 'normal' ? 2 : 1,
          1000,
          (value) => update({ n: value }),
        )}
        {population.kind === 'normal' && (
          <>
            {field(
              'simulation-mean',
              tr('总体均值 μ', 'Mean μ'),
              population.mean,
              -100000,
              100000,
              (mean) => configure({ ...population, mean }),
              false,
            )}
            {field(
              'simulation-std',
              tr('总体标准差 σ', 'SD σ'),
              population.std,
              0.0001,
              100000,
              (std) => configure({ ...population, std }),
              false,
            )}
          </>
        )}
        {population.kind === 'uniform' && (
          <>
            {field(
              'simulation-min',
              tr('下界', 'Lower bound'),
              population.min,
              -100000,
              population.max - 0.0001,
              (min) => configure({ ...population, min }),
              false,
            )}
            {field(
              'simulation-max',
              tr('上界', 'Upper bound'),
              population.max,
              population.min + 0.0001,
              100000,
              (max) => configure({ ...population, max }),
              false,
            )}
          </>
        )}
        {population.kind === 'exponential' &&
          field(
            'simulation-rate',
            tr('速率 λ', 'Rate λ'),
            population.rate,
            0.0001,
            100000,
            (rate) => configure({ ...population, rate }),
            false,
          )}
        {population.kind === 'binomial' &&
          field(
            'simulation-trials',
            tr('每个观测的试验次数', 'Trials per observation'),
            population.trials,
            1,
            100,
            (trials) => configure({ ...population, trials }),
          )}
        {(population.kind === 'binomial' || population.kind === 'proportion') &&
          field(
            'simulation-p',
            ci ? tr('总体比例 p', 'Proportion p') : tr('成功概率 p', 'Success probability p'),
            population.p,
            0,
            1,
            (p) => configure({ ...population, p }),
            false,
          )}
        {confidence !== undefined &&
          field(
            'simulation-confidence',
            tr('置信水平', 'Confidence level'),
            confidence,
            0.01,
            0.9999,
            (value) => update({ confidence: value }),
            false,
          )}
      </div>
      {!invalid &&
        (ci ? (
          <CoverageChart result={result} proportion={population.kind === 'proportion'} />
        ) : (
          <SamplingCharts result={result} />
        ))}
    </Playback>
  )
}

export function CentralLimit() {
  return <Sampling demo="clt" />
}
export function Confidence() {
  return <Sampling demo="confidence" />
}
