import { Select } from 'antd'
import { ChevronLeft, ChevronRight, Check, Undo2 } from 'lucide-react'
import { useId, useRef, useState, type ReactNode } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'
import { tx } from '../../lib/locale'
import { yieldToPaint } from '../../lib/utils'
import type { Variable } from '../../types'
import { Activity } from '../widgets/Activity'
import { SheetDialog } from '../widgets/SheetDialog'

export function readNumber(s: string) {
  return s.trim() ? Number(s) : undefined
}
export function words(value: string) {
  return value
    .split(/[,，、\n]/)
    .map((v) => v.trim())
    .filter(Boolean)
}
export function errorMessage(e: unknown) {
  return e instanceof Error
    ? e.message
    : tx('操作失败，请核对设置', 'Check the settings and try again.')
}
export function ResultGrid({
  head,
  total,
  row,
  per = 20,
}: {
  head: string[]
  total: number
  row: (index: number) => ReactNode[]
  per?: number
}) {
  const tr = useText()

  const [page, go] = useState(0)
  const last = Math.max(0, Math.ceil(total / per) - 1)
  const pos = Math.min(page, last),
    start = pos * per
  return (
    <>
      {last > 0 && (
        <div className="review-pages">
          <button
            type="button"
            className="action-button"
            disabled={!pos}
            onClick={() => go(pos - 1)}
            aria-label={tr('上一页', 'Previous page')}
          >
            <ChevronLeft size={15} />
          </button>
          <span>
            {start + 1}–{Math.min(total, start + per)} / {total}
          </span>
          <button
            type="button"
            className="action-button"
            disabled={pos === last}
            onClick={() => go(pos + 1)}
            aria-label={tr('下一页', 'Next page')}
          >
            <ChevronRight size={15} />
          </button>
        </div>
      )}
      <div className="review-grid">
        <table>
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={i} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: Math.max(0, Math.min(per, total - start)) }, (_, i) => (
              <tr key={i + start}>
                {row(i + start).map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!total && <p>{tr('暂无符合条件的记录', 'No matching records')}</p>}
      </div>
    </>
  )
}

type Request = { label: string; body: ReactNode; action: () => Promise<void>; revision?: number }
export function useConfirmChange() {
  const tr = useText()

  const disabled = useStates((s) => s.disabled)
  const [request, set] = useState<Request>()
  const [busy, working] = useState(false)
  const [error, warn] = useState('')
  const active = useRef(false)
  async function run(next: Request) {
    if (active.current || useStates.getState().disabled) return
    active.current = true
    const { setDisabled, messageApi } = useStates.getState()
    working(true)
    setDisabled(true)
    warn('')
    try {
      await yieldToPaint()
      if (useData.getState().revision !== next.revision)
        throw new Error(tr('数据已变更，请重新预览', 'The data changed. Refresh the preview.'))
      await next.action()
      set(undefined)
      messageApi?.success(
        tr(
          '已更新数据，旧报告保留在分析记录中',
          'Data updated. Previous reports remain in the analysis history.',
        ),
      )
    } catch (e) {
      warn(errorMessage(e))
    } finally {
      working(false)
      setDisabled(false)
      active.current = false
    }
  }
  function ask(r: Request) {
    warn('')
    set({ ...r, revision: useData.getState().revision })
  }
  return {
    ask,
    disabled,
    dialog: request && (
      <SheetDialog
        title={request.label}
        compact
        close={() => {
          if (!active.current) set(undefined)
        }}
      >
        <div className="sheet-body">
          {request.body}
          {error && (
            <p className="sheet-warning" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="sheet-foot sheet-actions justify-end">
          <button
            type="button"
            className="action-button"
            disabled={busy}
            onClick={() => set(undefined)}
          >
            {tr('取消', 'Cancel')}
          </button>
          <button
            type="button"
            className="action-button primary"
            disabled={disabled}
            onClick={() => void run(request)}
          >
            {busy ? (
              <Activity variant="inline" label={tr('正在更新', 'Updating')} />
            ) : (
              <>
                <Check size={15} />
                {tr('确认', 'Confirm')}
              </>
            )}
          </button>
        </div>
      </SheetDialog>
    ),
  }
}

function resetRequest(): Request {
  return {
    label: tx('恢复原表', 'Restore original data'),
    body: (
      <p>
        {tx(
          '保留原始行、变量说明和历史报告。移除缺失规则、插值、生成列、筛选和宽长转换。可先从分析记录导出处理步骤',
          'Keep original rows, variable labels and report history. Remove missing rules, imputation, generated columns, filters and reshaping. Export steps from the analysis history to keep a copy.',
        )}
      </p>
    ),
    action: useData.getState().restoreSource,
  }
}

export function ResetButton({ ask }: { ask: (request: Request) => void }) {
  const tr = useText()

  const study = useData((s) => s.study)
  return study?.recipe.steps.length || study?.recipe.filter ? (
    <button type="button" className="action-button" onClick={() => ask(resetRequest())}>
      <Undo2 size={14} />
      {tr('恢复原表', 'Restore original data')}
    </button>
  ) : null
}
export function StudySelect<T extends string | number>({
  title,
  value,
  set,
  choices,
  search = false,
  hiddenLabel = false,
  disabled,
}: {
  title: string
  value: T
  set: (value: T) => void
  choices: [T, string][]
  search?: boolean
  hiddenLabel?: boolean
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="study-select">
      <label className={hiddenLabel ? 'sr-only' : undefined} htmlFor={id}>
        {title}
      </label>
      <Select<T>
        id={id}
        className="w-full"
        value={value}
        disabled={disabled}
        getPopupContainer={(trigger) => trigger.closest('dialog') ?? document.body}
        showSearch={search && { optionFilterProp: 'label' }}
        onChange={set}
        options={choices.map(([key, label]) => ({ value: key, label }))}
      />
    </div>
  )
}
export function Choose({
  title,
  value,
  set,
  cols,
  optional = false,
}: {
  title: string
  value: string
  set: (name: string) => void
  cols: Variable[]
  optional?: boolean
}) {
  const tr = useText()

  return (
    <StudySelect
      title={title}
      value={value}
      set={set}
      search
      choices={[
        ['', optional ? tr('不指定', 'None') : tr('请选择', 'Select')],
        ...cols.map((c): [string, string] => [c.name, c.name]),
      ]}
    />
  )
}
export function Count({ name, value }: { name: string; value: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  )
}
