import { ChevronDown } from 'lucide-react'
import { Suspense, type ReactNode } from 'react'

import { useNav } from '../../hooks/useNav'
import { useStates } from '../../hooks/useStates'

export function Workspace<T extends string>({
  active,
  onChange,
  groups,
  children,
}: {
  active: T
  onChange: (page: T) => void
  groups: Record<string, T[]>
  children: ReactNode
}) {
  const disabled = useStates((s) => s.disabled)
  const title = useNav((s) => s.activeMainPage)
  const items = Object.values(groups).flat()
  return (
    <section className="workspace">
      <div className="workspace-bar">
        <h1>{title}</h1>
        <label className="method-picker">
          <select
            aria-label={'选择' + title + '功能'}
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
      </div>
      <div className="workspace-body">
        <Suspense fallback={<p role="status">正在加载{active}…</p>}>{children}</Suspense>
      </div>
    </section>
  )
}
