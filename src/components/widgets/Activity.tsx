import { CircleAlert, CircleStop, FileChartColumn, ChartSpline } from 'lucide-react'
import { use, type ReactNode } from 'react'

import { useText } from '../../hooks/useLanguage'
import { TOOLS_VIEW_SUB_PAGES_LABELS as tools, WorkspaceNav } from '../../hooks/useNav'
import { menuName } from '../../lib/menu'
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
  const tr = useText()
  const {
    activeMainPage: page,
    activePlotsViewSubPage,
    activeToolsViewSubPage,
    activeStatisticsViewSubPage,
  } = use(WorkspaceNav)
  const method = plot ? activePlotsViewSubPage : activeStatisticsViewSubPage
  const tool = page === '工具'
  const hint =
    activeToolsViewSubPage === tools.SUMMARY
      ? tr(
          '用样本量、均值等汇总数据进行检验或估计区间',
          'Run tests or estimate intervals from summary statistics',
        )
      : activeToolsViewSubPage === tools.EFFECTS
        ? tr(
            '估计效应量及其置信区间，或换算效应量',
            'Estimate effect sizes and confidence intervals or convert between measures',
          )
        : tr(
            '估算所需样本量、检验力或最小可检出效应',
            'Estimate sample size, power or the minimum detectable effect',
          )
  const cancelled =
    notice === '已取消计算' ||
    notice === '已取消绘图' ||
    notice === 'Analysis cancelled' ||
    notice === 'Plot cancelled'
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
              ? tr('未能生成图表', 'Plot failed')
              : tr('未能完成计算', 'Analysis failed')
          : plot
            ? tr('图表预览', 'Plot preview')
            : tool
              ? tr('计算结果', 'Result')
              : menuName(method)}
      </h2>
      <p>
        {notice
          ? cancelled
            ? tr('参数已保留，可调整后重试', 'Adjust the settings and try again')
            : uiText(notice)
          : tool
            ? hint
            : tr(methodDetails[method].summary, methodDetails[method].enSummary)}
      </p>
    </div>
  )
}
