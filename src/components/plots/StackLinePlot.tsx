import { Form, Input, InputNumber, Radio, Select, Space } from 'antd'
import type { EChartsOption } from 'echarts'
import { useState } from 'react'

import { useChartId, chartFor } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { max, mean, median, min, sum } from '../../lib/statistics'
import { sleep } from '../../lib/utils.ts'
import { Plot, PlotActions } from '../widgets/Plot'
import { VariableSelect } from '../widgets/VariableSelect'

type Statistic = 'mean' | 'median' | 'max' | 'min' | 'sum' | 'count'

type Option = {
  /** 数据分类 */
  type: 'peer' | 'independent'

  // 被试内
  /** 变量名 */
  variables?: string[]
  /** x 轴标签 */
  peerLabel?: string
  /** y 轴标签 */
  dataLabel?: string

  // 被试间
  /** 分组变量 */
  groupVar?: string
  /** 数据变量 */
  dataVar?: string
  /** 自定义 x轴 标签 */
  xLabel?: string
  /** 自定义 y轴 标签 */
  yLabel?: string

  /** 堆叠变量 */
  stackVar?: string

  /** 折线图统计量 */
  statistic: Statistic
  /** 是否启用曲线平滑 */
  smooth: boolean
  /** 是否显示数据标签 */
  label: boolean

  /** 最大 y 值 */
  maxY?: number
  /** 最小 y 值 */
  minY?: number
}

