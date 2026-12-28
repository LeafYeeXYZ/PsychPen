import { AgGridReact } from 'ag-grid-react'

import { useData } from '../../hooks/useData'
import { useText, useLanguage } from '../../hooks/useLanguage'
import { fieldText } from '../../lib/study/labels'
import type { Variable } from '../../types'
import { gridTheme } from '../data/grid'

function summary(col: Variable) {
  return {
    name: col.name,
    unique: col.unique,
    min: col.min?.toFixed(4),
    max: col.max?.toFixed(4),
    mean: col.mean?.toFixed(4),
    q1: col.q1?.toFixed(4),
    q2: col.q2?.toFixed(4),
    q3: col.q3?.toFixed(4),
    std: col.std?.toFixed(4),
    mode: col.mode?.toFixed(4),
  }
}

export function VariableTable() {
  const tr = useText()

  const language = useLanguage()
  const statisticColumns = [
    { headerName: tr('最小值', 'Minimum'), field: 'min', minWidth: 130, flex: 1 },
    { headerName: tr('最大值', 'Maximum'), field: 'max', minWidth: 130, flex: 1 },
    { headerName: tr('均值', 'Mean'), field: 'mean', minWidth: 130, flex: 1 },
    { headerName: tr('25%分位数', '25th percentile'), field: 'q1', minWidth: 130, flex: 1 },
    { headerName: tr('50%分位数', 'Median'), field: 'q2', minWidth: 130, flex: 1 },
    { headerName: tr('75%分位数', '75th percentile'), field: 'q3', minWidth: 130, flex: 1 },
    { headerName: tr('标准差', 'Standard deviation'), field: 'std', minWidth: 130, flex: 1 },
    { headerName: tr('众数', 'Mode'), field: 'mode', minWidth: 150, flex: 1 },
  ] as const

  const dataCols = useData((state) => state.dataCols)
  const derived = dataCols.filter((col) => col.derived)
  return (
    <div className="variable-tables">
      <AgGridReact
        theme={gridTheme}
        rowData={dataCols
          .filter((col) => !col.derived)
          .map((col) => ({
            ...summary(col),
            type: col.type ? fieldText(col.type, language) : undefined,
            count: col.count,
            valid: col.valid,
            missing: col.missing,
            missingValues: [
              col.missingValues?.join(', '),
              col.missingRange?.join(tr(' 至 ', ' to ')),
            ]
              .filter(Boolean)
              .join(tr('、', ', ')),
            missingMethod: col.missingMethod
              ? fieldText(col.missingMethod, language)
              : tr('删除法', 'Deletion'),
            missingRefer: col.missingRefer,
          }))}
        columnDefs={[
          { headerName: tr('变量名', 'Variable'), field: 'name', pinned: 'left', width: 185 },
          { headerName: tr('数据类型', 'Type'), field: 'type', width: 160 },
          { headerName: tr('样本量', 'Sample size'), field: 'count', width: 130 },
          { headerName: tr('有效值数(含插值)', 'Valid incl. imputed'), field: 'valid', width: 185 },
          {
            headerName: tr('缺失值数(未插值)', 'Missing before imputation'),
            field: 'missing',
            width: 185,
          },
          { headerName: tr('唯一值数', 'Distinct values'), field: 'unique', width: 130 },
          { headerName: tr('缺失值定义', 'Missing codes'), field: 'missingValues', width: 180 },
          { headerName: tr('缺失值插值方法', 'Imputation'), field: 'missingMethod', width: 180 },
          { headerName: tr('插值的参考变量', 'Reference'), field: 'missingRefer', width: 180 },
          ...statisticColumns,
        ]}
      />
      {derived.length > 0 && (
        <AgGridReact
          theme={gridTheme}
          rowData={derived.map(summary)}
          columnDefs={[
            {
              headerName: tr('子变量', 'Derived variable'),
              field: 'name',
              pinned: 'left',
              width: 200,
            },
            { headerName: tr('唯一值数', 'Distinct values'), field: 'unique', width: 130 },
            ...statisticColumns,
          ]}
        />
      )}
    </div>
  )
}
