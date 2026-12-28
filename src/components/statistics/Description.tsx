import { Form, Radio, Select } from 'antd'
import { useState } from 'react'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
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
  const tr = useText()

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
            label={tr('待描述统计的变量类型', 'Summarize')}
            rules={[
              { required: true, message: tr('请选择待描述统计的变量类型', 'Choose a data layout') },
            ]}
          >
            <Radio.Group
              className="w-full"
              block
              onChange={(e) => setFormType(e.target.value)}
              optionType="button"
              buttonStyle="solid"
            >
              <Radio value="peer">{tr('被试内变量', 'By variable')}</Radio>
              <Radio value="independent">{tr('被试间变量', 'By group')}</Radio>
            </Radio.Group>
          </Form.Item>
          {formType === 'peer' ? (
            <Form.Item
              label={tr('选择变量（可多选）', 'Variables')}
              name="variables"
              rules={[{ required: true, message: tr('请选择变量', 'Select variables') }]}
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
                label={tr('选择数据变量', 'Data variable')}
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
                  { required: true, message: tr('请选择分组变量', 'Select a grouping variable') },
                ]}
              >
                <VariableSelect
                  placeholder={tr('请选择分组变量', 'Select a grouping variable')}
                  kind="group"
                />
              </Form.Item>
            </>
          )}
          <Form.Item
            label={tr('描述统计量（可多选）', 'Statistics')}
            name="statistic"
            rules={[{ required: true, message: tr('请选择描述统计量', 'Select statistics') }]}
          >
            <Select
              className="w-full"
              placeholder={tr('请选择描述统计量', 'Select statistics')}
              mode="multiple"
              options={metricKeys.map((value) => ({ value, label: metricLabels(tr)[value] }))}
            />
          </Form.Item>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
