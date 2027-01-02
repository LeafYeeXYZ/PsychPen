import { FolderOpen } from 'lucide-react'
import { importFormats } from 'psychpen/sheet'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'
import { runWorker } from '../../lib/calculates/task'
import { getLanguage } from '../../lib/locale'
import type { Batch, Combination, combine } from '../../lib/sheet/combine'
import { loadRows } from '../../lib/sheet/load'
import { suggestRole, uniqueRole } from '../../lib/study/fields'
import { displayValue } from '../../lib/utils'
import type { DataRow } from '../../types'
import { notify } from '../controls/notify'
import { Select } from '../controls/Select'
import { Grid } from '../grid/Grid'
import WorkspaceStyles from '../views/WorkspaceStyles'
import { Activity } from '../widgets/Activity'
import { SheetDialog } from '../widgets/SheetDialog'

type Result = ReturnType<typeof combine>

function suggestId(batch: Batch) {
  const match = uniqueRole(batch.fields ?? [], '被试 ID')
  return (
    batch.cols.find((c) => !c.derived && c.name === match)?.name ??
    batch.cols.find((c) => !c.derived && suggestRole(c.name) === '被试 ID')?.name ??
    ''
  )
}

function choices(batches: Batch[]) {
  const names = new Set<string>()
  for (const batch of batches) for (const col of batch.cols) if (!col.derived) names.add(col.name)
  return [...names].map((value) => ({ value, label: value }))
}

