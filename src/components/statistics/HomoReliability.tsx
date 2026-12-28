import { Form, InputNumber, Radio, Space } from 'antd'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import {
  homoReliabilityReport,
  type HomoReliabilityOptions as Option,
} from '../../lib/calculates/reliabilityReports'
import { FormPanel } from '../widgets/FormPanel'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function HomoReliability() {
  const tr = useText()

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
            label={tr('量表的所有变量', 'Scale items')}
            name="variables"
            rules={[
              { required: true, message: tr('请选择变量', 'Select variables') },
              {
                type: 'array',
                min: 2,
                message: tr('至少选择两个变量', 'Select at least two variables'),
              },
            ]}
          >
            <VariableSelect
              placeholder={tr('请选择变量', 'Select variables')}
              mode="multiple"
              kind="numeric"
            />
          </Form.Item>
          <Form.Item label={tr('分组变量（可选）', 'Grouping variable (optional)')} name="group">
            <VariableSelect
              kind="group"
              placeholder={tr('请选择变量', 'Select variables')}
              allowClear
            />
          </Form.Item>
          <Form.Item
            label={tr('Omega 系数', 'McDonald’s omega')}
            name="calculateOmega"
            rules={[
              {
                required: true,
                message: tr('请选择是否计算 Omega 系数', 'Choose whether to estimate omega'),
              },
            ]}
          >
            <Radio.Group block buttonStyle="solid">
              <Radio.Button value={true}>{tr('计算', 'Calculate')}</Radio.Button>
              <Radio.Button value={false}>{tr('不计算', 'Skip')}</Radio.Button>
            </Radio.Group>
          </Form.Item>
          <Form.Item noStyle dependencies={['calculateOmega']}>
            {({ getFieldValue }) =>
              getFieldValue('calculateOmega') && (
                <Form.Item label={tr('手动指定 Omega 系数的因子数', 'Number of factors for omega')}>
                  <Space.Compact block>
                    <Space.Addon className="text-nowrap">{tr('提取', 'Extract')}</Space.Addon>
                    <Form.Item name="manualNFactors" noStyle>
                      <InputNumber
                        placeholder={tr('留空自动设置', 'Automatic')}
                        min={1}
                        step={1}
                        precision={0}
                        className="w-full!"
                      />
                    </Form.Item>
                    <Space.Addon className="text-nowrap">{tr('个因子', 'factors')}</Space.Addon>
                  </Space.Compact>
                </Form.Item>
              )
            }
          </Form.Item>
          <p className="field-note">
            {tr(
              '默认取 3 个因子，5 题取 2 个，4 题及以下取 1 个。单维量表可指定 1 个因子。',
              'Defaults to 3 factors for 6 or more items, 2 for 5 items and 1 for up to 4 items. For a unidimensional scale, set this to 1.',
            )}
          </p>
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
