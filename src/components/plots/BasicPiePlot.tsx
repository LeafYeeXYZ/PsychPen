import { Form, Select } from 'antd'
import type { EChartsOption } from 'echarts'
import { PieChart } from 'echarts/charts'
import { use as registerCharts } from 'echarts/core'

import { useChartId, chartFor } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { usePlot } from '../../hooks/usePlot'
import { pieSlices } from '../../lib/plots/columns'
import { pieLabels } from '../../lib/plots/options'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'
import { VariableSelect } from '../widgets/VariableSelect'

registerCharts(PieChart)

type Option = {
  /** 变量 */
  variable: string
  /** 自定义标签 */
  labels?: string[]
  /** 自定义图例 */
  label: keyof typeof pieLabels
}

export function BasicPiePlot() {
  const dataRows = useData((state) => state.dataRows)
  const plotId = useChartId()
  function generate(values: Option) {
    const { variable, labels, label } = values
    const chart = chartFor(document.getElementById(plotId))
    const compact = chart.getWidth() < 520
    const formatter = pieLabels[label].formatter
    const option: EChartsOption = {
      legend: {
        orient: compact ? 'horizontal' : 'vertical',
        left: compact ? 'center' : 'left',
        bottom: 0,
      },
      series: [
        {
          type: 'pie',
          radius: compact ? '42%' : '50%',
          labelLine: compact ? { length: 8, length2: 5 } : {},
          label: {
            show: true,
            formatter: compact ? formatter.replace(': ', '\n') : formatter,
            ...(compact && {
              alignTo: 'edge',
              edgeDistance: 4,
              distanceToLabelLine: 3,
              lineHeight: 16,
            }),
          },
          data: pieSlices(dataRows, variable, labels),
          emphasis: {
            itemStyle: {
              shadowBlur: 10,
              shadowOffsetX: 0,
              shadowColor: 'rgba(0, 0, 0, 0.5)',
            },
          },
        },
      ],
    }
    chart.setOption(option, true)
  }

  const { plot, formProps } = usePlot<Option>(plotId, generate, {
    label: 'percent',
  })

  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option> {...formProps} className="w-full" layout="vertical" autoComplete="off">
          <Form.Item
            name="variable"
            label="变量"
            rules={[{ required: true, message: '请选择变量' }]}
          >
            <VariableSelect placeholder="请选择变量" kind="group" />
          </Form.Item>
          <Form.Item name="label" label="图例" rules={[{ required: true, message: '请选择图例' }]}>
            <Select
              className="w-full"
              placeholder="请选择图例"
              options={Object.entries(pieLabels).map(([value, { label }]) => ({
                label,
                value,
              }))}
            />
          </Form.Item>
          <Form.Item name="labels" label="自定义标签（数值升序，文本按中文自然顺序）">
            <Select className="w-full" mode="tags" placeholder="默认为属性值" />
          </Form.Item>
          <PlotActions {...plot} />
        </Form>
      </FormPanel>

      <Plot {...plot} />
    </div>
  )
}
