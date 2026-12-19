import { create } from 'zustand'

export const MAIN_PAGES_LABELS = {
  DATA: '数据',
  VARIABLE: '变量',
  PLOTS: '绘图',
  STATISTICS: '统计',
  TOOLS: '工具',
} as const
export type MAIN_PAGES_LABELS = (typeof MAIN_PAGES_LABELS)[keyof typeof MAIN_PAGES_LABELS]

export const VARIABLE_SUB_PAGES_LABELS = {
  VARIABLE_TABLE: '变量表格',
  MISSING_VALUE: '定义缺失值',
  INTERPOLATE: '缺失值插值',
  SUB_VARIABLES: '中心化/标准化/离散化',
  DATA_FILTER: '数据筛选',
  COMPUTE_VAR: '生成新变量',
} as const
export type VARIABLE_SUB_PAGES_LABELS =
  (typeof VARIABLE_SUB_PAGES_LABELS)[keyof typeof VARIABLE_SUB_PAGES_LABELS]

export const PLOTS_SUB_PAGES_LABELS = {
  BASIC_SCATTER_PLOT: '基础散点图',
  THREE_D_SCATTER_PLOT: '三维散点图',
  BASIC_LINE_PLOT: '基础折线图',
  WORD_CLOUD_PLOT: '词云图',
  THREE_D_BAR_PLOT: '三维柱状图',
  PARALLEL_LINE_PLOT: '平行折线图',
  STACK_LINE_PLOT: '堆叠折线图',
  BASIC_PIE_PLOT: '基础饼图',
  BASIC_BOX_PLOT: '基础箱线图',
  BASIC_BAR_PLOT: '基础柱状图',
  GROUPED_BAR_PLOT: '分组柱状图',
  QQ_PLOT: 'Q-Q图',
} as const
export type PLOTS_SUB_PAGES_LABELS =
  (typeof PLOTS_SUB_PAGES_LABELS)[keyof typeof PLOTS_SUB_PAGES_LABELS]

export const PLOTS_SUB_PAGES_MAP: Record<string, PLOTS_SUB_PAGES_LABELS[]> = {
  折线图: [
    PLOTS_SUB_PAGES_LABELS.BASIC_LINE_PLOT,
    PLOTS_SUB_PAGES_LABELS.STACK_LINE_PLOT,
    PLOTS_SUB_PAGES_LABELS.PARALLEL_LINE_PLOT,
  ],
  散点图: [PLOTS_SUB_PAGES_LABELS.BASIC_SCATTER_PLOT, PLOTS_SUB_PAGES_LABELS.THREE_D_SCATTER_PLOT],
  柱状图: [
    PLOTS_SUB_PAGES_LABELS.BASIC_BAR_PLOT,
    PLOTS_SUB_PAGES_LABELS.THREE_D_BAR_PLOT,
    PLOTS_SUB_PAGES_LABELS.GROUPED_BAR_PLOT,
  ],
  箱线图: [PLOTS_SUB_PAGES_LABELS.BASIC_BOX_PLOT],
  饼图: [PLOTS_SUB_PAGES_LABELS.BASIC_PIE_PLOT],
  其他: [PLOTS_SUB_PAGES_LABELS.WORD_CLOUD_PLOT, PLOTS_SUB_PAGES_LABELS.QQ_PLOT],
}

export const STATISTICS_SUB_PAGES_LABELS = {
  DESCRIPTION: '描述统计',
  ONE_SAMPLE_T_TEST: '单样本T检验',
  TWO_SAMPLE_T_TEST: '独立样本T检验',
  PEER_SAMPLE_T_TEST: '配对样本T检验',
  WELCH_T_TEST: "不等方差T检验 (Welch's T Test)",
  ONE_WAY_ANOVA: '单因素方差分析',
  PEER_ANOVA: '重复测量方差分析',
  KOLMOGOROV_SMIRNOV_TEST: '单样本 KS 检验 (正态分布检验)',
  KURTOSIS_SKEWNESS: '峰度和偏度检验 (正态分布检验)',
  LEVENE_TEST: 'Levene 检验 (方差齐性检验)',
  PEARSON_CORRELATION_TEST: 'Pearson 相关检验',
  ONE_LINEAR_REGRESSION: '一元线性回归',
  MULTI_LINEAR_REGRESSION: '多元线性回归',
  CORR_RELIABILITY: '重测或复本信度',
  HALF_RELIABILITY: '分半信度',
  HOMO_RELIABILITY: '同质性信度',
  SIMPLE_MEDIATOR_TEST: '简单中介效应检验',
} as const
export type STATISTICS_SUB_PAGES_LABELS =
  (typeof STATISTICS_SUB_PAGES_LABELS)[keyof typeof STATISTICS_SUB_PAGES_LABELS]

