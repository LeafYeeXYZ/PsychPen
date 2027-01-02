import { useState, useId, useSyncExternalStore } from 'react'

import { useText, useLanguage } from '../../hooks/useLanguage'
import { TOOLS_VIEW_SUB_PAGES_LABELS as tools } from '../../hooks/useNav'
import { useUtility } from '../../hooks/useUtility'
import { initialDemo, samplingRows, updateDemo } from '../../lib/calculates/distributionDemo'
import {
  intervals,
  tAxis,
  valueAxis,
  type Population,
  type Summary,
} from '../../lib/calculates/sampling'
import { menuName } from '../../lib/menu'
import { axes, Paper, scale } from '../../lib/plots/paper'
import { RadioGroup } from '../controls/Inputs'
import { notify } from '../controls/notify'
import { FigureView } from '../widgets/FigureView'
import { Playback, useDemoFields } from './Playback'

const compact = matchMedia('(max-width: 36rem)')
function subscribe(resize: () => void) {
  compact.addEventListener('change', resize)
  return () => compact.removeEventListener('change', resize)
}
function Histogram({
  summary,
  population,
  scores,
}: {
  summary: Summary
  population: Population
  scores: boolean
}) {
  const tr = useText()

  const id = useId()
  const narrow = useSyncExternalStore(subscribe, () => compact.matches)
  const label = scores
    ? tr('t 值', 't statistic')
    : population.df
      ? tr('样本均值', 'Sample mean')
      : tr('观测值', 'Observation')
  const ranges = intervals(scores ? tAxis : valueAxis(population.mean, summary.theoreticalSE))
  const counts = scores ? summary.scores : summary.values
  const p = new Paper(tr('{0}频数分布', 'Frequency of {0}', label), { width: narrow ? 75 : 150 })
  const frequency = tr('频数', 'Frequency')
  const ys = scale(0, Math.max(1, ...counts), { zero: true, integer: true, padding: 0.15 })
  const a = axes(p, {
    x: label,
    y: frequency,
    ys,
    categories: ranges.map((r) => r.label),
    height: narrow ? 205 : 350,
  })
  p.table = [[tr('区间', 'Interval'), frequency, '%']]
  counts.forEach((value, i) => {
    const y = a.Y(value)
    const x = a.X(i)
    if (value) {
      p.rect(x - a.step / 2, y, a.step, a.bottom - y, '#d6d6d6')
      if (String(value).length * 10 < a.step) p.text(x, y - 7, String(value), 15)
    }
    p.table.push([
      ranges[i].range,
      String(value),
      ((100 * value) / Math.max(1, summary.count)).toFixed(2),
    ])
  })
  const figure = p.finish(a.end)
  return (
    <div className="distribution-chart">
      <FigureView id={id} figure={figure} />
      {!summary.count && <p>{tr('单步抽样或开始演示', 'Step or start to draw a sample.')}</p>}
    </div>
  )
}

function SamplingTable({ summary, population }: { summary: Summary; population: Population }) {
  const tr = useText()

  const rows = samplingRows(summary, population)
  return (
    <div className="sampling-summary">
      <table className="three-line-table">
        <thead>
          <tr>
            <th scope="col">{tr('统计量', 'Statistic')}</th>
            <th scope="col">{tr('数值', 'Value')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, value]) => (
            <tr key={name}>
              <td>{name}</td>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Distribution({ student }: { student: boolean }) {
  const tr = useText()

  const lang = useLanguage()
  const [initial] = useState(() => initialDemo(student))
  const demo = useUtility((s) => s.demo) ?? initial
  const { population, summary, running, speed, scores } = demo
  const axis = scores ? tAxis : valueAxis(population.mean, summary.theoreticalSE)

  function update(changes: Parameters<typeof updateDemo>[1]) {
    try {
      useUtility.setState({ demo: updateDemo(demo, changes) })
    } catch (error) {
      useUtility.setState({ demo: { ...demo, running: false } })
      notify.error(error instanceof Error ? error.message : tr('抽样失败', 'Sampling failed'))
    }
  }
  const { field, invalid, clearDrafts } = useDemoFields(() => {
    if (running) update({ running: false })
  })
  return (
    <Playback
      title={menuName(student ? tools.T_DISTRIBUTION : tools.NORMAL_DISTRIBUTION, lang)}
      seed={demo.seed}
      speed={speed}
      running={running}
      count={summary.count}
      disabled={invalid}
      onChange={(changes) => {
        if (changes.reset) clearDrafts()
        if (changes.samples && running && useUtility.getState().demo !== demo) return
        update(changes)
      }}
    >
      <div className="distribution">
        <div className="distribution-controls">
          {field(
            'distribution-mean',
            tr('总体均值 μ', 'Population mean μ'),
            population.mean,
            -100000,
            100000,
            (mean) => update({ mean }),
            false,
          )}
          {field(
            'distribution-std',
            tr('总体标准差 σ', 'Population SD σ'),
            population.std,
            0.0001,
            100000,
            (std) => update({ std }),
            false,
          )}
          {student && (
            <>
              {field(
                'distribution-df',
                tr('自由度 df', 'Degrees of freedom (df)'),
                population.df,
                1,
                10000,
                (df) => update({ df }),
              )}
              <RadioGroup
                value={scores}
                onChange={(choice) => update({ display: choice ? 't' : 'mean' })}
                aria-label={tr('展示统计量', 'Statistic to display')}
                options={[
                  { value: true, label: tr('t 值', 't statistic') },
                  { value: false, label: tr('样本均值', 'Sample mean') },
                ]}
              />
            </>
          )}
        </div>
        {!invalid && (
          <>
            <div className="distribution-content">
              <SamplingTable summary={summary} population={population} />
              <Histogram summary={summary} population={population} scores={scores} />
            </div>
            <p className="sampling-note">
              {tr(
                '横轴刻度为区间中心，组距为 {0}。首尾两组包含超出范围的观测，可在图下方的数据表中查看区间和占比。',
                'Ticks mark bin centers. Each bin spans {0}. End bins include values beyond the axis. The table below the figure lists intervals and percentages.',
                Number(axis.width.toPrecision(4)),
              )}
            </p>
          </>
        )}
      </div>
    </Playback>
  )
}

export function NormalDistribution() {
  return <Distribution student={false} />
}
export function TDistribution() {
  return <Distribution student />
}
