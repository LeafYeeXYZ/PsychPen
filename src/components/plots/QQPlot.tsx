import { Form, InputNumber, Select, Space } from 'antd'
import type { EChartsOption } from 'echarts'

import { useChartId, chartFor } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { useText } from '../../hooks/useLanguage'
import { usePlot } from '../../hooks/usePlot'
import { numericColumns } from '../../lib/calculates/groups'
import { qqDotCount } from '../../lib/plots/columns'
import { normalAxis, maxQQDots } from '../../lib/plots/options'
import { quantile, standardize } from '../../lib/statistics/base'
import { p2z, z2p } from '../../lib/statistics/distribution/z'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'
import { ScatterFields, dotSizes, type ScatterOptions } from './ScatterFields'

type Option = ScatterOptions & { standardize: boolean; dotCount: number }

const DEFAULT_DOT_COUNT = 50

export function QQPlot() {
  const tr = useText()

  const dataRows = useData((state) => state.dataRows)
  const plotId = useChartId()
  function generate(values: Option) {
    const { xVar, yVar, xLabel, yLabel, standardize: std, dotCount } = values
    const vars = [xVar, yVar].filter((name) => name !== normalAxis)
    const columns = numericColumns(dataRows, vars)
    if (columns[0].length < 2)
      throw new Error(
        tr('Q-Q 图至少需要两条有效记录', 'A Q–Q plot requires at least two valid cases.'),
      )
    const sample = (name: string) => {
      if (name === normalAxis) return null
      const column = columns[vars.indexOf(name)]
      const sampleValues = std ? standardize(column) : column
      if (!sampleValues.every(Number.isFinite))
        throw new Error(
          tr(
            '标准化要求变量的标准差大于零',
            'Standardization requires a positive standard deviation.',
          ),
        )
      return sampleValues.toSorted((a, b) => a - b)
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
        name: xLabel || (xVar === normalAxis ? tr('标准正态分布', 'Standard normal') : xVar),
        nameLocation: 'middle',
        nameGap: 25,
        min: xMin,
        max: xMax,
      },
      yAxis: {
        name: yLabel || (yVar === normalAxis ? tr('标准正态分布', 'Standard normal') : yVar),
        nameLocation: 'middle',
        nameGap: 35,
        min: yMin,
        max: yMax,
      },
      aria: { enabled: true },
      series: [
        { type: 'scatter', data, symbolSize: values.dotSize },
        {
          type: 'line',
          data: [
            [xMin, yMin],
            [xMax, yMax],
          ],
          showSymbol: false,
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
            <Form.Item label={tr('数据标准化和取点数', 'Standardization and quantiles')}>
              <Space.Compact block>
                <Form.Item name="standardize" noStyle>
                  <Select
                    aria-label={tr('标准化', 'Standardize')}
                    className="w-full"
                    placeholder={tr('标准化', 'Standardize')}
                    options={[
                      { label: tr('标准化数据', 'Standardize'), value: true },
                      { label: tr('不标准化数据', 'Original scale'), value: false },
                    ]}
                  />
                </Form.Item>
                <Space.Addon className="text-nowrap">{tr('取', 'Plot')}</Space.Addon>
                <Form.Item
                  name="dotCount"
                  noStyle
                  rules={[{ required: true, message: tr('请输入取点数', 'Enter a point count') }]}
                >
                  <InputNumber
                    aria-label={tr('分位点数', 'Quantile count')}
                    min={4}
                    step={1}
                    precision={0}
                    max={maxQQDots}
                  />
                </Form.Item>
                <Space.Addon className="text-nowrap">{tr('个点', 'points')}</Space.Addon>
              </Space.Compact>
            </Form.Item>
          </ScatterFields>
          <p className="field-note">
            {tr(
              '横纵坐标轴的最高/低值为正/负3标准差所对应的值',
              'Axes span three standard deviations on either side of the mean.',
            )}
          </p>
          <p className="field-note">
            {tr(
              '默认按两轴共同有效的记录数取点，最少 4 点，最多 1000 点',
              'The default uses the number of complete pairs, from 4 to 1,000 points.',
            )}
          </p>
          <PlotActions {...plot} />
        </Form>
      </FormPanel>

      <Plot {...plot} />
    </div>
  )
}
