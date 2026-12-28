import {
  cloneElement,
  useId,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from 'react'

import { useText } from '../../hooks/useLanguage'
import { SheetDialog } from '../widgets/SheetDialog'
import { usePopup } from './usePopup'

type Button = ReactElement<ComponentProps<'button'>>

export function ConfirmAction({
  title,
  description,
  confirmText,
  danger,
  confirm,
  children,
}: {
  title: string
  description: string
  confirmText: string
  danger?: boolean
  confirm: () => void
  children: Button
}) {
  const tr = useText()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      {cloneElement(children, { 'aria-haspopup': 'dialog', onClick: () => setOpen(true) })}
      {open && (
        <SheetDialog compact title={title} close={close}>
          <p className="confirm-description">{description}</p>
          <div className="sheet-actions">
            <button className="action-button" type="button" onClick={close}>
              {tr('取消', 'Cancel')}
            </button>
            <button
              className={'action-button ' + (danger ? 'destructive' : 'primary')}
              type="button"
              disabled={children.props.disabled}
              onClick={() => {
                close()
                confirm()
              }}
            >
              {confirmText}
            </button>
          </div>
        </SheetDialog>
      )}
    </>
  )
}

export function Popover({
  title,
  content,
  children,
  tooltip = false,
}: {
  title?: string
  content: ReactNode
  children: Button
  tooltip?: boolean
}) {
  const [open, setOpen] = useState(false)
  const { anchor, panel } = usePopup(open, () => setOpen(false))
  const id = useId()
  const toggle = () => setOpen(!open)
  const show = () => setOpen(true)
  const hide = () => setOpen(false)
  const events: ComponentProps<'button'> = tooltip
    ? {
        onMouseEnter: show,
        onMouseLeave: hide,
        onFocus: show,
        onBlur: hide,
        'aria-describedby': open ? id : undefined,
      }
    : { onClick: toggle, 'aria-expanded': open, 'aria-controls': open ? id : undefined }
  return (
    <div ref={anchor} className="popover-host">
      {cloneElement(children, events)}
      {open && (
        <div
          className="control-popup info-popup"
          popover="manual"
          id={id}
          ref={panel}
          role={tooltip ? 'tooltip' : undefined}
        >
          {title && <strong>{title}</strong>}
          {content}
        </div>
      )}
    </div>
  )
}
