import { Form, Select, Space } from 'antd'
import type { EChartsOption, SeriesOption } from 'echarts'

import { useChartId, chartFor } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { useText } from '../../hooks/useLanguage'
import { usePlot } from '../../hooks/usePlot'
import { regressionLabels } from '../../lib/plots/options'
import { fitScatter, scatterPoints } from '../../lib/plots/scatterFit'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'
import { ScatterFields, dotSizes, type ScatterOptions } from './ScatterFields'

type Option = ScatterOptions & {
  /** 回归类型 */
  regression: keyof ReturnType<typeof regressionLabels>
  /** 是否显示回归公式 */
  formula: boolean
}

export function BasicScatterPlot() {
  const tr = useText()

  const dataRows = useData((state) => state.dataRows)
  const plotId = useChartId()
  function generate(values: Option) {
    const { xVar, yVar, xLabel, yLabel, regression, formula } = values
    const points = scatterPoints(dataRows, xVar, yVar, regression)
    const chart = chartFor(document.getElementById(plotId))
    const series: SeriesOption[] = [{ type: 'scatter', symbolSize: values.dotSize, data: points }]
    if (regression !== 'none') {
      const fit = fitScatter(points, regression)
      series.push({
        name: 'line',
        type: 'line',
        data: fit.points,
        smooth: true,
        // 只给末点创建公式标签，避免数万条记录时逐点排版。
        symbol: formula
          ? (_, { dataIndex }) => (dataIndex === fit.points.length - 1 ? 'circle' : 'none')
          : 'none',
        symbolSize: 0.1,
        showSymbol: formula,
        label: {
          show: formula,
          formatter: fit.expression,
          overflow: 'break',
          lineHeight: 18,
          fontSize: 14,
        },
        labelLayout: () => ({
          x: '50%',
          y: 8,
          align: 'center',
          verticalAlign: 'top',
          width: chart.getWidth() - 24,
        }),
      })
    }
    const option: EChartsOption = {
      grid: formula ? { top: 88 } : {},
      xAxis: {
        name: xLabel || xVar,
        nameLocation: 'middle',
        scale: true,
        axisLabel: { hideOverlap: true },
        nameGap: 25,
      },
      yAxis: {
        name: yLabel || yVar,
        nameLocation: 'middle',
        scale: true,
        axisLabel: { hideOverlap: true },
        nameGap: 35,
        // ECharts 有背景色时才将留白计入轴名尺寸，避免长刻度与轴名相贴。
        nameTextStyle: { backgroundColor: 'transparent', padding: [0, 0, 8, 0] },
      },
      series,
    }
    chart.setOption(option, true)
  }

  const { plot, formProps } = usePlot<Option>(plotId, generate, {
    dotSize: dotSizes.scatter,
    regression: 'none',
    formula: false,
  })

  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option> {...formProps} className="w-full" layout="vertical" autoComplete="off">
          <ScatterFields kind="scatter" />
          <Form.Item label={tr('回归线类型与通项公式', 'Trend line and equation')}>
            <Space.Compact block>
              <Form.Item
                name="regression"
                noStyle
                rules={[
                  { required: true, message: tr('请选择回归类型', 'Select a regression type') },
                ]}
              >
                <Select
                  aria-label={tr('回归线类型', 'Trend line type')}
                  options={Object.entries(regressionLabels(tr)).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
              </Form.Item>
              <Form.Item
                name="formula"
                noStyle
                rules={[
                  {
                    required: true,
                    message: tr('请选择是否显示公式', 'Choose whether to display the equation'),
                  },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (getFieldValue('regression') === 'none' && value) {
                        return Promise.reject(
                          tr(
                            '如果要显示公式，请选择回归线类型',
                            'Select a trend line to show its equation',
                          ),
                        )
                      }
                      return Promise.resolve()
                    },
                  }),
                ]}
              >
                <Select aria-label={tr('显示回归公式', 'Show regression equation')}>
                  <Select.Option value={true}>{tr('显示公式', 'Show equation')}</Select.Option>
                  <Select.Option value={false}>{tr('不显示公式', 'Hide equation')}</Select.Option>
                </Select>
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
