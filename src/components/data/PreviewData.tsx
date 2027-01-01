import { useMemo } from 'react'

import { useData } from '../../hooks/useData'
import { useLanguage, useText } from '../../hooks/useLanguage'
import { labelsFor } from '../../lib/study/fields'
import { displayValue } from '../../lib/utils'
import type { DataRow } from '../../types'
import { Grid } from '../grid/Grid'

export function PreviewData() {
  const tr = useText()
  const lang = useLanguage()
  const dataCols = useData((s) => s.dataCols)
  const dataRows = useData((s) => s.dataRows)
  const fields = useData((s) => s.study?.fields)
  const dataset = useData((s) => s.dataset)
  const columns = useMemo(() => {
    const labels = new Map(
      fields?.filter((field) => field.showLabels).map((field) => [field.name, labelsFor(field)]),
    )
    return dataCols.map((col) => {
      const values = labels.get(col.name)
      const type = col.type === '等距或等比数据' ? tr('数值', 'numeric') : tr('分类', 'categorical')
      return {
        field: col.name,
        headerName: col.name + ' [' + type + ']',
        minWidth: lang === 'en' ? 240 : 180,
        value(row: DataRow) {
          const raw = row[col.name]
          const label = raw == null ? undefined : values?.get(String(raw))
          return displayValue(raw) + (label ? ' · ' + label : '')
        },
      }
    })
  }, [dataCols, fields, lang, tr])
  const temporary = useData((s) => s.temporary)
  const legacySnapshot = useData((s) => s.legacySnapshot)
  return (
    <div className="data-grid">
      {temporary && (
        <span role="status" className="data-notice">
          {tr('关闭或刷新前请导出数据', 'Export your data before closing or refreshing')}
        </span>
      )}
      {legacySnapshot && (
        <span role="status" className="data-notice">
          {tr(
            '已恢复旧版快照，请核对变量设置和筛选条件',
            'Restored an earlier workspace. Check variable settings and filters',
          )}
        </span>
      )}

      <Grid
        key={dataset}
        label={tr('数据预览', 'Data preview')}
        rows={dataRows}
        columns={columns}
        empty={tr('没有符合条件的记录', 'No matching rows')}
      />
    </div>
  )
}
