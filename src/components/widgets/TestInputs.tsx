import { Form, InputNumber, Select, Space } from 'antd'

export function SignificanceInput() {
  return (
    <Form.Item
      noStyle
      name="alpha"
      rules={[
        { required: true, message: '请输入显著性水平' },
        {
          type: 'number',
          validator: (_, value: unknown) =>
            typeof value === 'number' && value > 0 && value < 1
              ? Promise.resolve()
              : Promise.reject(new Error('显著性水平须大于 0 且小于 1')),
        },
      ]}
    >
      <InputNumber
        aria-label="显著性水平"
        className="w-full!"
        placeholder="请输入显著性水平"
        min={0}
        max={1}
        step={0.01}
      />
    </Form.Item>
  )
}

export function TestInputs() {
  return (
    <>
      <Form.Item label="检验值" name="expect" rules={[{ required: true, message: '请输入检验值' }]}>
        <InputNumber className="w-full!" placeholder="请输入检验值" />
      </Form.Item>
      <Form.Item label="检验方向和显著性水平">
        <Space.Compact block>
          <Form.Item
            noStyle
            name="alternative"
            rules={[{ required: true, message: '请选择检验方向' }]}
          >
            <Select className="w-full" placeholder="请选择检验方向" aria-label="检验方向">
              <Select.Option value="two.sided">双尾检验</Select.Option>
              <Select.Option value="less">左尾（＜）</Select.Option>
              <Select.Option value="greater">右尾（＞）</Select.Option>
            </Select>
          </Form.Item>
          <Space.Addon className="text-nowrap">α =</Space.Addon>
          <SignificanceInput />
        </Space.Compact>
      </Form.Item>
    </>
  )
}
