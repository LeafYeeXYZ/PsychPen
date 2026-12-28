import type { BarSeriesOption, CustomSeriesOption, EChartsOption } from 'echarts'
import { CustomChart } from 'echarts/charts'
import { use as registerCharts } from 'echarts/core'

import { useStates } from '../../hooks/useStates'
import { tx } from '../../lib/locale'
import {
  barData,
  formatPlotValue,
  type BasicBarOptions,
  type GroupedBarOptions,
} from '../../lib/plots/seriesData'
import type { DataRow } from '../../types'

registerCharts(CustomChart)

export function barOptions(
  rows: DataRow[],
  values: BasicBarOptions | GroupedBarOptions,
): EChartsOption {
  const grouped = 'group' in values
  const { x, xLabel, yLabel, series } = barData(rows, values)
  const { label, error } = values
  const columns = series.map<BarSeriesOption>(({ name, bars }) => ({
    type: 'bar',
    name,
    data: bars.map((bar) => bar.mean),
    label: {
      show: label !== 'none',
      formatter: ({ dataIndex }) => {
        const bar = bars[dataIndex]
        if (label === 'mean') return tx('均值: {0}', 'Mean: {0}', formatPlotValue(bar.mean))
        if (label === 'std') return tx('标准差: {0}', 'SD: {0}', formatPlotValue(bar.sd))
        return tx(
          '均值: {0}\n标准差: {1}',
          'Mean: {0}\nSD: {1}',
          formatPlotValue(bar.mean),
          formatPlotValue(bar.sd),
        )
      },
      ...(grouped && {
        rotate: 90,
        align: 'left',
        verticalAlign: 'middle',
        position: 'insideBottom',
        distance: 15,
      }),
    },
    labelLayout: { hideOverlap: true },
    emphasis: { label: { show: true } },
  }))
  const errors = !error
    ? []
    : series.map<CustomSeriesOption>(({ name, bars }, index) => ({
        type: 'custom',
        name,
        zlevel: 2,
        silent: true,
        // 单个观测没有样本标准差。用实际上下界参与坐标轴缩放，避免负向误差棒被裁切。
        data: bars.flatMap(({ mean, sd }, i) =>
          sd === undefined ? [] : [[i, mean - error * sd, mean + error * sd]],
        ),
        encode: { x: 0, y: [1, 2] },
        renderItem(_, api) {
          const visible = api.currentSeriesIndices().filter((i) => i < columns.length)
          const layout = api.barLayout({ count: visible.length })?.[visible.indexOf(index)]
          if (!layout) return
          const xValue = api.value(0)
          const [xPos, low] = api.coord([xValue, api.value(1)])
          const [, high] = api.coord([xValue, api.value(2)])
          const center = xPos + layout.offsetCenter
          const half = Math.min(15, layout.width / 4)
          const style = { stroke: useStates.getState().isDarkMode ? '#e2e8f0' : '#172554' }
          return {
            type: 'group',
            children: [
              {
                type: 'line',
                shape: { x1: center - half, x2: center + half, y1: high, y2: high },
                style,
              },
              {
                type: 'line',
                shape: { x1: center - half, x2: center + half, y1: low, y2: low },
                style,
              },
              { type: 'line', shape: { x1: center, x2: center, y1: low, y2: high }, style },
            ],
          }
        },
      }))
  const baseOption: EChartsOption = {
    xAxis: { type: 'category', name: xLabel, nameLocation: 'middle', nameGap: 30, data: x },
    yAxis: {
      type: 'value',
      name: yLabel,
      nameLocation: 'middle',
      nameGap: 35,
      max: values.maxY ?? undefined,
      min: grouped ? (values.minY ?? undefined) : undefined,
    },
    tooltip: { trigger: 'item', renderMode: 'richText', confine: true },
    legend: { show: grouped, data: series.map((s) => s.name), top: 20 },
    series: [...columns, ...errors],
  }
  if (grouped || label === 'none') return baseOption
  // 按每个类目可用宽度切换排版，调整窗口宽度后也能重新布局。
  return {
    ...baseOption,
    media: [
      {
        query: { maxWidth: x.length * 150 + 80 },
        option: { series: [{ type: 'bar', label: { rotate: 90 } }] },
      },
      { option: { series: [{ type: 'bar', label: { rotate: 0 } }] } },
    ],
  }
}
