import { Form, Radio, Select } from 'antd'
import { useState } from 'react'

import { useAnalysis } from '../../hooks/useAnalysis'
import {
  metricKeys,
  metricLabels,
  type DescriptionOptions as Option,
} from '../../lib/calculates/analysisOptions'
import { descriptionAnalysis } from '../../lib/calculates/analysisReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function Description() {
  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(descriptionAnalysis)
  const [formType, setFormType] = useState<Option['type']>(initialValues?.type ?? 'peer')
  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          className="w-full"
          layout="vertical"
          scrollToFirstError={{ block: 'nearest' }}
          onFinish={onFinish}
          autoComplete="off"
          initialValues={{
            type: 'peer',
            ...initialValues,
          }}
          disabled={disabled}
        >
          <Form.Item
            name="type"
            label="待描述统计的变量类型"
            rules={[{ required: true, message: '请选择待描述统计的变量类型' }]}
          >
            <Radio.Group
              className="w-full"
              block
              onChange={(e) => setFormType(e.target.value)}
              optionType="button"
              buttonStyle="solid"
            >
              <Radio value="peer">被试内变量</Radio>
              <Radio value="independent">被试间变量</Radio>
            </Radio.Group>
          </Form.Item>
          {formType === 'peer' ? (
            <Form.Item
              label="选择变量（可多选）"
              name="variables"
              rules={[{ required: true, message: '请选择变量' }]}
            >
              <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
            </Form.Item>
          ) : (
            <>
              <Form.Item
                label="选择数据变量"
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
          )}
          <Form.Item
            label="描述统计量（可多选）"
            name="statistic"
            rules={[{ required: true, message: '请选择描述统计量' }]}
          >
            <Select
              className="w-full"
              placeholder="请选择描述统计量"
              mode="multiple"
              options={metricKeys.map((value) => ({ value, label: metricLabels[value] }))}
            />
          </Form.Item>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
