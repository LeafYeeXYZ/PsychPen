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
import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../hooks/useNav'
import { trackTask } from '../../lib/calculates/task'
import { downloadFile, downloadReport } from '../../lib/download'
import {
  archiveSize,
  filterEntries,
  isCurrent,
  maxBytes,
  maxRecords,
  type Entry,
  type Plan,
} from '../../lib/records/archive'
import { describeSteps } from '../../lib/records/recipe'
import { readSteps, writeSteps } from '../../lib/records/transfer'
import { Activity } from './Activity'
import { Result } from './Result'
import { SheetDialog, useNarrowSheet } from './SheetDialog'

const Builder = lazy(() => import('../publication/Builder'))
const origins = { manual: '手动计算', assistant: '助手计算', replay: '复算' }
function reason(error: unknown) {
  return error instanceof Error ? error.message : '操作失败，请重试'
}
type Job = { plan: Plan; previous?: Entry; original: boolean }
type Preview = { text: string; incoming?: Plan[] }
type Failure = { job: Job; message: string }

function Summary({ item }: { item: Entry }) {
  const steps = describeSteps(item.recipe)
  return (
    <details className="record-info">
      <summary>
        数据与参数 · PsychPen {item.app} · {item.engine}
      </summary>
      <p>
        数据集 {item.study.slice(0, 8)} · {item.revision ? '修订 ' + item.revision : '独立步骤'} ·
        原表 {item.recipe.source.rows} 行
      </p>
      {item.recipe.source.legacy && <p>从旧版保存的原表开始，早期计算列无法追溯</p>}
      {steps.length ? (
        <ol>
          {steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      ) : (
        <p>未配置数据预处理或筛选</p>
      )}
      <pre>{JSON.stringify(item.values, null, 2)}</pre>
    </details>
  )
}

function Comparison({ items }: { items: Entry[] }) {
  const steps = items.map((item) => describeSteps(item.recipe))
  return (
    <div className="comparison" aria-label="两条分析对照">
      {items.map((item, i) => {
        const changes = steps[i].filter((s, k) => steps[1 - i][k] !== s)
        return (
          <section key={item.id} className="record-reader" aria-label={i ? '较新记录' : '较早记录'}>
            <div className="record-heading">
              <h3>
                {i ? '较新' : '较早'} · {methods[item.method]}
              </h3>
              <p>
                {new Date(item.created).toLocaleString('zh-CN')} ·{' '}
                {item.columns.join('、') || '见报告'}
              </p>
              <p>
                筛选后 {item.inputRows} 行
                {item.complete != null && ' · 所选列完整 ' + item.complete + ' 行'}
              </p>
              {changes.length ? (
                changes.map((s, k) => (
                  <p className="comparison-change" key={k}>
                    {s}
                  </p>
                ))
              ) : (
                <p>{steps[i].length === steps[1 - i].length ? '处理步骤相同' : '无其他处理步骤'}</p>
              )}
              <Summary item={item} />
            </div>
            <div className="record-result">
              <Result title={i ? '较新统计结果' : '较早统计结果'} result={item.report} />
            </div>
          </section>
        )
      })}
    </div>
  )
}

export function RecordBook({ close, initial }: { close: () => void; initial?: Entry }) {
  const narrow = useNarrowSheet()
  const list = useData((s) => s.records)
  const study = useData((s) => s.study)
  const archiveNotice = useData((s) => s.archiveNotice)
  const [book, compose] = useState<Entry[] | undefined>(() => (initial ? [initial] : undefined))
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
    ? `已选 ${selection.length} / ${visible.length} 条匹配记录`
    : selection.length
      ? '已选 ' + selection.length + ' 项'
      : '选择记录'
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
        const name = methods[job.plan.method]
        const stage = (stageText: string) =>
          update(`${i + 1} / ${jobs.length}　${name} · ${stageText}`)
        stage('正在复算')
        const untrack = trackTask(signal, stage)
        try {
          const result = await rerun(job.plan, job.original, signal, job.previous)
          pick(result.id)
          done++
        } catch (error) {
          if (signal.aborted) break
          errors.push({ job, message: `第 ${i + 1} 项　${name} · ${reason(error)}` })
        } finally {
          untrack()
        }
      }
      const interrupted = signal.aborted
        ? '已取消。'
        : revision !== useData.getState().revision
          ? '数据已变化，已停止。'
          : ''
      tell(interrupted + `完成 ${done} 项，失败 ${errors.length} 项。已完成的结果保留在列表中`)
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
      tell('已复制报告')
    } catch {
      tell('无法复制，请下载 Markdown')
    }
  }
  async function upload(file: File) {
    if (!study || operation.current) return
    const controller = new AbortController()
    operation.current = controller
    update('正在核对原始数据与分析步骤')
    tell('')
    try {
      if (file.size > maxBytes) throw new Error('步骤文件不能超过 8 MiB')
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
  if (book?.length)
    return (
      <SheetDialog
        close={close}
        title={
          <>
            <FilePenLine size={19} aria-hidden />
            编排报告
          </>
        }
      >
        <Suspense fallback={<Activity label="正在准备报告编排" />}>
          <Builder entries={book} back={() => compose(undefined)} />
        </Suspense>
      </SheetDialog>
    )
  return (
    <SheetDialog
      title={
        <>
          <History size={19} aria-hidden />
          分析记录
        </>
      }
      close={close}
    >
      <div className="record-tools" data-more={more}>
        <span>
          {list.length} / {maxRecords} 条 · {used} / 8 MiB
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
              取消复算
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
            返回记录
          </button>
        ) : (
          <>
            <button
              type="button"
              className="action-button primary"
              disabled={!selection.length}
              onClick={() => compose(selection)}
            >
              <FilePenLine size={14} /> 编排报告
            </button>
            {selection.length === 2 && (
              <button type="button" className="action-button" onClick={() => compare(true)}>
                <Columns2 size={14} /> 对照两条
              </button>
            )}
            <button
              type="button"
              className="action-button record-more"
              aria-expanded={more}
              aria-label="更多操作"
              title="更多操作"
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
                导入步骤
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
                导出步骤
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
                按当前数据复算{selection.length ? ` · ${selection.length}` : ''}
              </button>
              <button
                type="button"
                className="action-button"
                disabled={!selection.length}
                onClick={() => confirm(true)}
              >
                <Trash2 size={14} />
                删除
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
                单独重试
              </button>
            </p>
          ))}
        </div>
      )}
      {comparing && selection.length === 2 ? (
        <Comparison items={selection} />
      ) : remove ? (
        <div className="sheet-body">
          <p>确认删除所选的 {selection.length} 条本机记录？原始数据与当前报告会保留</p>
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
              tell('已删除所选记录')
            }}
          >
            确认删除
          </button>
        </div>
      ) : preview ? (
        <div className="sheet-body">
          {preview.incoming ? (
            <>
              <p>
                原表匹配。将按文件内的设置和筛选独立复算，保留工作区当前设置。请先核对公式、随机种子与参数
              </p>
              <button
                type="button"
                className="action-button primary"
                onClick={() =>
                  void run((preview.incoming ?? []).map((plan) => ({ plan, original: true })))
                }
              >
                按导入步骤复算 {preview.incoming.length} 项
              </button>
            </>
          ) : (
            <>
              <p>
                文件不含原始数据、报告、逐行概率、对话或接口密钥。列名、数据摘要、公式和筛选值可能敏感，请先检查下方内容
              </p>
              <button
                type="button"
                className="action-button primary"
                onClick={() =>
                  downloadFile(
                    new Blob([preview.text], { type: 'application/json' }),
                    'PsychPen-分析步骤.json',
                  )
                }
              >
                下载 JSON
              </button>
            </>
          )}
          <pre>{preview.text}</pre>
        </div>
      ) : !list.length ? (
        <div className="sheet-body">
          <h3>还没有分析记录</h3>
          <p>
            在统计页或通过助手完成计算后，就能在这里查看报告、恢复参数和批量复算。也可以导入与原表匹配的步骤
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
                  placeholder="搜索方法或变量"
                  aria-label="搜索方法或变量"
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
                全选 · {label}
              </label>
            </div>
            {!visible.length && (
              <p className="empty-choice" role="status">
                没有匹配记录，试试其他方法或变量名
              </p>
            )}
            {visible.map((x) => (
              <div key={x.id} className="record-item" data-active={x.id === item.id}>
                <input
                  type="checkbox"
                  aria-label={
                    '选择第 ' + (list.length - list.indexOf(x)) + ' 条 ' + methods[x.method]
                  }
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
                  <strong title={methods[x.method]}>{methods[x.method]}</strong>
                  <span title={x.columns.join('、')}>{x.columns.join('、') || '见报告'}</span>
                  <small>
                    {isCurrent(x, study) ? '当前' : '历史'} · {x.inputRows} 行 ·{' '}
                    {new Date(x.created).toLocaleTimeString('zh-CN')}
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
                  <ArrowLeft size={15} aria-hidden /> 返回列表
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
                        <SlidersHorizontal size={14} /> 参数与操作
                      </>
                    ) : (
                      <>
                        <FileText size={14} /> 查看报告
                      </>
                    )
                  ) : reading ? (
                    <>
                      <Minimize2 size={14} />
                      收起报告
                    </>
                  ) : (
                    <>
                      <Maximize2 size={14} />
                      展开报告
                    </>
                  )}
                </button>
                <h3>{methods[item.method]}</h3>
                <p>
                  {origins[item.origin]} · {new Date(item.created).toLocaleString('zh-CN')} ·{' '}
                  {current ? '当前版本' : '历史结果，恢复参数后请重新计算'}
                </p>
                <p>
                  筛选后 {item.inputRows} 行
                  {item.complete != null && '，所选列完整 ' + item.complete + ' 行'}
                  。各模型实际样本量见报告
                </p>
                {item.previous && (
                  <p>
                    上次筛选后 {item.previous.inputRows} 行
                    {item.previous.complete != null && '，完整 ' + item.previous.complete + ' 行'}
                  </p>
                )}
                {item.recipe.filter && <p>筛选　{item.recipe.filter}</p>}
                <Summary key={item.id} item={item} />
                <div className="sheet-actions">
                  <button
                    type="button"
                    className="action-button record-compose"
                    disabled={busy}
                    onClick={() => compose([item])}
                  >
                    <FilePenLine size={14} /> 编排本条
                  </button>
                  <button
                    type="button"
                    className="action-button"
                    disabled={busy}
                    onClick={() => restore(item)}
                  >
                    <Check size={14} />
                    恢复参数
                  </button>
                  <button
                    type="button"
                    className="action-button"
                    disabled={busy}
                    onClick={() => void run([{ plan: item, previous: item, original: false }])}
                  >
                    <RotateCcw size={14} />
                    当前复算
                  </button>
                  {!current && (
                    <button
                      type="button"
                      className="action-button"
                      disabled={busy}
                      onClick={() => void run([{ plan: item, previous: item, original: true }])}
                    >
                      按原步骤复算
                    </button>
                  )}
                  <button
                    type="button"
                    className="action-button"
                    onClick={() => void copy(item.report)}
                  >
                    <Copy size={14} />
                    复制
                  </button>
                  <button
                    type="button"
                    className="action-button"
                    onClick={() => downloadReport(methods[item.method], item.report)}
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
          {list.length} / {maxRecords} 条 · {used} / 8 MiB
        </span>
        {comparing
          ? '突出显示不同的数据处理步骤。完整行数供核对，各模型实际样本量见报告'
          : query.trim()
            ? '全选、编排、对照、复算和删除仅限匹配记录。清空搜索可查看全部勾选'
            : '勾选记录可编排报告，勾选两条可对照。记录保存在本机，超限移出最早记录，清除或替换数据时一并清除'}
      </p>
    </SheetDialog>
  )
}
