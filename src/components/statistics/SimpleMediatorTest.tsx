import { useState } from 'react'

import { useAnalysis } from '../../hooks/useAnalysis'
import { useText } from '../../hooks/useLanguage'
import { mediationAnalysis, type MediationOptions } from '../../lib/calculates/testReports'
import { Form, Field } from '../controls/Form'
import { differentFrom } from '../controls/formStore'
import { NumberInput } from '../controls/Inputs'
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
          onFinish={onFinish}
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
          <Field
            label={tr('自变量 X', 'Predictor (X)')}
            name="x"
            rules={[
              { required: true, message: tr('请选择自变量', 'Choose predictors') },
              differentFrom(
                ['m', 'y'],
                tr(
                  '有相同的变量，请为 X、M、Y 选择不同的列',
                  'Choose separate columns for X, M and Y.',
                ),
              ),
            ]}
          >
            <VariableSelect placeholder={tr('请选择自变量', 'Choose predictors')} kind="numeric" />
          </Field>
          <Field
            label={tr('中介变量 M', 'Mediator (M)')}
            name="m"
            rules={[
              { required: true, message: tr('请选择中介变量', 'Select a mediator') },
              differentFrom(
                ['x', 'y'],
                tr(
                  '有相同的变量，请为 X、M、Y 选择不同的列',
                  'Choose separate columns for X, M and Y.',
                ),
              ),
            ]}
          >
            <VariableSelect
              placeholder={tr('请选择中介变量', 'Select a mediator')}
              kind="numeric"
            />
          </Field>
          <Field
            label={tr('因变量 Y', 'Outcome (Y)')}
            name="y"
            rules={[
              { required: true, message: tr('请选择因变量', 'Choose an outcome') },
              differentFrom(
                ['x', 'm'],
                tr(
                  '有相同的变量，请为 X、M、Y 选择不同的列',
                  'Choose separate columns for X, M and Y.',
                ),
              ),
            ]}
          >
            <VariableSelect placeholder={tr('请选择因变量', 'Choose an outcome')} kind="numeric" />
          </Field>
          <Field
            label={tr('Bootstrap 抽样次数', 'Bootstrap samples')}
            name="B"
            rules={[
              {
                required: true,
                message: tr('请输入 Bootstrap 抽样次数', 'Enter the number of bootstrap samples'),
              },
            ]}
          >
            <NumberInput
              className="w-full!"
              min={100}
              integer
              max={100000}
              step={100}
              placeholder={tr('请输入', 'Enter')}
            />
          </Field>
          <Seed />
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </FormPanel>

      <Report />
    </div>
  )
}
