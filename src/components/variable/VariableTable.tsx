import { AgGridReact } from 'ag-grid-react'

import { useData } from '../../hooks/useData'
import type { Variable } from '../../types'
import { gridTheme } from '../data/grid'

const statisticColumns = [
  { headerName: '最小值', field: 'min', minWidth: 130, flex: 1 },
  { headerName: '最大值', field: 'max', minWidth: 130, flex: 1 },
  { headerName: '均值', field: 'mean', minWidth: 130, flex: 1 },
  { headerName: '25%分位数', field: 'q1', minWidth: 130, flex: 1 },
  { headerName: '50%分位数', field: 'q2', minWidth: 130, flex: 1 },
  { headerName: '75%分位数', field: 'q3', minWidth: 130, flex: 1 },
  { headerName: '标准差', field: 'std', minWidth: 130, flex: 1 },
  { headerName: '众数', field: 'mode', minWidth: 150, flex: 1 },
] as const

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
            type: col.type,
            count: col.count,
            valid: col.valid,
            missing: col.missing,
            missingValues: [col.missingValues?.join(', '), col.missingRange?.join(' 至 ')]
              .filter(Boolean)
              .join('、'),
            missingMethod: col.missingMethod ?? '删除法',
            missingRefer: col.missingRefer,
          }))}
        columnDefs={[
          { headerName: '变量名', field: 'name', pinned: 'left', width: 150 },
          { headerName: '数据类型', field: 'type', width: 160 },
          { headerName: '样本量', field: 'count', width: 100 },
          { headerName: '有效值数(含插值)', field: 'valid', width: 150 },
          { headerName: '缺失值数(未插值)', field: 'missing', width: 150 },
          { headerName: '唯一值数', field: 'unique', width: 100 },
          { headerName: '缺失值定义', field: 'missingValues', width: 130 },
          { headerName: '缺失值插值方法', field: 'missingMethod', width: 130 },
          { headerName: '插值的参考变量', field: 'missingRefer', width: 130 },
          ...statisticColumns,
        ]}
      />
      {derived.length > 0 && (
        <AgGridReact
          theme={gridTheme}
          rowData={derived.map(summary)}
          columnDefs={[
            { headerName: '子变量', field: 'name', pinned: 'left', width: 200 },
            { headerName: '唯一值数', field: 'unique', width: 100 },
            ...statisticColumns,
          ]}
        />
      )}
    </div>
  )
}
