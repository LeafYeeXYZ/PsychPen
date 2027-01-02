import { createContext } from 'react'
import { create } from 'zustand'

import { STATISTICS_SUB_PAGES_LABELS } from '../lib/catalog'
export { STATISTICS_SUB_PAGES_LABELS, STATISTICS_SUB_PAGES_MAP } from '../lib/catalog'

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
  FIELDS: '变量核对',
  SCALE: '量表计分',
  WAVES: '追踪与宽长转换',
  EXPERIMENT: '实验数据处理',
  MISSING_VALUE: '定义缺失值',
  INTERPOLATE: '缺失值插值',
  SUB_VARIABLES: '中心化/标准化/离散化',
  DUMMY: '虚拟编码',
  DATA_FILTER: '数据筛选',
  RANDOM: '随机抽样与分组',
  COMPUTE_VAR: '生成新变量',
} as const
export type VARIABLE_SUB_PAGES_LABELS =
  (typeof VARIABLE_SUB_PAGES_LABELS)[keyof typeof VARIABLE_SUB_PAGES_LABELS]

const variable = VARIABLE_SUB_PAGES_LABELS
export const VARIABLE_SUB_PAGES_MAP: Record<string, VARIABLE_SUB_PAGES_LABELS[]> = {
  变量与缺失: [
    variable.VARIABLE_TABLE,
    variable.FIELDS,
    variable.MISSING_VALUE,
    variable.INTERPOLATE,
  ],
  计算与编码: [variable.COMPUTE_VAR, variable.SUB_VARIABLES, variable.DUMMY, variable.SCALE],
  筛选与抽样: [variable.DATA_FILTER, variable.RANDOM],
  实验与追踪: [variable.EXPERIMENT, variable.WAVES],
}

export const PLOTS_SUB_PAGES_LABELS = {
  BASIC_SCATTER_PLOT: '基础散点图',
  BASIC_LINE_PLOT: '基础折线图',
  PARALLEL_LINE_PLOT: '平行折线图',
  STACK_LINE_PLOT: '分组折线图',
  BASIC_PIE_PLOT: '基础饼图',
  BASIC_BOX_PLOT: '基础箱线图',
  BASIC_BAR_PLOT: '基础柱状图',
  GROUPED_BAR_PLOT: '分组柱状图',
  QQ_PLOT: 'Q-Q图',
  HISTOGRAM: '直方图',
  CORRELATION_MAP: '相关热图',
  PAIRED: '配对连线图',
  VIOLIN: '小提琴图',
  FOREST: '森林图',
  LIKERT: '李克特分布图',
  JOHNSON_NEYMAN: '调节效应区间图',
  MATRIX_MAP: '分组热图',
  SCATTER_MATRIX: '散点图矩阵',
} as const
export type PLOTS_SUB_PAGES_LABELS =
  (typeof PLOTS_SUB_PAGES_LABELS)[keyof typeof PLOTS_SUB_PAGES_LABELS]

export const PLOTS_SUB_PAGES_MAP: Record<string, PLOTS_SUB_PAGES_LABELS[]> = {
  折线图: [
    PLOTS_SUB_PAGES_LABELS.BASIC_LINE_PLOT,
    PLOTS_SUB_PAGES_LABELS.STACK_LINE_PLOT,
    PLOTS_SUB_PAGES_LABELS.PAIRED,
    PLOTS_SUB_PAGES_LABELS.PARALLEL_LINE_PLOT,
  ],
  散点图: [PLOTS_SUB_PAGES_LABELS.BASIC_SCATTER_PLOT, PLOTS_SUB_PAGES_LABELS.SCATTER_MATRIX],
  柱状图: [PLOTS_SUB_PAGES_LABELS.BASIC_BAR_PLOT, PLOTS_SUB_PAGES_LABELS.GROUPED_BAR_PLOT],
  分布图: [
    PLOTS_SUB_PAGES_LABELS.BASIC_BOX_PLOT,
    PLOTS_SUB_PAGES_LABELS.QQ_PLOT,
    PLOTS_SUB_PAGES_LABELS.HISTOGRAM,
    PLOTS_SUB_PAGES_LABELS.VIOLIN,
  ],
  构成图: [PLOTS_SUB_PAGES_LABELS.BASIC_PIE_PLOT, PLOTS_SUB_PAGES_LABELS.LIKERT],
  热图: [PLOTS_SUB_PAGES_LABELS.CORRELATION_MAP, PLOTS_SUB_PAGES_LABELS.MATRIX_MAP],
  效应图: [PLOTS_SUB_PAGES_LABELS.FOREST, PLOTS_SUB_PAGES_LABELS.JOHNSON_NEYMAN],
}

export const TOOLS_VIEW_SUB_PAGES_LABELS = {
  SUMMARY: '汇总数据分析',
  EFFECTS: '效应量计算器',
  POWER: '检验力与样本量',
  STATISTIC_TO_PVALUE: '统计量与P值相互转换',
  NORMAL_DISTRIBUTION: '正态分布动态演示',
  T_DISTRIBUTION: 'T分布动态演示',
  CENTRAL_LIMIT: '中心极限定理',
  CONFIDENCE: '置信区间覆盖率',
  HYPOTHESIS: '假设检验与检验力',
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

// The workspace may still show the preceding view while its replacement loads.
export const WorkspaceNav = createContext(useNav.getInitialState())
