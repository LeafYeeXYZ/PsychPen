import { InputNumber, Radio } from 'antd'
import { Pause, Play, Trash2 } from 'lucide-react'
import { useEffect, useEffectEvent, useState } from 'react'

import { chartFor, useChartId } from '../../hooks/useChart'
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

function Histogram({
  summary,
  population,
  scores,
}: {
  summary: Summary
  population: Population
  scores: boolean
}) {
  const id = useChartId()
  const dark = useStates((s) => s.isDarkMode)
  const label = scores ? 't 值' : population.df ? '样本均值' : '观测值'
  useEffect(() => {
    const chart = chartFor(document.getElementById(id))
    const ranges = intervals(scores ? tAxis : valueAxis(population))
    const counts = scores ? summary.scores : summary.values
    const ink = dark ? '#dbeafe' : '#172554'
    const blue = dark ? '#93c5fd' : '#1d4ed8'
    const axis = {
      axisLabel: { color: ink, hideOverlap: true },
      axisLine: { lineStyle: { color: ink } },
      axisTick: { alignWithLabel: true },
    }
    chart.setOption({
      animationDuration: 200,
      animationDurationUpdate: 200,
      grid: { left: 45, right: 15, top: 32, bottom: 55 },
      tooltip: { trigger: 'item', renderMode: 'richText' },
      xAxis: {
        ...axis,
        type: 'category',
        data: ranges.map((r) => r.label),
        name: label,
        nameLocation: 'middle',
        nameGap: 30,
      },
      yAxis: {
        ...axis,
        type: 'value',
        name: '频数',
        minInterval: 1,
        splitLine: { lineStyle: { color: dark ? '#334155' : '#dbeafe' } },
      },
      series: [
        {
          type: 'bar',
          barWidth: '98%',
          itemStyle: { color: blue + '66' },
          label: {
            show: true,
            position: 'top',
            color: ink,
            formatter: ({ value }: { value: number }) => (value ? String(value) : ''),
          },
          labelLayout: { hideOverlap: true },
          data: counts.map((value, i) => ({
            value,
            tooltip: {
              formatter:
                ranges[i].range +
                '\n' +
                value +
                ' 次 · ' +
                ((100 * value) / Math.max(summary.count, 1)).toFixed(2) +
                '%',
            },
          })),
        },
        {
          type: 'line',
          data: counts,
          smooth: 0.35,
          showSymbol: false,
          lineStyle: { color: blue },
          silent: true,
        },
      ],
    })
  }, [id, summary, dark, population, scores, label])
  return (
    <div className="distribution-chart">
      <div
        id={id}
        className="h-full w-full"
        role="img"
        aria-label={label + '频数分布，共 ' + summary.count + ' 次抽样'}
      />
      {!summary.count && <p>点击手动抽样或开始动态演示</p>}
    </div>
  )
}

function SamplingTable({ summary, population }: { summary: Summary; population: Population }) {
  const { df } = population
  const rows = samplingRows(summary, population)
  return (
    <div className="sampling-summary">
      <table className="three-line-table">
        <thead>
          <tr>
            <th scope="col">统计量</th>
            <th scope="col">数值</th>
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
          每次抽取 {df + 1} 个观测，计算
          <br />
          <strong>t = (x̄ − μ) / (s / √n)</strong>。
        </p>
      )}
    </div>
  )
}

function Distribution({ student }: { student: boolean }) {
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
      message?.error(error instanceof Error ? error.message : '抽样失败')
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
          总体均值 μ
          <InputNumber
            id="distribution-mean"
            aria-label="总体均值"
            value={population.mean}
            step={0.1}
            onChange={(v) => update({ mean: v ?? 0 })}
          />
        </label>
        <label htmlFor="distribution-std">
          总体标准差 σ
          <InputNumber
            id="distribution-std"
            aria-label="总体标准差"
            value={population.std}
            step={0.1}
            min={0.0001}
            onChange={(v) => update({ std: v ?? 2 })}
          />
        </label>
        {student && (
          <>
            <label htmlFor="distribution-df">
              自由度 df
              <InputNumber
                id="distribution-df"
                aria-label="自由度"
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
              aria-label="展示统计量"
            >
              <Radio.Button value={true}>t 值</Radio.Button>
              <Radio.Button value={false}>样本均值</Radio.Button>
            </Radio.Group>
          </>
        )}
      </div>
      <div className="distribution-content">
        <SamplingTable summary={summary} population={population} />
        <Histogram summary={summary} population={population} scores={scores} />
      </div>
      <p className="sampling-note">
        横轴刻度为区间中心，组距为 {Number(axis.width.toPrecision(4))}
        。首尾两组包含超出范围的观测，指向柱形查看区间和占比。
      </p>
      <div className="distribution-controls sampling-actions">
        <div>
          <span>手动抽样</span>
          {[1, 10, 100, 1000].map((times) => (
            <button
              type="button"
              className="action-button"
              key={times}
              onClick={() => update({ samples: times })}
            >
              {times} 次
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="distribution-speed">
            每半秒
            <InputNumber
              id="distribution-speed"
              aria-label="每半秒抽样次数"
              value={speed}
              min={1}
              max={100}
              precision={0}
              onChange={(v) => update({ speed: v ?? 1 })}
            />
            次
          </label>
          <button
            type="button"
            className="action-button primary"
            onClick={() => update({ running: !running })}
          >
            {running ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
            {running ? '暂停' : '开始'}
          </button>
          <button
            type="button"
            className="action-button"
            disabled={!running && !summary.count}
            onClick={() => update({ reset: true })}
          >
            <Trash2 size={15} aria-hidden />
            清空数据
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
