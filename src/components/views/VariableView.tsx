import { lazy, use } from 'react'

import { useData } from '../../hooks/useData'
import { VARIABLE_SUB_PAGES_LABELS, WorkspaceNav } from '../../hooks/useNav'

const pages = {
  [VARIABLE_SUB_PAGES_LABELS.EXPERIMENT]: lazy(() =>
    import('../variable/Experiment').then((m) => ({ default: m.Experiment })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.FIELDS]: lazy(() =>
    import('../study/Fields').then((m) => ({ default: m.Fields })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.SCALE]: lazy(() =>
    import('../study/Scale').then((m) => ({ default: m.Scale })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.WAVES]: lazy(() =>
    import('../study/Waves').then((m) => ({ default: m.Waves })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.VARIABLE_TABLE]: lazy(() =>
    import('../variable/VariableTable.tsx').then((m) => ({ default: m.VariableTable })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.MISSING_VALUE]: lazy(() =>
    import('../variable/ColumnSettings').then((m) => ({ default: m.MissingValue })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.INTERPOLATE]: lazy(() =>
    import('../variable/ColumnSettings').then((m) => ({ default: m.Interpolate })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.SUB_VARIABLES]: lazy(() =>
    import('../variable/ColumnSettings').then((m) => ({ default: m.SubVariables })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.DUMMY]: lazy(() =>
    import('../variable/DummyCoding').then((m) => ({ default: m.DummyCoding })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.DATA_FILTER]: lazy(() =>
    import('../variable/ExpressionEditor.tsx').then((m) => ({ default: m.DataFilter })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.RANDOM]: lazy(() =>
    import('../variable/Randomization').then((m) => ({ default: m.Randomization })),
  ),
  [VARIABLE_SUB_PAGES_LABELS.COMPUTE_VAR]: lazy(() =>
    import('../variable/ExpressionEditor.tsx').then((m) => ({ default: m.ComputeVar })),
  ),
}
export function VariableView() {
  const active = use(WorkspaceNav).activeVariableViewSubPage
  const Current = pages[active]
  const revision = useData((s) => s.revision)
  const { FIELDS, SCALE, WAVES, RANDOM, EXPERIMENT } = VARIABLE_SUB_PAGES_LABELS
  const refresh =
    active === FIELDS ||
    active === SCALE ||
    active === WAVES ||
    active === RANDOM ||
    active === EXPERIMENT
  return <Current key={refresh ? revision : active} />
}
