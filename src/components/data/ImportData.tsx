import { ArrowUpRight, BookOpen, FolderOpen, LockKeyhole, Upload } from 'lucide-react'
import { importFormats } from 'psychpen/sheet'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'

import { version } from '../../../package.json'
import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { useNav, VARIABLE_SUB_PAGES_LABELS } from '../../hooks/useNav'
import { useStates } from '../../hooks/useStates'
import { datasets, type PublicDataset } from '../../lib/sheet/datasets'
import { loadRows } from '../../lib/sheet/load'
import { Activity } from '../widgets/Activity'
import { DatasetPicker } from './DatasetPicker'

const CombineData = lazy(() => import('./CombineData'))
const repo = 'https://github.com/LeafYeeXYZ/PsychPen'
export function ImportData() {
  const tr = useText()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [batches, setBatches] = useState<File[]>()
  const temporary = useData((s) => s.temporary)
  const setData = useData((s) => s.setData)
  const disabled = useStates((s) => s.disabled)
  const setDisabled = useStates((s) => s.setDisabled)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const [reading, setReading] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      active.current?.abort()
    },
    [],
  )
  function importFiles(files: FileList | null) {
    if (!files?.length || disabled || batches) return
    if (files.length === 1) void load(files[0])
    else {
      setError('')
      setBatches(Array.from(files))
    }
  }
  function datasetLabel(key: PublicDataset) {
    return tr(datasets[key].label, datasets[key].enLabel)
  }
  async function load(source: File | PublicDataset) {
    if (useStates.getState().disabled) return
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    window.addEventListener('pagehide', () => controller.abort(), { signal })
    setDisabled(true)
    setError('')
    setReading(true)
    setProgress(
      typeof source === 'string'
        ? tr('正在加载{0}', 'Loading {0}', datasetLabel(source))
        : tr('正在导入 {0}', 'Importing {0}', source.name),
    )
    try {
      // Defer workspace modules until import starts to keep the landing page lightweight.
      const [sheet] = await Promise.all([
        loadRows(source, signal),
        import('../../lib/calculates/pipeline'),
        import('../../lib/records/recipe'),
        import('../views/WorkspaceStyles'),
      ])
      signal.throwIfAborted()
      setReading(false)
      setProgress(tr('正在汇总变量', 'Summarizing variables'))
      if (!(await setData(sheet))) return
      if (sheet.fields?.length)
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
        e.dataTransfer.dropEffect = disabled || batches ? 'none' : 'copy'
        setOver(!disabled && !batches)
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)))
          setOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        if (disabled || !e.dataTransfer.types.includes('Files')) return
        importFiles(e.dataTransfer.files)
      }}
    >
      {batches && (
        <Suspense fallback={<Activity label={tr('正在读取文件', 'Reading files')} />}>
          <CombineData kind="append" initial={batches} close={() => setBatches(undefined)} />
        </Suspense>
      )}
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
              multiple
              ref={input}
              accept={importFormats.map((type) => '.' + type).join(',')}
              onChange={(e) => {
                importFiles(e.target.files)
                e.target.value = ''
              }}
            />
            <button
              className="paper-button primary"
              disabled={disabled || !!batches}
              onClick={() => input.current?.click()}
            >
              <FolderOpen size={18} />
              {tr('导入数据', 'Import data')}
            </button>
            <DatasetPicker disabled={disabled || !!batches} onSelect={(key) => void load(key)} />
            <a
              className="paper-button"
              href={tr('/docs/zh-CN/', '/docs/')}
              target="_blank"
              rel="noreferrer"
            >
              <BookOpen size={18} aria-hidden />
              {tr('使用手册', 'User guide')}
            </a>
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
                  : tr('或将一个或多个文件拖到这里', 'Or drag one or more files here')}
              </>
            )}
          </div>
          <p className="formats">{importFormats.map((type) => '.' + type).join('  ')}</p>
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
        <a href={repo} title="GPL-3.0" target="_blank" rel="noreferrer">
          GitHub
          <ArrowUpRight size={13} />
        </a>
        <a href="https://www.npmjs.com/package/psychpen" target="_blank" rel="noreferrer">
          npm v{version}
          <ArrowUpRight size={13} />
        </a>
      </footer>
    </div>
  )
}
