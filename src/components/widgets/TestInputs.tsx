import { useText } from '../../hooks/useLanguage'
import { Field } from '../controls/Form'
import { NumberInput } from '../controls/Inputs'
import { Select } from '../controls/Select'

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

export function TestDirection() {
  const tr = useText()
  return (
    <Field label={tr('检验方向和显著性水平', 'Alternative and significance level')}>
      <div className="field-row">
        <Field
          compact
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
