import {
  ArrowLeft,
  Check,
  Columns2,
  Copy,
  Download,
  FilePenLine,
  History,
  Ellipsis,
  Search,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  FileText,
  Square,
  Trash2,
  Upload,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'

import { rerun } from '../../hooks/records'
import { showAnalysis } from '../../hooks/useAnalysis'
import { useData } from '../../hooks/useData'
import { useText, useLanguage } from '../../hooks/useLanguage'
import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../hooks/useNav'
import { useSavedPlots } from '../../hooks/usePlotDrafts'
import { trackTask } from '../../lib/calculates/task'
import { downloadFile, downloadReport } from '../../lib/download'
import { tx } from '../../lib/locale'
import { menuName } from '../../lib/menu'
import {
  archiveSize,
  filterEntries,
  isCurrent,
  maxBytes,
  maxRecords,
  momentInput,
  recordColumns,
  sampleLabel,
  type Entry,
  type Plan,
} from '../../lib/records/archive'
import { describeSteps } from '../../lib/records/recipe'
import { readSteps, writeSteps } from '../../lib/records/transfer'
import { Activity } from './Activity'
import { Result } from './Result'
import { SheetDialog, useNarrowSheet } from './SheetDialog'

const Builder = lazy(() => import('../publication/Builder'))
function reason(error: unknown) {
  return error instanceof Error ? error.message : tx('操作失败，请重试', 'Try again.')
}
type Job = { plan: Plan; previous?: Entry; original: boolean }
type Preview = { text: string; incoming?: Plan[] }
type Failure = { job: Job; message: string }

function countChange(before: number | undefined, after: number) {
  return before != null && before !== after ? before + ' → ' + after : after
}

function RecordVariables({ item }: { item: Entry }) {
  const tr = useText()
  const names = recordColumns(item).join(tr('、', ', '))
  return <span title={names}>{names || tr('见报告', 'See report')}</span>
}

function RowCounts({ item, comparePrevious = false }: { item: Entry; comparePrevious?: boolean }) {
  const tr = useText()
  if (momentInput(item)) return <p>{sampleLabel(item)}</p>
  const { complete, inputRows, previous } = item
  const previousRows = comparePrevious && previous ? previous.inputRows : inputRows
  const previousComplete = comparePrevious && previous ? previous.complete : complete
  return (
    <p>
      {item.recipe.filter || previousRows !== inputRows
        ? tr('筛选后 {0} 行', 'After filtering: {0} rows', countChange(previousRows, inputRows))
        : tr('数据 {0} 行', '{0} rows', inputRows)}
      {complete != null &&
        (complete !== inputRows || (previousComplete != null && previousComplete !== complete)) &&
        tr(
          ' · 所选列完整 {0} 行',
          ' · Complete cases: {0}',
          countChange(previousComplete, complete),
        )}
    </p>
  )
}

function Summary({ item }: { item: Entry }) {
  const tr = useText()

  const steps = momentInput(item) ? [] : describeSteps(item.recipe)
  return (
    <details className="record-info">
      <summary>
        {tr('数据与参数 · PsychPen', 'Data and settings · PsychPen')} {item.app}
      </summary>
      {momentInput(item) ? (
        <p>{sampleLabel(item)}</p>
      ) : (
        <>
          <p>
            {tr('数据集', 'Dataset')} {item.study.slice(0, 8)} ·{' '}
            {item.revision
              ? tr('修订 {0}', 'Revision {0}', item.revision)
              : tr('独立步骤', 'Imported steps')}{' '}
            {tr('· 原表', '· Original')} {item.recipe.source.rows} {tr('行', 'rows')}
          </p>
          {item.recipe.source.legacy && (
            <p>
              {tr(
                '从旧版保存的原表开始，早期计算列无法追溯',
                'This table was saved in an earlier version. Older computed columns lack a history.',
              )}
            </p>
          )}
          {steps.length ? (
            <ol>
              {steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          ) : (
            <p>{tr('未配置数据预处理或筛选', 'No preprocessing or filtering')}</p>
          )}
        </>
      )}
      <pre>{JSON.stringify(item.values, null, 2)}</pre>
    </details>
  )
}

function Comparison({ items }: { items: Entry[] }) {
  const tr = useText()
  const language = useLanguage()

  const steps = items.some(momentInput)
    ? undefined
    : items.map((item) => describeSteps(item.recipe))
  return (
    <div className="comparison" aria-label={tr('两条分析对照', 'Compare two analyses')}>
      {items.map((item, i) => {
        const changes = steps?.[i].filter((s, k) => steps[1 - i][k] !== s)
        return (
          <section
            key={item.id}
            className="record-reader"
            aria-label={i ? tr('较新记录', 'Newer result') : tr('较早记录', 'Earlier result')}
          >
            <div className="record-heading">
              <h3>
                {i ? tr('较新', 'Newer') : tr('较早', 'Earlier')} ·{' '}
                {menuName(methods[item.method], language)}
              </h3>
              <p>
                {new Date(item.created).toLocaleString(language)} ·{' '}
                {recordColumns(item).join(tr('、', ', ')) || tr('见报告', 'See report')}
              </p>
              <RowCounts item={item} />
              {steps &&
                changes &&
                (changes.length ? (
                  changes.map((s, k) => (
                    <p className="comparison-change" key={k}>
                      {s}
                    </p>
                  ))
                ) : (
                  <p>
                    {steps[i].length === steps[1 - i].length
                      ? tr('处理步骤相同', 'Identical processing steps')
                      : tr('无其他处理步骤', 'No other steps')}
                  </p>
                ))}
              <Summary item={item} />
            </div>
            <div className="record-result">
              <Result
                title={
                  i ? tr('较新统计结果', 'Newer analysis') : tr('较早统计结果', 'Earlier analysis')
                }
                result={item.report}
              />
            </div>
          </section>
        )
      })}
    </div>
  )
}

export function RecordBook({
  close,
  initial,
  plotsOnly,
}: {
  close: () => void
  initial?: Entry
  plotsOnly?: boolean
}) {
  const saved = useSavedPlots((s) => s.plots.length)
  const tr = useText()
  const language = useLanguage()
  const origins = {
    manual: tr('手动计算', 'Manual'),
    assistant: tr('助手计算', 'Assistant'),
    replay: tr('复算', 'Rerun'),
  }

  const narrow = useNarrowSheet()
  const list = useData((s) => s.records)
  const study = useData((s) => s.study)
  const archiveNotice = useData((s) => s.archiveNotice)
  const [book, compose] = useState<Entry[] | undefined>(() =>
    initial ? [initial] : plotsOnly ? [] : undefined,
  )
  const [query, search] = useState('')
  const [detail, showDetail] = useState(false)
  const [more, showMore] = useState(false)
  const back = useRef<HTMLButtonElement>(null)
  const active = useRef<HTMLButtonElement>(null)
  const [comparing, compare] = useState(false)
  const [reading, read] = useState(false)
  const [selected, pick] = useState(initial?.id)
  const [checked, check] = useState<string[]>(initial ? [initial.id] : [])
  const [message, tell] = useState('')
  const [failures, fail] = useState<Failure[]>([])
  const [progress, update] = useState('')
  const [preview, view] = useState<Preview>()
  const [remove, confirm] = useState(false)
  const operation = useRef<AbortController | null>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const cancel = () => operation.current?.abort()
    window.addEventListener('pagehide', cancel)
    return () => {
      window.removeEventListener('pagehide', cancel)
      cancel()
    }
  }, [])
  const visible = filterEntries(list, query)
  const item = visible.find((x) => x.id === selected) ?? visible[0]
  const current = item && isCurrent(item, study)
  const set = new Set(checked)
  const selection = visible.filter((x) => set.has(x.id)).toReversed()
  const busy = !!progress
  const label = query.trim()
    ? tr(
        '已选 {0} / {1} 条匹配记录',
        'Selected {0} of {1} matching records',
        selection.length,
        visible.length,
      )
    : selection.length
      ? tr('已选 {0} 项', 'Selected: {0}', selection.length)
      : tr('选择记录', 'Select records')
  function showList() {
    showDetail(false)
    read(false)
    queueMicrotask(() => active.current?.focus({ preventScroll: true }))
  }
  const used = (list.reduce((sum, x) => sum + archiveSize(x), 0) / 1048576).toFixed(2)
  async function run(jobs: Job[], retry = false) {
    if (operation.current || !jobs.length) return
    const controller = new AbortController()
    const { signal } = controller
    operation.current = controller
    const revision = useData.getState().revision
    let done = 0
    const errors: Failure[] = []
    view(undefined)
    search('')
    showMore(false)
    confirm(false)
    fail([])
    tell('')
    try {
      for (const [i, job] of jobs.entries()) {
        if (signal.aborted || revision !== useData.getState().revision) break
        const name = menuName(methods[job.plan.method], language)
        const stage = (stageText: string) =>
          update(`${i + 1} / ${jobs.length}　${name} · ${stageText}`)
        stage(tr('正在复算', 'Rerunning'))
        const untrack = trackTask(signal, stage)
        try {
          const result = await rerun(job.plan, job.original, signal, job.previous)
          pick(result.id)
          done++
        } catch (error) {
          if (signal.aborted) break
          errors.push({
            job,
            message: tr('第 {0} 项　{1} · {2}', 'Item {0} · {1} · {2}', i + 1, name, reason(error)),
          })
        } finally {
          untrack()
        }
      }
      const interrupted = signal.aborted
        ? tr('已取消。', 'Canceled. ')
        : revision !== useData.getState().revision
          ? tr('数据已变化，已停止。', 'Stopped because the data changed. ')
          : ''
      tell(
        interrupted +
          (errors.length
            ? tr('完成 {0} 项，失败 {1} 项', 'Completed: {0}. Failed: {1}.', done, errors.length)
            : tr('完成 {0} 项', 'Completed: {0}.', done)),
      )
      fail(retry ? [...failures.filter((x) => !jobs.includes(x.job)), ...errors] : errors)
      check([])
    } finally {
      controller.abort()
      operation.current = null
      update('')
    }
  }
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      tell(tr('已复制报告', 'Report copied'))
    } catch {
      tell(tr('无法复制，请下载 Markdown', 'Download Markdown or allow clipboard access.'))
    }
  }
  async function upload(file: File) {
    if (!study || operation.current) return
    const controller = new AbortController()
    operation.current = controller
    update(tr('正在核对原始数据与分析步骤', 'Checking source data and steps'))
    tell('')
    try {
      if (file.size > maxBytes)
        throw new Error(tr('步骤文件上限为 8 MiB', 'The steps file limit is 8 MiB'))
      const text = await file.text()
      if (controller.signal.aborted) return
      const incoming = readSteps(text, study.recipe.source)
      view({ text, incoming })
    } catch (error) {
      tell(reason(error))
    } finally {
      controller.abort()
      operation.current = null
      update('')
    }
  }
  function restore(entry: Entry) {
    close()
    showAnalysis({
      method: methods[entry.method],
      values: entry.values,
      report: current ? entry.report : '',
      chart: current ? entry.chart : undefined,
      tables: current ? entry.tables : undefined,
      recordId: current ? entry.id : undefined,
    })
  }
  if (book && (book.length || saved))
    return (
      <SheetDialog
        close={close}
        title={
          <>
            <FilePenLine size={19} aria-hidden />
            {tr('编排报告', 'Build report')}
          </>
        }
      >
        <Suspense
          fallback={<Activity label={tr('正在准备报告编排', 'Preparing report builder')} />}
        >
          <Builder entries={book} back={() => compose(undefined)} />
        </Suspense>
      </SheetDialog>
    )
  return (
    <SheetDialog
      title={
        <>
          <History size={19} aria-hidden />
          {tr('分析记录', 'Analysis history')}
        </>
      }
      close={close}
    >
      <div className="record-tools" data-more={more}>
        <span>
          {list.length} / {maxRecords} {tr('条 ·', 'records ·')} {used} / 8 MiB
        </span>
        <input
          ref={input}
          type="file"
          hidden
          accept=".json,application/json"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void upload(f)
          }}
        />
        {busy ? (
          <>
            <Activity variant="inline" label={progress} />
            <button
              type="button"
              className="action-button"
              onClick={() => operation.current?.abort()}
            >
              <Square size={14} />
              {tr('取消复算', 'Cancel rerun')}
            </button>
          </>
        ) : preview || remove || comparing ? (
          <button
            type="button"
            className="action-button"
            onClick={() => {
              view(undefined)
              compare(false)
              confirm(false)
            }}
          >
            {tr('返回记录', 'Back to history')}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="action-button primary"
              disabled={!selection.length && !saved}
              onClick={() => compose(selection)}
            >
              <FilePenLine size={14} /> {tr('编排报告', 'Build report')}
              {saved > 0 && tr(' · 含 {0} 张图', ' · {0} saved figures', saved)}
            </button>
            {selection.length === 2 && (
              <button type="button" className="action-button" onClick={() => compare(true)}>
                <Columns2 size={14} /> {tr('对照两条', 'Compare two')}
              </button>
            )}
            <button
              type="button"
              className="action-button record-more"
              aria-expanded={more}
              aria-label={tr('更多操作', 'More actions')}
              title={tr('更多操作', 'More actions')}
              onClick={() => showMore(!more)}
            >
              <Ellipsis size={17} aria-hidden />
            </button>
            <div className="record-secondary">
              <button
                type="button"
                className="action-button"
                disabled={!study}
                onClick={() => input.current?.click()}
              >
                <Upload size={14} />
                {tr('导入步骤', 'Import steps')}
              </button>
              <button
                type="button"
                className="action-button"
                disabled={!selection.length}
                onClick={() => {
                  try {
                    tell('')
                    view({ text: writeSteps(selection) })
                  } catch (e) {
                    tell(reason(e))
                  }
                }}
              >
                <Download size={14} />
                {tr('导出步骤', 'Export steps')}
              </button>
              <button
                type="button"
                className="action-button"
                disabled={!selection.length}
                onClick={() =>
                  void run(selection.map((plan) => ({ plan, previous: plan, original: false })))
                }
              >
                <Play size={14} />
                {tr('按当前数据复算', 'Rerun on current data')}
                {selection.length ? ` · ${selection.length}` : ''}
              </button>
              <button
                type="button"
                className="action-button"
                disabled={!selection.length}
                onClick={() => confirm(true)}
              >
                <Trash2 size={14} />
                {tr('删除', 'Delete')}
              </button>
            </div>
          </>
        )}
      </div>
      {archiveNotice && (
        <p className="sheet-warning" role="alert">
          {archiveNotice}
        </p>
      )}
      {(message || !!failures.length) && (
        <div className="record-status" role="status">
          {message}
          {failures.map(({ job, message: m }, i) => (
            <p key={i}>
              {m}{' '}
              <button
                type="button"
                className="text-link"
                disabled={busy}
                onClick={() => void run([job], true)}
              >
                {tr('单独重试', 'Retry')}
              </button>
            </p>
          ))}
        </div>
      )}
      {comparing && selection.length === 2 ? (
        <Comparison items={selection} />
      ) : remove ? (
        <div className="sheet-body">
          <p>
            {tr(
              '删除所选的 {0} 条本机记录？原始数据与当前报告会保留',
              'Delete selected records ({0}) from this device? Your data and current report will be kept.',
              selection.length,
            )}
          </p>
          <button
            type="button"
            className="action-button"
            onClick={() => {
              useData.getState().removeEntries(selection.map((x) => x.id))
              showDetail(false)
              showMore(false)
              check([])
              confirm(false)
              fail([])
              tell(tr('已删除所选记录', 'Selected records deleted'))
            }}
          >
            {tr('确认删除', 'Confirm deletion')}
          </button>
        </div>
      ) : preview ? (
        <div className="sheet-body">
          {preview.incoming ? (
            <>
              <p>
                {tr(
                  '原表匹配。将按文件内的设置和筛选独立复算，保留工作区当前设置。请先核对公式、随机种子与参数',
                  'Source table matched. Rerun with the imported settings and filters while preserving the workspace. Review formulas, random seeds and parameters first.',
                )}
              </p>
              <button
                type="button"
                className="action-button primary"
                onClick={() =>
                  void run((preview.incoming ?? []).map((plan) => ({ plan, original: true })))
                }
              >
                {tr('按导入步骤复算 {0} 项', 'Rerun imported steps ({0})', preview.incoming.length)}
              </button>
            </>
          ) : (
            <>
              <p>
                {tr(
                  '文件不含原始数据、报告、逐行概率、对话或接口密钥。列名、数据摘要、公式和筛选值可能敏感，请先检查下方内容',
                  'Review column names, summaries, formulas and filters before sharing. Raw data, reports, row probabilities, chats and keys are excluded.',
                )}
              </p>
              <button
                type="button"
                className="action-button primary"
                onClick={() =>
                  downloadFile(
                    new Blob([preview.text], { type: 'application/json' }),
                    tr('PsychPen-分析步骤.json', 'PsychPen-analysis-steps.json'),
                  )
                }
              >
                {tr('下载 JSON', 'Download JSON')}
              </button>
            </>
          )}
          <pre>{preview.text}</pre>
        </div>
      ) : !list.length ? (
        <div className="sheet-body">
          <h3>{tr('还没有分析记录', 'No analyses yet')}</h3>
          <p>
            {tr(
              '运行统计分析，或导入与原表匹配的步骤。',
              'Run an analysis or import steps for this dataset.',
            )}
          </p>
        </div>
      ) : (
        <div className="record-split" data-reading={reading} data-detail={!!item && detail}>
          <div className="record-index">
            <div className="record-filters">
              <label className="record-search">
                <Search size={15} aria-hidden />
                <input
                  type="search"
                  value={query}
                  disabled={busy}
                  placeholder={tr('搜索方法或变量', 'Search methods or variables')}
                  aria-label={tr('搜索方法或变量', 'Search methods or variables')}
                  onChange={(e) => {
                    search(e.target.value)
                    showDetail(false)
                  }}
                />
              </label>
              <label className="record-check">
                <input
                  type="checkbox"
                  disabled={busy || !visible.length}
                  checked={!!visible.length && selection.length === visible.length}
                  onChange={(e) => {
                    const next = new Set(checked)
                    for (const x of visible) {
                      if (e.target.checked) next.add(x.id)
                      else next.delete(x.id)
                    }
                    check([...next])
                  }}
                />
                {tr('全选 ·', 'Select all ·')} {label}
              </label>
            </div>
            {!visible.length && (
              <p className="empty-choice" role="status">
                {tr(
                  '没有匹配记录，试试其他方法或变量名',
                  'No matches. Try another method or variable.',
                )}
              </p>
            )}
            {visible.map((x) => (
              <div key={x.id} className="record-item" data-active={x.id === item.id}>
                <input
                  type="checkbox"
                  aria-label={tr(
                    '选择第 {0} 条 {1}',
                    'Select record {0} · {1}',
                    list.length - list.indexOf(x),
                    menuName(methods[x.method], language),
                  )}
                  disabled={busy}
                  checked={set.has(x.id)}
                  onChange={(e) =>
                    check(e.target.checked ? [...checked, x.id] : checked.filter((k) => k !== x.id))
                  }
                />
                <button
                  type="button"
                  ref={x.id === item.id ? active : undefined}
                  aria-current={x.id === item.id}
                  onClick={() => {
                    pick(x.id)
                    read(narrow)
                    showDetail(true)
                    showMore(false)
                    if (narrow) queueMicrotask(() => back.current?.focus({ preventScroll: true }))
                  }}
                >
                  <strong title={menuName(methods[x.method], language)}>
                    {menuName(methods[x.method], language)}
                  </strong>
                  <RecordVariables item={x} />
                  <small>
                    {isCurrent(x, study) ? tr('当前', 'Current') : tr('历史', 'Historical')} ·{' '}
                    {sampleLabel(x)} · {new Date(x.created).toLocaleTimeString(language)}
                  </small>
                </button>
              </div>
            ))}
          </div>
          {item && (!narrow || detail) && (
            <div className="record-reader">
              <div className="record-heading">
                <button
                  type="button"
                  ref={back}
                  className="action-button record-back"
                  onClick={showList}
                >
                  <ArrowLeft size={15} aria-hidden /> {tr('返回列表', 'Back to list')}
                </button>
                <button
                  type="button"
                  className="action-button float-right ml-2"
                  aria-pressed={narrow ? undefined : reading}
                  onClick={() => {
                    read(!reading)
                    showDetail(true)
                  }}
                >
                  {narrow ? (
                    reading ? (
                      <>
                        <SlidersHorizontal size={14} /> {tr('参数与操作', 'Settings and actions')}
                      </>
                    ) : (
                      <>
                        <FileText size={14} /> {tr('查看报告', 'View report')}
                      </>
                    )
                  ) : reading ? (
                    <>
                      <Minimize2 size={14} />
                      {tr('收起报告', 'Collapse report')}
                    </>
                  ) : (
                    <>
                      <Maximize2 size={14} />
                      {tr('展开报告', 'Expand report')}
                    </>
                  )}
                </button>
                <h3>{menuName(methods[item.method], language)}</h3>
                <p>
                  {origins[item.origin]} · {new Date(item.created).toLocaleString(language)} ·{' '}
                  {current
                    ? tr('当前版本', 'Current version')
                    : tr(
                        '历史结果，恢复参数后请重新计算',
                        'Historical result · Restore settings to recalculate',
                      )}
                </p>
                <RowCounts item={item} comparePrevious />
                {!momentInput(item) && item.recipe.filter && (
                  <p>
                    {tr('筛选', 'Filter')}　{item.recipe.filter}
                  </p>
                )}
                <Summary key={item.id} item={item} />
                <div className="sheet-actions">
                  <button
                    type="button"
                    className="action-button record-compose"
                    disabled={busy}
                    onClick={() => compose([item])}
                  >
                    <FilePenLine size={14} /> {tr('编排本条', 'Build from this result')}
                  </button>
                  <button
                    type="button"
                    className="action-button"
                    disabled={busy}
                    onClick={() => restore(item)}
                  >
                    <Check size={14} />
                    {tr('恢复参数', 'Restore settings')}
                  </button>
                  <button
                    type="button"
                    className="action-button"
                    disabled={busy}
                    onClick={() => void run([{ plan: item, previous: item, original: false }])}
                  >
                    <RotateCcw size={14} />
                    {tr('当前复算', 'Rerun now')}
                  </button>
                  {!current && (
                    <button
                      type="button"
                      className="action-button"
                      disabled={busy}
                      onClick={() => void run([{ plan: item, previous: item, original: true }])}
                    >
                      {tr('按原步骤复算', 'Rerun original steps')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="action-button"
                    onClick={() => void copy(item.report)}
                  >
                    <Copy size={14} />
                    {tr('复制', 'Copy')}
                  </button>
                  <button
                    type="button"
                    className="action-button"
                    onClick={() =>
                      downloadReport(menuName(methods[item.method], language), item.report)
                    }
                  >
                    <Download size={14} />
                    Markdown
                  </button>
                </div>
              </div>
              <div className="record-result">
                <Result result={item.report} />
              </div>
            </div>
          )}
        </div>
      )}
      <p className="sheet-foot record-foot">
        <span>
          {list.length} / {maxRecords} {tr('条 ·', 'records ·')} {used} / 8 MiB
        </span>
        {comparing
          ? tr('已突出显示不同的数据处理步骤', 'Different processing steps are highlighted.')
          : query.trim()
            ? tr(
                '全选、编排、对照、复算和删除仅限匹配记录。清空搜索可查看全部勾选',
                'Actions apply to matching records. Clear the search to see all selections.',
              )
            : tr(
                '勾选两条记录可对照。超限时移出最早的记录。',
                'Select two records to compare. The oldest records are removed at the limit.',
              )}
      </p>
    </SheetDialog>
  )
}
