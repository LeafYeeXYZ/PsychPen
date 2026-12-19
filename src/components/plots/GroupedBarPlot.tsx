import { Form, Input, InputNumber, Select, Space } from 'antd'
import type { EChartsOption } from 'echarts'
import { useState } from 'react'

import { useChartId, chartFor } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { numericValue } from '../../lib/checkers'
import { mean as mn, std as sd } from '../../lib/statistics'
import { sleep } from '../../lib/utils.ts'
import { Plot, PlotActions } from '../widgets/Plot'
import { VariableSelect } from '../widgets/VariableSelect'

type Option = {
  /** 每组显示的被试内变量名 */
  variables: string[]
  /** 分组变量 */
  group: string
  /** 自定义分组变量各组的标签 */
  gLabel?: string[]
  /** 自定义每组的不同变量的标签 */
  iLabel?: string[]

  /** 自定义 x轴 标签 */
  xLabel?: string
  /** 自定义 y轴 标签 */
  yLabel?: string

  /** 是否显示数据标签 */
  label: 'mean' | 'std' | 'both' | 'none'
  /** 误差棒数据 */
  error: 0 | 1 | 2 | 3 | 1.96 | 2.58
  /** 自定义 y 轴最大值 */
  maxY?: number
  /** 自定义 y 轴最小值 */
  minY?: number
}

