import { X } from 'lucide-react'
import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from 'react'

import { useText } from '../../hooks/useLanguage'

const narrow = () => matchMedia('(max-width: 46rem)')
function subscribe(listener: () => void) {
  const query = narrow()
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}
export function useNarrowSheet() {
  return useSyncExternalStore(subscribe, () => narrow().matches)
}

export function SheetDialog({
  title,
  children,
  close,
  compact = false,
  locked = false,
}: {
  title: ReactNode
  children: ReactNode
  close: () => void
  compact?: boolean
  locked?: boolean
}) {
  const tr = useText()

  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={'sheet-dialog' + (compact ? ' compact' : '')}
      onKeyDownCapture={(e) => {
        // Let Escape close the expanded combobox without also dismissing the dialog.
        if (
          e.key === 'Escape' &&
          e.target instanceof Element &&
          e.target.closest('[role="combobox"][aria-expanded="true"]')
        )
          e.preventDefault()
      }}
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) close()
      }}
    >
      <div className="sheet-title">
        <h2 id={id}>{title}</h2>
        <button
          type="button"
          className="action-button"
          aria-label={tr('关闭', 'Close')}
          disabled={locked}
          onClick={close}
        >
          <X size={17} aria-hidden />
        </button>
      </div>
      {children}
    </dialog>
  )
}
