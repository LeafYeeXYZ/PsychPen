import { Form, InputNumber } from 'antd'
import { useState } from 'react'

import { useAnalysis } from '../../hooks/useAnalysis'
import { mediationAnalysis, type MediationOptions } from '../../lib/calculates/testReports'
import { FormPanel } from '../widgets/FormPanel'
import { ModelDiagram } from '../widgets/ModelDiagram'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'
import { Seed } from './AnalysisForm'
export function SimpleMediatorTest() {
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
            <summary>查看简单中介模型示意图</summary>
            {diagram && (
              <ModelDiagram
                label="X 通过 M 间接预测 Y，同时保留 X 到 Y 的直接路径"
                source={`flowchart LR
                X[X] -->|a| M[M]
                M -->|b| Y[Y]
                X -->|c′| Y`}
              />
            )}
          </details>
          <Form.Item
            label="自变量 X"
            name="x"
            rules={[
              { required: true, message: '请选择自变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('m') || value === getFieldValue('y')) {
                    return Promise.reject('有相同的变量，请为 X、M、Y 选择不同的列')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择自变量" kind="numeric" />
          </Form.Item>
          <Form.Item
            label="中介变量 M"
            name="m"
            rules={[
              { required: true, message: '请选择中介变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('x') || value === getFieldValue('y')) {
                    return Promise.reject('有相同的变量，请为 X、M、Y 选择不同的列')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择中介变量" kind="numeric" />
          </Form.Item>
          <Form.Item
            label="因变量 Y"
            name="y"
            rules={[
              { required: true, message: '请选择因变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('x') || value === getFieldValue('m')) {
                    return Promise.reject('有相同的变量，请为 X、M、Y 选择不同的列')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择因变量" kind="numeric" />
          </Form.Item>
          <Form.Item
            label="Bootstrap 抽样次数"
            name="B"
            rules={[{ required: true, message: '请输入 Bootstrap 抽样次数' }]}
          >
            <InputNumber
              mode="spinner"
              className="w-full!"
              min={100}
              precision={0}
              max={100000}
              step={100}
              placeholder="请输入"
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
