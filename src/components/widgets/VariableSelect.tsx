import { Select, type SelectProps } from 'antd'

import { useData } from '../../hooks/useData'
import { useLanguage } from '../../hooks/useLanguage'
import { filteredCounts } from '../../lib/calculates/describe'
import { translators, type Language } from '../../lib/locale'
import { fieldText, scaleText } from '../../lib/study/labels'
import type { DataRow, Variable } from '../../types'

type Kind = 'numeric' | 'group' | 'repeat' | 'all'

function label(col: Variable, kind: Kind, language: Language, rows?: DataRow[]) {
  const tx = translators[language]
  const { name } = col
  if (kind !== 'group' && kind !== 'repeat') return name
  const { unique, valid } = rows ? filteredCounts(rows, name) : col
  if (kind === 'group') return tx('{0} (水平数: {1})', '{0} (levels: {1})', name, unique)
  if (valid && unique !== undefined)
    return tx(
      '{0} (重复值占比: {1}%)',
      '{0} (repeated: {1}%)',
      name,
      (100 - (unique / valid) * 100).toFixed(2),
    )
  return name
}

const renderOption: NonNullable<SelectProps['optionRender']> = ({ data }) =>
  data.hint ? (
    <div className="variable-option">
      <span>{data.label}</span>
      <small>{data.hint}</small>
    </div>
  ) : (
    data.label
  )

export function VariableSelect({
  kind,
  ...props
}: Omit<SelectProps<string | string[]>, 'showSearch' | 'options'> & { kind: Kind }) {
  const language = useLanguage()
  const columns = useData((s) => s.dataCols)
  const rows = useData((s) => (s.dataRows.length === s.data?.length ? undefined : s.dataRows))
  const fields = useData((s) => s.study?.fields)
  const dictionary = new Map(fields?.map((field) => [field.name, field]))
  const filtered =
    kind === 'numeric' ? columns.filter((col) => col.type === '等距或等比数据') : columns
  const options = filtered.map((col) => {
    const f = dictionary.get(col.name)
    const hint = [
      f?.label === col.name ? undefined : f?.label,
      f?.role && f.role !== '未指定' ? fieldText(f.role, language) : undefined,
      f?.scale ? scaleText(f.scale, language) : undefined,
    ]
      .filter(Boolean)
      .join(' · ')
    const text = label(col, kind, language, rows)
    const title = hint ? col.name + ' · ' + hint : text
    return { value: col.name, label: text, hint, title }
  })
  return (
    <Select
      {...props}
      className="w-full"
      showSearch={{ optionFilterProp: 'title' }}
      options={options}
      optionRender={renderOption}
    />
  )
}
