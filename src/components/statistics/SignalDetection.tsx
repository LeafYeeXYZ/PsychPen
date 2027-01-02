import { useText } from '../../hooks/useLanguage'
import { signalDetectionReport } from '../../lib/calculates/signalDetection'
import { AnalysisForm, Choice, VariableField } from './AnalysisForm'
import { Counts, TargetEvent } from './GroupAnalyses'

export function SignalDetection() {
  const tr = useText()
  return (
    <AnalysisForm calculate={signalDetectionReport} defaults={{ correction: 'extreme' }}>
      <VariableField name="stimulus" kind="group" label={tr('刺激', 'Stimulus')} />
      <TargetEvent source="stimulus" name="signal" label={tr('有信号的取值', 'Signal present')} />
      <VariableField name="response" kind="group" label={tr('反应', 'Response')} />
      <TargetEvent source="response" name="yes" label={tr('回答“有”的取值', 'Yes response')} />
      <VariableField
        name="groups"
        kind="group"
        multiple
        optional
        label={tr('分组变量', 'Group by')}
        placeholder={tr('可按被试、条件分组', 'Optional participant or condition columns')}
      />
      <Counts />
      <Choice
        name="correction"
        label={tr('比例校正', 'Rate correction')}
        options={{
          extreme: tr('只校正 0 和 1（半个试次）', 'Only 0 and 1 (half a trial)'),
          loglinear: tr('对数线性校正（各格加 0.5）', 'Log-linear (+0.5 per cell)'),
          none: tr('不校正', 'None'),
        }}
      />
    </AnalysisForm>
  )
}
