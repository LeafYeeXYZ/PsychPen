import type {
  MAIN_PAGES_LABELS,
  PLOTS_SUB_PAGES_LABELS,
  TOOLS_VIEW_SUB_PAGES_LABELS,
  VARIABLE_SUB_PAGES_LABELS,
} from '../hooks/useNav'
import { catalog } from './catalog.ts'
import { getLanguage } from './locale.ts'

// Assistant tools depend on stable menu values. Localize only the display names.
type Page =
  | MAIN_PAGES_LABELS
  | PLOTS_SUB_PAGES_LABELS
  | TOOLS_VIEW_SUB_PAGES_LABELS
  | VARIABLE_SUB_PAGES_LABELS
const pages = {
  数据: 'Data',
  变量: 'Variables',
  绘图: 'Plots',
  统计: 'Statistics',
  工具: 'Tools',
  变量与缺失: 'Fields & missing data',
  计算与编码: 'Scoring & coding',
  筛选与抽样: 'Filter & sample',
  实验与追踪: 'Experiments & follow-up',
  实验数据处理: 'Experiment data',
  变量表格: 'Variables',
  变量核对: 'Review fields',
  量表计分: 'Scale scoring',
  追踪与宽长转换: 'Reshape longitudinal data',
  定义缺失值: 'Define missing values',
  缺失值插值: 'Impute missing values',
  '中心化/标准化/离散化': 'Transform variables',
  虚拟编码: 'Dummy coding',
  数据筛选: 'Filter rows',
  随机抽样与分组: 'Sampling & assignment',
  生成新变量: 'Compute a variable',
  汇总数据分析: 'Summary data analysis',
  效应量计算器: 'Effect size calculator',
  检验力与样本量: 'Power and sample size',
  正态分布动态演示: 'Normal distribution',
  T分布动态演示: 't distribution',
  统计量与P值相互转换: 'Distributions and p-values',
  中心极限定理: 'Central limit theorem',
  置信区间覆盖率: 'Confidence interval coverage',
  假设检验与检验力: 'Hypothesis testing and power',
  描述与相关: 'Descriptives & correlations',
  '差异与 t 检验': 'Group comparisons & t-tests',
  方差分析: 'ANOVA',
  回归分析: 'Regression',
  中介与调节: 'Mediation & moderation',
  信度与一致性: 'Reliability & agreement',
  因素与潜变量: 'Factors & latent models',
  筛查与前提检验: 'Screening & assumptions',
  多层与追踪: 'Multilevel & longitudinal',
  多元统计: 'Multivariate analysis',
  非参数检验: 'Nonparametric tests',
  频数与列联表: 'Frequencies & crosstabs',
  '信号检测与 ROC': 'Signal detection & ROC',
  'Z 与方差检验': 'Z and variance tests',
  折线图: 'Lines',
  散点图: 'Scatter',
  柱状图: 'Bars',
  分布图: 'Distribution',
  构成图: 'Composition',
  最近使用: 'Recent',
  基础折线图: 'Line chart',
  分组折线图: 'Grouped line chart',
  热图: 'Heatmaps',
  效应图: 'Effects',
  直方图: 'Histogram',
  相关热图: 'Correlation heatmap',
  配对连线图: 'Paired plot',
  小提琴图: 'Violin plot',
  森林图: 'Forest plot',
  李克特分布图: 'Likert chart',
  调节效应区间图: 'Johnson-Neyman plot',
  分组热图: 'Grouped heatmap',
  散点图矩阵: 'Scatterplot matrix',
  平行折线图: 'Parallel coordinates',
  基础柱状图: 'Bar chart',
  分组柱状图: 'Grouped bar chart',
  基础散点图: 'Scatter plot',
  基础箱线图: 'Box plot',
  'Q-Q图': 'Q–Q plot',
  基础饼图: 'Pie chart',
} satisfies Record<Page, string> & Record<string, string>
const names = new Map(Object.entries(pages))
for (const [key, item] of Object.entries(catalog)) names.set(key, item.title)

export function menuName(label: string, language = getLanguage()) {
  if (language === 'en') return names.get(label) ?? label
  if (label === '统计量与P值相互转换') return '概率分布与 p 值换算'
  if (label === 'T分布动态演示') return 't 分布动态演示'
  return label
}
