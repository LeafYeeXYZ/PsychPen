import { ChartScatter, SlidersHorizontal, Calculator, TableProperties } from 'lucide-react'
import { use, type ReactNode } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { WorkspaceNav } from '../../hooks/useNav'

export function FormPanel({ children }: { children: ReactNode }) {
  const tr = useText()

  const page = use(WorkspaceNav).activeMainPage
  const rows = useData((s) => s.dataRows.length)
  const all = useData((s) => s.data?.length ?? 0)
  const variable = page === '变量'
  const tools = page === '工具'
  const Icon = variable
    ? TableProperties
    : tools
      ? Calculator
      : page === '绘图'
        ? ChartScatter
        : SlidersHorizontal
  return (
    <section className="component-form">
      <div className="panel-heading">
        <h1>
          <Icon size={17} aria-hidden />
          {variable
            ? tr('变量处理', 'Variable settings')
            : tools
              ? tr('计算参数', 'Calculation settings')
              : page === '绘图'
                ? tr('绘图设置', 'Plot settings')
                : tr('分析设置', 'Analysis settings')}
        </h1>
        {!tools && (
          <span>
            {variable
              ? tr('全部 {0}', 'All {0}', all)
              : rows < all
                ? tr('筛选后 {0}', 'Filtered: {0}', rows)
                : rows}{' '}
            {tr('行', 'rows')}
          </span>
        )}
      </div>
      {children}
    </section>
  )
}
