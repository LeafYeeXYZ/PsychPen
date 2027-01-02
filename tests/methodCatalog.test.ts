import { describe, expect, it } from 'vite-plus/test'

import { groupFor, methodDetails, searchMethods } from '../src/components/views/methodCatalog'
import {
  useNav,
  VARIABLE_SUB_PAGES_LABELS as variable,
  VARIABLE_SUB_PAGES_MAP as variables,
  PLOTS_SUB_PAGES_LABELS as plot,
  PLOTS_SUB_PAGES_MAP as plots,
  STATISTICS_SUB_PAGES_LABELS as stat,
  STATISTICS_SUB_PAGES_MAP as stats,
} from '../src/hooks/useNav'

describe('方法选择器', () => {
  it('每个方法恰好出现在一个小组，且有说明', () => {
    expect(Object.values(variables).flat().toSorted()).toEqual(Object.values(variable).toSorted())
    expect(Object.values(stats).flat().toSorted()).toEqual(Object.values(stat).toSorted())
    expect(Object.values(plots).flat().toSorted()).toEqual(Object.values(plot).toSorted())
    for (const list of [
      ...Object.values(stats),
      ...Object.values(plots),
      ...Object.values(variables),
    ]) {
      list.forEach((item) => expect(methodDetails[item].summary).toBeTruthy())
    }
  })
  it('变量目录保留原入口并支持按实验指标和操作名称检索', () => {
    expect(groupFor(variables, variable.EXPERIMENT)).toBe('实验与追踪')
    for (const term of ['试次', '反应时', 'RT', 'priming', 'accuracy', '干扰', 'block'])
      expect(searchMethods(variables, term)).toContain(variable.EXPERIMENT)
    expect(searchMethods(variables, '插补')).toEqual([variable.INTERPOLATE])
    expect(searchMethods(variables, 'z-score')).toEqual([variable.SUB_VARIABLES])
    expect(searchMethods(variables, 'dummy')).toEqual([variable.DUMMY])
    expect(searchMethods(variables, 'SAV')).toContain(variable.FIELDS)
    expect(searchMethods(variables, '随机化')).toContain(variable.RANDOM)
  })
  it('从描述统计开始，按论文分析任务排列常用方法', () => {
    expect(useNav.getInitialState().activeStatisticsViewSubPage).toBe(stat.DESCRIPTION)
    expect(Object.keys(stats).slice(0, 7)).toEqual([
      '描述与相关',
      '差异与 t 检验',
      '方差分析',
      '回归分析',
      '中介与调节',
      '信度与一致性',
      '因素与潜变量',
    ])
    expect(stats.描述与相关.slice(0, 4)).toEqual([
      stat.DESCRIPTION,
      stat.CORRELATION_TABLE,
      stat.PEARSON_CORRELATION_TEST,
      stat.SPEARMAN,
    ])
    expect(stats['差异与 t 检验'].slice(0, 3)).toEqual([
      stat.DEMOGRAPHICS,
      stat.TWO_SAMPLE_T_TEST,
      stat.PEER_SAMPLE_T_TEST,
    ])
    expect(stats.回归分析.slice(0, 2)).toEqual([
      stat.MULTI_LINEAR_REGRESSION,
      stat.BLOCK_REGRESSION,
    ])
    expect(stats.信度与一致性[0]).toBe(stat.HOMO_RELIABILITY)
    expect(searchMethods(stats, '问卷研究').toSorted()).toEqual(
      [
        stat.SCREENING,
        stat.MISSING_DATA,
        stat.OUTLIERS,
        stat.CORRELATION_TABLE,
        stat.DEMOGRAPHICS,
      ].toSorted(),
    )
    expect(searchMethods(stats, '链式中介')).toContain(stat.MULTIPLE_MEDIATION)
    expect(searchMethods(stats, '信度分析')[0]).toBe(stat.HOMO_RELIABILITY)
  })
  it('合并相近分析并保留前提检验的检索词', () => {
    expect(stats.方差分析).toEqual(
      expect.arrayContaining([
        stat.FACTORIAL_ANOVA,
        stat.FACTORIAL_REPEATED_ANOVA,
        stat.MIXED_ANOVA,
        stat.ANCOVA,
        stat.MANOVA,
      ]),
    )
    expect(stats.信度与一致性).toEqual(
      expect.arrayContaining([stat.ICC, stat.KAPPA, stat.HOMO_RELIABILITY]),
    )
    expect(stats.筛查与前提检验).toEqual(
      expect.arrayContaining([
        stat.SCREENING,
        stat.MISSING_DATA,
        stat.OUTLIERS,
        stat.SHAPIRO,
        stat.LEVENE_TEST,
      ]),
    )
    expect(stats['信号检测与 ROC']).toEqual([stat.SIGNAL_DETECTION, stat.ROC])
    expect(searchMethods(stats, '方差齐性检验')).toContain(stat.LEVENE_TEST)
    expect(searchMethods(stats, '正态分布检验')).toContain(stat.KOLMOGOROV_SMIRNOV_TEST)
  })
  it('用常用简称优先找到对应的相关或一致性入口', () => {
    expect(searchMethods(stats, 'SDT')).toEqual([stat.SIGNAL_DETECTION])
    expect(searchMethods(stats, '虚报率')).toEqual([stat.SIGNAL_DETECTION])
    expect(searchMethods(stats, 'Phi')[0]).toBe(stat.PHI)
    expect(searchMethods(stats, 'φ')[0]).toBe(stat.PHI)
    expect(searchMethods(stats, '点双列相关')[0]).toBe(stat.POINT_BISERIAL)
    expect(searchMethods(stats, 'point-biserial')[0]).toBe(stat.POINT_BISERIAL)
    expect(searchMethods(stats, 'Kendall W')[0]).toBe(stat.KENDALL_W)
    expect(searchMethods(stats, 'KendallW')[0]).toBe(stat.KENDALL_W)
    expect(searchMethods(stats, 'Kendall τ-b')[0]).toBe(stat.KENDALL)
  })
  it('多元统计按任务排列，区分成分、因素、聚类和潜在剖面', () => {
    expect(stats.多元统计).toEqual([stat.PCA, stat.CLUSTERING, stat.DISCRIMINANT, stat.CCA])
    for (const [method, terms] of [
      [stat.PCA, ['PCA', '主成分', 'principal component', '双标图']],
      [stat.CLUSTERING, ['K-means', 'K 均值', '层次聚类', 'hierarchical clustering', 'Ward']],
      [stat.DISCRIMINANT, ['LDA', 'QDA', '判别', 'discriminant analysis']],
      [stat.CCA, ['CCA', '典型相关', 'canonical correlation']],
      [stat.EFA, ['EFA', '探索性因素']],
      [stat.LATENT_PROFILE, ['LPA', '潜在剖面']],
    ] as const)
      for (const term of terms) expect(searchMethods(stats, term), term).toEqual([method])
  })
  it('分类搜索只命中一次', () => {
    expect(searchMethods(stats, 'CFA')).toEqual([stat.CFA])
  })
  it('跨分类查找别名、缩写和带连字符的方法', () => {
    expect(groupFor(stats, stat.CFA)).toBe('因素与潜变量')
    expect(searchMethods(stats, 'HLM')).toEqual([stat.MULTILEVEL_MODEL])
    expect(searchMethods(stats, '多层线性模型HLM')).toEqual([stat.MULTILEVEL_MODEL])
    expect(searchMethods(stats, 'AR(1)')).toContain(stat.LINEAR_MIXED_MODEL)
    expect(searchMethods(stats, 'LPA')).toEqual([stat.LATENT_PROFILE])
    expect(searchMethods(stats, 'SEM')).toContain(stat.STRUCTURAL_EQUATION_MODEL)
    expect(searchMethods(stats, '修正指数')).toContain(stat.ADVANCED_SEM)
    expect(searchMethods(stats, 'modification indices')).toContain(stat.ADVANCED_SEM)
    expect(searchMethods(stats, 'Johnson Neyman')).toContain(stat.MODERATION)
    for (const query of [
      '双因子',
      '方法因子',
      'MTMM',
      'Bifactor',
      'ESEM',
      'ωHS',
      '纵向测量等价性',
      'second-order invariance',
      'MIMIC',
      'DIF',
      '潜变量调节',
      'moderated mediation',
      '非线性约束',
    ])
      expect(searchMethods(stats, query)).toContain(stat.ADVANCED_SEM)
    for (const query of ['efa', '目标旋转', 'Tucker', 'EKC', '因子得分'])
      expect(searchMethods(stats, query)).toEqual([stat.EFA])
    expect(searchMethods(stats, 'Wilcoxon')[0]).toBe(stat.WILCOXON)
    expect(searchMethods(stats, '卡方')).toEqual([
      stat.FREQUENCY,
      stat.CROSS_TAB,
      stat.MCNEMAR,
      stat.VARIANCE_TEST,
    ])
    expect(searchMethods(stats, 'mixed ANOVA')).toEqual([stat.MIXED_ANOVA])
    expect(searchMethods(stats, '分层回归')).toEqual([stat.BLOCK_REGRESSION])
    expect(searchMethods(stats, 'hierarchical regression')[0]).toBe(stat.BLOCK_REGRESSION)
    expect(searchMethods(stats, 'power and sample size')).toEqual([])
    expect(searchMethods(stats, 'confirmatory factor')[0]).toBe(stat.CFA)
    expect(searchMethods(plots, '3D')).toHaveLength(0)
    expect(searchMethods(plots, '直方图')).toEqual([plot.HISTOGRAM])
    expect(searchMethods(plots, '堆叠折线图')).toContain(plot.STACK_LINE_PLOT)
    expect(searchMethods(plots, 'q-q')).toEqual([plot.QQ_PLOT])
  })
})

it('按论文术语和完整缩写定位基础分析', () => {
  for (const [term, method] of [
    ['paired t test', stat.PEER_SAMPLE_T_TEST],
    ['配对t检验', stat.PEER_SAMPLE_T_TEST],
    ['配对 t 检验', stat.PEER_SAMPLE_T_TEST],
    ['多元回归', stat.MULTI_LINEAR_REGRESSION],
    ['VIF', stat.MULTI_LINEAR_REGRESSION],
    ['信度检验', stat.HOMO_RELIABILITY],
    ['测量等值性', stat.CFA],
    ['区分效度', stat.CFA],
    ['discriminant validity', stat.CFA],
    ['convergent validity', stat.CFA],
    ['CR', stat.CFA],
  ] as const)
    expect(searchMethods(stats, term)[0], term).toBe(method)
  expect(searchMethods(stats, 'CR')).not.toContain(stat.DESCRIPTION)
  expect(searchMethods(stats, '相关分析').slice(0, 2)).toEqual([
    stat.CORRELATION_TABLE,
    stat.PEARSON_CORRELATION_TEST,
  ])
})
