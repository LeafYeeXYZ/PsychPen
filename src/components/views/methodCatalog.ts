import {
  PLOTS_SUB_PAGES_LABELS as plots,
  STATISTICS_SUB_PAGES_LABELS as stats,
} from '../../hooks/useNav'
import { catalog } from '../../lib/catalog'
import { menuName } from '../../lib/menu'

export type CatalogMethod = plots | stats

export const methodDetails: Record<
  CatalogMethod,
  { summary: string; enSummary: string; aliases: string }
> = {
  [plots.BASIC_LINE_PLOT]: {
    enSummary: 'Track a series over ordered values',
    summary: '观察随顺序变化的趋势',
    aliases: 'line 趋势',
  },
  [plots.STACK_LINE_PLOT]: {
    enSummary: 'Compare cumulative changes across series',
    summary: '比较多条序列的累计变化',
    aliases: 'stacked line',
  },
  [plots.PARALLEL_LINE_PLOT]: {
    enSummary: 'Compare multiple variables across parallel axes',
    summary: '在平行坐标轴上比较多列数值',
    aliases: 'parallel',
  },
  [plots.BASIC_BAR_PLOT]: {
    enSummary: 'Compare values across categories',
    summary: '比较各类别的数值',
    aliases: 'bar 直方图',
  },
  [plots.THREE_D_BAR_PLOT]: {
    enSummary: 'Compare values across two categorical axes',
    summary: '用柱高显示两个维度上的数值',
    aliases: '3d bar',
  },
  [plots.GROUPED_BAR_PLOT]: {
    enSummary: 'Compare series side by side',
    summary: '按组并排比较多个系列',
    aliases: 'grouped bar',
  },
  [plots.BASIC_SCATTER_PLOT]: {
    enSummary: 'Explore the relationship between two variables',
    summary: '查看两列数值的关系',
    aliases: 'scatter 回归',
  },
  [plots.THREE_D_SCATTER_PLOT]: {
    enSummary: 'Explore the relationship between three variables',
    summary: '查看三列数值的空间关系',
    aliases: '3d scatter',
  },
  [plots.BASIC_BOX_PLOT]: {
    enSummary: 'Compare medians, spread and outliers',
    summary: '查看分布、中位数与离群值',
    aliases: 'boxplot 箱形图',
  },
  [plots.QQ_PLOT]: {
    enSummary: 'Compare sample and theoretical quantiles',
    summary: '将样本分位数与理论分位数比较',
    aliases: 'qq 正态性',
  },
  [plots.BASIC_PIE_PLOT]: {
    enSummary: 'Compare category proportions',
    summary: '展示各类别占比',
    aliases: 'pie',
  },
  ...catalog,
}
export function recentMethods(records: readonly { method: keyof typeof stats }[]) {
  const names = new Set<stats>()
  for (const entry of records) {
    names.add(stats[entry.method])
    if (names.size === 5) break
  }
  return [...names]
}
function normalize(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s'’–\-()]/g, '')
}

export function groupFor<T extends string>(groups: Record<string, T[]>, item: T) {
  return Object.keys(groups).find((key) => groups[key].includes(item)) ?? ''
}

export function searchMethods<T extends CatalogMethod>(groups: Record<string, T[]>, query: string) {
  const terms = query.trim().split(/\s+/).map(normalize)
  const results = Object.entries(groups).flatMap(([name, items]) =>
    items.filter((item) => {
      // 保留不同别名的边界，避免 serial parallel 连写后误命中 LPA。
      const { summary, enSummary, aliases } = methodDetails[item]
      const text = [
        item,
        ...menuName(item, 'en').split(/\s+/),
        name,
        ...menuName(name, 'en').split(/\s+/),
        summary,
        ...enSummary.split(/\s+/),
        ...aliases.split(/\s+/),
      ].map(normalize)
      return terms.every((term) => text.some((word) => word.includes(term)))
    }),
  )
  const priority = (item: T) =>
    terms.filter(
      (term) => normalize(item).includes(term) || normalize(menuName(item, 'en')).includes(term),
    ).length
  return results.toSorted((a, b) => priority(b) - priority(a))
}
