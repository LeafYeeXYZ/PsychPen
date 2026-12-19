import { Select, type SelectProps } from 'antd'

import { useData } from '../../hooks/useData'
import { filteredCounts } from '../../lib/calculates/describe'
import type { DataRow, Variable } from '../../types'

type Kind = 'numeric' | 'group' | 'repeat' | 'all'

function label(col: Variable, kind: Kind, rows?: DataRow[]) {
  const { name } = col
  if (kind !== 'group' && kind !== 'repeat') return name
  const { unique, valid } = rows ? filteredCounts(rows, name) : col
  if (kind === 'group') return name + ' (水平数: ' + unique + ')'
  if (valid && unique !== undefined)
    return name + ' (重复值占比: ' + (100 - (unique / valid) * 100).toFixed(2) + '%)'
  return name
}

export function VariableSelect({
  kind,
  ...props
}: Omit<SelectProps<string | string[]>, 'showSearch' | 'options'> & { kind: Kind }) {
  const columns = useData((s) => s.dataCols)
  const rows = useData((s) => (s.dataRows.length === s.data?.length ? undefined : s.dataRows))
  const filtered =
    kind === 'numeric' ? columns.filter((col) => col.type === '等距或等比数据') : columns
  return (
    <Select
      {...props}
      className="w-full"
      showSearch={{ optionFilterProp: 'value' }}
      options={filtered.map((col) => ({ value: col.name, label: label(col, kind, rows) }))}
    />
  )
}
