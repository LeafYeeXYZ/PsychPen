import { Form, InputNumber, Radio, Space } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import {
  homoReliabilityReport,
  type HomoReliabilityOptions as Option,
} from '../../lib/calculates/reliabilityReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function HomoReliability() {
  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(homoReliabilityReport)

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
          initialValues={{ calculateOmega: false, ...initialValues }}
        >
          <Form.Item
            label="量表的所有变量"
            name="variables"
            rules={[
              { required: true, message: '请选择变量' },
              { type: 'array', min: 2, message: '至少选择两个变量' },
            ]}
          >
            <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
          </Form.Item>
          <Form.Item label="分组变量（可选）" name="group">
            <VariableSelect kind="group" placeholder="请选择变量" allowClear />
          </Form.Item>
          <Form.Item
            label="Omega 系数"
            name="calculateOmega"
            rules={[{ required: true, message: '请选择是否计算 Omega 系数' }]}
          >
            <Radio.Group block buttonStyle="solid">
              <Radio.Button value={true}>计算</Radio.Button>
              <Radio.Button value={false}>不计算</Radio.Button>
            </Radio.Group>
          </Form.Item>
          <Form.Item noStyle dependencies={['calculateOmega']}>
            {({ getFieldValue }) =>
              getFieldValue('calculateOmega') && (
                <Form.Item label="手动指定 Omega 系数的因子数">
                  <Space.Compact block>
                    <Space.Addon className="text-nowrap">提取</Space.Addon>
                    <Form.Item name="manualNFactors" noStyle>
                      <InputNumber
                        placeholder="留空自动设置"
                        min={1}
                        step={1}
                        precision={0}
                        className="w-full!"
                      />
                    </Form.Item>
                    <Space.Addon className="text-nowrap">个因子</Space.Addon>
                  </Space.Compact>
                </Form.Item>
              )
            }
          </Form.Item>
          <p className="field-note">
            默认取 3 个因子，5 题取 2 个，4 题及以下取 1 个。单维量表可指定 1 个因子。
          </p>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
