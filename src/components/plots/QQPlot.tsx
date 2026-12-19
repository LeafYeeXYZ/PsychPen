import { Form, Input, InputNumber, Select, Space } from 'antd'
import type { EChartsOption } from 'echarts'
import { useState } from 'react'

import { useChartId, chartFor } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { numericValue } from '../../lib/checkers'
import { p2z, quantile, sort, standardize, z2p } from '../../lib/statistics'
import { sleep } from '../../lib/utils.ts'
import { Plot, PlotActions } from '../widgets/Plot'

type Option = {
  /** X轴变量 */
  xVar: string
  /** Y轴变量 */
  yVar: string
  /** 自定义 x轴 标签 */
  xLabel?: string
  /** 自定义 y轴 标签 */
  yLabel?: string
  /** 是否将变量标准化 */
  standardize: boolean
  /** 点数 */
  dotCount: number
  /** 自定义点大小 */
  dotSize: number
}

const MAX_DOT_COUNT = 1000
const DEFAULT_DOT_COUNT = 50
const DEFAULT_DOT_SIZE = 10

export function QQPlot() {
  const dataCols = useData((state) => state.dataCols)
  const dataRows = useData((state) => state.dataRows)
  const isLargeData = useData((state) => state.isLargeData)
  const messageApi = useStates((state) => state.messageApi)
  const [form] = Form.useForm<Option>()
  // 图形设置相关
  const [disabled, setDisabled] = useState<boolean>(false)
  const [rendered, setRendered] = useState<boolean>(false)
  const plotId = useChartId()
  const handleFinish = async (values: Option) => {
    try {
      messageApi?.loading('正在处理数据...', 0)
      if (isLargeData) await sleep()
      const timestamp = Date.now()
      const { xVar, yVar, xLabel, yLabel, standardize: std, dotCount } = values
      const filteredData = dataRows.filter((row) => {
        if (xVar !== '__stdnorm__' && typeof row[xVar] !== 'number') {
          return false
        }
        if (yVar !== '__stdnorm__' && typeof row[yVar] !== 'number') {
          return false
        }
        return true
      })
      const xData =
        xVar === '__stdnorm__'
          ? null
          : sort(
              std
                ? standardize(filteredData.map((row) => numericValue(row[xVar])))
                : filteredData.map((row) => numericValue(row[xVar])),
            )
      const yData =
        yVar === '__stdnorm__'
          ? null
          : sort(
              std
                ? standardize(filteredData.map((row) => numericValue(row[yVar])))
                : filteredData.map((row) => numericValue(row[yVar])),
            )
      const data = Array.from({ length: dotCount }, (_, i) => {
        const q = (i + 1) * (1 / (dotCount + 1))
        return [
          xData ? quantile(xData, q, true) : p2z(q),
          yData ? quantile(yData, q, true) : p2z(q),
        ]
      })
      const ele = document.getElementById(plotId)
      if (!ele) {
        throw new Error('无法找到图表容器')
      }
      const chart = chartFor(ele)
      const xMin = +(xData && !std ? quantile(xData, z2p(-3), true) : -3).toFixed(2)
      const xMax = +(xData && !std ? quantile(xData, z2p(3), true) : 3).toFixed(2)
      const yMin = +(yData && !std ? quantile(yData, z2p(-3), true) : -3).toFixed(2)
      const yMax = +(yData && !std ? quantile(yData, z2p(3), true) : 3).toFixed(2)
      const option: EChartsOption = {
        xAxis: {
          name: xLabel || (xVar === '__stdnorm__' ? '标准正态分布' : xVar),
          nameLocation: 'middle',
          nameGap: 25,
          min: xMin,
          max: xMax,
        },
        yAxis: {
          name: yLabel || (yVar === '__stdnorm__' ? '标准正态分布' : yVar),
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
            symbolSize: values.dotSize || 10,
          },
          {
            type: 'line',
            datasetIndex: 1,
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
        <Form
          form={form}
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={(values) => submit(setDisabled, handleFinish, values)}
          autoComplete="off"
          disabled={disabled}
          initialValues={{
            dotSize: DEFAULT_DOT_SIZE,
            dotCount: DEFAULT_DOT_COUNT,
            standardize: false,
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
                <Select
                  className="w-full"
                  placeholder="请选择X轴变量"
                  onChange={(value) => {
                    if (value !== '__stdnorm__') {
                      const col = dataCols.find((candidate) => candidate.name === value)
                      if (col) {
                        form.setFieldsValue({
                          dotCount: Math.max(
                            4,
                            Math.min(MAX_DOT_COUNT, col.valid ?? DEFAULT_DOT_COUNT),
                          ),
                        })
                      }
                    }
                  }}
                  options={[
                    { label: '标准正态分布', value: '__stdnorm__' },
                    ...dataCols
                      .filter((col) => col.type === '等距或等比数据')
                      .map((col) => ({ label: col.name, value: col.name })),
                  ]}
                />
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
                <Select
                  className="w-full"
                  placeholder="请选择Y轴变量"
                  onChange={(value) => {
                    if (value !== '__stdnorm__') {
                      const col = dataCols.find((candidate) => candidate.name === value)
                      if (col) {
                        form.setFieldsValue({
                          dotCount: Math.max(
                            4,
                            Math.min(MAX_DOT_COUNT, col.valid ?? DEFAULT_DOT_COUNT),
                          ),
                        })
                      }
                    }
                  }}
                  options={[
                    { label: '标准正态分布', value: '__stdnorm__' },
                    ...dataCols
                      .filter((col) => col.type === '等距或等比数据')
                      .map((col) => ({ label: col.name, value: col.name })),
                  ]}
                />
              </Form.Item>
              <Form.Item name="yLabel" noStyle>
                <Input className="w-max" placeholder="标签默认为变量名" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="数据标准化和取点数">
            <Space.Compact block>
              <Form.Item name="standardize" noStyle>
                <Select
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
                <InputNumber min={4} step={1} max={MAX_DOT_COUNT} />
              </Form.Item>
              <Space.Addon className="text-nowrap">个点</Space.Addon>
            </Space.Compact>
          </Form.Item>
          <Form.Item
            name="dotSize"
            label="自定义点大小"
            rules={[{ required: true, message: '请输入点大小' }]}
          >
            <InputNumber mode="spinner" className="w-full!" placeholder="默认10" min={1} step={1} />
          </Form.Item>
          <PlotActions plotId={plotId} rendered={rendered} />
          <p className="mt-5 w-full text-center text-xs text-gray-400">
            横纵坐标轴的最高/低值为正/负3标准差所对应的值
          </p>
          <p className="mt-1 w-full text-center text-xs text-gray-400">
            取点数默认为变量的有效值个数, 最大取点数为1000
          </p>
        </Form>
      </div>

      <Plot plotId={plotId} rendered={rendered} />
    </div>
  )
}
