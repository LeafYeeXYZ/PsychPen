import { Form, Input, InputNumber, Select, Space } from 'antd'
import { useMemo } from 'react'

import { chartFor, useChartId } from '../../hooks/useChart'
import { useData } from '../../hooks/useData'
import { usePlot } from '../../hooks/usePlot'
import { barGroups } from '../../lib/plots/columns'
import { errorOptions, labelOptions } from '../../lib/plots/options'
import type { GroupedBarOptions } from '../../lib/plots/seriesData'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'
import { VariableSelect } from '../widgets/VariableSelect'
import { barOptions } from './barOptions'

export function GroupedBarPlot() {
  const rows = useData((s) => s.dataRows)
  const plotId = useChartId()
  const { plot, formProps } = usePlot<GroupedBarOptions>(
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
      <FormPanel>
        <Form<GroupedBarOptions>
          className="w-full"
          layout="vertical"
          autoComplete="off"
          {...formProps}
        >
          <Form.Item label="X 轴分组变量与标签">
            <Space.Compact block>
              <Form.Item
                noStyle
                name="group"
                rules={[{ required: true, message: '请选择分组变量' }]}
              >
                <VariableSelect
                  aria-label="X 轴分组变量"
                  placeholder="请选择分组变量"
                  kind="group"
                />
              </Form.Item>
              <Form.Item noStyle name="xLabel">
                <Input aria-label="X 轴标签" className="w-full" placeholder="默认为分组变量名" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="Y 轴数据变量与标签">
            <Space.Compact block>
              <Form.Item
                noStyle
                name="variables"
                rules={[{ required: true, message: '请选择数据变量' }]}
              >
                <VariableSelect
                  aria-label="Y 轴数据变量"
                  placeholder="可多选"
                  mode="multiple"
                  kind="numeric"
                />
              </Form.Item>
              <Form.Item noStyle name="yLabel">
                <Input aria-label="Y 轴标签" className="w-full" placeholder="默认为Y" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="数据标签和误差棒内容">
            <Space.Compact className="w-full">
              <Form.Item noStyle name="label">
                <Select
                  aria-label="数据标签"
                  className="w-full"
                  placeholder="数据标签内容"
                  options={labelOptions}
                />
              </Form.Item>
              <Form.Item noStyle name="error">
                <Select
                  aria-label="误差棒"
                  className="w-full"
                  placeholder="误差棒内容"
                  options={errorOptions}
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="自定义分组和变量标签" extra={order + '。变量标签按选择顺序填写'}>
            <Space.Compact block>
              <Form.Item noStyle name="gLabel">
                <Select
                  aria-label="分组标签"
                  className="w-full"
                  placeholder="默认为分组变量值"
                  mode="tags"
                />
              </Form.Item>
              <Form.Item noStyle name="iLabel">
                <Select
                  aria-label="数据标签名称"
                  className="w-full"
                  placeholder="默认为数据变量名"
                  mode="tags"
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="Y 轴数值范围">
            <Space.Compact className="w-full">
              <Space.Addon className="text-nowrap">最大值</Space.Addon>
              <Form.Item noStyle name="maxY">
                <InputNumber
                  aria-label="Y 轴最大值"
                  className="w-full!"
                  placeholder="默认自动设置"
                />
              </Form.Item>
              <Space.Addon className="text-nowrap">最小值</Space.Addon>
              <Form.Item noStyle name="minY">
                <InputNumber
                  aria-label="Y 轴最小值"
                  className="w-full!"
                  placeholder="默认自动设置"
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