export function GroupedBarPlot() {
  const dataRows = useData((state) => state.dataRows)
  const isLargeData = useData((state) => state.isLargeData)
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
      const { group, xLabel, yLabel, gLabel, label, error, maxY, minY, iLabel } = values
      let { variables } = values
      const ele = document.getElementById(plotId)
      if (!ele) {
        throw new Error('无法找到图表容器')
      }
      const chart = chartFor(ele)
      const filteredRows = dataRows
        .filter((row) => row[group] !== undefined)
        .filter((row) => variables.every((variable) => typeof row[variable] === 'number'))
      const cols = Array.from(
        new Set(filteredRows.map((row) => String(row[group]))).values(),
      ).toSorted((a, b) => Number(a) - Number(b))
      const mean: number[][] = Array.from({ length: variables.length }, () => [])
      const std: [number, number, number, number][][] = Array.from(
        { length: variables.length },
        () => [],
      )
      variables.forEach((variable, i) => {
        const row = cols.map((col) =>
          filteredRows
            .filter((record) => String(record[group]) === col)
            .map((record) => numericValue(record[variable])),
        )
        const _mean = row.map((r) => +mn(r).toFixed(4))
        const _std = row.map((r) => +sd(r).toFixed(4))
        mean[i] = _mean
        std[i] = _mean.map((m, j) => [j, m - error * _std[j], m + error * _std[j], _std[j]])
      })
      if (iLabel) {
        variables = variables.map((variable, i) => iLabel?.[i] ?? variable)
      }
      const option: EChartsOption = {
        xAxis: {
          name: xLabel || group,
          nameLocation: 'middle',
          type: 'category',
          data: cols.map((col, i) => gLabel?.[i] ?? col),
          nameGap: 30,
        },
        yAxis: {
          type: 'value',
          name: yLabel || 'Y',
          nameLocation: 'middle',
          nameGap: 35,
          max: maxY ?? Math.max(...std.flat().map((item) => item[2])),
          min: minY ?? undefined,
        },
        legend: {
          data: variables,
          show: true,
          top: 20,
        },
        // @ts-expect-error 套了一层数组后, 类型推断出错
        series: [
          ...mean.map((m, i) => ({
            type: 'bar',
            data: m,
            name: variables[i],
            label: {
              show: label !== 'none',
              // @ts-expect-error 套了一层数组后, 类型推断出错
              formatter: (params) => {
                if (label === 'mean') {
                  return `均值: ${typeof params.value === 'number' ? params.value : '—'}`
                }
                if (label === 'std') {
                  return `标准差: ${std[i][params.dataIndex][3]}`
                }
                if (label === 'both') {
                  return `均值: ${typeof params.value === 'number' ? params.value : '—'}\n标准差: ${std[i][params.dataIndex][3]}`
                }
                return ''
              },
              rotate: 90,
              align: 'left',
              verticalAlign: 'middle',
              position: 'insideBottom',
              distance: 15,
            },
            emphasis: {
              label: {
                show: true,
              },
            },
          })),
          ...(error !== 0
            ? std.map((s) => ({
                type: 'custom',
                data: s,
                zlevel: 2,
                // @ts-expect-error 套了一层数组后, 类型推断出错
                renderItem(params, api) {
                  const xValue = api.value(0)
                  const currentSeriesIndices = api.currentSeriesIndices()
                  // 获取柱状图布局信息
                  const barLayout = api.barLayout({
                    count: variables.length,
                  })
                  // 获取当前系列在所有柱状图系列中的索引
                  const barIndex =
                    currentSeriesIndices.indexOf(params.seriesIndex) - variables.length
                  const lowPoint = api.coord([xValue, api.value(1)])
                  const highPoint = api.coord([xValue, api.value(2)])
                  // 使用布局信息调整 x 坐标
                  const offset = barLayout[barIndex].offsetCenter
                  lowPoint[0] += offset
                  highPoint[0] += offset
                  const halfWidth = Math.min(15, barLayout[barIndex].width / 4)
                  return {
                    type: 'group',
                    children: [
                      {
                        // 顶部横线
                        type: 'line',
                        shape: {
                          x1: lowPoint[0] - halfWidth,
                          y1: highPoint[1],
                          x2: lowPoint[0] + halfWidth,
                          y2: highPoint[1],
                        },
                        style: {
                          stroke: useStates.getState().isDarkMode ? '#e2e8f0' : '#172554',
                        },
                      },
                      {
                        // 底部横线
                        type: 'line',
                        shape: {
                          x1: lowPoint[0] - halfWidth,
                          y1: lowPoint[1],
                          x2: lowPoint[0] + halfWidth,
                          y2: lowPoint[1],
                        },
                        style: {
                          stroke: useStates.getState().isDarkMode ? '#e2e8f0' : '#172554',
                        },
                      },
                      {
                        // 竖线
                        type: 'line',
                        shape: {
                          x1: lowPoint[0],
                          y1: lowPoint[1],
                          x2: lowPoint[0],
                          y2: highPoint[1],
                        },
                        style: {
                          stroke: useStates.getState().isDarkMode ? '#e2e8f0' : '#172554',
                        },
                      },
                    ],
                  }
                },
              }))
            : []),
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
            label: 'none',
            error: 1,
          }}
        >
          <Form.Item label="分组(X)变量及其标签">
            <Space.Compact block>
              <Form.Item
                noStyle
                name="group"
                rules={[{ required: true, message: '请选择分组变量' }]}
              >
                <VariableSelect placeholder="请选择分组变量" kind="group" />
              </Form.Item>
              <Form.Item noStyle name="xLabel">
                <Input className="w-full" placeholder="默认为分组变量名" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="数据(Y)变量及其标签">
            <Space.Compact block>
              <Form.Item
                noStyle
                name="variables"
                rules={[{ required: true, message: '请选择数据变量' }]}
              >
                <VariableSelect placeholder="可多选" mode="multiple" kind="numeric" />
              </Form.Item>
              <Form.Item noStyle name="yLabel">
                <Input className="w-full" placeholder="默认为Y" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="数据标签和误差棒内容">
            <Space.Compact className="w-full">
              <Form.Item noStyle name="label">
                <Select
                  className="w-full"
                  placeholder="数据标签内容"
                  options={[
                    { label: '只显示均值', value: 'mean' },
                    { label: '只显示标准差', value: 'std' },
                    { label: '均值和标准差', value: 'both' },
                    { label: '隐藏数据标签', value: 'none' },
                  ]}
                />
              </Form.Item>
              <Form.Item noStyle name="error">
                <Select
                  className="w-full"
                  placeholder="误差棒内容"
                  options={[
                    { label: '上下1.96倍标准差', value: 1.96 },
                    { label: '上下2.58倍标准差', value: 2.58 },
                    { label: '上下3倍标准差', value: 3 },
                    { label: '上下2倍标准差', value: 2 },
                    { label: '上下1倍标准差', value: 1 },
                    { label: '不显示误差棒', value: 0 },
                  ]}
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="自定义不同组的标签和组内不同变量的标签">
            <Space.Compact block>
              <Form.Item noStyle name="gLabel">
                <Select className="w-full" placeholder="默认为分组变量值" mode="tags" />
              </Form.Item>
              <Form.Item noStyle name="iLabel">
                <Select className="w-full" placeholder="默认为数据变量名" mode="tags" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="自定义Y轴最大值和最小值">
            <Space.Compact className="w-full">
              <Space.Addon className="text-nowrap">最大值</Space.Addon>
              <Form.Item noStyle name="maxY">
                <InputNumber className="w-full!" placeholder="默认自动设置" />
              </Form.Item>
              <Space.Addon className="text-nowrap">最小值</Space.Addon>
              <Form.Item noStyle name="minY">
                <InputNumber className="w-full!" placeholder="默认自动设置" />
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
