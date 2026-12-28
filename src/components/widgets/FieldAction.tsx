import { Plus } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'

import { useFormDisabled } from '../controls/Form'

/** 原生按钮也要遵守外层表单的计算中禁用状态。 */
export function FieldAction({
  icon,
  add,
  children,
  disabled,
  ...props
}: Omit<ComponentProps<'button'>, 'type' | 'className'> & { icon?: ReactNode; add?: boolean }) {
  const componentDisabled = useFormDisabled()
  return (
    <button
      type="button"
      className={icon ? 'action-button field-icon' : 'action-button'}
      disabled={componentDisabled || disabled}
      {...props}
    >
      {add ? <Plus size={15} aria-hidden /> : icon}
      {children}
    </button>
  )
}
