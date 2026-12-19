import { Form, InputNumber, Radio, Space } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useStates } from '../../hooks/useStates'
import {
  homoReliabilityReport,
  type HomoReliabilityOptions as Option,
} from '../../lib/calculates/reliabilityReports'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function HomoReliability() {
  const getR = useStates((state) => state.getR)
  const { disabled, onFinish, initialValues, cancel } = useAnalysis<Option>(
    (rows, values, signal) => homoReliabilityReport(rows, values, signal, getR),
  )

  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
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
          <Form.Item label="分组变量(可选)" name="group">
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
                        placeholder="留空使用 psych 默认值"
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
          <ReportActions onCancel={disabled ? cancel : undefined} />
          <p className="mt-5 w-full text-center text-xs text-gray-400">
            计算 Omega 系数依赖 R 语言模块及 psych 包
          </p>
          <p className="mt-1 w-full text-center text-xs text-gray-400">
            首次运行会联网加载相关资源, 请耐心等待
          </p>
        </Form>
      </div>

      <Report />
    </div>
  )
}
