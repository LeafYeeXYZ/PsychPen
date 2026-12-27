import { AgGridReact } from 'ag-grid-react'

import { useData } from '../../hooks/useData'
import { labelsFor } from '../../lib/study/fields'
import { displayValue } from '../../lib/utils'
import type { DataRow } from '../../types'
import { gridTheme } from './grid'

export function PreviewData() {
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
          仅本次会话有效，请及时导出
        </span>
      )}
      {legacySnapshot && (
        <span role="status" className="data-notice">
          已恢复旧版快照，请检查变量设置和筛选条件后再计算
        </span>
      )}

      <AgGridReact<DataRow>
        theme={gridTheme}
        rowData={dataRows}
        suppressFieldDotNotation
        defaultColDef={{ minWidth: 180, flex: 1, resizable: true }}
        columnDefs={dataCols.map((col) => ({
          field: col.name,
          headerName: col.name + ' [' + (col.type === '等距或等比数据' ? '数值' : '分类') + ']',
          valueFormatter: ({ value }) => {
            const label = value == null ? undefined : labels.get(col.name)?.get(String(value))
            return displayValue(value) + (label ? ' · ' + label : '')
          },
        }))}
      />
    </div>
  )
}
