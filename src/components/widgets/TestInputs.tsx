import { Form, InputNumber, Select, Space } from 'antd'

import { useText } from '../../hooks/useLanguage'

export function SignificanceInput() {
  const tr = useText()

  return (
    <Form.Item
      noStyle
      name="alpha"
      rules={[
        { required: true, message: tr('请输入显著性水平', 'Enter a significance level') },
        {
          type: 'number',
          validator: (_, value: unknown) =>
            typeof value === 'number' && value > 0 && value < 1
              ? Promise.resolve()
              : Promise.reject(
                  new Error(
                    tr(
                      '显著性水平须大于 0 且小于 1',
                      'The significance level must lie strictly between 0 and 1',
                    ),
                  ),
                ),
        },
      ]}
    >
      <InputNumber
        aria-label={tr('显著性水平', 'Significance level')}
        className="w-full!"
        placeholder={tr('请输入显著性水平', 'Enter a significance level')}
        min={0}
        max={1}
        step={0.01}
      />
    </Form.Item>
  )
}

export function TestInputs() {
  const tr = useText()

  return (
    <>
      <Form.Item
        label={tr('检验值', 'Test value')}
        name="expect"
        rules={[{ required: true, message: tr('请输入检验值', 'Enter the test value') }]}
      >
        <InputNumber className="w-full!" placeholder={tr('请输入检验值', 'Enter the test value')} />
      </Form.Item>
      <Form.Item label={tr('检验方向和显著性水平', 'Alternative and significance level')}>
        <Space.Compact block>
          <Form.Item
            noStyle
            name="alternative"
            rules={[{ required: true, message: tr('请选择检验方向', 'Choose the test direction') }]}
          >
            <Select
              className="w-full"
              placeholder={tr('请选择检验方向', 'Choose the test direction')}
              aria-label={tr('检验方向', 'Alternative')}
            >
              <Select.Option value="two.sided">{tr('双尾检验', 'Two-tailed')}</Select.Option>
              <Select.Option value="less">{tr('左尾（＜）', 'Left-tailed (<)')}</Select.Option>
              <Select.Option value="greater">{tr('右尾（＞）', 'Right-tailed (>)')}</Select.Option>
            </Select>
          </Form.Item>
          <Space.Addon className="text-nowrap">α =</Space.Addon>
          <SignificanceInput />
        </Space.Compact>
      </Form.Item>
    </>
  )
}
