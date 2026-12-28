import { Form, Select } from 'antd'

import { useText } from '../../hooks/useLanguage'
import { variableOptions } from '../../lib/calculates/variableActions'
import { FormPanel } from '../widgets/FormPanel'
import { useVariableUpdate } from './useVariableUpdate'
import { VariableAction, VariableGuide } from './VariableGuide'

type Option = {
  variable: string[]
  missing?: string[]
}

export function MissingValue() {
  const tr = useText()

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
            label={tr('变量（可多选）', 'Variables')}
            name="variable"
            rules={[{ required: true, message: tr('请选择变量', 'Select variables') }]}
          >
            <Select
              className="w-full"
              placeholder={tr('请选择变量', 'Select variables')}
              mode="multiple"
              options={variableOptions(dataCols, 'missing', tr)}
            />
          </Form.Item>
          <Form.Item label={tr('缺失编码', 'Missing codes')} name="missing">
            <Select
              mode="tags"
              className="w-full"
              placeholder={tr('输入编码后按回车，留空可清除', 'Press Enter after each code')}
            />
          </Form.Item>
          <VariableAction disabled={disabled}>
            {tr('应用缺失值设置', 'Apply missing codes')}
          </VariableAction>
        </Form>
      </FormPanel>
      <VariableGuide kind="missing" cols={dataCols} targets={targets}>
        <h2>{tr('如何定义缺失值', 'Define missing values')}</h2>
        <p>
          {tr('如果问卷用', 'If')} <code>-99</code>{' '}
          {tr('代表未作答，在缺失编码框输入', 'marks an unanswered item, enter')} <code>-99</code>{' '}
          {tr('后按回车。每个编码单独确认', 'and press Enter. Confirm each code separately.')}
        </p>
        <p>
          {tr(
            '只添加编码表中明确标为缺失的值。留空并应用可清除所选列的自定义编码，原始空白仍按缺失处理',
            'Use the codes in the codebook. Leave blank and apply to clear custom codes. Blank cells remain missing.',
          )}
        </p>
      </VariableGuide>
    </div>
  )
}
