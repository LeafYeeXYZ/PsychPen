import { Download, FileSpreadsheet } from 'lucide-react'
import { useState, useRef, useEffect } from 'react'

import { useData } from '../../hooks/useData'
import { downloadFile } from '../../lib/download'
import { downloadSheet } from '../../lib/sheet/load'
import { alignPosterior } from '../../lib/study/posterior'
import { Activity } from '../widgets/Activity'
import { SheetDialog } from '../widgets/SheetDialog'
import { Choose, errorMessage, ResultGrid } from './shared'

export function Posterior({ file, close }: { file: Blob; close: () => void }) {
  const cols = useData((s) => s.dataCols)
  const data = useData((s) => s.data)
  const rows = useData((s) => s.dataRows)
  const [key, choose] = useState('')
  const [joined, show] = useState<ReturnType<typeof alignPosterior>>()
  const [message, tell] = useState('')
  const [progress, stage] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  async function prepare(exporting: boolean) {
    const col = cols.find((c) => c.name === key)
    if (!data || !col || active.current) return
    const task = new AbortController()
    active.current = task
    stage(exporting ? '正在导出' : '正在核对标识')
    tell('')
    try {
      if (exporting && joined) {
        if (task.signal.aborted || useData.getState().dataRows !== rows) return
        await downloadSheet(
          data.map((_, i) => joined.rowAt(i)),
          'xlsx',
          'PsychPen-按标识对齐的剖面概率',
          task.signal,
        )
        close()
      } else {
        const text = await file.text()
        if (!task.signal.aborted && useData.getState().dataRows === rows)
          show(alignPosterior(text, data, rows, col))
      }
    } catch (e) {
      if (!task.signal.aborted) tell(errorMessage(e))
    } finally {
      active.current = null
      task.abort()
      stage('')
    }
  }
  return (
    <SheetDialog
      compact
      title={
        <>
          <FileSpreadsheet size={18} />
          后验概率
        </>
      }
      close={close}
    >
      <div className="sheet-body">
        <p>
          默认 CSV
          仅含筛选后的行号、类别和概率。需要与原表匹配时，请选择在当前整张表中唯一且非空的记录标识
        </p>
        <button
          type="button"
          className="action-button"
          onClick={() => downloadFile(file, 'PsychPen - 剖面归属概率.csv')}
        >
          <Download size={15} />
          下载不含标识的 CSV
        </button>
        <fieldset disabled={!!progress}>
          <Choose
            title="唯一标识"
            value={key}
            set={(v) => {
              choose(v)
              show(undefined)
              tell('')
            }}
            cols={cols.filter((c) => !c.derived && !c.scored && !c.missingMethod)}
          />
        </fieldset>
        <p>
          只在本机核对。按 ID
          下载的表格含所选标识，按筛选前的数据顺序排列，筛掉或未参与估计的行留空。请妥善保管
        </p>
        {message && (
          <p className="sheet-warning" role="alert">
            {message}
          </p>
        )}
        {joined && (
          <>
            <p>
              已匹配 {joined.count} / {data?.length} 行 · 前 5 行预览
            </p>
            <ResultGrid
              head={joined.header}
              total={Math.min(data?.length ?? 0, 5)}
              row={(i) => {
                const row = joined.rowAt(i)
                return joined.header.map((n, j) => {
                  const value = row[n]
                  return j >= 3 && typeof value === 'number' ? value.toFixed(4) : (value ?? '—')
                })
              }}
            />
          </>
        )}
      </div>
      <div className="sheet-foot sheet-actions justify-end">
        <button
          type="button"
          className="action-button primary"
          disabled={!key || !!progress}
          onClick={() => void prepare(!!joined)}
        >
          {progress ? (
            <Activity variant="inline" label={progress} />
          ) : joined ? (
            '确认下载含标识的 Excel'
          ) : (
            '按 ID 对齐并预览'
          )}
        </button>
      </div>
    </SheetDialog>
  )
}
