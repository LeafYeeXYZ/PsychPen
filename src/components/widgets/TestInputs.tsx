import { useText } from '../../hooks/useLanguage'
import { correlationCorrections } from '../../lib/calculates/adjust'
import { Field } from '../controls/Form'
import { NumberInput } from '../controls/Inputs'
import { Select } from '../controls/Select'

export function CorrelationFields() {
  const tr = useText()
  return (
    <>
      <Field
        name="missing"
        label={tr('缺失值处理', 'Missing data')}
        rules={[
          { required: true, message: tr('请选择缺失值处理方式', 'Choose a missing data method.') },
        ]}
      >
        <Select
          options={[
            { value: 'listwise', label: tr('整行删除', 'Listwise deletion') },
            { value: 'pairwise', label: tr('成对删除', 'Pairwise deletion') },
          ]}
        />
      </Field>
      <Field
        name="correction"
        label={tr('多重比较校正', 'Multiple comparisons')}
        rules={[{ required: true, message: tr('请选择校正方式', 'Choose an adjustment.') }]}
      >
        <Select
          options={Object.entries(correlationCorrections(tr)).map(([value, label]) => ({
            value,
            label,
          }))}
        />
      </Field>
    </>
  )
}

export function SignificanceInput() {
  const tr = useText()

  return (
    <Field
      compact
      name="alpha"
      rules={[
        { required: true, message: tr('请输入显著性水平', 'Enter a significance level') },
        {
          check: (value) =>
            typeof value === 'number' && value > 0 && value < 1
              ? undefined
              : tr(
                  '显著性水平须大于 0 且小于 1',
                  'The significance level must lie strictly between 0 and 1',
                ),
        },
      ]}
    >
      <NumberInput
        aria-label={tr('显著性水平', 'Significance level')}
        className="w-full!"
        placeholder={tr('请输入显著性水平', 'Enter a significance level')}
        min={0}
        max={1}
        step={0.01}
      />
    </Field>
  )
}

export function TestInputs() {
  const tr = useText()

  return (
    <>
      <Field
        label={tr('检验值', 'Test value')}
        name="expect"
        rules={[{ required: true, message: tr('请输入检验值', 'Enter the test value') }]}
      >
        <NumberInput className="w-full!" placeholder={tr('请输入检验值', 'Enter the test value')} />
      </Field>
      <TestDirection />
    </>
  )
}

export function TestDirection({
  directionClassName = '[&:lang(en)]:min-w-36!',
}: {
  directionClassName?: string
}) {
  const tr = useText()
  return (
    <Field label={tr('检验方向和显著性水平', 'Alternative and significance level')}>
      <div className="field-row">
        <Field
          compact
          className={directionClassName}
          name="alternative"
          rules={[{ required: true, message: tr('请选择检验方向', 'Choose the test direction') }]}
        >
          <Select
            placeholder={tr('请选择检验方向', 'Choose the test direction')}
            aria-label={tr('检验方向', 'Alternative')}
            options={[
              { value: 'two.sided', label: tr('双尾检验', 'Two-tailed') },
              { value: 'less', label: tr('左尾（＜）', 'Left-tailed (<)') },
              { value: 'greater', label: tr('右尾（＞）', 'Right-tailed (>)') },
            ]}
          />
        </Field>
        <span className="field-addon text-nowrap">α =</span>
        <SignificanceInput />
      </div>
    </Field>
  )
}
