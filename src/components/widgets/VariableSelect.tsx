import { Select, type SelectProps } from 'antd'

import { useData } from '../../hooks/useData'
import type { Variable } from '../../types'

type Kind = 'numeric' | 'group' | 'binary' | 'repeat' | 'all'

function label({ name, unique, count }: Variable, kind: Kind) {
  if (kind === 'binary' || kind === 'group') return name + ' (水平数: ' + unique + ')'
  if (kind === 'repeat' && count && unique !== undefined)
    return name + ' (重复值占比: ' + (100 - (unique / count) * 100).toFixed(2) + '%)'
  return name
}

export function VariableSelect({
  kind,
  ...props
}: Omit<SelectProps<string | string[]>, 'showSearch' | 'options'> & { kind: Kind }) {
  const columns = useData((s) => s.dataCols)
  const filtered = columns.filter((col) =>
    kind === 'numeric' ? col.type === '等距或等比数据' : kind !== 'binary' || col.unique === 2,
  )
  return (
    <Select
      {...props}
      className="w-full"
      showSearch={{ optionFilterProp: 'value' }}
      options={filtered.map((col) => ({ value: col.name, label: label(col, kind) }))}
    />
  )
}
