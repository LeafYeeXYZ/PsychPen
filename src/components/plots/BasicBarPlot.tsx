import { Form, InputNumber, Select, Space } from 'antd'

import { chartFor, useChartId } from '../../hooks/useChart'
import { useData } from '../../hooks/useData'
import { usePlot } from '../../hooks/usePlot'
import { errorOptions, labelOptions } from '../../lib/plots/options'
import type { BasicBarOptions } from '../../lib/plots/seriesData'
import { Plot, PlotActions } from '../widgets/Plot'
import { barOptions } from './barOptions'
import { SampleFields } from './SampleFields'

export function BasicBarPlot() {
  const rows = useData((s) => s.dataRows)
  const plotId = useChartId()
  const { rendered, formProps } = usePlot<BasicBarOptions>(
    plotId,
    (values) => {
      const option = barOptions(rows, values)
      chartFor(document.getElementById(plotId)).setOption(option, true)
    },
    { type: 'independent', label: 'none', error: 1 },
  )

  return (
    <div className="component-main">
      <div className="component-form">
        <Form<BasicBarOptions>
          className="w-full overflow-auto py-4"
          layout="vertical"
          autoComplete="off"
          {...formProps}
        >
          <SampleFields />
          <Form.Item label="数据标签内容" name="label">
            <Select className="w-full" placeholder="数据标签内容" options={labelOptions} />
          </Form.Item>
          <Form.Item label="误差棒内容和Y轴最大值">
            <Space.Compact block>
              <Form.Item noStyle name="error">
                <Select className="w-full" placeholder="误差棒内容" options={errorOptions} />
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