export default function CombineData({
  kind,
  initial,
  close,
}: {
  kind: Combination['kind']
  initial?: File[]
  close: () => void
}) {
  const tr = useText()
  const picker = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>(initial ?? [])
  const [loaded, setLoaded] = useState<Batch[]>()
  const [error, setError] = useState('')
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')
  const [source, setSource] = useState(Boolean(initial))
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState<{ input: Combination; result?: Result; error?: string }>()
  const [start] = useState(useData.getState)
  const merging = kind === 'merge'
  const current = useMemo<Batch | undefined>(
    () =>
      start.data
        ? {
            name: tr('当前数据', 'Current data'),
            rows: start.data,
            cols: start.dataCols,
            fields: start.study?.fields,
            large: start.isLargeData,
          }
        : undefined,
    [start, tr],
  )
  const first = current ?? loaded?.[0]
  const incoming = loaded?.[0]
  const input = useMemo<Combination | undefined>(() => {
    if (!loaded) return
    if (kind === 'merge') {
      if (current && left && right) return { kind, current, incoming: loaded[0], left, right }
      return
    }
    return { kind, batches: current ? [current, ...loaded] : loaded, id: left, source }
  }, [loaded, current, kind, left, right, source])

  useEffect(() => {
    if (!files.length) return
    const controller = new AbortController()
    const { signal } = controller
    async function read() {
      const batches: Batch[] = []
      for (const file of files) {
        try {
          const sheet = await loadRows(file, signal)
          batches.push({ ...sheet, name: file.name })
        } catch (cause) {
          if (!signal.aborted)
            setError(
              file.name +
                ' · ' +
                (cause instanceof Error ? cause.message : tr('读取失败', 'Could not read file')),
            )
          return
        }
      }
      if (signal.aborted) return
      const id =
        suggestId(current ?? batches[0]) || (!merging && batches.map(suggestId).find(Boolean)) || ''
      setLeft(id)
      setRight(batches[0].cols.some((c) => c.name === id) ? id : suggestId(batches[0]))
      setLoaded(batches)
    }
    void read()
    return () => controller.abort()
  }, [current, files, merging, tr])

  useEffect(() => {
    if (!input) return
    const controller = new AbortController()
    const { signal } = controller
    void runWorker<Result>(
      () =>
        new Worker(new URL('../../lib/sheet/combine.worker.ts', import.meta.url), {
          type: 'module',
          name: 'psychpen-' + getLanguage(),
        }),
      input,
      signal,
    ).then(
      (result) => {
        if (!signal.aborted) setPreview({ input, result })
      },
      (cause: unknown) => {
        if (!signal.aborted)
          setPreview({
            input,
            error:
              cause instanceof Error ? cause.message : tr('预览失败', 'Could not preview data'),
          })
      },
    )
    return () => controller.abort()
  }, [input, tr])

  const active = preview?.input === input ? preview : undefined
  const result = active?.result
  const columns = useMemo(() => {
    if (!result) return []
    const key = merging ? left : undefined
    let cols = result.sheet.cols
    if (merging && current) {
      // Put the ID beside the new values on narrow screens without reordering the saved sheet.
      const original = new Set(current.cols.map((col) => col.name))
      const rank = (name: string) => (name === key ? 0 : original.has(name) ? 2 : 1)
      cols = cols.toSorted((a, b) => rank(a.name) - rank(b.name))
    }
    return cols.map(({ name }) => ({
      field: name,
      headerName: name,
      pinned: name === key,
      minWidth: name === key ? 96 : 130,
      value: (row: DataRow) => displayValue(Object.hasOwn(row, name) ? row[name] : undefined),
    }))
  }, [result, merging, left, current])

  async function apply() {
    if (!result || useStates.getState().disabled) return
    const state = useData.getState()
    if (state.revision !== start.revision) {
      setError(tr('数据已更改，请关闭并重新预览', 'Data changed. Close and reopen the preview.'))
      return
    }
    setSaving(true)
    useStates.getState().setDisabled(true)
    try {
      if (current) await state.applyCombination(result.sheet, start.revision)
      else if (!(await state.setData(result.sheet))) return
      close()
      notify.success(merging ? tr('合并完成', 'Tables merged') : tr('追加完成', 'Rows appended'))
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : tr('未能保存，请重试', 'Could not save. Try again.'),
      )
    } finally {
      useStates.getState().setDisabled(false)
      setSaving(false)
    }
  }

  return (
    <>
      <WorkspaceStyles />
      <SheetDialog
        title={merging ? tr('按 ID 合并', 'Merge by ID') : tr('追加行', 'Append rows')}
        locked={saving}
        close={close}
        compact={!loaded}
      >
        <div className="sheet-body">
          <p>
            {merging
              ? tr(
                  '保留当前表全部行，按 ID 从新表添加列。未匹配处留空。',
                  'Keep all current rows and add columns by ID. Unmatched cells stay blank.',
                )
              : tr(
                  '按列名对齐，依次追加各表的全部行。缺少的列留空。',
                  'Align columns by name and append all rows in file order. Absent columns are left blank.',
                )}
          </p>
          <div className="flex items-center gap-3">
            <input
              hidden
              type="file"
              ref={picker}
              multiple={!merging}
              accept={importFormats.map((type) => '.' + type).join(',')}
              onChange={(event) => {
                const chosen = Array.from(event.target.files ?? [])
                event.target.value = ''
                if (!chosen.length) return
                setLoaded(undefined)
                setPreview(undefined)
                setError('')
                setFiles(chosen)
              }}
            />
            <button
              className="action-button shrink-0"
              type="button"
              disabled={saving}
              onClick={() => picker.current?.click()}
            >
              <FolderOpen size={16} aria-hidden />
              {files.length
                ? tr('重新选择', 'Change files')
                : merging
                  ? tr('选择文件', 'Choose file')
                  : tr('选择一个或多个文件', 'Choose one or more files')}
            </button>
            {files.length === 1 ? (
              <span>{files[0].name}</span>
            ) : (
              files.length > 1 && (
                <details className="min-w-0">
                  <summary className="cursor-pointer">
                    {tr('已选 {0} 个文件', '{0} files selected', files.length)}
                  </summary>
                  <ol className="max-h-28 overflow-auto">
                    {files.map((file, i) => (
                      <li key={i}>{file.name}</li>
                    ))}
                  </ol>
                </details>
              )
            )}
          </div>
          {first && incoming && (
            <div className="grid items-end gap-3 sm:grid-cols-2">
              <label className="grid min-w-0 gap-1">
                {merging
                  ? tr('当前表 ID', 'Current ID')
                  : tr('检查重复 ID', 'Check for duplicate IDs')}
                <Select
                  className="w-full"
                  disabled={saving}
                  value={left}
                  aria-label={
                    merging
                      ? tr('当前表 ID', 'Current ID')
                      : tr('检查重复 ID', 'Check for duplicate IDs')
                  }
                  options={
                    input?.kind === 'append'
                      ? [
                          { value: '', label: tr('跳过检查', 'Skip check') },
                          ...choices(input.batches),
                        ]
                      : choices([first])
                  }
                  onChange={(name) => {
                    setLeft(name)
                    setError('')
                  }}
                />
              </label>
              {merging ? (
                <label className="grid min-w-0 gap-1">
                  {tr('新表 ID', 'New ID')}
                  <Select
                    className="w-full"
                    value={right}
                    aria-label={tr('新表 ID', 'New ID')}
                    disabled={saving}
                    options={choices([incoming])}
                    onChange={(name) => {
                      setRight(name)
                      setError('')
                    }}
                  />
                </label>
              ) : (
                <label className="flex min-h-9 items-center gap-1">
                  <input
                    type="checkbox"
                    disabled={saving}
                    checked={source}
                    onChange={(event) => {
                      setSource(event.target.checked)
                      setError('')
                    }}
                  />
                  {tr('添加来源文件列', 'Add source file column')}
                </label>
              )}
            </div>
          )}
          {!error && files.length > 0 && (!loaded || (input && !active)) && (
            <Activity
              variant="inline"
              label={
                loaded ? tr('正在预览', 'Preparing preview') : tr('正在读取文件', 'Reading files')
              }
            />
          )}
          {result && (
            <>
              <div role="status">
                <h3>
                  {tr(
                    '预览 · {0} 行 × {1} 列',
                    'Preview · {0} rows × {1} columns',
                    result.sheet.rows.length,
                    result.sheet.cols.length,
                  )}
                </h3>
                <p>{result.summary}</p>
                {result.notes.map((note, i) => (
                  <p key={i}>{note}</p>
                ))}
              </div>
              <div className="h-[clamp(11rem,36dvh,26rem)] border border-(--rule)">
                <Grid
                  columns={columns}
                  rows={result.sheet.rows}
                  label={tr('合并预览', 'Combined data preview')}
                />
              </div>
              {current && (
                <div className="text-(--muted)">
                  <p>
                    {tr(
                      '预览显示筛选和变量处理前的值。应用后保留历史报告，重新应用变量设置与筛选。',
                      'Preview shows values before processing and filtering. Variable settings and filters will be reapplied. Past reports stay unchanged.',
                    )}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
        {result &&
          current &&
          start.study?.recipe.steps.some((step) => step.kind !== 'settings') && (
            <p className="sheet-warning">
              {tr(
                '合并结果将作为新的原始数据。此前转换无法还原，已有计算、计分和随机分配列只保留现值。',
                'The combined table becomes the new source. Earlier transformations cannot be undone. Computed columns, scores and random assignments keep only their current values.',
              )}
            </p>
          )}
        {(error || active?.error) && (
          <p className="sheet-warning" role="alert">
            {error || active?.error}
          </p>
        )}
        <div className="sheet-foot sheet-actions justify-end">
          <button type="button" className="action-button" disabled={saving} onClick={close}>
            {tr('取消', 'Cancel')}
          </button>
          <button
            type="button"
            className="action-button primary"
            disabled={saving || !result}
            onClick={() => void apply()}
          >
            {saving ? (
              <Activity variant="inline" label={tr('正在保存', 'Saving')} />
            ) : merging ? (
              tr('应用合并', 'Apply merge')
            ) : (
              tr('应用追加', 'Append rows')
            )}
          </button>
        </div>
      </SheetDialog>
    </>
  )
}
