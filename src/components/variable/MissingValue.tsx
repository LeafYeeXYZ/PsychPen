import { Button, Form, Select, Tag } from 'antd'

import { variableOptions } from '../../lib/calculates/variableActions'
import { useVariableUpdate } from './useVariableUpdate'

type Option = {
  variable: string[]
  missing?: string[]
}

export function MissingValue() {
  const { dataCols, disabled, update } = useVariableUpdate()

  return (
    <div className="component-main variable-view">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={({ variable, missing }) =>
            update({ kind: 'missing', names: variable, values: missing })
          }
          autoComplete="off"
          disabled={disabled}
        >
          <Form.Item
            label="变量名(可选择多个变量)"
            name="variable"
            rules={[{ required: true, message: '请选择变量' }]}
          >
            <Select
              className="w-full"
              placeholder="请选择变量"
              mode="multiple"
              options={variableOptions(dataCols, 'missing')}
            />
          </Form.Item>
          <Form.Item label="缺失值(可输入多个值/留空)" name="missing">
            <Select mode="tags" className="w-full" placeholder="请输入缺失值" />
          </Form.Item>
          <Form.Item>
            <Button className="mt-4" htmlType="submit" disabled={disabled} block>
              确定
            </Button>
          </Form.Item>
        </Form>
      </div>

      <div className="component-result variable-view">
        <p className="intro-text">通常, 在研究数据中不会直接将缺失值留空</p>
        <p className="intro-text">而是将缺失值替换为特定的值, 以便于后续的数据处理</p>
        <p className="intro-text">
          例如用 <Tag variant="outlined">-1</Tag>、<Tag variant="outlined">-99</Tag>、
          <Tag variant="outlined">99</Tag> 表示缺失值
        </p>
        <p className="intro-text">你可以在此页面定义这些缺失值, 以便将它们删除或插值</p>
      </div>
    </div>
  )
}
