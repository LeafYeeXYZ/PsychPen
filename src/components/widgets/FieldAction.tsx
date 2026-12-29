import { Plus } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'

import { useFormDisabled } from '../controls/Form'

/** Action button that inherits the form’s disabled state. 继承表单禁用状态的操作按钮。 */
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
