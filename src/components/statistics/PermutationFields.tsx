import { permutationDefaults } from 'psychpen/tests'

import { useText } from '../../hooks/useLanguage'
import { dateSeed } from '../../lib/utils'
import { Field, useWatch } from '../controls/Form'
import { SignificanceInput, TestDirection } from '../widgets/TestInputs'
import { Choice, IntegerField, Seed } from './AnalysisForm'

export function permutationInitial() {
  return {
    permutation: 'none' as const,
    permutations: permutationDefaults.permutations,
    seed: dateSeed(),
    alternative: 'two.sided' as const,
  }
}

export function PermutationFields({ correlation = false }: { correlation?: boolean }) {
  const tr = useText()
  const method = useWatch('permutation')
  return (
    <>
      <Choice
        name="permutation"
        label={tr('检验方法', 'Test method')}
        options={{
          none: correlation
            ? tr('常规 Pearson 检验', 'Standard Pearson test')
            : tr('t 检验', 't-test'),
          auto: tr('置换检验（自动）', 'Permutation test (automatic)'),
          exact: tr('精确置换', 'Exact permutation'),
          random: tr('随机置换', 'Random permutation'),
        }}
      />
      {method === 'auto' && (
        <p className="field-note">
          {tr(
            '排列数超过 {0} 时使用随机置换。',
            'Random sampling applies above {0} possible permutations.',
            permutationDefaults.limit,
          )}
        </p>
      )}
      {(method === 'random' || method === 'auto') && (
        <>
          <IntegerField
            name="permutations"
            label={tr('随机置换次数', 'Random permutations')}
            min={1}
            max={permutationDefaults.limit}
          />
          <Seed />
        </>
      )}
      {correlation &&
        (method === 'none' ? (
          <Field label={tr('显著性水平（α）', 'Significance level (α)')}>
            <SignificanceInput />
          </Field>
        ) : (
          <TestDirection />
        ))}
    </>
  )
}
