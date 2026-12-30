import { ChevronRight, FileSpreadsheet, X } from 'lucide-react'
import { useRef } from 'react'

import { useText } from '../../hooks/useLanguage'
import { datasets, datasetNames, type PublicDataset } from '../../lib/sheet/datasets'

export function DatasetPicker({
  disabled,
  onSelect,
}: {
  disabled: boolean
  onSelect: (name: PublicDataset) => void
}) {
  const tr = useText()
  const dialog = useRef<HTMLDialogElement>(null)
  const title = tr('公开数据集', 'Public datasets')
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
        {title}
      </button>
      <dialog ref={dialog} aria-labelledby="dataset-title" className="dataset-dialog">
        <header>
          <h2 id="dataset-title">{title}</h2>
          <button
            type="button"
            aria-label={tr('关闭', 'Close')}
            onClick={() => dialog.current?.close()}
          >
            <X size={20} aria-hidden />
          </button>
        </header>
        <div className="dataset-list">
          <div className="dataset-row dataset-head" aria-hidden>
            <span>{tr('数据集', 'Dataset')}</span>
            <span>{tr('内容', 'Description')}</span>
            <span>{tr('行数', 'Rows')}</span>
            <span>{tr('列数', 'Columns')}</span>
          </div>
          {datasetNames.map((name) => {
            const { label, enLabel, hint, enHint, rows, columns } = datasets[name]
            return (
              <button
                type="button"
                key={name}
                className="dataset-row"
                disabled={disabled}
                onClick={() => {
                  dialog.current?.close()
                  onSelect(name)
                }}
              >
                <span className="dataset-name">
                  {tr(label, enLabel)}
                  <small>{name}</small>
                </span>
                <span className="dataset-description">{tr(hint, enHint)}</span>
                <span>
                  {rows.toLocaleString('en-US')}
                  <span className="dataset-unit">{tr(' 行', ' rows')}</span>
                </span>
                <span>
                  {columns}
                  <span className="dataset-unit">{tr(' 列', ' columns')}</span>
                </span>
                <ChevronRight size={16} aria-hidden />
              </button>
            )
          })}
        </div>
      </dialog>
    </>
  )
}
