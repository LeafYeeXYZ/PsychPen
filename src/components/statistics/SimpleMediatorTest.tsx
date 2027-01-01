import { useText } from '../../hooks/useLanguage'
import { mediationAnalysis } from '../../lib/calculates/testReports'
import { dateSeed } from '../../lib/utils'
import { Field } from '../controls/Form'
import { differentFrom } from '../controls/formStore'
import { VariableSelect } from '../widgets/VariableSelect'
import { AnalysisForm, BootstrapFields } from './AnalysisForm'
import { MediationDiagram } from './MediationDiagram'

export function SimpleMediatorTest() {
  const tr = useText()
  const fields = [
    ['x', tr('自变量 X', 'Predictor (X)'), tr('请选择自变量', 'Choose predictors')],
    ['m', tr('中介变量 M', 'Mediator (M)'), tr('请选择中介变量', 'Select a mediator')],
    ['y', tr('因变量 Y', 'Outcome (Y)'), tr('请选择因变量', 'Choose an outcome')],
  ]
  const duplicate = tr(
    '有相同的变量，请为 X、M、Y 选择不同的列',
    'Choose separate columns for X, M and Y.',
  )
  return (
    <AnalysisForm calculate={mediationAnalysis} defaults={{ B: 5000, seed: dateSeed() }}>
      <MediationDiagram model="simple" />
      {fields.map(([name, label, placeholder]) => (
        <Field
          key={name}
          name={name}
          label={label}
          rules={[
            { required: true, message: placeholder },
            differentFrom(
              ['x', 'm', 'y'].filter((key) => key !== name),
              duplicate,
            ),
          ]}
        >
          <VariableSelect placeholder={placeholder} kind="numeric" />
        </Field>
      ))}
      <BootstrapFields />
    </AnalysisForm>
  )
}
