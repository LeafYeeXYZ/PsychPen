import { ColorPicker, Form, InputNumber, Select, Space } from 'antd'
import type { Color } from 'antd/es/color-picker'
import { ParallelChart } from 'echarts/charts'
import { ParallelComponent } from 'echarts/components'
import { use as registerCharts } from 'echarts/core'

import { useChartId, chartFor } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { useText } from '../../hooks/useLanguage'
import { usePlot } from '../../hooks/usePlot'
import { numericValue } from '../../lib/checkers'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'
import { VariableSelect } from '../widgets/VariableSelect'

registerCharts([ParallelChart, ParallelComponent])

type Option = {
  /** 变量 */
  variables: string[]
  /** 标签 */
  labels?: string[]
  /** 线粗细 */
  lineWidth: number
  /** 线颜色 */
  lineColor: Color | string
}

export function ParallelLinePlot() {
  const tr = useText()

  const dataCols = useData((state) => state.dataCols)
  const dataRows = useData((state) => state.dataRows)
  const plotId = useChartId()
  function generate(values: Option) {
    const { variables, labels, lineWidth, lineColor } = values
    const filteredRows = dataRows.filter((row) =>
      variables.every((variable) => typeof row[variable] !== 'undefined'),
    )
    if (!filteredRows.length)
      throw new Error(tr('没有可绘制的完整记录', 'No complete cases to plot.'))
    const numeric = variables.map(
      (variable) => dataCols.find((col) => col.name === variable)?.type === '等距或等比数据',
    )
    const chart = chartFor(document.getElementById(plotId))
    chart.setOption(
      {
        parallelAxis: variables.map((variable, index) => ({
          dim: index,
          name: labels?.[index] || variable,
          type: numeric[index] ? 'value' : 'category',
          data: numeric[index]
            ? undefined
            : [...new Set(filteredRows.map((row) => String(row[variable])))],
        })),
        series: {
          type: 'parallel',
          lineStyle: {
            width: lineWidth,
            color: typeof lineColor === 'string' ? lineColor : lineColor.toRgbString(),
          },
          data: filteredRows.map((row) =>
            variables.map((variable, index) => {
              if (numeric[index]) {
                return numericValue(row[variable])
              }
              return String(row[variable])
            }),
          ),
        },
      },
      true,
    )
  }

  const { plot, formProps } = usePlot<Option>(plotId, generate, {
    lineWidth: 2,
    lineColor: '#ffa0a0',
  })

  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option> {...formProps} className="w-full" layout="vertical" autoComplete="off">
          <Form.Item
            label={tr('变量（按 X 轴顺序多选）', 'Variables in X-axis order')}
            name="variables"
            rules={[
              {
                required: true,
                type: 'array',
                min: 2,
                message: tr('请至少选择两个变量', 'Select at least two variables.'),
              },
            ]}
          >
            <VariableSelect
              placeholder={tr('请选择变量', 'Select variables')}
              mode="multiple"
              kind="all"
            />
          </Form.Item>
          <Form.Item
            label={tr('变量标签（默认使用变量名）', 'Labels (default to variable names)')}
            name="labels"
            rules={[
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value?.length) {
                    return Promise.resolve()
                  }
                  if (value.length !== getFieldValue('variables')?.length) {
                    return Promise.reject(
                      new Error(tr('标签数量必须与变量数量相同', 'Enter one label per variable.')),
                    )
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <Select
              className="w-full"
              placeholder={tr('请输入变量标签', 'Enter variable labels')}
              mode="tags"
            />
          </Form.Item>
          <Form.Item label={tr('线宽度和颜色', 'Line width and color')}>
            <Space.Compact block>
              <Form.Item name="lineWidth" noStyle>
                <InputNumber
                  aria-label={tr('线宽', 'Line width')}
                  mode="spinner"
                  className="w-full!"
                  min={1}
                  max={10}
                  step={1}
                />
              </Form.Item>
              <Space.Addon className="text-nowrap">px</Space.Addon>
              <Form.Item name="lineColor" noStyle>
                <ColorPicker
                  aria-label={tr('线条颜色', 'Line color')}
                  className="w-full"
                  showText
                  format="hex"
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
