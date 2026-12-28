import { Form, Select } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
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
  const tr = useText()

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
            label={tr('配对变量', 'Paired variables')}
            name="value"
            rules={[
              { required: true, message: tr('请选择配对变量', 'Select paired variables') },
              {
                type: 'array',
                min: 2,
                message: tr('请选择至少两个配对变量', 'Select at least two paired variables'),
              },
            ]}
          >
            <VariableSelect
              placeholder={tr('请选择因变量', 'Choose an outcome')}
              mode="multiple"
              kind="numeric"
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
          <p className="field-note">
            {tr('Cohen’s d 和事后检验使用 MS', 'Cohen’s d and post hoc tests use MS')}
            <sub>error</sub>
          </p>
          <p className="field-note">
            {tr(
              '三个及以上条件自动给出球形性检验、GG 和 HF 校正及 Holm 配对比较',
              'Three or more conditions include a sphericity test, GG and HF corrections, and Holm pairwise comparisons',
            )}
          </p>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
