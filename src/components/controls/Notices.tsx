import { Check, CircleAlert, Info } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { Activity } from '../widgets/Activity'
import { useLoadingNotices, useNotices, type Notice } from './notify'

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

export function Notices() {
  const notices = useNotices()
  const loading = useLoadingNotices()
  const count = notices.length + loading.length
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = panel.current
    if (!el || !count) return
    el.showPopover?.()
    return () => {
      if (el.isConnected) el.hidePopover?.()
    }
  }, [count])
  return count ? (
    <div className="notices" popover="manual" ref={panel}>
      {notices.map((notice) => (
        <Message key={notice.id} notice={notice} />
      ))}
      {loading.map(({ id, text }) => (
        <div key={id} role="status" className="notice">
          <Activity variant="inline" label={text} />
        </div>
      ))}
    </div>
  ) : null
}
