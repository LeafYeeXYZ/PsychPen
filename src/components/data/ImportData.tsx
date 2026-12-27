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
import { useNav, VARIABLE_SUB_PAGES_LABELS } from '../../hooks/useNav'
import { useStates } from '../../hooks/useStates'
import { ImportTypes } from '../../lib/sheet/formats'
import { examples, exampleNames, type Example, loadRows } from '../../lib/sheet/load'
import { Activity } from '../widgets/Activity'
import { GraphPaper } from './GraphPaper'

const supported = Object.values(ImportTypes)
const repo = 'https://github.com/LeafYeeXYZ/PsychPen'
export function ImportData() {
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
  async function load(file?: File, example: Example = 'demo') {
    if (useStates.getState().disabled) return
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    window.addEventListener('pagehide', () => controller.abort(), { signal })
    setDisabled(true)
    setError('')
    setReading(true)
    setProgress(file ? '正在导入 ' + file.name : '正在加载' + examples[example].label)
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
      setProgress('正在汇总变量')
      await setData(rows, large, fields)
      if (fields?.length)
        useNav.setState({
          activeMainPage: '变量',
          activeVariableViewSubPage: VARIABLE_SUB_PAGES_LABELS.FIELDS,
        })
    } catch (e) {
      if (!signal.aborted) setError(e instanceof Error ? e.message : '导入失败，请检查文件后重试')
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
        else setError('每次请选择一个文件')
      }}
    >
      <div className="landing-body">
        <GraphPaper />
        <h1>PsychPen</h1>
        <p className="tagline">在线统计分析与数据可视化</p>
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
              导入数据
            </button>
            <div className="example-choice">
              <button
                type="button"
                className="paper-button"
                disabled={disabled}
                onClick={() => void load()}
              >
                <FileSpreadsheet size={17} aria-hidden />
                打开示例数据
              </button>
              <button
                type="button"
                className="paper-button"
                disabled={disabled}
                title="选择示例数据"
                aria-label="选择示例数据"
                aria-haspopup="dialog"
                onClick={() => picker.current?.showModal()}
              >
                <ChevronDown size={17} aria-hidden />
              </button>
            </div>
            <dialog ref={picker} aria-labelledby="example-title" className="example-dialog">
              <header>
                <h2 id="example-title">选择示例数据</h2>
                <button type="button" aria-label="关闭" onClick={() => picker.current?.close()}>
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
                    {examples[key].label}
                    <small>{examples[key].hint}</small>
                  </span>
                </button>
              ))}
            </dialog>
          </div>
          <div className="import-status">
            {progress ? (
              <>
                <Activity variant="inline" label={progress} />
                {reading && (
                  <button
                    type="button"
                    className="action-button shrink-0"
                    onClick={() => active.current?.abort()}
                  >
                    取消导入
                  </button>
                )}
              </>
            ) : (
              <>
                <Upload size={16} aria-hidden />
                {over ? '松开以导入文件' : '也可以将文件拖到这里'}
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
          {temporary ? '存储不可用，关闭或刷新前请导出数据' : '数据保存在当前浏览器中'}
        </p>
      </div>
      <footer className="landing-footer">
        <a href={repo + '/tree/main/docs'} target="_blank" rel="noreferrer">
          <BookOpen size={14} />
          使用手册
        </a>
        <a href="https://leaf.place/Posts/FaceIdentify" target="_blank" rel="noreferrer">
          示例来源
          <ArrowUpRight size={13} />
        </a>
        <a href={repo} title="GPL-3.0" target="_blank" rel="noreferrer">
          GitHub v{version}
          <ArrowUpRight size={13} />
        </a>
      </footer>
    </div>
  )
}
