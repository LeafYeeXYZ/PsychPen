import type { OutlierMethod } from 'psychpen/outliers'

import { useText } from '../../hooks/useLanguage'
import { outlierDefaults, outlierMethods } from '../../lib/calculates/outlierSettings'
import { runOutliers } from '../../lib/calculates/runOutliers'
import { Field, useWatch } from '../controls/Form'
import { NumberInput } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { AnalysisForm, VariableField } from './AnalysisForm'

function Cutoffs() {
  const tr = useText()
  const selected = useWatch<OutlierMethod[]>('methods') ?? []
  const count = useWatch<string[]>('variables')?.length ?? 0
  const labels = {
    z: tr('Z 分数绝对值上限', 'Absolute Z cutoff'),
    iqr: tr('四分位距倍数', 'IQR multiplier'),
    mad: tr('修正 Z 分数绝对值上限', 'Absolute modified Z cutoff'),
    mahalanobis: tr('马氏距离的右尾概率 α', 'Mahalanobis upper-tail probability α'),
  }
  return outlierMethods.map((method) => {
    const joint = method === 'mahalanobis'
    if (!selected.includes(method) || (joint && count < 2)) return null
    return (
      <Field
        key={method}
        label={labels[method]}
        name={joint ? 'alpha' : method}
        rules={[
          {
            required: true,
            type: 'number',
            check: (v) =>
              typeof v === 'number' && v > 0 && (!joint || v < 1)
                ? undefined
                : joint
                  ? tr('α 须大于 0 且小于 1', 'Use an α strictly between 0 and 1.')
                  : tr('请输入正数', 'Enter a positive value.'),
          },
        ]}
      >
        <NumberInput
          className="w-full!"
          min={0}
          max={joint ? 1 : undefined}
          step={joint ? 0.001 : 0.1}
        />
      </Field>
    )
  })
}

export function Outliers() {
  const tr = useText()
  const labels = {
    z: tr('Z 分数', 'Z score'),
    iqr: tr('四分位距（IQR）', 'Interquartile range (IQR)'),
    mad: tr('绝对离差中位数（MAD）', 'Median absolute deviation (MAD)'),
    mahalanobis: tr('马氏距离', 'Mahalanobis distance'),
  }
  return (
    <AnalysisForm
      calculate={runOutliers}
      defaults={outlierDefaults}
      note={tr(
        '仅标记可疑记录。马氏距离使用至少两列的完整记录。',
        'Rows are flagged for review only. Mahalanobis distance uses complete cases across two or more columns.',
      )}
    >
      <VariableField name="variables" label={tr('分析变量', 'Variables')} multiple />
      <Field
        name="methods"
        label={tr('识别方法', 'Methods')}
        rules={[{ required: true, message: tr('请选择识别方法', 'Select a method.') }]}
      >
        <Select
          mode="multiple"
          options={outlierMethods.map((value) => ({ value, label: labels[value] }))}
        />
      </Field>
      <Cutoffs />
    </AnalysisForm>
  )
}
