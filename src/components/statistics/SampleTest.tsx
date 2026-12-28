import { Form, Radio } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import {
  ksReport,
  kurtosisReport,
  leveneReport,
  type SampleOptions,
} from '../../lib/calculates/testReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

const reports = { ks: ksReport, kurtosis: kurtosisReport, levene: leveneReport }

export function SampleTest({ kind }: { kind: keyof typeof reports }) {
  const tr = useText()

  const { disabled, onFinish, initialValues, cancel } = useAnalysis<SampleOptions>(reports[kind])
  const levene = kind === 'levene'
  return (
    <div className="component-main">
      <FormPanel>
        <Form<SampleOptions>
          className="w-full"
          layout="vertical"
          scrollToFirstError={{ block: 'nearest' }}
          onFinish={onFinish}
          autoComplete="off"
          initialValues={{ type: 'paired', center: 'mean', ...initialValues }}
          disabled={disabled}
        >
          <Form.Item
            name="type"
            label={tr('待检验变量类型', 'Variable type')}
            rules={[
              { required: true, message: tr('请选择待检验变量类型', 'Select a variable type') },
            ]}
          >
            <Radio.Group className="w-full" block optionType="button" buttonStyle="solid">
              <Radio value="paired">{tr('被试内变量', 'By variable')}</Radio>
              <Radio value="independent">{tr('被试间变量', 'By group')}</Radio>
            </Radio.Group>
          </Form.Item>
          <Form.Item noStyle dependencies={['type']}>
            {({ getFieldValue }) =>
              getFieldValue('type') === 'paired' ? (
                <Form.Item
                  label={
                    levene
                      ? tr('选择变量(至少两个)', 'Select at least two variables')
                      : tr('变量(可多选)', 'Variables')
                  }
                  name="variables"
                  rules={[
                    { required: true, message: tr('请选择变量', 'Select variables') },
                    {
                      type: 'array',
                      min: levene ? 2 : 1,
                      message: levene
                        ? tr('至少选择两个变量', 'Select at least two variables')
                        : tr('请选择变量', 'Select variables'),
                    },
                  ]}
                >
                  <VariableSelect
                    placeholder={tr('请选择变量', 'Select variables')}
                    mode="multiple"
                    kind="numeric"
                  />
                </Form.Item>
              ) : (
                <>
                  <Form.Item
                    label={tr('数据变量', 'Data variable')}
                    name="variable"
                    rules={[
                      { required: true, message: tr('请选择数据变量', 'Select a data variable') },
                    ]}
                  >
                    <VariableSelect
                      placeholder={tr('请选择数据变量', 'Select a data variable')}
                      kind="numeric"
                    />
                  </Form.Item>
                  <Form.Item
                    label={tr('分组变量', 'Grouping variable')}
                    name="group"
                    rules={[
                      {
                        required: true,
                        message: tr('请选择分组变量', 'Select a grouping variable'),
                      },
                    ]}
                  >
                    <VariableSelect
                      placeholder={tr('请选择分组变量', 'Select a grouping variable')}
                      kind="group"
                    />
                  </Form.Item>
                </>
              )
            }
          </Form.Item>
          {levene && (
            <Form.Item
              name="center"
              label={tr('中心化方法', 'Centering method')}
              rules={[
                { required: true, message: tr('请选择中心化方法', 'Choose a centering method') },
              ]}
            >
              <Radio.Group className="w-full" block optionType="button" buttonStyle="solid">
                <Radio value="mean">{tr('均值', 'Mean')}</Radio>
                <Radio value="median">{tr('中位数', 'Median')}</Radio>
              </Radio.Group>
            </Form.Item>
          )}
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>
      <Report />
    </div>
  )
}
