import { Form, Input, InputNumber, Select, Space } from 'antd'
import type { EChartsOption } from 'echarts'
import { useState } from 'react'

import { useChartId, chartFor } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import 'echarts-gl'

import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { numericValue } from '../../lib/checkers'
import { max, mean, median, min, sum } from '../../lib/statistics'
import { sleep } from '../../lib/utils.ts'
import { Plot, PlotActions } from '../widgets/Plot'
import { VariableSelect } from '../widgets/VariableSelect'

type Statistic = 'mean' | 'median' | 'max' | 'min' | 'sum' | 'count'

type Option = {
  /** X轴(分类)变量 */
  xVar: string
  /** Y轴(分类)变量 */
  yVar: string
  /** Z轴(数据)变量 */
  zVar: string
  /** 自定义 x轴 标签 */
  xLabel?: string
  /** 自定义 y轴 标签 */
  yLabel?: string
  /** 自定义 z轴 标签 */
  zLabel?: string
  /** 统计量 */
  statistic: Statistic
  /** 柱状图透明度 */
  opacity: number // 默认 0.4
}

export function ThreeDBarPlot() {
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
      const { xVar, yVar, zVar, xLabel, yLabel, zLabel, statistic, opacity } = values
      const ele = document.getElementById(plotId)
      if (!ele) {
        throw new Error('无法找到图表容器')
      }
      const chart = chartFor(ele)
      const filteredRows = dataRows.filter((row) => {
        return (
          typeof row[xVar] !== 'undefined' &&
          typeof row[yVar] !== 'undefined' &&
          typeof row[zVar] === 'number'
        )
      })
      const x: string[] = Array.from(new Set(filteredRows.map((row) => row[xVar])))
        .toSorted((a, b) => Number(a) - Number(b))
        .map(String)
      const y: string[] = Array.from(new Set(filteredRows.map((row) => row[yVar])))
        .toSorted((a, b) => Number(a) - Number(b))
        .map(String)
      const cells = new Map<string, { i: number; j: number; values: number[] }>()
      for (const row of filteredRows) {
        const i = x.indexOf(String(row[xVar]))
        const j = y.indexOf(String(row[yVar]))
        const key = i + ',' + j
        const cell = cells.get(key) ?? { i, j, values: [] as number[] }
        cell.values.push(numericValue(row[zVar]))
        cells.set(key, cell)
      }
      const z = Array.from(cells.values(), (cell) => {
        const series = cell.values
        const summary = {
          count: () => series.length,
          sum: () => sum(series),
          mean: () => +mean(series).toFixed(4),
          median: () => +median(series).toFixed(4),
          min: () => min(series),
          max: () => max(series),
        }
        return [cell.i, cell.j, summary[statistic]()]
      })
      const option: EChartsOption = {
        xAxis3D: {
          name: xLabel || xVar,
          type: 'category',
          nameLocation: 'middle',
          data: x,
        },
        yAxis3D: {
          name: yLabel || yVar,
          type: 'category',
          nameLocation: 'middle',
          data: y,
        },
        zAxis3D: {
          name: zLabel || zVar,
          type: 'value',
          nameLocation: 'middle',
        },
        grid3D: {
          boxWidth: 144,
          viewControl: { distance: ele.clientWidth < 450 ? 300 : 235 },
          boxDepth: 80,
          light: {
            main: {
              intensity: 1.2,
            },
            ambient: {
              intensity: 0.3,
            },
          },
        },
        visualMap: {
          max: max(z.map((item) => item[2])),
          min: min(z.map((item) => item[2])),
          inRange: {
            color: [
              '#313695',
              '#4575b4',
              '#74add1',
              '#abd9e9',
              '#e0f3f8',
              '#ffffbf',
              '#fee090',
              '#fdae61',
              '#f46d43',
              '#d73027',
              '#a50026',
            ],
          },
        },
        tooltip: {
          renderMode: 'richText',
          show: true,
          formatter: (params) => {
            if (Array.isArray(params) || !Array.isArray(params.value)) return ''
            const [a, b, c] = params.value.map(Number)
            return `${xLabel || xVar}: ${x[a]}\n${yLabel || yVar}: ${y[b]}\n${zLabel || zVar}: ${c}`
          },
        },
        // @ts-expect-error echarts-gl 没有提供类型定义
        series: [
          {
            type: 'bar3D',
            data: z,
            shading: 'color',
            label: {
              show: false,
              fontSize: 16,
              borderWidth: 1,
            },
            itemStyle: {
              opacity,
            },
            emphasis: {
              label: {
                fontSize: 20,
                color: '#900',
              },
              itemStyle: {
                color: '#900',
              },
            },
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
            statistic: 'mean',
            opacity: 0.4,
          }}
        >
          <Form.Item label="X轴(分类)变量及其标签">
            <Space.Compact className="w-full">
              <Form.Item
                name="xVar"
                noStyle
                rules={[
                  { required: true, message: '请选择X轴变量' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (value === getFieldValue('yVar') || value === getFieldValue('zVar')) {
                        return Promise.reject('请选择不同的变量')
                      }
                      return Promise.resolve()
                    },
                  }),
                ]}
              >
                <VariableSelect placeholder="请选择X轴变量" kind="group" />
              </Form.Item>
              <Form.Item name="xLabel" noStyle>
                <Input className="w-max" placeholder="标签默认为变量名" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="Y轴(分类)变量及其标签">
            <Space.Compact className="w-full">
              <Form.Item
                name="yVar"
                noStyle
                rules={[
                  { required: true, message: '请选择Y轴变量' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (value === getFieldValue('xVar') || value === getFieldValue('zVar')) {
                        return Promise.reject('请选择不同的变量')
                      }
                      return Promise.resolve()
                    },
                  }),
                ]}
              >
                <VariableSelect placeholder="请选择Y轴变量" kind="group" />
              </Form.Item>
              <Form.Item name="yLabel" noStyle>
                <Input className="w-max" placeholder="标签默认为变量名" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="Z轴(数据)变量及其标签">
            <Space.Compact className="w-full">
              <Form.Item
                name="zVar"
                noStyle
                rules={[
                  { required: true, message: '请选择Z轴变量' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (value === getFieldValue('xVar') || value === getFieldValue('yVar')) {
                        return Promise.reject('请选择不同的变量')
                      }
                      return Promise.resolve()
                    },
                  }),
                ]}
              >
                <VariableSelect placeholder="请选择Z轴变量" kind="numeric" />
              </Form.Item>
              <Form.Item name="zLabel" noStyle>
                <Input className="w-max" placeholder="标签默认为变量名" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="柱状图统计量和透明度">
            <Space.Compact block>
              <Form.Item
                noStyle
                name="statistic"
                rules={[{ required: true, message: '请选择柱状图统计量' }]}
              >
                <Select className="w-full">
                  <Select.Option value="mean">均值</Select.Option>
                  <Select.Option value="count">计数</Select.Option>
                  <Select.Option value="median">中位数</Select.Option>
                  <Select.Option value="max">最大值</Select.Option>
                  <Select.Option value="min">最小值</Select.Option>
                  <Select.Option value="sum">总和</Select.Option>
                </Select>
              </Form.Item>
              <Space.Addon className="text-nowrap">透明度</Space.Addon>
              <Form.Item
                noStyle
                name="opacity"
                rules={[{ required: true, message: '请选择柱状图透明度' }]}
              >
                <InputNumber
                  className="w-full!"
                  min={0}
                  max={1}
                  step={0.1}
                  placeholder="柱状图透明度"
                />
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
