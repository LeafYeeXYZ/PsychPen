import { Form, Radio } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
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
            label="待检验变量类型"
            rules={[{ required: true, message: '请选择待检验变量类型' }]}
          >
            <Radio.Group className="w-full" block optionType="button" buttonStyle="solid">
              <Radio value="paired">被试内变量</Radio>
              <Radio value="independent">被试间变量</Radio>
            </Radio.Group>
          </Form.Item>
          <Form.Item noStyle dependencies={['type']}>
            {({ getFieldValue }) =>
              getFieldValue('type') === 'paired' ? (
                <Form.Item
                  label={levene ? '选择变量(至少两个)' : '变量(可多选)'}
                  name="variables"
                  rules={[
                    { required: true, message: '请选择变量' },
                    {
                      type: 'array',
                      min: levene ? 2 : 1,
                      message: levene ? '至少选择两个变量' : '请选择变量',
                    },
                  ]}
                >
                  <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
                </Form.Item>
              ) : (
                <>
                  <Form.Item
                    label="数据变量"
                    name="variable"
                    rules={[{ required: true, message: '请选择数据变量' }]}
                  >
                    <VariableSelect placeholder="请选择数据变量" kind="numeric" />
                  </Form.Item>
                  <Form.Item
                    label="分组变量"
                    name="group"
                    rules={[{ required: true, message: '请选择分组变量' }]}
                  >
                    <VariableSelect placeholder="请选择分组变量" kind="group" />
                  </Form.Item>
                </>
              )
            }
          </Form.Item>
          {levene && (
            <Form.Item
              name="center"
              label="中心化方法"
              rules={[{ required: true, message: '请选择中心化方法' }]}
            >
              <Radio.Group className="w-full" block optionType="button" buttonStyle="solid">
                <Radio value="mean">均值</Radio>
                <Radio value="median">中位数</Radio>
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
