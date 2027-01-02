import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import type { DiscriminantOptions } from '../../lib/calculates/discriminantReport'
import { discriminantReport } from '../../lib/calculates/runMultivariate'
import { dateSeed } from '../../lib/utils'
import { Field } from '../controls/Form'
import { differentFrom } from '../controls/formStore'
import { NumberInput } from '../controls/Inputs'
import { VariableSelect } from '../widgets/VariableSelect'
import { AnalysisForm, Choice, Seed, VariableField } from './AnalysisForm'

export function Discriminant() {
  const tr = useText()
  const columns = useData((s) => s.dataCols)
  const prompt = tr('选择一个或多个连续预测变量', 'Select one or more continuous predictors')
  return (
    <AnalysisForm<DiscriminantOptions>
      calculate={(rows, options, signal) => discriminantReport(rows, options, signal, columns)}
      defaults={{ method: 'lda', prior: 'empirical', seed: dateSeed() }}
      note={tr(
        '保存的是折外预测类别与概率。每条记录都由其余各折训练的模型预测。',
        'Saved classes and probabilities come from models trained without the case being predicted.',
      )}
    >
      <VariableField name="group" kind="group" label={tr('已知组别', 'Known group')} />
      <Field
        name="variables"
        label={tr('连续预测变量', 'Continuous predictors')}
        rules={[
          { required: true, message: prompt },
          differentFrom(
            ['group'],
            tr('请从预测变量中移除组别', 'Remove the grouping variable from the predictors'),
          ),
        ]}
      >
        <VariableSelect
          kind="numeric"
          mode="multiple"
          maxCount={100}
          allowClear
          placeholder={prompt}
        />
      </Field>
      <Choice
        name="method"
        label={tr('判别方法', 'Discriminant method')}
        options={{
          lda: tr('线性判别（LDA）', 'Linear (LDA)'),
          qda: tr('二次判别（QDA）', 'Quadratic (QDA)'),
        }}
      />
      <Choice
        name="prior"
        label={tr('先验概率', 'Prior probabilities')}
        options={{
          empirical: tr('按训练样本中各组占比', 'Training sample proportions'),
          equal: tr('各组相等', 'Equal across groups'),
        }}
      />
      <div className="bootstrap-fields">
        <Field name="folds" label={tr('交叉验证折数', 'Cross-validation folds')}>
          <NumberInput
            integer
            min={2}
            max={20}
            placeholder={tr('自动（最多 5 折）', 'Auto (up to 5)')}
          />
        </Field>
        <Seed />
      </div>
    </AnalysisForm>
  )
}
