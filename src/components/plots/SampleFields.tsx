import { Form, Input, Radio, Space } from 'antd'

import { VariableSelect } from '../widgets/VariableSelect'

export function SampleFields({
  stacked = false,
  xDefault = 'X',
  yDefault = 'Y',
}: {
  stacked?: boolean
  xDefault?: string
  yDefault?: string
}) {
  const form = Form.useFormInstance()
  const type = Form.useWatch('type', form) ?? form.getFieldValue('type')
  return (
    <>
      <Form.Item name="type" label="待绘图变量类型" rules={[{ required: true }]}>
        <Radio.Group block optionType="button" buttonStyle="solid">
          <Radio value="peer">被试内变量</Radio>
          <Radio value="independent">被试间变量</Radio>
        </Radio.Group>
      </Form.Item>
      {type === 'independent' ? (
        <>
          <Form.Item label="分组(X)变量及其标签">
            <Space.Compact block>
              <Form.Item
                noStyle
                name="groupVar"
                rules={[{ required: true, message: '请选择分组变量' }]}
              >
                <VariableSelect placeholder="请选择分组变量" kind="group" />
              </Form.Item>
              <Form.Item name="xLabel" noStyle>
                <Input className="w-max" placeholder="标签默认为变量名" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="数据(Y)变量及其标签">
            <Space.Compact block>
              <Form.Item
                noStyle
                name="dataVar"
                rules={[{ required: true, message: '请选择数据变量' }]}
              >
                <VariableSelect placeholder="请选择数据变量" kind="numeric" />
              </Form.Item>
              <Form.Item name="yLabel" noStyle>
                <Input className="w-max" placeholder="标签默认为变量名" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
        </>
      ) : (
        <>
          <Form.Item
            name="variables"
            label="选择配对变量(X轴各点)(可多选)"
            rules={[{ required: true, message: '请选择配对变量' }]}
          >
            <VariableSelect placeholder="请选择配对变量" mode="multiple" kind="numeric" />
          </Form.Item>
          <Form.Item label="自定义X轴和Y轴标签">
            <Space.Compact block>
              <Form.Item noStyle name="xLabel">
                <Input className="w-full" placeholder={`X轴标签默认为${xDefault}`} />
              </Form.Item>
              <Form.Item noStyle name="yLabel">
                <Input className="w-full" placeholder={`Y轴标签默认为${yDefault}`} />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
        </>
      )}
      {stacked && (
        <Form.Item
          name="stackVar"
          label="堆叠变量"
          rules={[{ required: true, message: '请选择堆叠变量' }]}
        >
          <VariableSelect placeholder="请选择堆叠变量" kind="group" />
        </Form.Item>
      )}
    </>
  )
}
