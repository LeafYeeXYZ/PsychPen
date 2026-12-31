import { useText } from '../../hooks/useLanguage'
import { extractionLabels, rotationLabels } from '../../lib/calculates/analysisOptions'
import { efaReport, possibleFactors } from '../../lib/calculates/efaReport'
import { Field, useWatch } from '../controls/Form'
import { RadioGroup } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { AnalysisForm, Choice, IntegerField, Seed, VariableField } from './AnalysisForm'

function FactorCounts() {
  const tr = useText()

  const items = useWatch<string[]>('variables')
  const options = possibleFactors(items?.length ?? 0).map((value) => ({
    value,
    label: tr('{0} 个因子', 'Factors: {0}', value),
  }))
  return (
    <>
      <Field name="factors" label={tr('提取因子数', 'Factors to extract')}>
        <Select
          options={options}
          allowClear
          placeholder={tr('由平行分析建议', 'Use parallel analysis')}
          emptyText={tr('请先选择至少三个题目', 'Select at least three items first')}
        />
      </Field>
      <Field name="compare" label={tr('同时比较其他因子数', 'Compare other factor counts')}>
        <Select
          options={options}
          mode="multiple"
          allowClear
          placeholder={tr('可选', 'Optional')}
          emptyText={tr('请先选择至少三个题目', 'Select at least three items first')}
        />
      </Field>
    </>
  )
}
export function EFA() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={efaReport}
      defaults={{
        ordinal: false,
        extraction: 'minres',
        rotation: 'geominQ',
        iterations: 100,
        seed: 2026,
      }}
      note={tr(
        '至少选择三道题。有序题按数值顺序编码，各题最多八级',
        'Select at least three items. Use ordered numeric codes with up to eight levels per item',
      )}
    >
      <VariableField
        label={tr('题目变量', 'Items')}
        name="variables"
        multiple
        placeholder={tr('选择同一量表的题目', 'Select items from the same scale')}
      />
      <Field name="ordinal" label={tr('题目类型', 'Item type')}>
        <RadioGroup
          options={[
            { value: false, label: tr('连续题', 'Continuous') },
            { value: true, label: tr('有序题', 'Ordinal') },
          ]}
        />
      </Field>
      <FactorCounts />
      <Choice
        name="extraction"
        label={tr('提取方法', 'Extraction')}
        options={extractionLabels(tr)}
      />
      <Choice name="rotation" label={tr('旋转方法', 'Rotation')} options={rotationLabels(tr)} />
      <IntegerField
        name="iterations"
        label={tr('平行分析模拟次数', 'Parallel analysis simulations')}
        min={10}
        max={1000}
        step={10}
      />
      <Seed />
    </AnalysisForm>
  )
}
