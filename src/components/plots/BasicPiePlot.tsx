import { Form, Select } from 'antd'
import type { EChartsOption } from 'echarts'
import { useState } from 'react'

import { useChartId, chartFor } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { sleep } from '../../lib/utils.ts'
import { Plot, PlotActions } from '../widgets/Plot'
import { VariableSelect } from '../widgets/VariableSelect'

type Option = {
  /** 变量 */
  variable: string
  /** 自定义标签 */
  labels?: string[]
  /** 自定义图例 */
  label: 'count' | 'percent' | 'both'
}

const LABEL_OPTIONS = {
  count: {
    config: { show: true, formatter: '{b}: {c}' },
    label: '只显示计数',
  },
  percent: {
    config: { show: true, formatter: '{b}: {d}%' },
    label: '只显示百分比',
  },
  both: {
    config: { show: true, formatter: '{b}: {c} ({d}%)' },
    label: '显示计数和百分比',
  },
}

export function BasicPiePlot() {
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
      const { variable, labels, label } = values
      const ele = document.getElementById(plotId)
      if (!ele) {
        throw new Error('无法找到图表容器')
      }
      const chart = chartFor(ele)
      const data = dataRows
        .map((row) => row[variable])
        .filter((value) => typeof value !== 'undefined')
        .map((value) => String(value))
      const value = Array.from(new Set(data)).toSorted((a, b) => Number(a) - Number(b))
      const counts = value.map((v) => data.filter((d) => d === v).length)
      const option: EChartsOption = {
        legend: {
          orient: 'vertical',
          left: 'left',
        },
        series: [
          {
            type: 'pie',
            radius: '50%',
            label: {
              ...LABEL_OPTIONS[label].config,
            },
            data: counts.map((count, index) => ({
              value: count,
              name: labels?.[index] ?? value[index],
            })),
            emphasis: {
              itemStyle: {
                shadowBlur: 10,
                shadowOffsetX: 0,
                shadowColor: 'rgba(0, 0, 0, 0.5)',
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
            label: 'percent',
          }}
        >
          <Form.Item
            name="variable"
            label="变量"
            rules={[{ required: true, message: '请选择变量' }]}
          >
            <VariableSelect placeholder="请选择变量" kind="group" />
          </Form.Item>
          <Form.Item name="label" label="图例" rules={[{ required: true, message: '请选择图例' }]}>
            <Select
              className="w-full"
              placeholder="请选择图例"
              options={Object.entries(LABEL_OPTIONS).map(([value, { label }]) => ({
                label,
                value,
              }))}
            />
          </Form.Item>
          <Form.Item name="labels" label="自定义标签">
            <Select className="w-full" mode="tags" placeholder="默认为属性值" />
          </Form.Item>
          <PlotActions plotId={plotId} rendered={rendered} />
        </Form>
      </div>

      <Plot plotId={plotId} rendered={rendered} />
    </div>
  )
}
