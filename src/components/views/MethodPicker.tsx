import { ChevronDown } from 'lucide-react'

import {
  MAIN_PAGES_LABELS,
  PLOTS_SUB_PAGES_MAP,
  STATISTICS_SUB_PAGES_MAP,
  TOOLS_VIEW_SUB_PAGES_LABELS,
  VARIABLE_SUB_PAGES_LABELS,
  useNav,
} from '../../hooks/useNav'
import { useStates } from '../../hooks/useStates'

function Picker<T extends string>({
  active,
  onChange,
  groups,
}: {
  active: T
  onChange: (page: T) => void
  groups: Record<string, T[]>
}) {
  const disabled = useStates((s) => s.disabled)
  const title = useNav((s) => s.activeMainPage)
  const items = Object.values(groups).flat()
  return (
    <label className="method-picker">
      <select
        aria-label={'选择' + title + '功能'}
        title={active}
        value={active}
        disabled={disabled}
        onChange={(event) => {
          const method = items.find((item) => item === event.target.value)
          if (method) onChange(method)
        }}
      >
        {Object.entries(groups).map(([group, methods]) => (
          <optgroup key={group} label={group}>
            {methods.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <ChevronDown size={16} aria-hidden />
    </label>
  )
}

export function MethodPicker() {
  const nav = useNav()
  switch (nav.activeMainPage) {
    case MAIN_PAGES_LABELS.DATA:
      return null
    case MAIN_PAGES_LABELS.VARIABLE:
      return (
        <Picker
          groups={{ 变量处理: Object.values(VARIABLE_SUB_PAGES_LABELS) }}
          active={nav.activeVariableViewSubPage}
          onChange={nav.setVariableViewSubPage}
        />
      )
    case MAIN_PAGES_LABELS.PLOTS:
      return (
        <Picker
          groups={PLOTS_SUB_PAGES_MAP}
          active={nav.activePlotsViewSubPage}
          onChange={nav.setPlotsViewSubPage}
        />
      )
    case MAIN_PAGES_LABELS.STATISTICS:
      return (
        <Picker
          groups={STATISTICS_SUB_PAGES_MAP}
          active={nav.activeStatisticsViewSubPage}
          onChange={nav.setStatisticsViewSubPage}
        />
      )
    case MAIN_PAGES_LABELS.TOOLS:
      return (
        <Picker
          groups={{ 统计工具: Object.values(TOOLS_VIEW_SUB_PAGES_LABELS) }}
          active={nav.activeToolsViewSubPage}
          onChange={nav.setToolsViewSubPage}
        />
      )
  }
}
