import { Form, InputNumber } from 'antd'
import { useState } from 'react'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import { mediationAnalysis, type MediationOptions } from '../../lib/calculates/testReports'
import { FormPanel } from '../widgets/FormPanel'
import { ModelDiagram } from '../widgets/ModelDiagram'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'
import { Seed } from './AnalysisForm'
export function SimpleMediatorTest() {
  const tr = useText()

  const [diagram, setDiagram] = useState(false)
  const { disabled, onFinish, initialValues, cancel } =
    useAnalysis<MediationOptions>(mediationAnalysis)
  return (
    <div className="component-main">
      <FormPanel>
        <Form<MediationOptions>
          className="w-full"
          layout="vertical"
          scrollToFirstError={{ block: 'nearest' }}
          onFinish={onFinish}
          autoComplete="off"
          disabled={disabled}
          initialValues={{ B: 5000, seed: 2026, ...initialValues }}
        >
          <details className="model-help" onToggle={(e) => setDiagram(e.currentTarget.open)}>
            <summary>{tr('查看简单中介模型示意图', 'Show the simple mediation diagram')}</summary>
            {diagram && (
              <ModelDiagram
                label={tr(
                  'X 通过 M 间接预测 Y，同时保留 X 到 Y 的直接路径',
                  'X predicts Y indirectly through M and directly through the X → Y path.',
                )}
                source={`flowchart LR
                X[X] -->|a| M[M]
                M -->|b| Y[Y]
                X -->|c′| Y`}
              />
            )}
          </details>
          <Form.Item
            label={tr('自变量 X', 'Predictor (X)')}
            name="x"
            rules={[
              { required: true, message: tr('请选择自变量', 'Choose predictors') },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('m') || value === getFieldValue('y')) {
                    return Promise.reject(
                      tr(
                        '有相同的变量，请为 X、M、Y 选择不同的列',
                        'Choose separate columns for X, M and Y.',
                      ),
                    )
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder={tr('请选择自变量', 'Choose predictors')} kind="numeric" />
          </Form.Item>
          <Form.Item
            label={tr('中介变量 M', 'Mediator (M)')}
            name="m"
            rules={[
              { required: true, message: tr('请选择中介变量', 'Select a mediator') },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('x') || value === getFieldValue('y')) {
                    return Promise.reject(
                      tr(
                        '有相同的变量，请为 X、M、Y 选择不同的列',
                        'Choose separate columns for X, M and Y.',
                      ),
                    )
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect
              placeholder={tr('请选择中介变量', 'Select a mediator')}
              kind="numeric"
            />
          </Form.Item>
          <Form.Item
            label={tr('因变量 Y', 'Outcome (Y)')}
            name="y"
            rules={[
              { required: true, message: tr('请选择因变量', 'Choose an outcome') },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('x') || value === getFieldValue('m')) {
                    return Promise.reject(
                      tr(
                        '有相同的变量，请为 X、M、Y 选择不同的列',
                        'Choose separate columns for X, M and Y.',
                      ),
                    )
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder={tr('请选择因变量', 'Choose an outcome')} kind="numeric" />
          </Form.Item>
          <Form.Item
            label={tr('Bootstrap 抽样次数', 'Bootstrap samples')}
            name="B"
            rules={[
              {
                required: true,
                message: tr('请输入 Bootstrap 抽样次数', 'Enter the number of bootstrap samples'),
              },
            ]}
          >
            <InputNumber
              mode="spinner"
              className="w-full!"
              min={100}
              precision={0}
              max={100000}
              step={100}
              placeholder={tr('请输入', 'Enter')}
            />
          </Form.Item>
          <Seed />
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
