import { Form, Input, InputNumber, Select, Space } from 'antd'
import { useMemo } from 'react'

import { chartFor, useChartId } from '../../hooks/useChart'
import { useData } from '../../hooks/useData'
import { usePlot } from '../../hooks/usePlot'
import { barGroups } from '../../lib/plots/columns'
import { errorOptions, labelOptions } from '../../lib/plots/options'
import type { GroupedBarOptions } from '../../lib/plots/seriesData'
import { Plot, PlotActions } from '../widgets/Plot'
import { VariableSelect } from '../widgets/VariableSelect'
import { barOptions } from './barOptions'

export function GroupedBarPlot() {
  const rows = useData((s) => s.dataRows)
  const plotId = useChartId()
  const { rendered, formProps } = usePlot<GroupedBarOptions>(
    plotId,
    (values) => {
      const option = barOptions(rows, values)
      chartFor(document.getElementById(plotId)).setOption(option, true)
    },
    { label: 'none', error: 1 },
  )

  const group = Form.useWatch('group', formProps.form)
  const variables = Form.useWatch('variables', formProps.form)
  const order = useMemo(() => {
    if (!group || !variables?.length) return '分组按数值升序或中文顺序排列'
    const { keys } = barGroups(rows, group, variables)
    if (!keys.length) return '当前没有有效分组'
    return (
      '分组顺序为 ' +
      keys.slice(0, 12).join('、') +
      (keys.length > 12 ? '…（共 ' + keys.length + ' 组）' : '')
    )
  }, [rows, group, variables])

  return (
    <div className="component-main">
      <div className="component-form">
        <Form<GroupedBarOptions>
          className="w-full overflow-auto py-4"
          layout="vertical"
          autoComplete="off"
          {...formProps}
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
                <Select className="w-full" placeholder="数据标签内容" options={labelOptions} />
              </Form.Item>
              <Form.Item noStyle name="error">
                <Select className="w-full" placeholder="误差棒内容" options={errorOptions} />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="自定义分组和变量标签" extra={order + '。变量标签按选择顺序填写。'}>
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
