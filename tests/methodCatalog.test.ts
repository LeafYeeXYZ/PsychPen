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
      expect(list.length).toBeLessThanOrEqual(5)
      list.forEach((item) => expect(methodDetails[item].summary).toBeTruthy())
    }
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
    expect(searchMethods(stats, 'Johnson Neyman')).toContain(stat.MODERATION)
    expect(searchMethods(stats, 'efa')).toEqual([stat.EFA])
    expect(searchMethods(stats, 'Wilcoxon')[0]).toBe(stat.WILCOXON)
    expect(searchMethods(stats, '卡方')).toEqual([stat.FREQUENCY, stat.CROSS_TAB, stat.MCNEMAR])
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