export const STATISTICS_SUB_PAGES_MAP: Record<string, STATISTICS_SUB_PAGES_LABELS[]> = {
  描述统计: [STATISTICS_SUB_PAGES_LABELS.DESCRIPTION],
  T检验: [
    STATISTICS_SUB_PAGES_LABELS.ONE_SAMPLE_T_TEST,
    STATISTICS_SUB_PAGES_LABELS.TWO_SAMPLE_T_TEST,
    STATISTICS_SUB_PAGES_LABELS.PEER_SAMPLE_T_TEST,
    STATISTICS_SUB_PAGES_LABELS.WELCH_T_TEST,
  ],
  方差分析: [STATISTICS_SUB_PAGES_LABELS.ONE_WAY_ANOVA, STATISTICS_SUB_PAGES_LABELS.PEER_ANOVA],
  非参数检验: [
    STATISTICS_SUB_PAGES_LABELS.KOLMOGOROV_SMIRNOV_TEST,
    STATISTICS_SUB_PAGES_LABELS.KURTOSIS_SKEWNESS,
    STATISTICS_SUB_PAGES_LABELS.LEVENE_TEST,
  ],
  相关和回归: [
    STATISTICS_SUB_PAGES_LABELS.PEARSON_CORRELATION_TEST,
    STATISTICS_SUB_PAGES_LABELS.ONE_LINEAR_REGRESSION,
    STATISTICS_SUB_PAGES_LABELS.MULTI_LINEAR_REGRESSION,
  ],
  信度分析: [
    STATISTICS_SUB_PAGES_LABELS.CORR_RELIABILITY,
    STATISTICS_SUB_PAGES_LABELS.HALF_RELIABILITY,
    STATISTICS_SUB_PAGES_LABELS.HOMO_RELIABILITY,
  ],
  中介效应分析: [STATISTICS_SUB_PAGES_LABELS.SIMPLE_MEDIATOR_TEST],
}

export const TOOLS_VIEW_SUB_PAGES_LABELS = {
  NORMAL_DISTRIBUTION: '正态分布动态演示',
  T_DISTRIBUTION: 'T分布动态演示',
  STATISTIC_TO_PVALUE: '统计量与P值相互转换',
} as const
export type TOOLS_VIEW_SUB_PAGES_LABELS =
  (typeof TOOLS_VIEW_SUB_PAGES_LABELS)[keyof typeof TOOLS_VIEW_SUB_PAGES_LABELS]

type NavState = {
  currentPageInfo: () => string

  activeMainPage: MAIN_PAGES_LABELS
  setMainPage: (page: MAIN_PAGES_LABELS) => void

  activeVariableViewSubPage: VARIABLE_SUB_PAGES_LABELS
  setVariableViewSubPage: (page: VARIABLE_SUB_PAGES_LABELS) => void

  activePlotsViewSubPage: PLOTS_SUB_PAGES_LABELS
  setPlotsViewSubPage: (page: PLOTS_SUB_PAGES_LABELS) => void

  activeStatisticsViewSubPage: STATISTICS_SUB_PAGES_LABELS
  setStatisticsViewSubPage: (page: STATISTICS_SUB_PAGES_LABELS) => void

  activeToolsViewSubPage: TOOLS_VIEW_SUB_PAGES_LABELS
  setToolsViewSubPage: (page: TOOLS_VIEW_SUB_PAGES_LABELS) => void
}

const DEFAULT_VARIABLE_SUB_PAGE = VARIABLE_SUB_PAGES_LABELS.VARIABLE_TABLE
const DEFAULT_PLOTS_SUB_PAGE = PLOTS_SUB_PAGES_LABELS.BASIC_BAR_PLOT
const DEFAULT_STATISTICS_SUB_PAGE = STATISTICS_SUB_PAGES_LABELS.ONE_SAMPLE_T_TEST
const DEFAULT_TOOLS_SUB_PAGE = TOOLS_VIEW_SUB_PAGES_LABELS.STATISTIC_TO_PVALUE

export const useNav = create<NavState>()((setState, getState) => ({
  currentPageInfo: () => {
    const state = getState()
    switch (state.activeMainPage) {
      case MAIN_PAGES_LABELS.DATA:
        return '数据视图'
      case MAIN_PAGES_LABELS.VARIABLE:
        return `变量视图的"${state.activeVariableViewSubPage}"页面`
      case MAIN_PAGES_LABELS.PLOTS:
        return `绘图视图的"${state.activePlotsViewSubPage}"页面`
      case MAIN_PAGES_LABELS.STATISTICS:
        return `统计视图的"${state.activeStatisticsViewSubPage}"页面`
      case MAIN_PAGES_LABELS.TOOLS:
        return `工具视图的"${state.activeToolsViewSubPage}"页面`
      default:
        throw new Error('发现未知页面')
    }
  },
  activeMainPage: MAIN_PAGES_LABELS.DATA,
  setMainPage: (page) => setState({ activeMainPage: page }),

  activeVariableViewSubPage: DEFAULT_VARIABLE_SUB_PAGE,
  setVariableViewSubPage: (page) =>
    setState({
      activeVariableViewSubPage: page,
    }),

  activePlotsViewSubPage: DEFAULT_PLOTS_SUB_PAGE,
  setPlotsViewSubPage: (page) =>
    setState({
      activePlotsViewSubPage: page,
    }),

  activeStatisticsViewSubPage: DEFAULT_STATISTICS_SUB_PAGE,
  setStatisticsViewSubPage: (page) =>
    setState({
      activeStatisticsViewSubPage: page,
    }),

  activeToolsViewSubPage: DEFAULT_TOOLS_SUB_PAGE,
  setToolsViewSubPage: (page) =>
    setState({
      activeToolsViewSubPage: page,
    }),
}))
