import { Form, Input, InputNumber, Space } from 'antd'
import type { EChartsOption } from 'echarts'
import { useState } from 'react'

import { useChartId, chartFor } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { sleep } from '../../lib/utils.ts'
import { Plot, PlotActions } from '../widgets/Plot'
import 'echarts-gl'

import { VariableSelect } from '../widgets/VariableSelect'

type Option = {
  /** X轴变量 */
  xVar: string
  /** Y轴变量 */
  yVar: string
  /** Z轴变量 */
  zVar: string
  /** 自定义 x轴 标签 */
  xLabel?: string
  /** 自定义 y轴 标签 */
  yLabel?: string
  /** 自定义 z轴 标签 */
  zLabel?: string
  /** 自定义点大小 */
  dotSize: number
}

export function ThreeDScatterPlot() {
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
      const { xVar, yVar, zVar, xLabel, yLabel, zLabel, dotSize } = values
      const ele = document.getElementById(plotId)
      if (!ele) {
        throw new Error('无法找到图表容器')
      }
      const chart = chartFor(ele)
      const option: EChartsOption = {
        xAxis3D: {
          name: xLabel || xVar,
          nameLocation: 'middle',
        },
        yAxis3D: {
          name: yLabel || yVar,
          nameLocation: 'middle',
        },
        zAxis3D: {
          name: zLabel || zVar,
          nameLocation: 'middle',
        },
        grid3D: { viewControl: { distance: ele.clientWidth < 450 ? 280 : 220 } },
        // @ts-expect-error echarts-gl 没有提供类型定义
        series: [
          {
            type: 'scatter3D',
            symbolSize: dotSize,
            data: dataRows
              .filter(
                (row) =>
                  typeof row[xVar] === 'number' &&
                  typeof row[yVar] === 'number' &&
                  typeof row[zVar] === 'number',
              )
              .map((row) => {
                return [row[xVar], row[yVar], row[zVar]]
              }),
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
            dotSize: 8,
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
                      if (value === getFieldValue('yVar') || value === getFieldValue('zVar')) {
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
                      if (value === getFieldValue('xVar') || value === getFieldValue('zVar')) {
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
          <Form.Item label="Z轴变量及其标签">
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
          <Form.Item
            name="dotSize"
            label="自定义点大小"
            rules={[{ required: true, message: '请输入点大小' }]}
          >
            <InputNumber mode="spinner" className="w-full!" placeholder="默认8" min={1} step={1} />
          </Form.Item>
          <PlotActions plotId={plotId} rendered={rendered} />
        </Form>
      </div>

      <Plot plotId={plotId} rendered={rendered} />
    </div>
  )
}
