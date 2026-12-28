import { BookOpenText } from 'lucide-react'
import { useState } from 'react'

import type { Message } from '../../agent/completion'
import { reportLinks, type ReportLink } from '../../agent/sources'
import { useText } from '../../hooks/useLanguage'
import { menuName } from '../../lib/menu'
import { Result } from '../widgets/Result'
import { SheetDialog } from '../widgets/SheetDialog'

function title(link: ReportLink) {
  return (
    link.id +
    ' · ' +
    menuName(link.label, 'en') +
    (link.table ? ' · Table ' + link.table + ', row ' + link.row : '')
  )
}
export function Sources({
  messages,
  index,
  revision,
}: {
  messages: Message[]
  index: number
  revision: number
}) {
  const tr = useText()

  const [open, set] = useState<ReportLink>()
  const { links, missing } = reportLinks(messages, index)
  if (!links.length && !missing) return null
  return (
    <>
      {missing && (
        <p className="agent-hint">
          {tr('部分引用未匹配到本轮报告', 'Some references do not match this turn’s reports.')}
        </p>
      )}
      {links.length > 0 && (
        <div className="agent-sources">
          {links.map((link) => (
            <button
              type="button"
              key={link.id}
              className="agent-small bd"
              onClick={() => set(link)}
            >
              <BookOpenText size={14} aria-hidden />
              {title(link)}
              {link.revision !== revision && tr(' · 历史', ' · Historical')}
            </button>
          ))}
        </div>
      )}
      {open && (
        <SheetDialog title={title(open)} close={() => set(undefined)}>
          {open.revision !== revision && (
            <p className="sheet-warning">
              {tr('这是数据变更前的历史报告', 'This report predates the latest data change.')}
            </p>
          )}
          <div className="record-result">
            <Result
              result={open.report}
              title={tr('引用的计算报告', 'Cited report')}
              focus={open}
            />
          </div>
        </SheetDialog>
      )}
    </>
  )
}
