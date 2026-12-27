import { Form, Select } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import {
  postHocKeys,
  postHocLabels,
  type PeerAnovaOptions as Option,
} from '../../lib/calculates/analysisOptions'
import { repeatedAnalysis } from '../../lib/calculates/robustAnova'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function PeerANOVA() {
  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(repeatedAnalysis)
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
            label="配对变量"
            name="value"
            rules={[
              { required: true, message: '请选择配对变量' },
              { type: 'array', min: 2, message: '请选择至少两个配对变量' },
            ]}
          >
            <VariableSelect placeholder="请选择因变量" mode="multiple" kind="numeric" />
          </Form.Item>
          <Form.Item label="事后检验（可多选或留空）" name="method">
            <Select
              className="w-full"
              placeholder="请选择事后检验方法"
              mode="multiple"
              options={postHocKeys.map((value) => ({ value, label: postHocLabels[value] }))}
            />
          </Form.Item>
          <p className="field-note">
            注: Cohen's d 和事后检验均使用 MS<sub>error</sub> 代替 MS
            <sub>within</sub>
          </p>
          <p className="field-note">
            三个及以上条件自动给出球形性检验、GG 和 HF 校正及 Holm 配对比较。
          </p>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
