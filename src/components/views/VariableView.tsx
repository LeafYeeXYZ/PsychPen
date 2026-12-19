import { lazy } from 'react'

import { VARIABLE_SUB_PAGES_LABELS, useNav } from '../../hooks/useNav'
import { Workspace } from './Workspace'
const pages = {
  [VARIABLE_SUB_PAGES_LABELS.VARIABLE_TABLE]: lazy(() =>
    import('../variable/VariableTable.tsx').then((m) => ({ default: m.VariableTable })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.MISSING_VALUE]: lazy(() =>
    import('../variable/MissingValue.tsx').then((m) => ({ default: m.MissingValue })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.INTERPOLATE]: lazy(() =>
    import('../variable/Interpolate.tsx').then((m) => ({ default: m.Interpolate })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.SUB_VARIABLES]: lazy(() =>
    import('../variable/SubVariables.tsx').then((m) => ({ default: m.SubVariables })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.DATA_FILTER]: lazy(() =>
    import('../variable/ExpressionEditor.tsx').then((m) => ({ default: m.DataFilter })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.COMPUTE_VAR]: lazy(() =>
    import('../variable/ExpressionEditor.tsx').then((m) => ({ default: m.ComputeVar })),
  ),
}
export function VariableView() {
  const active = useNav((s) => s.activeVariableViewSubPage)
  const change = useNav((s) => s.setVariableViewSubPage)
  const Current = pages[active]
  return (
    <Workspace
      groups={{ 变量处理: Object.values(VARIABLE_SUB_PAGES_LABELS) }}
      active={active}
      onChange={change}
    >
      <Current />
    </Workspace>
  )
}
