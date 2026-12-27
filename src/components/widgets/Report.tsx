import { Button, Popover, Segmented } from 'antd'
import { ArrowUpRight, Download } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'

import { useAnalysisState } from '../../hooks/useAnalysis'
import { useNav } from '../../hooks/useNav'
import { useStates } from '../../hooks/useStates'
import { downloadReport } from '../../lib/download'
import { Result } from './Result'

const ChartPanel = lazy(() => import('./ReportChart').then((m) => ({ default: m.ChartPanel })))

export function ReportActions({ onCancel }: { onCancel?: () => void }) {
  const report = useAnalysisState((s) => s.report)
  const message = useStates((s) => s.messageApi)
  const method = useNav((s) =>
    s.activeMainPage === '工具' ? s.activeToolsViewSubPage : s.activeStatisticsViewSubPage,
  )
  async function copy() {
    try {
      await navigator.clipboard.writeText(report)
      message?.success('已复制结果到剪贴板')
    } catch {
      message?.error('无法访问剪贴板，请允许复制或下载 Markdown 文件')
    }
  }
  return (
    <div className="mt-4 flex items-center gap-3">
      {onCancel ? (
        <Button
          block
          disabled={false}
          onClick={(event) => {
            // 取消后同一按钮会立即切回 submit，阻止本次点击再次提交表单。
            event.preventDefault()
            onCancel()
          }}
        >
          取消计算
        </Button>
      ) : (
        <Button block htmlType="submit" autoInsertSpace={false}>
          计算
        </Button>
      )}
      <Popover
        content={
          <div className="max-w-60 text-sm">
            复制或下载 Markdown，可粘贴到编辑器，也可以用{' '}
            <a
              href="https://github.com/LeafYeeXYZ/EasyPaper"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center"
            >
              EasyPaper
              <ArrowUpRight size={14} />
            </a>{' '}
            生成三线表。
          </div>
        }
        trigger={['hover', 'focus']}
      >
        <Button block disabled={!report} onClick={() => void copy()}>
          复制结果
        </Button>
      </Popover>
      <Button
        className="shrink-0"
        aria-label="下载 Markdown 结果"
        title="下载 Markdown 结果"
        icon={<Download size={16} />}
        disabled={!report}
        onClick={() => downloadReport(method, report)}
      />
    </div>
  )
}

function Elapsed({ startedAt }: { startedAt: number }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const interval = setInterval(
      () => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    )
    return () => clearInterval(interval)
  }, [startedAt])
  return (
    <p className="text-sm text-[var(--muted)]">
      <span role="status">正在计算…</span>{' '}
      <span role="timer" className="tabular-nums">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </span>
    </p>
  )
}

export function Report() {
  const report = useAnalysisState((s) => s.report)
  const chart = useAnalysisState((s) => s.chart)
  const notice = useAnalysisState((s) => s.notice)
  const [panel, setPanel] = useState('统计报告')
  return (
    <div className="component-result">
      {chart && (
        <Segmented
          className="mb-3"
          options={['统计报告', chart.title]}
          value={panel === chart.title ? panel : '统计报告'}
          onChange={setPanel}
        />
      )}
      {chart && panel === chart.title ? (
        <Suspense fallback={<p>正在加载图表…</p>}>
          <ChartPanel chart={chart} />
        </Suspense>
      ) : report ? (
        <div className="min-h-0 w-full flex-1">
          <Result result={report} />
        </div>
      ) : typeof notice === 'object' ? (
        <Elapsed startedAt={notice.startedAt} />
      ) : (
        <p className="text-sm text-[var(--muted)]" role="status">
          {notice ?? '请填写参数并点击计算'}
        </p>
      )}
    </div>
  )
}
