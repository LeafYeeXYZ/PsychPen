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
    enSummary: 'Compare trends across groups',
    summary: '比较各组在不同条件下的变化',
    aliases: '堆叠折线图 stacked line grouped',
  },
  [plots.PARALLEL_LINE_PLOT]: {
    enSummary: 'Compare multiple variables across parallel axes',
    summary: '在平行坐标轴上比较多列数值',
    aliases: 'parallel',
  },
  [plots.BASIC_BAR_PLOT]: {
    enSummary: 'Compare values across categories',
    summary: '比较各类别的数值',
    aliases: 'bar 条形图',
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
  [plots.HISTOGRAM]: {
    summary: '按组距查看频数、密度与核密度曲线',
    enSummary: 'Bin a continuous variable and optionally estimate its density',
    aliases: '分箱 histogram kde 频率',
  },
  [plots.CORRELATION_MAP]: {
    summary: '对照相关系数、有效人数和校正结果',
    enSummary: 'Compare correlations, sample sizes and adjusted significance',
    aliases: '相关矩阵 Pearson Spearman 相关热力图',
  },
  [plots.PAIRED]: {
    summary: '按被试连接不同时间点的观测值',
    enSummary: 'Connect repeated observations for each participant',
    aliases: '前后测 配对图 slope paired',
  },
  [plots.VIOLIN]: {
    summary: '对照密度、箱线与原始观测',
    enSummary: 'Compare densities, quartiles and observed values',
    aliases: '雨云图 raincloud violin',
  },
  [plots.FOREST]: {
    summary: '展示效应估计及其区间',
    enSummary: 'Compare effect estimates and intervals',
    aliases: '系数图 效应量 置信区间 forest interval',
  },
  [plots.LIKERT]: {
    summary: '按题目比较各等级的回答比例',
    enSummary: 'Compare ordered response proportions by item',
    aliases: '问卷 量表 分歧堆叠 Likert',
  },
  [plots.JOHNSON_NEYMAN]: {
    summary: '在调节变量的观测范围内查看条件效应',
    enSummary: 'Plot conditional effects and their confidence band',
    aliases: 'Johnson-Neyman JN 调节效应 简单斜率',
  },
  [plots.MATRIX_MAP]: {
    summary: '比较两个分类变量交叉后的统计量',
    enSummary: 'Compare statistics across two categorical axes',
    aliases: '交叉热图 矩阵热图 heatmap',
  },
  [plots.SCATTER_MATRIX]: {
    summary: '并排检查多列之间的两两关系',
    enSummary: 'Inspect pairs of variables on a common sample',
    aliases: '成对散点图 scatter matrix',
  },
  ...catalog,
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
      // Joining aliases such as "serial" and "parallel" would create a false match for "LPA".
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
  const priority = (item: T) => {
    const title = menuName(item, 'en')
    const words = title.split(/\s+/).map(normalize)
    // Prefer names like Phi over incidental substrings in “demographic”.
    return terms.reduce((score, term) => {
      if (words.includes(term) || normalize(item) === term) return score + 2
      return score + Number(normalize(item).includes(term) || normalize(title).includes(term))
    }, 0)
  }
  return results.toSorted((a, b) => priority(b) - priority(a))
}
