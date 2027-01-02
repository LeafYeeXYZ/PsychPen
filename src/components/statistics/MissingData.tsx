import { useText } from '../../hooks/useLanguage'
import { runMissingData } from '../../lib/calculates/runMissingData'
import { Field } from '../controls/Form'
import { Checkbox } from '../controls/Inputs'
import { AnalysisForm, VariableField } from './AnalysisForm'

export function MissingData() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={runMissingData}
      defaults={{ mcar: true }}
      note={tr(
        '统计当前筛选范围内的缺失值。已插值的单元格按有效值计。',
        'The analysis uses the current selection of rows. Imputed values count as observed.',
      )}
    >
      <VariableField name="variables" kind="all" label={tr('分析变量', 'Variables')} multiple />
      <Field name="mcar">
        <Checkbox>
          {tr('Little 完全随机缺失检验（数值变量）', 'Little’s MCAR test (numeric variables)')}
        </Checkbox>
      </Field>
    </AnalysisForm>
  )
}
