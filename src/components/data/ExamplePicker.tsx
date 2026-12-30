import { ChevronRight, FileSpreadsheet, Search, X } from 'lucide-react'
import { useRef, useState } from 'react'

import { useText } from '../../hooks/useLanguage'
import { examples, publicExamples, simulatedExamples, type Example } from '../../lib/sheet/examples'

export function ExamplePicker({
  disabled,
  onSelect,
}: {
  disabled: boolean
  onSelect: (name: Example) => void
}) {
  const tr = useText()
  const dialog = useRef<HTMLDialogElement>(null)
  const [showPublic, setShowPublic] = useState(false)
  const [query, setQuery] = useState('')
  const group = showPublic ? publicExamples : simulatedExamples
  const term = query.trim().toLowerCase()
  const matches = group.filter((name) => {
    const { label, enLabel, hint, enHint } = examples[name]
    return [name, label, enLabel, hint, enHint].some((value) => value.toLowerCase().includes(term))
  })
  const search = tr('搜索名称或内容', 'Search datasets')
  return (
    <>
      <button
        type="button"
        className="paper-button"
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => dialog.current?.showModal()}
      >
        <FileSpreadsheet size={18} aria-hidden />
        {tr('示例数据', 'Example data')}
      </button>
      <dialog ref={dialog} aria-labelledby="example-title" className="example-dialog">
        <header>
          <h2 id="example-title">{tr('选择示例数据', 'Choose a dataset')}</h2>
          <button
            type="button"
            aria-label={tr('关闭', 'Close')}
            onClick={() => dialog.current?.close()}
          >
            <X size={20} aria-hidden />
          </button>
        </header>
        <div className="example-toolbar">
          <div role="group" aria-label={tr('数据类别', 'Dataset category')}>
            {[false, true].map((isPublic) => (
              <button
                key={String(isPublic)}
                type="button"
                aria-pressed={showPublic === isPublic}
                onClick={() => {
                  setShowPublic(isPublic)
                  setQuery('')
                }}
              >
                {isPublic ? tr('公开数据集', 'Public datasets') : tr('模拟数据', 'Simulated data')}
                <span>{isPublic ? publicExamples.length : simulatedExamples.length}</span>
              </button>
            ))}
          </div>
          <label>
            <Search size={16} aria-hidden />
            <input
              type="search"
              placeholder={search}
              aria-label={search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
        <div className="example-list" key={String(showPublic) + term}>
          <div className="example-row example-head" aria-hidden>
            <span>{tr('数据集', 'Dataset')}</span>
            <span>{tr('内容', 'Description')}</span>
            <span>{tr('行数', 'Rows')}</span>
            <span>{tr('列数', 'Columns')}</span>
          </div>
          {matches.map((name) => {
            const { label, enLabel, hint, enHint, rows, columns } = examples[name]
            return (
              <button
                type="button"
                key={name}
                className="example-row"
                disabled={disabled}
                onClick={() => {
                  dialog.current?.close()
                  onSelect(name)
                }}
              >
                <span className="example-name">
                  {tr(label, enLabel)}
                  <small>{name}</small>
                </span>
                <span className="example-description">{tr(hint, enHint)}</span>
                <span>
                  {rows.toLocaleString('en-US')}
                  <span className="example-unit">{tr(' 行', ' rows')}</span>
                </span>
                <span>
                  {columns}
                  <span className="example-unit">{tr(' 列', ' columns')}</span>
                </span>
                <ChevronRight size={16} aria-hidden />
              </button>
            )
          })}
          {!matches.length && (
            <p role="status">
              {tr('此类别中没有匹配的数据集', 'No matching datasets in this category')}
            </p>
          )}
        </div>
      </dialog>
    </>
  )
}
