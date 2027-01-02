import { useText } from '../../hooks/useLanguage'
import { ccaReport, pcaReport } from '../../lib/calculates/runMultivariate'
import { Field, useWatch } from '../controls/Form'
import { differentFrom } from '../controls/formStore'
import { NumberInput } from '../controls/Inputs'
import { VariableSelect } from '../widgets/VariableSelect'
import { AnalysisForm, Choice, VariableField } from './AnalysisForm'

function RetainedComponents() {
  const tr = useText()
  const count = useWatch<string[]>('variables')?.length ?? 0
  return (
    <Field name="components" label={tr('保留的主成分数', 'Components to retain')}>
      <NumberInput
        integer
        min={1}
        max={count || 256}
        className="w-full!"
        placeholder={tr('默认保留所有非零成分', 'All nonzero components by default')}
      />
    </Field>
  )
}

export function PCA() {
  const tr = useText()
  const prompt = tr('选择至少两个数值变量', 'Select at least two numeric variables')
  return (
    <AnalysisForm calculate={pcaReport} defaults={{ matrix: 'correlation' }}>
      <Field
        name="variables"
        label={tr('分析变量', 'Variables')}
        rules={[{ required: true, type: 'array', min: 2, message: prompt }]}
      >
        <VariableSelect
          kind="numeric"
          mode="multiple"
          maxCount={256}
          allowClear
          placeholder={prompt}
        />
      </Field>
      <Choice
        name="matrix"
        label={tr('分析矩阵', 'Matrix')}
        options={{
          correlation: tr('相关矩阵（标准化）', 'Correlation (standardized)'),
          covariance: tr('协方差矩阵（原始量尺）', 'Covariance (original units)'),
        }}
      />
      <RetainedComponents />
    </AnalysisForm>
  )
}

export function CCA() {
  const tr = useText()
  const prompt = tr('选择一个或多个数值变量', 'Select one or more numeric variables')
  return (
    <AnalysisForm calculate={ccaReport}>
      <VariableField
        name="x"
        label={tr('X 组变量', 'Variable set X')}
        multiple
        limit={255}
        placeholder={prompt}
      />
      <Field
        name="y"
        label={tr('Y 组变量', 'Variable set Y')}
        rules={[
          { required: true, message: prompt },
          differentFrom(['x'], tr('两组变量不能重复', 'Use different variables in the two sets')),
          {
            check: (y, read) => {
              const x = read('x')
              if (Array.isArray(x) && Array.isArray(y) && x.length + y.length > 256)
                return tr('两组变量合计最多 256 列', 'Choose up to 256 variables across both sets.')
            },
          },
        ]}
      >
        <VariableSelect
          kind="numeric"
          mode="multiple"
          maxCount={255}
          allowClear
          placeholder={prompt}
        />
      </Field>
    </AnalysisForm>
  )
}
