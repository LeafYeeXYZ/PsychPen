import { Form, Select } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import {
  postHocKeys,
  postHocLabels,
  type OneWayAnovaOptions as Option,
} from '../../lib/calculates/analysisOptions'
import { oneWayAnovaReport } from '../../lib/calculates/analysisReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function OneWayANOVA() {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(oneWayAnovaReport)
  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          className="w-full"
          layout="vertical"
          scrollToFirstError={{ block: 'nearest' }}
          onFinish={onFinish}
          initialValues={initialValues}
          autoComplete="off"
          disabled={disabled}
        >
          <Form.Item
            label={tr('因变量', 'Outcome')}
            name="value"
            rules={[
              { required: true, message: tr('请选择因变量', 'Choose an outcome') },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('group')) {
                    return Promise.reject(
                      tr(
                        '因变量和分组变量相同，请另选一列',
                        'Choose different outcome and grouping variables',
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
            label={tr('分组变量', 'Grouping variable')}
            name="group"
            rules={[
              { required: true, message: tr('请选择分组变量', 'Select a grouping variable') },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('value')) {
                    return Promise.reject(
                      tr(
                        '因变量和分组变量相同，请另选一列',
                        'Choose different outcome and grouping variables',
                      ),
                    )
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect
              placeholder={tr('请选择分组变量', 'Select a grouping variable')}
              kind="group"
            />
          </Form.Item>
          <Form.Item
            label={tr('事后检验（可多选或留空）', 'Post hoc tests (optional)')}
            name="method"
          >
            <Select
              className="w-full"
              placeholder={tr('请选择事后检验方法', 'Choose a post hoc test')}
              mode="multiple"
              options={postHocKeys.map((value) => ({ value, label: postHocLabels(tr)[value] }))}
            />
          </Form.Item>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
