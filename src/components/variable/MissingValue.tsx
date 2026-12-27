import { Form, Select } from 'antd'

import { variableOptions } from '../../lib/calculates/variableActions'
import { FormPanel } from '../widgets/FormPanel'
import { useVariableUpdate } from './useVariableUpdate'
import { VariableAction, VariableGuide } from './VariableGuide'

type Option = {
  variable: string[]
  missing?: string[]
}

export function MissingValue() {
  const [form] = Form.useForm<Option>()
  const targets = Form.useWatch('variable', form)
  const { dataCols, disabled, update } = useVariableUpdate()

  return (
    <div className="component-main variable-view">
      <FormPanel>
        <Form<Option>
          form={form}
          className="w-full"
          layout="vertical"
          onFinish={({ variable, missing }) =>
            update({ kind: 'missing', names: variable, values: missing })
          }
          autoComplete="off"
          disabled={disabled}
        >
          <Form.Item
            label="变量（可多选）"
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
          <Form.Item label="缺失编码" name="missing">
            <Select mode="tags" className="w-full" placeholder="输入编码后按回车，留空可清除" />
          </Form.Item>
          <VariableAction disabled={disabled}>应用缺失值设置</VariableAction>
        </Form>
      </FormPanel>
      <VariableGuide kind="missing" cols={dataCols} targets={targets}>
        <h2>如何定义缺失值</h2>
        <p>
          如果问卷用 <code>-99</code> 代表未作答，在缺失编码框输入 <code>-99</code>{' '}
          后按回车。每个编码单独确认。
        </p>
        <p>
          只添加编码表中明确标为缺失的值。留空并应用可清除所选列的自定义编码，原始空白仍按缺失处理。
        </p>
      </VariableGuide>
    </div>
  )
}
