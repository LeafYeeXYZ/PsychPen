import { BookOpenText } from 'lucide-react'
import { useState } from 'react'

import type { Message } from '../../agent/completion'
import { reportLinks, type ReportLink } from '../../agent/sources'
import { Result } from '../widgets/Result'
import { SheetDialog } from '../widgets/SheetDialog'

function title(link: ReportLink) {
  return (
    link.id +
    ' · ' +
    link.label +
    (link.table ? ' · 表 ' + link.table + ' 第 ' + link.row + ' 行' : '')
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
  const [open, set] = useState<ReportLink>()
  const { links, missing, numeric } = reportLinks(messages, index)
  if (!links.length && !missing && !numeric) return null
  return (
    <>
      <p className="agent-hint">
        {missing && '部分引用无法定位到本轮完整报告。'}
        {numeric
          ? 'AI 解读中的数字未经核实，请以实际计算报告为准'
          : links.length
            ? '点击引用核对原始计算结果'
            : '请核对分析记录'}
      </p>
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
              {link.revision !== revision && ' · 历史'}
            </button>
          ))}
        </div>
      )}
      {open && (
        <SheetDialog title={title(open)} close={() => set(undefined)}>
          {open.revision !== revision && <p className="sheet-warning">这是数据变更前的历史报告</p>}
          <div className="record-result">
            <Result result={open.report} title="引用的计算报告" focus={open} />
          </div>
        </SheetDialog>
      )}
    </>
  )
}
