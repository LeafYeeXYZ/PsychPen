import { useText } from '../../hooks/useLanguage'
import { correlationCorrections } from '../../lib/calculates/adjust'
import { runDemographics } from '../../lib/calculates/runDemographics'
import { Field } from '../controls/Form'
import { Checkbox } from '../controls/Inputs'
import { AnalysisForm, Choice, VariableField } from './AnalysisForm'

export function Demographics() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={runDemographics}
      defaults={{ method: 'welch', correction: 'holm', postHoc: false }}
      note={tr(
        '各组合分别剔除缺失。若选择校正，总体检验一并校正，事后比较在各组合内校正。',
        'Each combination uses its own complete cases. Adjustments cover all main tests together and each set of pairwise tests separately.',
      )}
    >
      <VariableField
        name="groups"
        kind="group"
        multiple
        label={tr('分组变量', 'Grouping variables')}
      />
      <VariableField name="outcomes" multiple label={tr('因变量', 'Outcomes')} />
      <Choice
        name="method"
        label={tr('检验方法', 'Test')}
        options={{
          welch: tr('Welch t 检验与方差分析', 'Welch t test and ANOVA'),
          standard: tr('等方差 t 检验与方差分析', 'Equal-variance t test and ANOVA'),
          rank: tr('非参数检验（U / H）', 'Rank tests (U / H)'),
        }}
      />
      <Choice
        name="correction"
        label={tr('多重检验校正', 'Multiple testing adjustment')}
        options={correlationCorrections(tr)}
      />
      <Field name="postHoc">
        <Checkbox>{tr('三组及以上做两两比较', 'Compare pairs for three or more groups')}</Checkbox>
      </Field>
    </AnalysisForm>
  )
}
