import {
  ArrowUpRight,
  BookOpen,
  FileSpreadsheet,
  FolderOpen,
  LockKeyhole,
  Upload,
} from 'lucide-react'
import { useRef, useState } from 'react'

import { version } from '../../../package.json'
import { useData } from '../../hooks/useData'
import { useStates } from '../../hooks/useStates'
import { ImportTypes } from '../../lib/sheet/formats'
import { loadRows } from '../../lib/sheet/load'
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
  async function load(file?: File) {
    if (useStates.getState().disabled) return
    setDisabled(true)
    setError('')
    setProgress(file ? '正在导入 ' + file.name : '正在加载示例数据…')
    try {
      const { rows, large } = await loadRows(file)
      await setData(rows, large)
    } catch (e) {
      setError(e instanceof Error ? e.message : '导入失败，请检查文件后重试')
    } finally {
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
            <button className="paper-button" disabled={disabled} onClick={() => void load()}>
              <FileSpreadsheet size={17} />
              打开示例数据
            </button>
          </div>
          <p className="import-status" role="status">
            {!progress && <Upload size={16} aria-hidden />}
            {progress || (over ? '松开以导入文件' : '也可以将文件拖到这里')}
          </p>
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
