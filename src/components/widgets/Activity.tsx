import { CircleAlert, CircleStop, FileChartColumn, ChartSpline } from 'lucide-react'
import type { ReactNode } from 'react'

import { useNav } from '../../hooks/useNav'
import { uiText } from '../../lib/uiText'
import { methodDetails } from '../views/methodCatalog'

export function Activity({
  label,
  variant = 'panel',
  children,
}: {
  label: string
  variant?: 'panel' | 'inline' | 'overlay' | 'message'
  children?: ReactNode
}) {
  const title = uiText(label)
  return (
    <span className={'activity activity-' + variant}>
      <span className="activity-line">
        <progress aria-label={title} />
        <span aria-hidden="true">{title}</span>
      </span>
      {children}
    </span>
  )
}

export function ResultHint({ plot = false, notice }: { plot?: boolean; notice?: string }) {
  const page = useNav((s) => s.activeMainPage)
  const method = useNav((s) => (plot ? s.activePlotsViewSubPage : s.activeStatisticsViewSubPage))
  const power = page === '工具'
  const cancelled = notice === '已取消计算' || notice === '已取消绘图'
  const Icon = notice
    ? cancelled
      ? CircleStop
      : CircleAlert
    : plot
      ? ChartSpline
      : FileChartColumn
  return (
    <div
      className="result-hint"
      data-error={Boolean(notice && !cancelled)}
      role={notice && !cancelled ? 'alert' : 'status'}
    >
      <Icon size={32} strokeWidth={1.5} aria-hidden />
      <h2>
        {notice
          ? cancelled
            ? notice
            : plot
              ? '未能生成图表'
              : '未能完成计算'
          : plot
            ? '图表预览'
            : '统计报告'}
      </h2>
      <p>
        {notice
          ? cancelled
            ? '参数已保留，可调整后重试'
            : uiText(notice)
          : power
            ? '估算所需样本量、检验力或最小可检出效应'
            : methodDetails[method].summary}
      </p>
      {!notice && <p>设置参数后点击「{plot ? '生成' : '计算'}」</p>}
    </div>
  )
}
