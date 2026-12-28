import { InputNumber, Radio } from 'antd'
import { Pause, Play, Trash2 } from 'lucide-react'
import { useEffect, useEffectEvent, useState, useId } from 'react'

import { useText } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'
import { useUtility } from '../../hooks/useUtility'
import { initialDemo, samplingRows, updateDemo } from '../../lib/calculates/distributionDemo'
import {
  intervals,
  tAxis,
  valueAxis,
  type Population,
  type Summary,
} from '../../lib/calculates/sampling'
import { axes, Paper, scale } from '../../lib/plots/paper'
import { FigureView } from '../widgets/FigureView'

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
  const label = scores
    ? tr('t 值', 't statistic')
    : population.df
      ? tr('样本均值', 'Sample mean')
      : tr('观测值', 'Observation')
  const ranges = intervals(scores ? tAxis : valueAxis(population))
  const counts = scores ? summary.scores : summary.values
  const p = new Paper(tr('{0}频数分布', 'Frequency of {0}', label))
  const frequency = tr('频数', 'Frequency')
  const ys = scale(0, Math.max(1, ...counts), { zero: true, integer: true, padding: 0.15 })
  const a = axes(p, {
    x: label,
    y: frequency,
    ys,
    categories: ranges.map((r) => r.label),
    height: 370,
  })
  p.table = [[tr('区间', 'Interval'), frequency, '%']]
  counts.forEach((value, i) => {
    const y = a.Y(value)
    const x = a.X(i)
    if (value) {
      p.rect(x - a.step / 2, y, a.step, a.bottom - y, '#d6d6d6')
      if (String(value).length < 4) p.text(x, y - 7, String(value), 15)
    }
    p.table.push([
      ranges[i].range,
      String(value),
      ((100 * value) / Math.max(1, summary.count)).toFixed(2),
    ])
  })
  p.notes.push(tr('抽样次数为 {0}。', 'Total draws = {0}.', summary.count))
  const figure = p.finish(a.end)
  return (
    <div className="distribution-chart">
      <FigureView id={id} figure={figure} />
      {!summary.count && (
        <p>{tr('点击手动抽样或开始动态演示', 'Draw a sample or start the simulation.')}</p>
      )}
    </div>
  )
}

function SamplingTable({ summary, population }: { summary: Summary; population: Population }) {
  const tr = useText()

  const { df } = population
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
      {df > 0 && (
        <p>
          {tr('每次抽取 {0} 个观测，计算', 'Draw {0} observations and compute', df + 1)}
          <br />
          <strong>t = (x̄ − μ) / (s / √n)</strong>
        </p>
      )}
    </div>
  )
}

function Distribution({ student }: { student: boolean }) {
  const tr = useText()

  const [initial] = useState(() => initialDemo(student))
  const demo = useUtility((s) => s.demo) ?? initial
  const { population, summary, running, speed, scores } = demo
  const message = useStates((s) => s.messageApi)
  const axis = scores ? tAxis : valueAxis(population)

  function update(changes: Parameters<typeof updateDemo>[1]) {
    try {
      useUtility.setState({ demo: updateDemo(demo, changes) })
    } catch (error) {
      useUtility.setState({ demo: { ...demo, running: false } })
      message?.error(error instanceof Error ? error.message : tr('抽样失败', 'Sampling failed'))
    }
  }
  const tick = useEffectEvent(() => {
    // 页面已切换或用户刚暂停时，不让旧计时器覆盖新的助手操作。
    if (running && useUtility.getState().demo === demo) update({ samples: speed })
  })
  useEffect(() => {
    if (!running) return
    const timer = setInterval(tick, 500)
    return () => clearInterval(timer)
  }, [running])
  return (
    <div className="distribution">
      <div className="distribution-controls">
        <label htmlFor="distribution-mean">
          {tr('总体均值 μ', 'Population mean μ')}
          <InputNumber
            id="distribution-mean"
            aria-label={tr('总体均值', 'Population mean')}
            value={population.mean}
            step={0.1}
            onChange={(v) => update({ mean: v ?? 0 })}
          />
        </label>
        <label htmlFor="distribution-std">
          {tr('总体标准差 σ', 'Population SD σ')}
          <InputNumber
            id="distribution-std"
            aria-label={tr('总体标准差', 'Population SD')}
            value={population.std}
            step={0.1}
            min={0.0001}
            onChange={(v) => update({ std: v ?? 2 })}
          />
        </label>
        {student && (
          <>
            <label htmlFor="distribution-df">
              {tr('自由度 df', 'Degrees of freedom (df)')}
              <InputNumber
                id="distribution-df"
                aria-label={tr('自由度', 'Degrees of freedom')}
                value={population.df}
                min={1}
                max={10000}
                precision={0}
                onChange={(v) => update({ df: v ?? 30 })}
              />
            </label>
            <Radio.Group
              buttonStyle="solid"
              value={scores}
              onChange={(event) => update({ display: event.target.value === true ? 't' : 'mean' })}
              aria-label={tr('展示统计量', 'Statistic to display')}
            >
              <Radio.Button value={true}>{tr('t 值', 't statistic')}</Radio.Button>
              <Radio.Button value={false}>{tr('样本均值', 'Sample mean')}</Radio.Button>
            </Radio.Group>
          </>
        )}
      </div>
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
      <div className="distribution-controls sampling-actions">
        <div>
          <span>{tr('手动抽样', 'Draw')}</span>
          {[1, 10, 100, 1000].map((times) => (
            <button
              type="button"
              className="action-button"
              key={times}
              onClick={() => update({ samples: times })}
            >
              {times} {times === 1 ? tr('次', 'draw') : tr('次', 'draws')}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="distribution-speed">
            {tr('每半秒', 'Draws')}
            <InputNumber
              id="distribution-speed"
              aria-label={tr('每半秒抽样次数', 'Draws per half second')}
              value={speed}
              min={1}
              max={100}
              precision={0}
              onChange={(v) => update({ speed: v ?? 1 })}
            />
            {tr('次', 'per 0.5 s')}
          </label>
          <button
            type="button"
            className="action-button primary"
            onClick={() => update({ running: !running })}
          >
            {running ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
            {running ? tr('暂停', 'Pause') : tr('开始', 'Start')}
          </button>
          <button
            type="button"
            className="action-button"
            disabled={!running && !summary.count}
            onClick={() => update({ reset: true })}
          >
            <Trash2 size={15} aria-hidden />
            {tr('清空数据', 'Clear data')}
          </button>
        </div>
      </div>
    </div>
  )
}

export function NormalDistribution() {
  return <Distribution student={false} />
}
export function TDistribution() {
  return <Distribution student />
}
