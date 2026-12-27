import { Form, InputNumber, Select, Space } from 'antd'
import type { EChartsOption } from 'echarts'

import { useChartId, chartFor } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { usePlot } from '../../hooks/usePlot'
import { numericColumns } from '../../lib/calculates/groups'
import { qqDotCount } from '../../lib/plots/columns'
import { normalAxis, maxQQDots } from '../../lib/plots/options'
import { p2z, quantile, sort, standardize, z2p } from '../../lib/statistics'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'
import { ScatterFields, dotSizes, type ScatterOptions } from './ScatterFields'

type Option = ScatterOptions & { standardize: boolean; dotCount: number }

const DEFAULT_DOT_COUNT = 50

export function QQPlot() {
  const dataRows = useData((state) => state.dataRows)
  const plotId = useChartId()
  function generate(values: Option) {
    const { xVar, yVar, xLabel, yLabel, standardize: std, dotCount } = values
    const vars = [xVar, yVar].filter((name) => name !== normalAxis)
    const columns = numericColumns(dataRows, vars)
    if (columns[0].length < 2) throw new Error('Q-Q 图至少需要两条有效记录')
    const sample = (name: string) => {
      if (name === normalAxis) return null
      const column = columns[vars.indexOf(name)]
      const sampleValues = std ? standardize(column) : column
      if (!sampleValues.every(Number.isFinite)) throw new Error('标准化要求变量的标准差大于零')
      return sort(sampleValues)
    }
    const xData = sample(xVar),
      yData = sample(yVar)
    const data = Array.from({ length: dotCount }, (_, i) => {
      const q = (i + 1) * (1 / (dotCount + 1))
      return [xData ? quantile(xData, q, true) : p2z(q), yData ? quantile(yData, q, true) : p2z(q)]
    })
    const chart = chartFor(document.getElementById(plotId))
    function bounds(column: number[] | null) {
      if (!column || std) return [-3, 3]
      const lower = quantile(column, z2p(-3), true)
      const upper = quantile(column, z2p(3), true)
      const rounded = [+lower.toFixed(2), +upper.toFixed(2)]
      return rounded[0] === rounded[1] ? [lower, upper] : rounded
    }
    const [xMin, xMax] = bounds(xData)
    const [yMin, yMax] = bounds(yData)
    const option: EChartsOption = {
      xAxis: {
        name: xLabel || (xVar === normalAxis ? '标准正态分布' : xVar),
        nameLocation: 'middle',
        nameGap: 25,
        min: xMin,
        max: xMax,
      },
      yAxis: {
        name: yLabel || (yVar === normalAxis ? '标准正态分布' : yVar),
        nameLocation: 'middle',
        nameGap: 35,
        min: yMin,
        max: yMax,
      },
      dataset: [
        {
          source: data,
        },
        {
          source: [
            [xMin, yMin],
            [xMax, yMax],
          ],
        },
      ],
      series: [
        {
          type: 'scatter',
          datasetIndex: 0,
          symbolSize: values.dotSize,
        },
        {
          type: 'line',
          datasetIndex: 1,
        },
      ],
    }
    chart.setOption(option, true)
  }

  const { plot, formProps } = usePlot<Option>(plotId, generate, {
    dotSize: dotSizes.qq,
    dotCount: DEFAULT_DOT_COUNT,
    standardize: false,
  })

  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          {...formProps}
          className="w-full"
          layout="vertical"
          autoComplete="off"
          onValuesChange={(change: Partial<Option>, all: Option) => {
            if ('xVar' in change || 'yVar' in change) {
              formProps.form.setFieldValue('dotCount', qqDotCount(dataRows, all.xVar, all.yVar))
            }
          }}
        >
          <ScatterFields kind="qq">
            <Form.Item label="数据标准化和取点数">
              <Space.Compact block>
                <Form.Item name="standardize" noStyle>
                  <Select
                    aria-label="标准化"
                    className="w-full"
                    placeholder="标准化"
                    options={[
                      { label: '标准化数据', value: true },
                      { label: '不标准化数据', value: false },
                    ]}
                  />
                </Form.Item>
                <Space.Addon className="text-nowrap">取</Space.Addon>
                <Form.Item
                  name="dotCount"
                  noStyle
                  rules={[{ required: true, message: '请输入取点数' }]}
                >
                  <InputNumber
                    aria-label="分位点数"
                    min={4}
                    step={1}
                    precision={0}
                    max={maxQQDots}
                  />
                </Form.Item>
                <Space.Addon className="text-nowrap">个点</Space.Addon>
              </Space.Compact>
            </Form.Item>
          </ScatterFields>
          <p className="field-note">横纵坐标轴的最高/低值为正/负3标准差所对应的值</p>
          <p className="field-note">默认按两轴共同有效的记录数取点，最少 4 点，最多 1000 点</p>
          <PlotActions {...plot} />
        </Form>
      </FormPanel>

      <Plot {...plot} />
    </div>
  )
}
