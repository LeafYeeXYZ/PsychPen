import { AgGridReact } from 'ag-grid-react'

import { useData } from '../../hooks/useData'
import { useLanguage, useText } from '../../hooks/useLanguage'
import { labelsFor } from '../../lib/study/fields'
import { displayValue } from '../../lib/utils'
import type { DataRow } from '../../types'
import { gridTheme } from './grid'

export function PreviewData() {
  const tr = useText()
  const lang = useLanguage()
  const dataCols = useData((s) => s.dataCols)
  const dataRows = useData((s) => s.dataRows)
  const fields = useData((s) => s.study?.fields)
  const labels = new Map(fields?.map((field) => [field.name, labelsFor(field)]))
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

      <AgGridReact<DataRow>
        overlayNoRowsTemplate={tr('没有符合条件的记录', 'No matching rows')}
        theme={gridTheme}
        rowData={dataRows}
        suppressFieldDotNotation
        defaultColDef={{ minWidth: lang === 'en' ? 240 : 180, flex: 1, resizable: true }}
        columnDefs={dataCols.map((col) => ({
          field: col.name,
          headerName:
            col.name +
            ' [' +
            (col.type === '等距或等比数据' ? tr('数值', 'numeric') : tr('分类', 'categorical')) +
            ']',
          valueFormatter: ({ value }) => {
            const label = value == null ? undefined : labels.get(col.name)?.get(String(value))
            return displayValue(value) + (label ? ' · ' + label : '')
          },
        }))}
      />
    </div>
  )
}
