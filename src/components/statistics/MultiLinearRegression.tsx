import { Form, Select } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import {
  regressionKeys,
  regressionLabels,
  type MultiLinearOptions as Option,
} from '../../lib/calculates/analysisOptions'
import { multiLinearAnalysis } from '../../lib/calculates/multiLinearReport'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function MultiLinearRegression() {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(multiLinearAnalysis)
  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          className="w-full"
          layout="vertical"
          scrollToFirstError={{ block: 'nearest' }}
          onFinish={onFinish}
          autoComplete="off"
          disabled={disabled}
          initialValues={{
            method: 'standard',
            ...initialValues,
          }}
        >
          <Form.Item
            label={tr('自变量 X（可多选）', 'Predictors (X)')}
            name="x"
            rules={[
              { required: true, message: tr('请选择自变量', 'Choose predictors') },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value?.some((variable: string) => variable === getFieldValue('y'))) {
                    return Promise.reject(
                      tr(
                        '自变量和因变量相同，请另选一列',
                        'Choose different predictors and outcome',
                      ),
                    )
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect
              placeholder={tr('请选择自变量', 'Choose predictors')}
              mode="multiple"
              kind="numeric"
            />
          </Form.Item>
          <Form.Item
            label={tr('因变量 Y', 'Outcome (Y)')}
            name="y"
            rules={[
              { required: true, message: tr('请选择因变量', 'Choose an outcome') },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (getFieldValue('x')?.some((variable: string) => variable === value)) {
                    return Promise.reject(
                      tr(
                        '自变量和因变量相同，请另选一列',
                        'Choose different predictors and outcome',
                      ),
                    )
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder={tr('请选择因变量', 'Choose an outcome')} kind="numeric" />
          </Form.Item>
          <Form.Item
            label={tr('回归方式', 'Entry method')}
            name="method"
            rules={[{ required: true, message: tr('请选择回归方式', 'Choose an entry method') }]}
          >
            <Select
              className="w-full"
              placeholder={tr('请选择回归方式', 'Choose an entry method')}
              options={regressionKeys.map((value) => ({
                value,
                label: regressionLabels(tr)[value],
              }))}
            />
          </Form.Item>
          <p className="field-note">
            {tr(
              '逐步回归的加入和剔除标准为 p < 0.05',
              'Stepwise selection retains predictors with p < 0.05.',
            )}
            <br />
            {tr(
              '若要一次加入多个变量，请在方法菜单选择「分块回归」',
              'Use hierarchical regression to enter several predictors in one step',
            )}
          </p>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
