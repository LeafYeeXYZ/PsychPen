import { Form, InputNumber, Select, Space } from 'antd'

import { chartFor, useChartId } from '../../hooks/useChart'
import { useData } from '../../hooks/useData'
import { usePlot } from '../../hooks/usePlot'
import { errorOptions, labelOptions } from '../../lib/plots/options'
import type { BasicBarOptions } from '../../lib/plots/seriesData'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'
import { barOptions } from './barOptions'
import { SampleFields } from './SampleFields'

export function BasicBarPlot() {
  const rows = useData((s) => s.dataRows)
  const plotId = useChartId()
  const { plot, formProps } = usePlot<BasicBarOptions>(
    plotId,
    (values) => {
      const option = barOptions(rows, values)
      chartFor(document.getElementById(plotId)).setOption(option, true)
    },
    { type: 'independent', label: 'none', error: 1 },
  )

  return (
    <div className="component-main">
      <FormPanel>
        <Form<BasicBarOptions>
          className="w-full"
          layout="vertical"
          autoComplete="off"
          {...formProps}
        >
          <SampleFields />
          <Form.Item label="数据标签内容" name="label">
            <Select className="w-full" placeholder="数据标签内容" options={labelOptions} />
          </Form.Item>
          <Form.Item label="误差棒与 Y 轴最大值">
            <Space.Compact block>
              <Form.Item noStyle name="error">
                <Select
                  aria-label="误差棒"
                  className="w-full"
                  placeholder="误差棒内容"
                  options={errorOptions}
                />
              </Form.Item>
              <Space.Addon className="text-nowrap">最大值</Space.Addon>
              <Form.Item noStyle name="maxY">
                <InputNumber aria-label="Y 轴最大值" className="w-full!" placeholder="默认自动" />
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
