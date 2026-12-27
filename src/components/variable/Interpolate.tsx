import { Form, Select } from 'antd'

import { needsReference, variableOptions } from '../../lib/calculates/variableActions'
import { ALLOWED_INTERPOLATION_METHODS } from '../../types'
import { FormPanel } from '../widgets/FormPanel'
import { useVariableUpdate } from './useVariableUpdate'
import { VariableAction, VariableGuide } from './VariableGuide'

type Option = {
  /** 变量名 */
  variables: string[]
  /** 插值方法 */
  method?: ALLOWED_INTERPOLATION_METHODS
  /** 插值参考变量 */
  peer?: string
}

const INTERPOLATE_METHODS = Object.values(ALLOWED_INTERPOLATION_METHODS)

export function Interpolate() {
  const { dataCols, disabled, update } = useVariableUpdate()
  const [form] = Form.useForm<Option>()
  const showReference = needsReference(Form.useWatch('method', form))
  const reference = Form.useWatch('peer', form)
  const targets = Form.useWatch('variables', form)

  return (
    <div className="component-main variable-view">
      <FormPanel>
        <Form<Option>
          className="w-full"
          layout="vertical"
          form={form}
          onFinish={({ variables, method, peer }) =>
            update({
              kind: 'interpolation',
              names: variables,
              method,
              reference: needsReference(method) ? peer : undefined,
            })
          }
          autoComplete="off"
          disabled={disabled}
        >
          <Form.Item
            label="变量（可多选）"
            name="variables"
            rules={[{ required: true, message: '请选择变量' }]}
          >
            <Select
              className="w-full"
              placeholder="请选择变量"
              mode="multiple"
              options={variableOptions(dataCols, 'interpolation')}
            />
          </Form.Item>
          <Form.Item label="插值方法" name="method">
            <Select
              className="w-full"
              placeholder="选择方法，留空可清除"
              allowClear
              options={INTERPOLATE_METHODS.map((method) => ({
                label: method,
                value: method,
              }))}
            />
          </Form.Item>
          {showReference && (
            <Form.Item
              label="插值参考变量"
              name="peer"
              preserve={false}
              rules={[{ required: true, message: '请选择插值参考变量' }]}
            >
              <Select
                className="w-full"
                placeholder="请选择插值参考变量"
                allowClear
                options={variableOptions(dataCols, 'reference').filter(
                  ({ value }) => !targets?.includes(value),
                )}
              />
            </Form.Item>
          )}
          <VariableAction disabled={disabled}>应用插值设置</VariableAction>
        </Form>
      </FormPanel>
      <VariableGuide kind="interpolation" cols={dataCols} targets={targets} reference={reference}>
        <h2>如何选择插值方法</h2>
        <p>
          均值和中位数使用该列的有效值。最临近点和拉格朗日插值还需要数值参考变量。插值基于整列有效配对，不会按被试自动分组。
        </p>
        <p>
          单次插值可能改变变异和相关。请先核对缺失原因，并记录所用方法。留空并应用可清除所选变量的插值设置。
        </p>
      </VariableGuide>
    </div>
  )
}
