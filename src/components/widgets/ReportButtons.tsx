import { Check, FileText, ListPlus } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { createPortal } from 'react-dom'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import type { ReportItem } from '../../lib/records/report'
import { Activity } from './Activity'

const Builder = lazy(() => import('../publication/Builder'))

export function ReportButtons({ item }: { item?: ReportItem }) {
  const tr = useText()
  const [open, setOpen] = useState(false)
  const report = useData((s) => s.report)
  const added = item && report.some((entry) => entry.id === item.id)
  const Icon = added ? Check : ListPlus
  return (
    <>
      {item && (
        <button
          type="button"
          className="action-button add-to-report"
          disabled={added}
          onClick={() => useData.getState().setReport([...report, item])}
        >
          <Icon size={16} aria-hidden />
          {added ? tr('已加入', 'Added') : tr('加入报告', 'Add to report')}
        </button>
      )}
      <button
        type="button"
        className="action-button report-toggle"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <FileText size={16} aria-hidden />
        {tr('统计报告', 'Statistical report')}
        {report.length > 0 && <span>{report.length}</span>}
      </button>
      {open &&
        createPortal(
          <Suspense
            fallback={<Activity label={tr('正在加载统计报告', 'Loading statistical report')} />}
          >
            <Builder close={() => setOpen(false)} />
          </Suspense>,
          document.body,
        )}
    </>
  )
}

export function ReportNotice() {
  const notice = useData((s) => s.reportNotice)
  return notice ? (
    <p className="sheet-warning" role="status">
      {notice}
    </p>
  ) : null
}
