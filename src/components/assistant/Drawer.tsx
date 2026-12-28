import { BotMessageSquare, X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { AI } from './AI'

export default function AssistantDrawer({ open, close }: { open: boolean; close: () => void }) {
  const tr = useText()
  const dataset = useData((s) => s.dataset)
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const [width, setWidth] = useState(680)
  function resize(size: number) {
    setWidth(Math.min(window.innerWidth, Math.max(320, Math.round(size))))
  }
  useLayoutEffect(() => {
    const element = dialog.current
    if (!element || !open) return
    element.showModal()
    return () => element.close()
  }, [open])
  return (
    <dialog
      ref={dialog}
      className="assistant-drawer"
      aria-labelledby={title}
      style={{ width }}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onPointerDown={(event) => {
        if (
          event.target === event.currentTarget &&
          event.clientX < event.currentTarget.getBoundingClientRect().left
        )
          close()
      }}
    >
      <div className="sheet-title">
        <h2 className="drawer-title" id={title}>
          <BotMessageSquare size={18} aria-hidden />
          {tr('AI 助手', 'AI assistant')}
        </h2>
        <button
          type="button"
          className="action-button"
          onClick={close}
          aria-label={tr('关闭', 'Close')}
        >
          <X size={17} aria-hidden />
        </button>
      </div>
      <div className="assistant-body">
        <AI key={dataset} close={close} />
      </div>
      <div
        className="drawer-resize"
        role="slider"
        aria-label={tr('调整助手宽度', 'Resize assistant')}
        aria-orientation="horizontal"
        aria-valuemin={320}
        aria-valuenow={width}
        aria-valuemax={Math.max(innerWidth, width)}
        tabIndex={0}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) resize(window.innerWidth - e.clientX)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Home' || e.key === 'End') {
            e.preventDefault()
            resize(e.key === 'Home' ? 320 : window.innerWidth)
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault()
            resize(width + (e.key === 'ArrowRight' ? 24 : -24))
          }
        }}
      />
    </dialog>
  )
}
