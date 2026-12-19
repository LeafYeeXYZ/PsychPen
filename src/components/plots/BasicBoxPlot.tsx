import { Form, Input, Radio } from 'antd'
import { useState } from 'react'

import { chartFor, useChartId } from '../../hooks/useChart'
import { useData } from '../../hooks/useData'
import { useStates } from '../../hooks/useStates'
import { boxSummary } from '../../lib/calculates/boxPlot'
import { splitGroups } from '../../lib/calculates/groups'
import { Plot, PlotActions } from '../widgets/Plot'
import { VariableSelect } from '../widgets/VariableSelect'

type Options = {
  type: 'peer' | 'independent'
  variables: string[]
  dataVar: string
  groupVar: string
  xLabel?: string
  yLabel?: string
}

export function BasicBoxPlot() {
  const rows = useData((s) => s.dataRows)
  const messages = useStates((s) => s.messageApi)
  const plotId = useChartId()
  const [rendered, setRendered] = useState(false)
  const [form] = Form.useForm<Options>()
  const grouped = Form.useWatch('type', form) === 'independent'
  function generate({ type, variables, dataVar, groupVar, xLabel, yLabel }: Options) {
    try {
      const independent = type === 'independent'
      if (independent && dataVar === groupVar) throw new Error('请选择不同的数据变量和分组变量')
      const { groups, data } = independent
        ? splitGroups(rows, dataVar, groupVar)
        : {
            groups: variables,
            data: variables.map((name) =>
              rows.map((row) => row[name]).filter((value) => typeof value === 'number'),
            ),
          }
      const summaries = data.map(boxSummary)
      const chart = chartFor(document.getElementById(plotId))
      chart.setOption(
        {
          animation: false,
          aria: { enabled: true },
          tooltip: { trigger: 'item', renderMode: 'richText' },
          grid: { left: '10%', right: '6%', top: 54, bottom: 75, containLabel: true },
          xAxis: {
            type: 'category',
            data: groups,
            name: xLabel?.trim() || (independent ? groupVar : '变量'),
            nameLocation: 'middle',
            nameGap: 38,
            axisLabel: { width: 114, overflow: 'truncate', hideOverlap: true },
          },
          yAxis: {
            type: 'value',
            name: yLabel?.trim() || (independent ? dataVar : '数值'),
            scale: true,
          },
          series: [
            {
              type: 'boxplot',
              name: '箱线图',
              data: summaries.map((s) => s.box),
              boxWidth: [10, 52],
              itemStyle: {
                color: 'rgba(96,165,250,0.28)',
                borderColor: '#3b82f6',
                borderWidth: 1.8,
              },
            },
            {
              type: 'scatter',
              name: '离群值',
              symbolSize: 7,
              itemStyle: { color: '#f97316' },
              data: summaries.flatMap((s, index) => s.outliers.map((value) => [index, value])),
            },
          ],
        },
        { notMerge: true },
      )
      setRendered(true)
    } catch (error) {
      messages?.error(error instanceof Error ? error.message : '箱线图生成失败')
    }
  }
  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Options>
          className="w-full overflow-auto py-4"
          layout="vertical"
          autoComplete="off"
          form={form}
          initialValues={{ type: 'peer' }}
          onFinish={generate}
        >
          <Form.Item name="type" label="待绘图变量类型">
            <Radio.Group block optionType="button" buttonStyle="solid">
              <Radio value="peer">被试内变量</Radio>
              <Radio value="independent">被试间变量</Radio>
            </Radio.Group>
          </Form.Item>
          {grouped ? (
            <>
              <Form.Item
                name="groupVar"
                label="分组变量"
                rules={[{ required: true, message: '请选择分组变量' }]}
              >
                <VariableSelect kind="group" placeholder="请选择分组变量" />
              </Form.Item>
              <Form.Item
                name="dataVar"
                label="数据变量"
                rules={[{ required: true, message: '请选择数据变量' }]}
              >
                <VariableSelect kind="numeric" placeholder="请选择数据变量" />
              </Form.Item>
            </>
          ) : (
            <Form.Item
              name="variables"
              label="选择变量（可多选）"
              rules={[{ required: true, message: '请选择变量' }]}
            >
              <VariableSelect kind="numeric" mode="multiple" placeholder="请选择变量" />
            </Form.Item>
          )}
          <Form.Item name="xLabel" label="X 轴标签">
            <Input placeholder={grouped ? '默认为分组变量名' : '默认为变量'} />
          </Form.Item>
          <Form.Item name="yLabel" label="Y 轴标签">
            <Input placeholder={grouped ? '默认为数据变量名' : '默认为数值'} />
          </Form.Item>
          <p className="text-sm text-[var(--muted)]">
            箱中横线表示中位数，橙色圆点标记超出 1.5 倍四分位距界限的观测。
          </p>
          <PlotActions plotId={plotId} rendered={rendered} />
        </Form>
      </div>
      <Plot plotId={plotId} rendered={rendered} />
    </div>
  )
}