export function StackLinePlot() {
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
      const {
        dataVar,
        groupVar,
        xLabel,
        yLabel,
        variables,
        peerLabel,
        dataLabel,
        type,
        statistic,
        smooth,
        label,
        stackVar,
        maxY,
        minY,
      } = values
      const ele = document.getElementById(plotId)
      if (!ele) {
        throw new Error('无法找到图表容器')
      }
      const chart = chartFor(ele)

      if (!stackVar) {
        throw new Error('请选择堆叠变量')
      }
      const lines = Array.from(new Set(dataRows.map((row) => row[stackVar])).values())
        .filter((value) => typeof value !== 'undefined')
        .toSorted((a, b) => Number(a) - Number(b))
      const linesData: {
        name: string
        data: number[]
        [key: string]: unknown
      }[] = lines.map((line) => ({
        name: String(line),
        type: 'line',
        data: [],
        smooth,
        label: {
          show: label,
        },
        emphasis: {
          label: {
            show: true,
          },
        },
      }))

      // 被试间数据处理
      if (type === 'independent') {
        if (!(groupVar && dataVar)) {
          throw new Error('请选择分组变量和数据变量')
        }

        const cols = Array.from(new Set(dataRows.map((row) => row[groupVar])).values())
          .filter((value) => typeof value !== 'undefined')
          .toSorted((a, b) => Number(a) - Number(b))

        for (const lineData of linesData) {
          const data: number[] = []
          const rows: number[][] = cols.map((col) =>
            dataRows
              .filter((row) => String(row[stackVar]) === lineData.name)
              .filter((row) => row[groupVar] === col)
              .map((row) => row[dataVar])
              .filter((value) => typeof value === 'number'),
          )
          for (const row of rows) {
            switch (statistic) {
              case 'mean':
                data.push(+mean(row).toFixed(4))
                break
              case 'median':
                data.push(+median(row).toFixed(4))
                break
              case 'max':
                data.push(+max(row).toFixed(4))
                break
              case 'min':
                data.push(+min(row).toFixed(4))
                break
              case 'sum':
                data.push(+sum(row).toFixed(4))
                break
              case 'count':
                data.push(row.length)
                break
            }
          }
          lineData.data = data
        }

        const option: EChartsOption = {
          xAxis: {
            name: xLabel || groupVar,
            nameLocation: 'middle',
            type: 'category',
            data: cols.map((col) => String(col)),
          },
          yAxis: {
            type: 'value',
            name: yLabel || dataVar,
            nameLocation: 'middle',
            nameGap: 35,
            max: maxY,
            min: minY,
          },
          series: linesData,
          legend: {
            data: linesData.map((line) => line.name),
          },
        }

        chart.setOption(option, true)

        // 被试内数据处理
      } else {
        if (!variables?.length) {
          throw new Error('请选择配对变量')
        }

        for (const lineData of linesData) {
          const data: number[] = []
          const rows: number[][] = variables.map((variable) =>
            dataRows
              .filter((row) => String(row[stackVar]) === lineData.name)
              .map((row) => row[variable])
              .filter((value) => typeof value === 'number'),
          )
          for (const row of rows) {
            switch (statistic) {
              case 'mean':
                data.push(+mean(row).toFixed(4))
                break
              case 'median':
                data.push(+median(row).toFixed(4))
                break
              case 'max':
                data.push(+max(row).toFixed(4))
                break
              case 'min':
                data.push(+min(row).toFixed(4))
                break
              case 'sum':
                data.push(+sum(row).toFixed(4))
                break
              case 'count':
                data.push(row.length)
                break
            }
          }
          lineData.data = data
        }

        const option: EChartsOption = {
          xAxis: {
            name: peerLabel || 'X',
            nameLocation: 'middle',
            type: 'category',
            data: variables,
          },
          yAxis: {
            type: 'value',
            name: dataLabel || 'Y',
            nameLocation: 'middle',
            nameGap: 35,
            max: maxY,
            min: minY,
          },
          series: linesData,
          legend: {
            data: linesData.map((line) => line.name),
          },
        }
        chart.setOption(option, true)
      }
      setRendered(true)
      messageApi?.destroy()
      messageApi?.success(`数据处理完成, 用时 ${Date.now() - timestamp} 毫秒`)
    } catch (error) {
      messageApi?.destroy()
      messageApi?.error(`数据处理失败: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  // 被试内和被试间
  const [formType, setFormType] = useState<'peer' | 'independent'>('independent')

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
            type: 'independent',
            statistic: 'mean',
            smooth: false,
            label: true,
          }}
        >
          <Form.Item
            name="type"
            label="待绘图变量类型"
            rules={[{ required: true, message: '请选择待绘图变量类型' }]}
          >
            <Radio.Group
              block
              onChange={(e) => setFormType(e.target.value)}
              optionType="button"
              buttonStyle="solid"
            >
              <Radio value="peer">被试内变量</Radio>
              <Radio value="independent">被试间变量</Radio>
            </Radio.Group>
          </Form.Item>
          {formType === 'independent' ? (
            <>
              <Form.Item label="分组(X)变量及其标签">
                <Space.Compact className="w-full">
                  <Form.Item
                    noStyle
                    name="groupVar"
                    rules={[
                      { required: true, message: '请选择分组变量' },
                      ({ getFieldValue }) => ({
                        validator(_, value) {
                          if (
                            value === getFieldValue('dataVar') ||
                            value === getFieldValue('stackVar')
                          ) {
                            return Promise.reject('请选择不同的变量')
                          }
                          return Promise.resolve()
                        },
                      }),
                    ]}
                  >
                    <VariableSelect placeholder="请选择分组变量" kind="group" />
                  </Form.Item>
                  <Form.Item name="xLabel" noStyle>
                    <Input className="w-max" placeholder="标签默认为变量名" />
                  </Form.Item>
                </Space.Compact>
              </Form.Item>
              <Form.Item label="数据(Y)变量及其标签">
                <Space.Compact className="w-full">
                  <Form.Item
                    noStyle
                    name="dataVar"
                    rules={[
                      { required: true, message: '请选择数据变量' },
                      ({ getFieldValue }) => ({
                        validator(_, value) {
                          if (
                            value === getFieldValue('groupVar') ||
                            value === getFieldValue('stackVar')
                          ) {
                            return Promise.reject('请选择不同的变量')
                          }
                          return Promise.resolve()
                        },
                      }),
                    ]}
                  >
                    <VariableSelect placeholder="请选择数据变量" kind="numeric" />
                  </Form.Item>
                  <Form.Item name="yLabel" noStyle>
                    <Input className="w-max" placeholder="标签默认为变量名" />
                  </Form.Item>
                </Space.Compact>
              </Form.Item>
            </>
          ) : (
            <>
              <Form.Item
                label="选择配对变量(X轴各点)(可多选)"
                name="variables"
                rules={[
                  { required: true, message: '请选择配对变量' },
                  { type: 'array', message: '请选择一个或多个配对变量' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (value?.includes(getFieldValue('stackVar'))) {
                        return Promise.reject('请选择不同的变量')
                      }
                      return Promise.resolve()
                    },
                  }),
                ]}
              >
                <VariableSelect placeholder="请选择配对变量" mode="multiple" kind="numeric" />
              </Form.Item>
              <Form.Item label="自定义X轴和Y轴标签">
                <Space.Compact>
                  <Form.Item noStyle name="peerLabel">
                    <Input className="w-full" placeholder="X轴标签默认为X" />
                  </Form.Item>
                  <Form.Item noStyle name="dataLabel">
                    <Input className="w-full" placeholder="Y轴标签默认为Y" />
                  </Form.Item>
                </Space.Compact>
              </Form.Item>
            </>
          )}
          <Form.Item
            label="堆叠变量"
            name="stackVar"
            rules={[{ required: true, message: '请选择堆叠变量' }]}
          >
            <VariableSelect placeholder="请选择堆叠变量" kind="group" />
          </Form.Item>
          <Form.Item label="折线统计量和图形设置">
            <Space.Compact className="w-full">
              <Form.Item noStyle name="statistic">
                <Select className="w-full">
                  <Select.Option value="mean">均值</Select.Option>
                  <Select.Option value="count">计数</Select.Option>
                  <Select.Option value="median">中位数</Select.Option>
                  <Select.Option value="max">最大值</Select.Option>
                  <Select.Option value="min">最小值</Select.Option>
                  <Select.Option value="sum">总和</Select.Option>
                </Select>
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
