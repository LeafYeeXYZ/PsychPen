import { useText } from '../../hooks/useLanguage'
import { useWatch } from '../controls/Form'
import { ModelDiagram } from '../widgets/ModelDiagram'

type Model = 'simple' | 'multiple' | 'moderation' | 'conditional'

export function MediationDiagram({ model }: { model: Model }) {
  const tr = useText()
  const serial = useWatch<string>('model') === 'serial'
  const count = useWatch<string[]>('mediators')?.length
  const first = useWatch<string>('stage') !== 'second'

  if (model === 'moderation')
    return (
      <ModelDiagram
        source={'flowchart LR\nX ----> Y\nW'}
        moderatedPath="X_Y"
        label={tr('W 调节 X 对 Y 的效应。', 'W moderates the effect of X on Y.')}
      />
    )
  if (model === 'conditional')
    return (
      <ModelDiagram
        source={`flowchart LR
          X ---> M
          M ---> Y
          X --> Y
          W`}
        moderatedPath={first ? 'X_M' : 'M_Y'}
        label={
          first
            ? tr('W 调节 X 对 M 的效应。', 'W moderates the effect of X on M.')
            : tr('W 调节 M 对 Y 的效应。', 'W moderates the effect of M on Y.')
        }
      />
    )
  if (model === 'multiple' && count !== 1)
    return (
      <ModelDiagram
        source={`flowchart LR
          X --> M1[M₁]
          X --> M2[M₂]
          M1 --> Y
          M2 --> Y
          X --> Y
          ${serial ? 'M1 --> M2' : ''}`}
        label={
          serial
            ? tr(
                '链式中介示例 · M₁ 先于 M₂ 进入路径。',
                'Serial example · M₁ precedes M₂ in the path.',
              )
            : tr(
                '并行中介示例 · M₁ 和 M₂ 分别传递效应。',
                'Parallel example · M₁ and M₂ mediate separate paths.',
              )
        }
      />
    )
  return (
    <ModelDiagram
      source={`flowchart LR
        X -->|a| M
        M -->|b| Y
        X -->|c′| Y`}
      label={tr(
        '间接效应为 a × b，直接效应为 c′。',
        'Indirect effect = a × b. Direct effect = c′.',
      )}
    />
  )
}
