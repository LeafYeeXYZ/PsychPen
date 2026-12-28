import { Form, Input, InputNumber, Select, Space } from 'antd'
import { useMemo } from 'react'

import { chartFor, useChartId } from '../../hooks/useChart'
import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { usePlot } from '../../hooks/usePlot'
import { barGroups } from '../../lib/plots/columns'
import { errorOptions, labelOptions } from '../../lib/plots/options'
import type { GroupedBarOptions } from '../../lib/plots/seriesData'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'
import { VariableSelect } from '../widgets/VariableSelect'
import { barOptions } from './barOptions'

export function GroupedBarPlot() {
  const tr = useText()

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
    if (!group || !variables?.length)
      return tr(
        '分组按数值升序或中文顺序排列',
        'Groups use ascending numeric or Chinese natural order',
      )
    const { keys } = barGroups(rows, group, variables)
    if (!keys.length) return tr('当前没有有效分组', 'No valid groups')
    return tr(
      '分组顺序为 {0}{1}',
      'Group order: {0}{1}',
      keys.slice(0, 12).join(tr('、', ', ')),
      keys.length > 12 ? tr('…（共 {0} 组）', '… ({0} groups)', keys.length) : '',
    )
  }, [rows, group, variables, tr])

  return (
    <div className="component-main">
      <FormPanel>
        <Form<GroupedBarOptions>
          className="w-full"
          layout="vertical"
          autoComplete="off"
          {...formProps}
        >
          <Form.Item label={tr('X 轴分组变量与标签', 'X-axis group and label')}>
            <Space.Compact block>
              <Form.Item
                noStyle
                name="group"
                rules={[
                  { required: true, message: tr('请选择分组变量', 'Select a grouping variable') },
                ]}
              >
                <VariableSelect
                  aria-label={tr('X 轴分组变量', 'X-axis grouping variable')}
                  placeholder={tr('请选择分组变量', 'Select a grouping variable')}
                  kind="group"
                />
              </Form.Item>
              <Form.Item noStyle name="xLabel">
                <Input
                  aria-label={tr('X 轴标签', 'X-axis label')}
                  className="w-full"
                  placeholder={tr('默认为分组变量名', 'Defaults to the grouping variable')}
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label={tr('Y 轴数据变量与标签', 'Y-axis variables and label')}>
            <Space.Compact block>
              <Form.Item
                noStyle
                name="variables"
                rules={[
                  { required: true, message: tr('请选择数据变量', 'Select a data variable') },
                ]}
              >
                <VariableSelect
                  aria-label={tr('Y 轴数据变量', 'Y-axis variables')}
                  placeholder={tr('可多选', 'Select one or more')}
                  mode="multiple"
                  kind="numeric"
                />
              </Form.Item>
              <Form.Item noStyle name="yLabel">
                <Input
                  aria-label={tr('Y 轴标签', 'Y-axis label')}
                  className="w-full"
                  placeholder={tr('默认为Y', 'Defaults to Y')}
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label={tr('数据标签和误差棒内容', 'Data labels and error bars')}>
            <Space.Compact className="w-full">
              <Form.Item noStyle name="label">
                <Select
                  aria-label={tr('数据标签', 'Data labels')}
                  className="w-full"
                  placeholder={tr('数据标签内容', 'Data labels')}
                  options={labelOptions(tr)}
                />
              </Form.Item>
              <Form.Item noStyle name="error">
                <Select
                  aria-label={tr('误差棒', 'Error bars')}
                  className="w-full"
                  placeholder={tr('误差棒内容', 'Error bar type')}
                  options={errorOptions(tr)}
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item
            label={tr('自定义分组和变量标签', 'Custom group and variable labels')}
            extra={tr(
              '{0}。变量标签按选择顺序填写',
              '{0}. Enter variable labels in selection order.',
              order,
            )}
          >
            <Space.Compact block>
              <Form.Item noStyle name="gLabel">
                <Select
                  aria-label={tr('分组标签', 'Group labels')}
                  className="w-full"
                  placeholder={tr('默认为分组变量值', 'Defaults to group values')}
                  mode="tags"
                />
              </Form.Item>
              <Form.Item noStyle name="iLabel">
                <Select
                  aria-label={tr('数据标签名称', 'Series labels')}
                  className="w-full"
                  placeholder={tr('默认为数据变量名', 'Defaults to variable names')}
                  mode="tags"
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label={tr('Y 轴数值范围', 'Y-axis range')}>
            <Space.Compact className="w-full">
              <Space.Addon className="text-nowrap">{tr('最大值', 'Maximum')}</Space.Addon>
              <Form.Item noStyle name="maxY">
                <InputNumber
                  aria-label={tr('Y 轴最大值', 'Y-axis maximum')}
                  className="w-full!"
                  placeholder={tr('默认自动设置', 'Automatic')}
                />
              </Form.Item>
              <Space.Addon className="text-nowrap">{tr('最小值', 'Minimum')}</Space.Addon>
              <Form.Item noStyle name="minY">
                <InputNumber
                  aria-label={tr('Y 轴最小值', 'Y-axis minimum')}
                  className="w-full!"
                  placeholder={tr('默认自动设置', 'Automatic')}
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
