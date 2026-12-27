import { ChartScatter, SlidersHorizontal, Calculator, TableProperties } from 'lucide-react'
import type { ReactNode } from 'react'

import { useData } from '../../hooks/useData'
import { useNav } from '../../hooks/useNav'

export function FormPanel({ children }: { children: ReactNode }) {
  const page = useNav((s) => s.activeMainPage)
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
          {variable ? '变量处理' : tools ? '规划参数' : page === '绘图' ? '绘图设置' : '分析设置'}
        </h1>
        {!tools && (
          <span>{variable ? '全部 ' + all : rows < all ? '筛选后 ' + rows : rows} 行</span>
        )}
      </div>
      {children}
    </section>
  )
}
