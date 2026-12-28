import * as p from 'psychpen'
import { cfa, sem } from 'psychpen/sem'

import { practiceData, readSample } from './packageData.mjs'

export async function examples({ practice, mixed, profiles }) {
  const {
    grade,
    group,
    pre,
    mid,
    post,
    x,
    m,
    w,
    y,
    event,
    r1,
    r2,
    items,
    factors,
    rows,
    a,
    b,
    byGrade,
  } = practiceData(practice)
  const [id, time, , engagement, score] = readSample(mixed)
  const [, motivation, efficacy] = readSample(profiles)
  const waves = [pre, mid, post]
  const counts = [...p.frequencies(grade).values()]
  return {
    DESCRIPTION: p.describe(x).mean,
    FREQUENCY: p.goodnessOfFit(counts).chiSquare,
    CROSS_TAB: p.chiSquare([
      [21, 14],
      [8, 18],
    ]).chiSquare,
    MCNEMAR: p.mcnemar(14, 8).exact,
    ONE_SAMPLE_T_TEST: p.oneSampleTTest(pre, { mu: 65 }).t,
    TWO_SAMPLE_T_TEST: p.independentTTest(a, b).t,
    PEER_SAMPLE_T_TEST: p.pairedTTest(post, pre).t,
    WELCH_T_TEST: p.welchTTest(a, b).t,
    ONE_WAY_ANOVA: p.oneWayAnova(post, grade).f,
    WELCH_ANOVA: p.welchAnova(byGrade).f,
    PEER_ANOVA: p.repeatedMeasuresAnova(waves).f,
    TWO_WAY_ANOVA: (await p.twoWayAnova(post, grade, group)).main[2].f,
    MIXED_ANOVA: (await p.mixedAnova(waves, group)).main[2].f,
    ANCOVA: (await p.ancova(post, group, [pre])).main.f,
    MANOVA: (await p.manova([mid, post], group)).mult[0].value,
    MANN_WHITNEY: p.mannWhitney(a, b).statistic,
    WILCOXON: p.wilcoxon(post, pre).statistic,
    KRUSKAL_WALLIS: p.kruskalWallis(byGrade).statistic,
    FRIEDMAN: p.friedman(waves).statistic,
    SHAPIRO: p.shapiroWilk(pre).w,
    KOLMOGOROV_SMIRNOV_TEST: p.kolmogorovSmirnov(pre).d,
    KURTOSIS_SKEWNESS: [p.kurtosisTest(pre), p.skewnessTest(pre)][0].z,
    LEVENE_TEST: p.levene(post, grade).w,
    PEARSON_CORRELATION_TEST: p.pearson(x, y).r,
    SPEARMAN: p.spearman(x, y).rho,
    PARTIAL_CORRELATION: p.partialCorrelation(x, y, [w]).r,
    CORRELATION_DIFFERENCE: p.compareCorrelations(
      [x.slice(0, 120), y.slice(0, 120)],
      [x.slice(120), y.slice(120)],
    ).z,
    LOGISTIC: (await p.logisticRegression([pre, x], event)).chiSquare,
    ROC: p.roc(pre, event).auc,
    ONE_LINEAR_REGRESSION: p.linearRegression(x, y).r2,
    MULTI_LINEAR_REGRESSION: p.linearRegression([x, m, w], y).r2,
    BLOCK_REGRESSION: p.hierarchicalRegression([[x], [m, w]], y).r2Changes[1],
    SIMPLE_MEDIATOR_TEST: p.mediation(x, m, y).indirect,
    MULTIPLE_MEDIATION: p.multipleMediation(x, [m, w], y, { bootstrap: 100 }).estimates[0]
      .totalIndirect.estimate,
    MODERATION: p.moderation(x, w, y).slopes[1].b,
    MODERATED_MEDIATION: p.moderatedMediation(x, m, y, w, { bootstrap: 100 }).index.estimate,
    MULTILEVEL_MODEL: p.linearMixedModel(score, id, { fixed: [engagement] }).icc,
    LINEAR_MIXED_MODEL: p.linearMixedModel(score, id, { fixed: [time, engagement], randomSlope: 0 })
      .fixed[1].estimate,
    ICC: p.icc([r1, r2])[1].icc,
    KAPPA: p.kappa([
      [21, 14],
      [8, 18],
    ]).kappa,
    ITEM_ANALYSIS: p.itemAnalysis(items, { lower: 1, upper: 5 }).alpha,
    CORR_RELIABILITY: p.testRetest(pre, post),
    HALF_RELIABILITY: p.splitHalf(items[0], items[1]),
    HOMO_RELIABILITY: p.cronbachAlpha(items),
    EFA: p.efa(items, { factors: 2 }).loadings[0][0],
    CFA: cfa(rows, { factors, estimator: 'MLR' }).fit.chiSquare,
    STRUCTURAL_EQUATION_MODEL: sem(rows, {
      equations: { m: ['x'], y: ['x', 'm'] },
      estimator: 'ML',
      bootstrap: 100,
    }).effects[0].estimate,
    LATENT_PROFILE: p.latentProfiles([motivation, efficacy], { maxClasses: 3, starts: 5 }).entropy,
    POWER: (
      await p.power({ kind: 'correlation', mode: 'size', effect: 0.3, target: 0.8, alpha: 0.05 })
    ).n,
  }
}
