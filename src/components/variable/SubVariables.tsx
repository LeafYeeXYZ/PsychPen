import { Form, InputNumber, Select, Space } from 'antd'

import { variableOptions } from '../../lib/calculates/variableActions'
import { ALLOWED_DISCRETE_METHODS } from '../../types'
import { FormPanel } from '../widgets/FormPanel'
import { useVariableUpdate } from './useVariableUpdate'
import { VariableAction, VariableGuide } from './VariableGuide'

type Option = {
  /** 变量名 */
  variables: string[]
  /** 子变量 */
  subVars?: string[]

  /** 离散化算法 */
  discretizeMethod?: ALLOWED_DISCRETE_METHODS
  /** 离散化分组数 */
  discretizeGroups?: number
}

const DISCRETE_METHODS = Object.values(ALLOWED_DISCRETE_METHODS).map((method) => ({
  label: method,
  value: method,
}))
const ALLOW_SUBVARS: {
  en: string
  cn: string
}[] = [
  { en: 'standard', cn: '标准化' },
  { en: 'center', cn: '中心化' },
  { en: 'discretize', cn: '离散化' },
]

export function SubVariables() {
  const { dataCols, disabled, update } = useVariableUpdate()
  const [form] = Form.useForm<Option>()
  const targets = Form.useWatch('variables', form)
  const showDiscretize = Form.useWatch('subVars', form)?.includes('discretize')

  function onFinish({ variables, subVars, discretizeMethod, discretizeGroups }: Option) {
    update({
      kind: 'subVariables',
      names: variables,
      subVars: subVars?.length
        ? {
            standard: subVars.includes('standard'),
            center: subVars.includes('center'),
            discrete:
              subVars.includes('discretize') && discretizeMethod && discretizeGroups !== undefined
                ? { method: discretizeMethod, groups: discretizeGroups }
                : undefined,
          }
        : undefined,
    })
  }

  return (
    <div className="component-main variable-view">
      <FormPanel>
        <Form<Option>
          className="w-full"
          layout="vertical"
          form={form}
          onFinish={onFinish}
          autoComplete="off"
          disabled={disabled}
        >
          <Form.Item
            label="源变量（可多选）"
            name="variables"
            rules={[{ required: true, message: '请选择变量' }]}
          >
            <Select
              className="w-full"
              placeholder="请选择变量"
              mode="multiple"
              options={variableOptions(dataCols, 'subVariables')}
            />
          </Form.Item>
          <Form.Item label="生成子变量（可多选）" name="subVars">
            <Select
              mode="multiple"
              className="w-full"
              placeholder="留空则会清除所有现有子变量"
              options={ALLOW_SUBVARS.map((subVar) => ({
                label: subVar.cn,
                value: subVar.en,
              }))}
            />
          </Form.Item>
          {showDiscretize && (
            <Form.Item label="离散化方法和分组数">
              <Space.Compact block>
                <Form.Item
                  noStyle
                  name="discretizeMethod"
                  rules={[{ required: true, message: '请选择离散化方法' }]}
                >
                  <Select
                    className="w-full"
                    placeholder="请选择离散化方法"
                    options={DISCRETE_METHODS}
                  />
                </Form.Item>
                <Space.Addon className="text-nowrap">离散为</Space.Addon>
                <Form.Item
                  noStyle
                  name="discretizeGroups"
                  rules={[{ required: true, message: '请输入离散化分组数' }]}
                >
                  <InputNumber className="w-full!" placeholder="请输入" min={2} step={1} />
                </Form.Item>
                <Space.Addon className="text-nowrap">组</Space.Addon>
              </Space.Compact>
            </Form.Item>
          )}
          <VariableAction disabled={disabled}>应用子变量设置</VariableAction>
        </Form>
      </FormPanel>
      <VariableGuide kind="subVariables" cols={dataCols} targets={targets}>
        <h2>如何转换变量</h2>
        <p>
          <strong>中心化</strong>　原始得分减去均值，保留原来的计量单位。
        </p>
        <p>
          <strong>标准化</strong>　将中心化得分除以标准差，用标准差为单位比较不同量尺。
        </p>
        <p>
          <strong>离散化</strong>
          　按等宽、等频或聚类生成分组。重新离散化会替换所选源变量已有的离散列。
        </p>
        <p>
          添加子变量会保留其他类型的转换。将「生成子变量」留空并应用，才会清除所选源变量的全部子变量。
        </p>
      </VariableGuide>
    </div>
  )
}
