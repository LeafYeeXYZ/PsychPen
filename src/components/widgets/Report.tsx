import { Button, Popover } from 'antd'
import { ArrowUpRight, Download } from 'lucide-react'

import { useAnalysisState } from '../../hooks/useAnalysis'
import { useNav } from '../../hooks/useNav'
import { useStates } from '../../hooks/useStates'
import { downloadReport } from '../../lib/download'
import { Result } from './Result'

export function ReportActions({ onCancel }: { onCancel?: () => void }) {
  const report = useAnalysisState((s) => s.report)
  const message = useStates((s) => s.messageApi)
  const method = useNav((s) => s.activeStatisticsViewSubPage)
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

export function Report() {
  const report = useAnalysisState((s) => s.report)
  return (
    <div className="component-result">
      {report ? (
        <Result result={report} />
      ) : (
        <p className="text-sm text-[var(--muted)]">请填写参数并点击计算</p>
      )}
    </div>
  )
}
