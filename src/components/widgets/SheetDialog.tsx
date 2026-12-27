import { X } from 'lucide-react'
import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from 'react'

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
}: {
  title: ReactNode
  children: ReactNode
  close: () => void
  compact?: boolean
}) {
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
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="sheet-title">
        <h2 id={id}>{title}</h2>
        <button type="button" className="action-button" aria-label="关闭" onClick={close}>
          <X size={17} aria-hidden />
        </button>
      </div>
      {children}
    </dialog>
  )
}
