import {
  ArrowUpRight,
  BookOpen,
  FileSpreadsheet,
  ChevronDown,
  X,
  FolderOpen,
  LockKeyhole,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { version } from '../../../package.json'
import { useData } from '../../hooks/useData'
import { useLanguage, useText } from '../../hooks/useLanguage'
import { useNav, VARIABLE_SUB_PAGES_LABELS } from '../../hooks/useNav'
import { useStates } from '../../hooks/useStates'
import { ImportTypes } from '../../lib/sheet/formats'
import { examples, exampleNames, type Example, loadRows } from '../../lib/sheet/load'
import { Activity } from '../widgets/Activity'

const supported = Object.values(ImportTypes)
const repo = 'https://github.com/LeafYeeXYZ/PsychPen'
export function ImportData() {
  const tr = useText()
  const lang = useLanguage()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const temporary = useData((s) => s.temporary)
  const setData = useData((s) => s.setData)
  const disabled = useStates((s) => s.disabled)
  const setDisabled = useStates((s) => s.setDisabled)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const [reading, setReading] = useState(false)
  const picker = useRef<HTMLDialogElement>(null)
  const active = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      active.current?.abort()
    },
    [],
  )
  function sampleName(key: Example) {
    return tr(examples[key].label, examples[key].enLabel)
  }
  async function load(file?: File, example: Example = 'demo') {
    if (useStates.getState().disabled) return
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    window.addEventListener('pagehide', () => controller.abort(), { signal })
    setDisabled(true)
    setError('')
    setReading(true)
    setProgress(
      file
        ? tr('正在导入 {0}', 'Importing {0}', file.name)
        : tr('正在加载{0}', 'Loading {0}', sampleName(example)),
    )
    try {
      // 读文件时并行准备工作区，空首页不加载统计与表格控件。
      const [{ rows, large, fields }] = await Promise.all([
        loadRows(file, signal, example),
        import('../../lib/calculates/pipeline'),
        import('../../lib/records/recipe'),
        import('../views/Controls'),
      ])
      signal.throwIfAborted()
      setReading(false)
      setProgress(tr('正在汇总变量', 'Summarizing variables'))
      await setData(rows, large, fields)
      if (fields?.length)
        useNav.setState({
          activeMainPage: '变量',
          activeVariableViewSubPage: VARIABLE_SUB_PAGES_LABELS.FIELDS,
        })
    } catch (e) {
      if (!signal.aborted)
        setError(
          e instanceof Error
            ? e.message
            : tr('导入失败，请检查文件后重试', 'Import failed. Check the file and try again'),
        )
    } finally {
      controller.abort()
      active.current = null
      setReading(false)
      setDisabled(false)
      setProgress('')
    }
  }
  return (
    <div
      className="landing"
      data-over={over}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        e.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
        setOver(!disabled)
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)))
          setOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        if (disabled || !e.dataTransfer.types.includes('Files')) return
        const files = e.dataTransfer.files
        if (files.length === 1) void load(files[0])
        else setError(tr('每次请选择一个文件', 'Choose one file at a time'))
      }}
    >
      <div className="landing-body">
        <h1>PsychPen</h1>
        <p className="tagline">
          {tr(
            '运行在浏览器内的高性能统计软件',
            'High-performance statistical software for your browser',
          )}
        </p>
        <div className="drop-zone">
          <div className="landing-actions">
            <input
              hidden
              type="file"
              ref={input}
              accept={supported.map((type) => '.' + type).join(',')}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void load(file)
              }}
            />
            <button
              className="paper-button primary"
              disabled={disabled}
              onClick={() => input.current?.click()}
            >
              <FolderOpen size={18} />
              {tr('导入数据', 'Import data')}
            </button>
            <div className="example-choice">
              <button
                type="button"
                className="paper-button"
                disabled={disabled}
                onClick={() => void load()}
              >
                <FileSpreadsheet size={17} aria-hidden />
                {tr('打开示例数据', 'Open example')}
              </button>
              <button
                type="button"
                className="paper-button"
                disabled={disabled}
                title={tr('选择示例数据', 'Choose an example')}
                aria-label={tr('选择示例数据', 'Choose an example')}
                aria-haspopup="dialog"
                onClick={() => picker.current?.showModal()}
              >
                <ChevronDown size={17} aria-hidden />
              </button>
            </div>
            <dialog ref={picker} aria-labelledby="example-title" className="example-dialog">
              <header>
                <h2 id="example-title">{tr('选择示例数据', 'Choose an example')}</h2>
                <button
                  type="button"
                  aria-label={tr('关闭', 'Close')}
                  onClick={() => picker.current?.close()}
                >
                  <X size={18} aria-hidden />
                </button>
              </header>
              {exampleNames.map((key) => (
                <button
                  type="button"
                  key={key}
                  disabled={disabled}
                  onClick={() => {
                    picker.current?.close()
                    void load(undefined, key)
                  }}
                >
                  <FileSpreadsheet size={18} aria-hidden />
                  <span>
                    {sampleName(key)}
                    <small>{tr(examples[key].hint, examples[key].enHint)}</small>
                  </span>
                </button>
              ))}
            </dialog>
          </div>
          <div className="import-status" role="status">
            {progress ? (
              <>
                <Activity variant="inline" label={progress} />
                {reading && (
                  <button
                    type="button"
                    className="action-button shrink-0"
                    onClick={() => active.current?.abort()}
                  >
                    {tr('取消导入', 'Cancel import')}
                  </button>
                )}
              </>
            ) : (
              <>
                <Upload size={16} aria-hidden />
                {over
                  ? tr('松开以导入文件', 'Drop to import')
                  : tr('或将文件拖到这里', 'Or drop a file here')}
              </>
            )}
          </div>
          <p className="formats">{supported.map((type) => '.' + type).join('  ')}</p>
        </div>
        {error && (
          <p role="alert" className="import-error">
            {error}
          </p>
        )}
        <p className="local-note">
          <LockKeyhole size={13} />
          {temporary
            ? tr(
                '存储不可用，关闭或刷新前请导出数据',
                'Storage unavailable. Export before closing or refreshing',
              )
            : tr('数据保存在当前浏览器中', 'Data stays in this browser')}
        </p>
      </div>
      <footer className="landing-footer">
        <a
          href={repo + (lang === 'en' ? '/tree/main/docs/en' : '/tree/main/docs')}
          target="_blank"
          rel="noreferrer"
        >
          <BookOpen size={14} />
          {tr('使用手册', 'User guide')}
        </a>
        <a href={repo} title="GPL-3.0" target="_blank" rel="noreferrer">
          GitHub v{version}
          <ArrowUpRight size={13} />
        </a>
      </footer>
    </div>
  )
}
