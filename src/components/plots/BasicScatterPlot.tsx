import { Form, Input, InputNumber, Select, Space } from 'antd'
import type { EChartsOption } from 'echarts'
import ecStat from 'echarts-stat'
import { registerTransform } from 'echarts/core'
import { useState } from 'react'

import { useChartId, chartFor } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { sleep } from '../../lib/utils.ts'
import { Plot, PlotActions } from '../widgets/Plot'
import { VariableSelect } from '../widgets/VariableSelect'

const REGRESSION_TYPES = [
  { value: 'linear', label: '线性回归' },
  { value: 'exponential', label: '指数回归' },
  { value: 'logarithmic', label: '对数回归' },
  { value: 'polynomial', label: '多项式回归' },
  { value: 'none', label: '不绘制回归线' },
]

type Option = {
  /** X轴变量 */
  xVar: string
  /** Y轴变量 */
  yVar: string
  /** 自定义 x轴 标签 */
  xLabel?: string
  /** 自定义 y轴 标签 */
  yLabel?: string
  /** 自定义点大小 */
  dotSize?: number
  /** 回归类型 */
  regression: string // 'linear' | 'exponential' | 'logarithmic' | 'polynomial' | 'none'
  /** 是否显示回归公式 */
  formula: boolean
}

export function BasicScatterPlot() {
  const dataRows = useData((state) => state.dataRows)
  const isLargeData = useData((state) => state.isLargeData)
  const isDarkMode = useStates((state) => state.isDarkMode)
  const messageApi = useStates((state) => state.messageApi)
  // 图形设置相关
  const [disabled, setDisabled] = useState<boolean>(false)
  const [rendered, setRendered] = useState<boolean>(false)
  const plotId = useChartId()
  const handleFinish = async (values: Option) => {
    try {
      messageApi?.loading('正在处理数据...', 0)
      if (isLargeData) await sleep()
      const timestamp = Date.now()
      const { xVar, yVar, xLabel, yLabel, regression, formula } = values
      // @ts-expect-error echarts-stat 没有提供正确的类型定义
      registerTransform(ecStat.transform.regression)
      const ele = document.getElementById(plotId)
      if (!ele) {
        throw new Error('无法找到图表容器')
      }
      const chart = chartFor(ele)
      const option: EChartsOption = {
        xAxis: {
          name: xLabel || xVar,
          nameLocation: 'middle',
          nameGap: 25,
        },
        yAxis: {
          name: yLabel || yVar,
          nameLocation: 'middle',
          nameGap: 35,
        },
        dataset: [
          {
            source: dataRows
              .filter((row) => typeof row[xVar] === 'number' && typeof row[yVar] === 'number')
              .map((row) => {
                return [row[xVar], row[yVar]]
              }),
          },
          {
            transform: {
              type: 'ecStat:regression',
              config: {
                method: regression === 'none' ? 'linear' : regression,
              },
            },
          },
        ],
        series: [
          {
            datasetIndex: 0,
            symbolSize: values.dotSize || 10,
            type: 'scatter',
          },
          {
            datasetIndex: 1,
            name: 'line',
            type: 'line',
            smooth: true,
            symbolSize: 0.1,
            symbol: 'circle',
            label: {
              show: true,
              fontSize: 16,
              color: isDarkMode ? '#ffffff' : '#1010a0',
              opacity: 0.8,
              backgroundColor: isDarkMode ? '#101010' : '#ffffff',
            },
            labelLayout: { dx: -20 },
            encode: { label: 2, tooltip: 1 },
            // 如果 regression 为 none 则不显示回归线
            showSymbol: regression !== 'none' && formula,
            lineStyle: regression === 'none' ? { opacity: 0 } : {},
          },
        ],
      }
      chart.setOption(option, true)
      setRendered(true)
      messageApi?.destroy()
      messageApi?.success(`数据处理完成, 用时 ${Date.now() - timestamp} 毫秒`)
    } catch (error) {
      messageApi?.destroy()
      messageApi?.error(`数据处理失败: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={(values) => submit(setDisabled, handleFinish, values)}
          autoComplete="off"
          disabled={disabled}
          initialValues={{
            dotSize: 10,
            regression: 'none',
            formula: false,
          }}
        >
          <Form.Item label="X轴变量及其标签">
            <Space.Compact className="w-full">
              <Form.Item
                name="xVar"
                noStyle
                rules={[
                  { required: true, message: '请选择X轴变量' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (value === getFieldValue('yVar')) {
                        return Promise.reject('请选择不同的变量')
                      }
                      return Promise.resolve()
                    },
                  }),
                ]}
              >
                <VariableSelect placeholder="请选择X轴变量" kind="numeric" />
              </Form.Item>
              <Form.Item name="xLabel" noStyle>
                <Input className="w-max" placeholder="标签默认为变量名" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="Y轴变量及其标签">
            <Space.Compact className="w-full">
              <Form.Item
                name="yVar"
                noStyle
                rules={[
                  { required: true, message: '请选择Y轴变量' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (value === getFieldValue('xVar')) {
                        return Promise.reject('请选择不同的变量')
                      }
                      return Promise.resolve()
                    },
                  }),
                ]}
              >
                <VariableSelect placeholder="请选择Y轴变量" kind="numeric" />
              </Form.Item>
              <Form.Item name="yLabel" noStyle>
                <Input className="w-max" placeholder="标签默认为变量名" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item
            name="dotSize"
            label="自定义点大小"
            rules={[{ required: true, message: '请输入点大小' }]}
          >
            <InputNumber mode="spinner" className="w-full!" placeholder="默认10" min={1} step={1} />
          </Form.Item>
          <Form.Item label="回归线类型与通项公式">
            <Space.Compact block>
              <Form.Item
                name="regression"
                noStyle
                rules={[{ required: true, message: '请选择回归类型' }]}
              >
                <Select
                  options={REGRESSION_TYPES.map((type) => ({
                    label: type.label,
                    value: type.value,
                  }))}
                />
              </Form.Item>
              <Form.Item
                name="formula"
                noStyle
                rules={[
                  { required: true, message: '请选择是否显示公式' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (getFieldValue('regression') === 'none' && value) {
                        return Promise.reject('如果要显示公式, 请选择回归线类型')
                      }
                      return Promise.resolve()
                    },
                  }),
                ]}
              >
                <Select>
                  <Select.Option value={true}>显示公式</Select.Option>
                  <Select.Option value={false}>不显示公式</Select.Option>
                </Select>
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
