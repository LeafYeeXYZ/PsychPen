import { Form } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import { oneLinearAnalysis, type OneLinearOptions } from '../../lib/calculates/testReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function OneLinearRegression() {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } =
    useAnalysis<OneLinearOptions>(oneLinearAnalysis)
  return (
    <div className="component-main">
      <FormPanel>
        <Form<OneLinearOptions>
          className="w-full"
          layout="vertical"
          scrollToFirstError={{ block: 'nearest' }}
          onFinish={onFinish}
          autoComplete="off"
          disabled={disabled}
          initialValues={initialValues}
        >
          <Form.Item
            label={tr('自变量 X', 'Predictor (X)')}
            name="x"
            rules={[
              { required: true, message: tr('请选择自变量', 'Choose predictors') },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('y')) {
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
            <VariableSelect placeholder={tr('请选择自变量', 'Choose predictors')} kind="numeric" />
          </Form.Item>
          <Form.Item
            label={tr('因变量 Y', 'Outcome (Y)')}
            name="y"
            rules={[
              { required: true, message: tr('请选择因变量', 'Choose an outcome') },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('x')) {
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
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
