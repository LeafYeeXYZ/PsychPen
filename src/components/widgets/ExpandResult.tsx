import { Maximize2, Minimize2 } from 'lucide-react'

import { useText } from '../../hooks/useLanguage'

export function ExpandResult({ expanded, toggle }: { expanded: boolean; toggle: () => void }) {
  const tr = useText()

  const label = expanded ? tr('返回设置', 'Back to settings') : tr('展开结果', 'Expand results')
  const Icon = expanded ? Minimize2 : Maximize2
  return (
    <button
      type="button"
      className="action-button expand-result"
      onClick={toggle}
      aria-pressed={expanded}
      aria-label={label}
      title={expanded ? tr('返回设置 (Esc)', 'Back to settings (Esc)') : label}
    >
      <Icon size={16} aria-hidden />
      {expanded && <span>{tr('返回设置', 'Back to settings')}</span>}
    </button>
  )
}
