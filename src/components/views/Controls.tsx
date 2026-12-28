import { Check, CircleAlert, Info } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

import '../../styles/chill.css'
import '../../styles/plots.css'
import '../../styles/fields.css'
import { useNotices, type Notice } from '../controls/notify'

function Message({ notice }: { notice: Notice }) {
  const { id, text, kind, seconds } = notice
  useEffect(() => {
    const timer = window.setTimeout(() => {
      useNotices.setState((items) => items.filter((n) => n.id !== id), true)
    }, seconds * 1000)
    return () => clearTimeout(timer)
  }, [id, seconds])
  const Icon = kind === 'error' ? CircleAlert : kind === 'success' ? Check : Info
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className="notice" data-kind={kind}>
      <Icon size={17} aria-hidden />
      {text}
    </div>
  )
}

function Notices() {
  const notices = useNotices()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = panel.current
    if (!el || !notices.length) return
    el.showPopover?.()
    return () => {
      if (el.isConnected) el.hidePopover?.()
    }
  }, [notices.length])
  return notices.length ? (
    <div className="notices" popover="manual" ref={panel}>
      {notices.map((notice) => (
        <Message key={notice.id} notice={notice} />
      ))}
    </div>
  ) : null
}

export default function Controls({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Notices />
    </>
  )
}
