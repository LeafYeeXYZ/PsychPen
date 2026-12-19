import { Form, Select } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import {
  postHocKeys,
  postHocLabels,
  type PeerAnovaOptions as Option,
} from '../../lib/calculates/analysisOptions'
import { peerAnovaReport } from '../../lib/calculates/analysisReports'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function PeerANOVA() {
  const { disabled, onFinish, initialValues } = useAnalysis<Option>(peerAnovaReport)
  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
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
          <Form.Item label="事后检验方法(可多选/留空)" name="method">
            <Select
              className="w-full"
              placeholder="请选择事后检验方法"
              mode="multiple"
              options={postHocKeys.map((value) => ({ value, label: postHocLabels[value] }))}
            />
          </Form.Item>
          <ReportActions />
          <p className="mt-5 w-full text-center text-xs text-gray-400">
            注: Cohen's d 和事后检验均使用 MS<sub>error</sub> 代替 MS
            <sub>within</sub>
          </p>
          <p className="mt-1 w-full text-center text-xs text-gray-400">
            对于重复测量方差分析, 事后检验推荐使用 Bonferroni 方法
          </p>
        </Form>
      </div>

      <Report />
    </div>
  )
}
