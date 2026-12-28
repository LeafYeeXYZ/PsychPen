import { Form, InputNumber, Select, Space } from 'antd'

import { chartFor, useChartId } from '../../hooks/useChart'
import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { usePlot } from '../../hooks/usePlot'
import { errorOptions, labelOptions } from '../../lib/plots/options'
import type { BasicBarOptions } from '../../lib/plots/seriesData'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'
import { barOptions } from './barOptions'
import { SampleFields } from './SampleFields'

export function BasicBarPlot() {
  const tr = useText()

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
          <Form.Item label={tr('数据标签内容', 'Data labels')} name="label">
            <Select
              className="w-full"
              placeholder={tr('数据标签内容', 'Data labels')}
              options={labelOptions(tr)}
            />
          </Form.Item>
          <Form.Item label={tr('误差棒与 Y 轴最大值', 'Error bars and Y-axis maximum')}>
            <Space.Compact block>
              <Form.Item noStyle name="error">
                <Select
                  aria-label={tr('误差棒', 'Error bars')}
                  className="w-full"
                  placeholder={tr('误差棒内容', 'Error bar type')}
                  options={errorOptions(tr)}
                />
              </Form.Item>
              <Space.Addon className="text-nowrap">{tr('最大值', 'Maximum')}</Space.Addon>
              <Form.Item noStyle name="maxY">
                <InputNumber
                  aria-label={tr('Y 轴最大值', 'Y-axis maximum')}
                  className="w-full!"
                  placeholder={tr('默认自动', 'Automatic')}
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
