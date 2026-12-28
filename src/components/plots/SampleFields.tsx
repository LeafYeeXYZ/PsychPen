import { Form, Input, Radio, Space } from 'antd'

import { useText } from '../../hooks/useLanguage'
import { VariableSelect } from '../widgets/VariableSelect'

export function SampleFields({
  stacked = false,
  xDefault = '',
  yDefault = '',
}: {
  stacked?: boolean
  xDefault?: string
  yDefault?: string
}) {
  const tr = useText()

  const form = Form.useFormInstance()
  const type = Form.useWatch('type', form) ?? form.getFieldValue('type')
  return (
    <>
      <Form.Item
        name="type"
        label={tr('待绘图变量类型', 'Variable layout')}
        rules={[{ required: true }]}
      >
        <Radio.Group block optionType="button" buttonStyle="solid">
          <Radio value="peer">{tr('被试内变量', 'By variable')}</Radio>
          <Radio value="independent">{tr('被试间变量', 'By group')}</Radio>
        </Radio.Group>
      </Form.Item>
      {type === 'independent' ? (
        <>
          <Form.Item label={tr('X 轴分组变量与标签', 'X-axis group and label')}>
            <Space.Compact block>
              <Form.Item
                noStyle
                name="groupVar"
                rules={[
                  { required: true, message: tr('请选择分组变量', 'Select a grouping variable') },
                ]}
              >
                <VariableSelect
                  aria-label={tr('X 轴分组变量', 'X-axis grouping variable')}
                  placeholder={tr('请选择分组变量', 'Select group')}
                  kind="group"
                />
              </Form.Item>
              <Form.Item name="xLabel" noStyle>
                <Input
                  aria-label={tr('X 轴标签', 'X-axis label')}
                  className="w-max"
                  placeholder={tr('标签默认为变量名', 'Variable name')}
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label={tr('Y 轴数据变量与标签', 'Y-axis variables and label')}>
            <Space.Compact block>
              <Form.Item
                noStyle
                name="dataVar"
                rules={[
                  { required: true, message: tr('请选择数据变量', 'Select a data variable') },
                ]}
              >
                <VariableSelect
                  aria-label={tr('Y 轴数据变量', 'Y-axis variables')}
                  placeholder={tr('请选择数据变量', 'Select variable')}
                  kind="numeric"
                />
              </Form.Item>
              <Form.Item name="yLabel" noStyle>
                <Input
                  aria-label={tr('Y 轴标签', 'Y-axis label')}
                  className="w-max"
                  placeholder={tr('标签默认为变量名', 'Variable name')}
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
        </>
      ) : (
        <>
          <Form.Item
            name="variables"
            label={tr('配对变量（按 X 轴顺序多选）', 'Paired variables in X-axis order')}
            rules={[{ required: true, message: tr('请选择配对变量', 'Select paired variables') }]}
          >
            <VariableSelect
              placeholder={tr('请选择配对变量', 'Select paired variables')}
              mode="multiple"
              kind="numeric"
            />
          </Form.Item>
          <Form.Item label={tr('X 轴与 Y 轴标签', 'X- and Y-axis labels')}>
            <Space.Compact block>
              <Form.Item noStyle name="xLabel">
                <Input
                  aria-label={tr('X 轴标签', 'X-axis label')}
                  className="w-full"
                  placeholder={
                    !xDefault
                      ? tr('可选轴名', 'Optional label')
                      : tr('X 轴默认显示{0}', 'Default X label: {0}', xDefault)
                  }
                />
              </Form.Item>
              <Form.Item noStyle name="yLabel">
                <Input
                  aria-label={tr('Y 轴标签', 'Y-axis label')}
                  className="w-full"
                  placeholder={
                    !yDefault
                      ? tr('可选轴名', 'Optional label')
                      : tr('Y 轴默认显示{0}', 'Default Y label: {0}', yDefault)
                  }
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
        </>
      )}
      {stacked && (
        <Form.Item
          name="stackVar"
          label={tr('分组变量', 'Grouping variable')}
          rules={[{ required: true, message: tr('请选择分组变量', 'Select a grouping variable') }]}
        >
          <VariableSelect
            placeholder={tr('请选择分组变量', 'Select a grouping variable')}
            kind="group"
          />
        </Form.Item>
      )}
    </>
  )
}
