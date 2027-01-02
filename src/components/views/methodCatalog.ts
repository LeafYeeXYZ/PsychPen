import {
  VARIABLE_SUB_PAGES_LABELS as variable,
  PLOTS_SUB_PAGES_LABELS as plots,
  STATISTICS_SUB_PAGES_LABELS as stats,
} from '../../hooks/useNav'
import { catalog } from '../../lib/catalog'
import { menuName } from '../../lib/menu'

export type CatalogMethod = plots | stats | variable

export const methodDetails: Record<
  CatalogMethod,
  { summary: string; enSummary: string; aliases: string; phrases?: string[] }
> = {
  [variable.VARIABLE_TABLE]: {
    summary: '查看类型、有效值数与分布',
    enSummary: 'Review types, valid counts and distributions',
    aliases: '描述 摘要 列 summary descriptive',
  },
  [variable.FIELDS]: {
    summary: '核对角色、标签、量程与逐列缺失规则',
    enSummary: 'Check roles, labels, bounds and missing codes by column',
    aliases: 'SAV SPSS 元数据 还原 恢复原表 restore metadata',
  },
  [variable.MISSING_VALUE]: {
    summary: '批量设置或清除缺失编码',
    enSummary: 'Set or clear missing codes across columns',
    aliases: '未作答 重编码 recode',
  },
  [variable.INTERPOLATE]: {
    summary: '用均值、中位数或参考变量填补缺失',
    enSummary: 'Fill gaps using a mean, median or reference column',
    aliases: '插补 最临近点 拉格朗日 imputation nearest Lagrange',
  },
  [variable.COMPUTE_VAR]: {
    summary: '用表达式计算新列',
    enSummary: 'Calculate a new column from an expression',
    aliases: '公式 反向 差值 计算变量 formula reverse difference',
  },
  [variable.SUB_VARIABLES]: {
    summary: '生成中心化得分、标准分或分组',
    enSummary: 'Center, standardize or bin numeric values',
    aliases: '子变量 z-score discretize 聚类 等频 等宽',
  },
  [variable.DUMMY]: {
    summary: '选定参照组，将类别转成指示变量',
    enSummary: 'Choose a reference category and create indicators',
    aliases: '哑变量 虚拟变量 dummy indicator',
  },
  [variable.SCALE]: {
    summary: '按题目求和或平均，处理反向题与缺失',
    enSummary: 'Reverse items and calculate scale totals or means',
    aliases: '问卷 总分 维度 questionnaire score',
  },
  [variable.DATA_FILTER]: {
    summary: '按条件保留分析所用的行',
    enSummary: 'Select rows for analysis using an expression',
    aliases: '排除 表达式 条件过滤 subset exclude',
  },
  [variable.RANDOM]: {
    summary: '抽取样本或随机分派被试',
    enSummary: 'Draw a sample or assign participants to groups',
    aliases: '分层 随机化 randomization random stratified',
  },
  [variable.EXPERIMENT]: {
    summary: '筛除试次，按被试与条件汇总反应时和正确率',
    enSummary: 'Screen trials and summarize reaction time and accuracy by condition',
    aliases:
      '区组 聚合 干扰 启动效应 错误率 遗漏率 重复测量 RT block aggregate interference priming',
  },
  [variable.WAVES]: {
    summary: '核查多次测量，转换宽表与长表',
    enSummary: 'Check repeated observations and switch between wide and long formats',
    aliases: '纵向 时点 宽转长 长转宽 长宽 重复测量 reshape pivot waves longitudinal',
  },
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
  const terms = query
    .trim()
    .replace(/^k\s+(?=均值|means\b)/i, 'k')
    .split(/\s+/)
    .map(normalize)
  const key = normalize(query)
  const ranked = Object.entries(groups).flatMap(([name, items]) =>
    items.flatMap((item) => {
      const { summary, enSummary, aliases, phrases } = methodDetails[item]
      const title = menuName(item, 'en')
      const names = [item, title].map(normalize)
      const words = title.split(/\s+/).map(normalize)
      const synonyms = aliases.split(/\s+/).map(normalize)
      // Match abbreviations as words before considering incidental substrings.
      const exact = names.includes(key)
        ? 3
        : words.includes(key)
          ? 2
          : synonyms.includes(key) || phrases?.some((phrase) => normalize(phrase) === key)
            ? 1
            : 0
      const text = [
        ...names.slice(0, 1),
        ...words,
        ...synonyms,
        normalize(name),
        normalize(summary),
        ...menuName(name, 'en').split(/\s+/).map(normalize),
        ...enSummary.split(/\s+/).map(normalize),
      ]
      if (!exact && !terms.every((term) => text.some((word) => word.includes(term)))) return []
      const hits = terms.filter((term) => names.some((label) => label.includes(term))).length
      const acronym = aliases
        .split(/\s+/)
        .some((alias) => /^[A-Z]{2,4}$/.test(alias) && normalize(alias) === key)
      return [{ item, exact, hits, acronym }]
    }),
  )
  const abbreviation = ranked.some((r) => r.acronym)
  return ranked
    .filter((r) => !abbreviation || r.exact)
    .toSorted((a, b) => b.exact - a.exact || b.hits - a.hits)
    .map((r) => r.item)
}
