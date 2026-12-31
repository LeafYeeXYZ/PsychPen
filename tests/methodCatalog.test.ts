import { describe, expect, it } from 'vite-plus/test'

import {
  groupFor,
  methodDetails,
  recentMethods,
  searchMethods,
} from '../src/components/views/methodCatalog'
import {
  PLOTS_SUB_PAGES_LABELS as plot,
  PLOTS_SUB_PAGES_MAP as plots,
  STATISTICS_SUB_PAGES_LABELS as stat,
  STATISTICS_SUB_PAGES_MAP as stats,
} from '../src/hooks/useNav'

describe('方法选择器', () => {
  it('每个方法恰好出现在一个小组，且有说明', () => {
    expect(Object.values(stats).flat().toSorted()).toEqual(Object.values(stat).toSorted())
    expect(Object.values(plots).flat().toSorted()).toEqual(Object.values(plot).toSorted())
    for (const list of [...Object.values(stats), ...Object.values(plots)]) {
      list.forEach((item) => expect(methodDetails[item].summary).toBeTruthy())
    }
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
    expect(stats.前提检验.join('')).not.toMatch(/[（(]/)
    expect(searchMethods(stats, '方差齐性检验')).toContain(stat.LEVENE_TEST)
    expect(searchMethods(stats, '正态分布检验')).toContain(stat.KOLMOGOROV_SMIRNOV_TEST)
  })
  it('用常用简称优先找到对应的相关或一致性入口', () => {
    expect(searchMethods(stats, 'Phi')[0]).toBe(stat.PHI)
    expect(searchMethods(stats, 'φ')[0]).toBe(stat.PHI)
    expect(searchMethods(stats, '点双列相关')[0]).toBe(stat.POINT_BISERIAL)
    expect(searchMethods(stats, 'point-biserial')[0]).toBe(stat.POINT_BISERIAL)
    expect(searchMethods(stats, 'Kendall W')[0]).toBe(stat.KENDALL_W)
    expect(searchMethods(stats, 'KendallW')[0]).toBe(stat.KENDALL_W)
    expect(searchMethods(stats, 'Kendall τ-b')[0]).toBe(stat.KENDALL)
  })
  it('优先展示本机最新的五种不同方法，分类搜索仍只命中一次', () => {
    expect(recentMethods([])).toEqual([])
    const recent = recentMethods([
      { method: 'CFA' },
      { method: 'CFA' },
      { method: 'CROSS_TAB' },
      { method: 'EFA' },
      { method: 'DESCRIPTION' },
      { method: 'CFA' },
      { method: 'FREQUENCY' },
      { method: 'SHAPIRO' },
    ])
    expect(recent).toEqual([stat.CFA, stat.CROSS_TAB, stat.EFA, stat.DESCRIPTION, stat.FREQUENCY])
    expect(searchMethods(stats, 'CFA')).toEqual([stat.CFA])
  })
  it('跨分类查找别名、缩写和带连字符的方法', () => {
    expect(groupFor(stats, stat.CFA)).toBe('因素与结构')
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
