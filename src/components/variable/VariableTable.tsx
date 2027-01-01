import { useMemo } from 'react'

import { useData } from '../../hooks/useData'
import { useText, useLanguage } from '../../hooks/useLanguage'
import { fieldText } from '../../lib/study/labels'
import type { Variable } from '../../types'
import { Grid } from '../grid/Grid'
import type { Column } from '../grid/layout'

function metric(
  field: 'min' | 'max' | 'mean' | 'q1' | 'q2' | 'q3' | 'std' | 'mode',
  headerName: string,
): Column<Variable> {
  return {
    field,
    headerName,
    minWidth: field === 'mode' ? 150 : 130,
    value: (col) => col[field]?.toFixed(4),
  }
}

export function VariableTable() {
  const tr = useText()
  const language = useLanguage()
  const dataCols = useData((state) => state.dataCols)
  const { original, derived } = useMemo(
    () => ({
      original: dataCols.filter((col) => !col.derived),
      derived: dataCols.filter((col) => col.derived),
    }),
    [dataCols],
  )

  const stats: Column<Variable>[] = [
    metric('min', tr('最小值', 'Minimum')),
    metric('max', tr('最大值', 'Maximum')),
    metric('mean', tr('均值', 'Mean')),
    metric('q1', tr('25%分位数', 'Q1')),
    metric('q2', tr('50%分位数', 'Median')),
    metric('q3', tr('75%分位数', 'Q3')),
    metric('std', tr('标准差', 'SD')),
    metric('mode', tr('众数', 'Mode')),
  ]
  const distinct: Column<Variable> = {
    headerName: tr('唯一值数', 'Distinct'),
    field: 'unique',
    width: 130,
    value: (col) => col.unique,
  }
  return (
    <div className="variable-tables">
      <Grid
        label={tr('变量表格', 'Variables')}
        rows={original}
        columns={[
          {
            headerName: tr('变量名', 'Variable'),
            field: 'name',
            pinned: true,
            width: 185,
            value: (col) => col.name,
          },
          {
            headerName: tr('数据类型', 'Type'),
            field: 'type',
            width: 160,
            value: (col) => (col.type ? fieldText(col.type, language) : undefined),
          },
          {
            headerName: tr('样本量', 'Sample size'),
            field: 'count',
            width: 130,
            value: (col) => col.count,
          },
          {
            headerName: tr('有效值数(含插值)', 'Valid incl. imputed'),
            field: 'valid',
            width: 185,
            value: (col) => col.valid,
          },
          {
            headerName: tr('缺失值数(未插值)', 'Missing (original)'),
            field: 'missing',
            width: 185,
            value: (col) => col.missing,
          },
          distinct,
          {
            headerName: tr('缺失值定义', 'Missing codes'),
            field: 'missingValues',
            width: 180,
            value: (col) =>
              [col.missingValues?.join(', '), col.missingRange?.join(tr(' 至 ', ' to '))]
                .filter(Boolean)
                .join(tr('、', ', ')),
          },
          {
            headerName: tr('缺失值插值方法', 'Imputation'),
            field: 'missingMethod',
            width: 180,
            value: (col) =>
              col.missingMethod ? fieldText(col.missingMethod, language) : tr('删除法', 'Deletion'),
          },
          {
            headerName: tr('插值的参考变量', 'Reference'),
            field: 'missingRefer',
            width: 180,
            value: (col) => col.missingRefer,
          },
          ...stats,
        ]}
      />
      {derived.length > 0 && (
        <Grid
          label={tr('子变量', 'Derived variables')}
          rows={derived}
          columns={[
            {
              headerName: tr('子变量', 'Derived variable'),
              field: 'name',
              pinned: true,
              width: 200,
              value: (col) => col.name,
            },
            distinct,
            ...stats,
          ]}
        />
      )}
    </div>
  )
}
