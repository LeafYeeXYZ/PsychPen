import { Button, Form, Select } from 'antd'

import { needsReference, variableOptions } from '../../lib/calculates/variableActions'
import { ALLOWED_INTERPOLATION_METHODS } from '../../types'
import { useVariableUpdate } from './useVariableUpdate'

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
  const targets = Form.useWatch('variables', form)

  return (
    <div className="component-main variable-view">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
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
            label="变量名(可选择多个变量)"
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
          <Form.Item label="插值方法(留空则清除插值设置)" name="method">
            <Select
              className="w-full"
              placeholder="请选择插值方法"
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
          <Form.Item>
            <Button className="mt-4" htmlType="submit" disabled={disabled} block>
              确定
            </Button>
          </Form.Item>
        </Form>
      </div>

      <div className="component-result variable-view">
        <p className="intro-text">研究中会因为各种原因导致数据缺失</p>
        <p className="intro-text">如果样本量较大, 直接删除缺失值是一个不错的选择</p>
        <p className="intro-text">但在心理学研究中, 往往实验样本比较珍贵</p>
        <p className="intro-text">因此, 研究者往往会选择合适的插值法来将缺失值替换为有效值</p>
      </div>
    </div>
  )
}
