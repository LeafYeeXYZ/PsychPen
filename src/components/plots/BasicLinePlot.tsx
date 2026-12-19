import { Form, InputNumber, Select, Space } from 'antd'
import type { LabelLayoutOptionCallbackParams, DefaultLabelFormatterCallbackParams } from 'echarts'

import { chartFor, useChartId } from '../../hooks/useChart'
import { useData } from '../../hooks/useData'
import { usePlot } from '../../hooks/usePlot'
import { statisticOptions } from '../../lib/plots/options'
import { lineData, formatPlotValue, type LineOptions } from '../../lib/plots/seriesData'
import { Plot, PlotActions } from '../widgets/Plot'
import { SampleFields } from './SampleFields'

export function BasicLinePlot({ stacked = false }: { stacked?: boolean }) {
  const rows = useData((s) => s.dataRows)
  const plotId = useChartId()
  const { rendered, formProps } = usePlot<LineOptions>(plotId, generate, {
    type: 'independent',
    statistic: 'mean',
    smooth: false,
    label: true,
  })

  function generate(values: LineOptions) {
    const { x, xLabel, yLabel, series } = lineData(rows, values)
    // 将每个横轴位置最低的标签移到点下方，其余标签由图表避让。
    const below =
      stacked && values.label && series.length > 1
        ? x.map((_, column) => {
            let index = -1
            let low = Infinity
            series.forEach(({ data }, i) => {
              const value = data[column]
              if (value !== null && value < low) {
                index = i
                low = value
              }
            })
            return index
          })
        : []
    chartFor(document.getElementById(plotId)).setOption(
      {
        xAxis: { type: 'category', name: xLabel, nameLocation: 'middle', nameGap: 30, data: x },
        yAxis: {
          type: 'value',
          name: yLabel,
          nameLocation: 'middle',
          nameGap: 35,
          min: values.minY,
          max: values.maxY,
        },
        legend: { show: stacked, data: series.map((s) => s.name) },
        tooltip: { trigger: 'axis', renderMode: 'richText', confine: true },
        series: series.map(({ name, data }, index) => ({
          type: 'line',
          name,
          data,
          smooth: values.smooth,
          label: {
            show: values.label,
            color: stacked ? 'inherit' : undefined,
            formatter: ({ dataIndex }: DefaultLabelFormatterCallbackParams) =>
              formatPlotValue(data[dataIndex]),
          },
          labelLayout: ({ dataIndex, rect, labelRect }: LabelLayoutOptionCallbackParams) => ({
            hideOverlap: true,
            dy:
              dataIndex !== undefined && below[dataIndex] === index
                ? rect.height + labelRect.height + 10
                : 0,
          }),
          emphasis: { label: { show: true } },
        })),
      },
      true,
    )
  }

  return (
    <div className="component-main">
      <div className="component-form">
        <Form<LineOptions>
          className="w-full overflow-auto py-4"
          layout="vertical"
          autoComplete="off"
          {...formProps}
        >
          <SampleFields stacked={stacked} />
          <Form.Item label="折线统计量和图形设置">
            <Space.Compact className="w-full">
              <Form.Item noStyle name="statistic">
                <Select className="w-full" options={statisticOptions} />
              </Form.Item>
              <Form.Item noStyle name="smooth">
                <Select className="w-full" placeholder="曲线平滑">
                  <Select.Option value={true}>启用曲线平滑</Select.Option>
                  <Select.Option value={false}>关闭曲线平滑</Select.Option>
                </Select>
              </Form.Item>
              <Form.Item noStyle name="label">
                <Select className="w-full" placeholder="数据标签">
                  <Select.Option value={true}>显示数据标签</Select.Option>
                  <Select.Option value={false}>隐藏数据标签</Select.Option>
                </Select>
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="Y轴数值范围">
            <Space.Compact className="w-full">
              <Space.Addon className="text-nowrap">Y轴最小为</Space.Addon>
              <Form.Item noStyle name="minY">
                <InputNumber className="w-full!" placeholder="默认自动" />
              </Form.Item>
              <Space.Addon className="text-nowrap">Y轴最大为</Space.Addon>
              <Form.Item noStyle name="maxY">
                <InputNumber className="w-full!" placeholder="默认自动" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <PlotActions plotId={plotId} rendered={rendered} />
        </Form>
      </div>
      <Plot plotId={plotId} rendered={rendered} />
    </div>
  )
}
