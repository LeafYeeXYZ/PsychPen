import { Form } from 'antd'
import { BoxplotChart } from 'echarts/charts'
import { use as registerCharts } from 'echarts/core'

import { chartFor, useChartId } from '../../hooks/useChart'
import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { usePlot } from '../../hooks/usePlot'
import { boxSummary } from '../../lib/calculates/boxPlot'
import { splitGroups } from '../../lib/calculates/groups'
import { selectedColumns, type Samples } from '../../lib/plots/seriesData'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'
import { SampleFields } from './SampleFields'

registerCharts(BoxplotChart)

export function BasicBoxPlot() {
  const tr = useText()

  const rows = useData((s) => s.dataRows)
  const plotId = useChartId()
  const { plot, formProps } = usePlot<Samples>(plotId, generate, { type: 'peer' })
  function generate(values: Samples) {
    const { xLabel, yLabel } = values
    const { variables, group: groupVar } = selectedColumns(values)
    const dataVar = variables[0]
    if (dataVar === groupVar)
      throw new Error(
        tr(
          '请选择不同的数据变量和分组变量',
          'Choose different columns for the data and grouping variables.',
        ),
      )
    const { groups, data } = groupVar
      ? splitGroups(rows, dataVar, groupVar)
      : {
          groups: variables,
          data: variables.map((name) =>
            rows.map((row) => row[name]).filter((value) => typeof value === 'number'),
          ),
        }
    const summaries = data.map(boxSummary)
    const chart = chartFor(document.getElementById(plotId))
    chart.setOption(
      {
        animation: false,
        aria: { enabled: true },
        tooltip: { trigger: 'item', renderMode: 'richText' },
        grid: { left: '10%', right: '6%', top: 54, bottom: 75, containLabel: true },
        xAxis: {
          type: 'category',
          data: groups,
          name: xLabel?.trim() || groupVar || tr('变量', 'Variable'),
          nameLocation: 'middle',
          nameGap: 38,
          axisLabel: { width: 114, overflow: 'truncate', hideOverlap: true },
        },
        yAxis: {
          type: 'value',
          name: yLabel?.trim() || (groupVar ? dataVar : tr('数值', 'Value')),
          scale: true,
        },
        series: [
          {
            type: 'boxplot',
            name: tr('箱线图', 'Box plot'),
            data: summaries.map((s) => s.box),
            boxWidth: [10, 52],
            itemStyle: {
              color: 'rgba(96,165,250,0.28)',
              borderColor: '#3b82f6',
              borderWidth: 1.8,
            },
          },
          {
            type: 'scatter',
            name: tr('离群值', 'Outliers'),
            symbolSize: 7,
            itemStyle: { color: '#f97316' },
            data: summaries.flatMap((s, index) => s.outliers.map((value) => [index, value])),
          },
        ],
      },
      { notMerge: true },
    )
  }
  return (
    <div className="component-main">
      <FormPanel>
        <Form<Samples> className="w-full" layout="vertical" autoComplete="off" {...formProps}>
          <SampleFields xDefault={tr('变量', 'Variable')} yDefault={tr('数值', 'Value')} />
          <p className="text-sm text-[var(--muted)]">
            {tr(
              '箱中横线表示中位数，橙色圆点标记超出 1.5 倍四分位距界限的观测',
              'The line marks the median. Orange dots are observations beyond the 1.5 × IQR fences.',
            )}
          </p>
          <PlotActions {...plot} />
        </Form>
      </FormPanel>
      <Plot {...plot} />
    </div>
  )
}
