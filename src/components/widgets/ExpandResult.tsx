import { Maximize2, Minimize2 } from 'lucide-react'

export function ExpandResult({ expanded, toggle }: { expanded: boolean; toggle: () => void }) {
  const label = expanded ? '返回设置' : '展开结果'
  const Icon = expanded ? Minimize2 : Maximize2
  return (
    <button
      type="button"
      className="action-button expand-result"
      onClick={toggle}
      aria-pressed={expanded}
      aria-label={label}
      title={expanded ? '返回设置 (Esc)' : label}
    >
      <Icon size={16} aria-hidden />
      {expanded && <span>返回设置</span>}
    </button>
  )
}
