import { Form, InputNumber, Select, Space } from 'antd'
import type { LabelLayoutOptionCallbackParams, DefaultLabelFormatterCallbackParams } from 'echarts'

import { chartFor, useChartId } from '../../hooks/useChart'
import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { usePlot } from '../../hooks/usePlot'
import { statisticOptions } from '../../lib/plots/options'
import { lineData, formatPlotValue, type LineOptions } from '../../lib/plots/seriesData'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'
import { SampleFields } from './SampleFields'

export function BasicLinePlot({ stacked = false }: { stacked?: boolean }) {
  const tr = useText()

  const rows = useData((s) => s.dataRows)
  const plotId = useChartId()
  const { plot, formProps } = usePlot<LineOptions>(plotId, generate, {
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
      <FormPanel>
        <Form<LineOptions> className="w-full" layout="vertical" autoComplete="off" {...formProps}>
          <SampleFields stacked={stacked} />
          <Form.Item label={tr('折线统计量和图形设置', 'Line statistic and appearance')}>
            <Space.Compact className="w-full">
              <Form.Item noStyle name="statistic">
                <Select
                  aria-label={tr('统计量', 'Statistic')}
                  className="w-full"
                  options={statisticOptions(tr)}
                />
              </Form.Item>
              <Form.Item noStyle name="smooth">
                <Select
                  aria-label={tr('曲线平滑', 'Line smoothing')}
                  className="w-full"
                  placeholder={tr('曲线平滑', 'Line smoothing')}
                >
                  <Select.Option value={true}>{tr('启用曲线平滑', 'Smooth lines')}</Select.Option>
                  <Select.Option value={false}>
                    {tr('关闭曲线平滑', 'Straight lines')}
                  </Select.Option>
                </Select>
              </Form.Item>
              <Form.Item noStyle name="label">
                <Select
                  aria-label={tr('数据标签', 'Data labels')}
                  className="w-full"
                  placeholder={tr('数据标签', 'Data labels')}
                >
                  <Select.Option value={true}>{tr('显示数据标签', 'Show labels')}</Select.Option>
                  <Select.Option value={false}>{tr('隐藏数据标签', 'Hide labels')}</Select.Option>
                </Select>
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label={tr('Y 轴数值范围', 'Y-axis range')}>
            <Space.Compact className="w-full">
              <Space.Addon className="text-nowrap">{tr('最小值', 'Minimum')}</Space.Addon>
              <Form.Item noStyle name="minY">
                <InputNumber
                  aria-label={tr('Y 轴最小值', 'Y-axis minimum')}
                  className="w-full!"
                  placeholder={tr('默认自动', 'Automatic')}
                />
              </Form.Item>
              <Space.Addon className="text-nowrap">{tr('最大值', 'Maximum')}</Space.Addon>
              <Form.Item noStyle name="maxY">
                <InputNumber
                  aria-label={tr('Y 轴最大值', 'Y-axis maximum')}
                  className="w-full!"
                  placeholder={tr('默认自动', 'Automatic')}
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <PlotActions {...plot} />
        </Form>
      </FormPanel>
      <Plot {...plot} />
    </div>
  )
}
