import { structural } from './precision/structural.mjs'

function table(a, b) {
  return [...new Set(a)]
    .toSorted((x, y) => x - y)
    .map((i) => [0, 1].map((j) => a.reduce((s, v, t) => s + Number(v === i && b[t] === j), 0)))
}
const records = (columns, keys) =>
  columns[0].map((_, i) => Object.fromEntries(columns.map((col, j) => [keys[j], col[i]])))
const fFields = 'F df1 df2 p'
const fTest = ({ f, df1, df2, p }) => [f, df1, df2, p]
const zTest = ({ estimate, se, z, p, ci }) => [estimate, se, z, p, ...ci]
const tFields = 't df p lower upper'
const tTest = ({ t, df, p, ci }) => [t, df, p, ...ci]
const interval = (v) => [v.estimate, v.se, ...v.ci]
const rank = ({ statistic, p }) => [statistic, p]
const linear = (fit) => [...fit.coefficients, ...fit.standardErrors, fit.r2, fit.r2adj]
const mixed = (fit) => [
  fit.icc,
  ...fit.fixed.map((row) => row.estimate),
  ...fit.fixed.map((row) => row.se),
  fit.fit.logLikelihood,
  fit.components.residualVariance,
  fit.components.interceptVariance,
]
const corr = (fit) => [fit.r, fit.t, fit.p, ...fit.ci]
const factorial = (fit) => fit.main.flatMap((v) => [v.f, v.p])

const effectFields = ['ss', 'df1', 'ms', 'F', 'p', 'eta']
const residualFields = ['errorSS', 'df2', 'mse']
const fieldsFor = (terms, fields) => terms.flatMap((name) => fields.map((key) => name + '.' + key))
const anovaEffect = (v) => [v.ss, v.df1, v.ms, v.f, v.p, v.eta]
const residual = (v) => [v.errorSS, v.df2, v.mse]

// Data preparation is outside the timed region, including splits and cross-tabulation.
export function cases(p, data) {
  const { sat, neuro, items, words, growth, vocab, treatment, visits, hs, long, schools } = data
  const [act, verbal, math, age, gender] = sat
  const [group, male, x, m, y, w, years] = neuro
  const event = group.map((g) => Number(g === 1))
  const byGroup = [1, 2, 3].map((g) => x.filter((_, i) => group[i] === g))
  const controls = byGroup[0],
    patients = x.filter((_, i) => !event[i])
  const pairs = [1, 2].map((g) => [verbal, math].map((v) => v.filter((_, i) => gender[i] === g)))
  const [arm, pre, post] = treatment
  const [id, day, reaction] = long
  const [school, ses, score] = schools
  const [education, vocabulary] = vocab
  const [g8, g9] = growth
  const [common, rare] = words
  const [format, correct] = data.recall
  const [sex, response, anger] = data.aggression
  const [protest, approval, liking, sexism] = data.protest
  const [stress, anxiety] = data.stress
  const [appearance, crime, yearsGiven] = data.jury
  const [grade, depression, troubleRelaxing] = data.health
  const [husband, wife, frequency] = data.couples
  const coupleTable = Array.from({ length: 4 }, () => Array(4).fill(0))
  frequency.forEach((v, j) => {
    coupleTable[husband[j] - 1][wife[j] - 1] = v
  })
  const presentations = [1, 2, 3].map((k) => correct.filter((_, i) => format[i] === k))
  const halves = [0, 1].map((j) => items[j].map((v, i) => v + items[j + 2][i]))
  const cross = table(group, male),
    paired = table(...visits),
    binary = table(sex, response)
  const variables = hs.map((_, i) => 'x' + (i + 1))
  const factors = {
    visual: variables.slice(0, 3),
    textual: variables.slice(3, 6),
    speed: variables.slice(6),
  }
  const hsRows = records(hs, variables)
  const paths = records([x, m, y], ['x', 'm', 'y'])
  const boot = { seed: 2026, bootstrap: 100 }
  const tests = {}
  function add(name, sample, fields, fn, n) {
    tests[name] = { sample, fields: fields.split(' '), fn, n }
  }
  add('Describe', 'Vocab', 'mean sd median Q1 Q3 min max unique mode', () => {
    const v = p.describe(vocabulary)
    return [v.mean, v.sd, v.median, v.q1, v.q3, v.min, v.max, v.unique, v.mode]
  })
  add(
    'Extended',
    'NeuroCog',
    'se lower upper iqr cv mad skewness excess percentile90 rank40',
    () => {
      const v = p.extendedDescriptives(x, { percentiles: [90], scores: [40] })
      return [
        v.se,
        ...v.ci,
        v.iqr,
        v.cv,
        v.mad,
        v.skewness,
        v.excess,
        ...v.percentiles,
        ...v.percentileRanks,
      ]
    },
  )
  add('Box', 'VerbAgg', 'lo Q1 median Q3 hi outliers', () => {
    const v = p.boxSummary(anger)
    return [...v.box, v.outliers.length]
  })
  add('QQ', 'VerbAgg', 'z1 q1 z50 q50 z99 q99', () => {
    const { points } = p.quantilePairs(null, anger, 99, true)
    return [...points[0], ...points[49], ...points[98]]
  })
  add('KMeans', 'Vocab', 'n1 n2 n3 mean1 mean2 mean3', () => {
    const labels = p.kmeans1d(vocabulary, 3)
    const sizes = [0, 0, 0],
      totals = [0, 0, 0]
    for (let i = 0; i < labels.length; i++) {
      sizes[labels[i]]++
      totals[labels[i]] += vocabulary[i]
    }
    return [...sizes, ...totals.map((v, k) => v / sizes[k])]
  })
  add('Frequency', 'NeuroCog', 'chiSquare df p w', () => {
    const v = p.goodnessOfFit([...p.frequencies(group).values()])
    return [v.chiSquare, v.df, v.p, v.w]
  })
  add('Independence', 'NeuroCog', 'chiSquare df p V', () => {
    const v = p.chiSquare(cross)
    return [v.chiSquare, v.df, v.p, v.cramersV]
  })
  add('Fisher', 'VerbAgg', 'p', () => [p.fisherExact(binary)])
  const successes = male.reduce((a, b) => a + b)
  add('Binomial', 'NeuroCog', 'proportion p lower upper', () => {
    const v = p.binomialTest(successes, male.length, 0.6)
    return [v.proportion, v.p, ...v.ci]
  })
  const events = binary.map((row) => row[1])
  const totals = binary.map((row) => row[0] + row[1])
  add('Proportions', 'VerbAgg', 'rateDiff chiSquare p lower upper', () => {
    const v = p.twoProportionTest(events, totals)
    return [v.difference, v.chiSquare, v.p, ...v.ci]
  })
  add('McNemar', 'schizophrenia2', 'chiSquare p exact', () => {
    const v = p.mcnemar(paired[0][1], paired[1][0])
    return [v.chi, v.p, v.exact]
  })
  add('OneSample', 'sat.act', tFields, () => tTest(p.oneSampleTTest(act, { mu: 20 })))
  add('Student', 'NeuroCog', tFields, () => tTest(p.independentTTest(controls, patients)))
  add('Paired', 'VocabGrowth', tFields, () => tTest(p.pairedTTest(g9, g8)))
  add('Welch', 'NeuroCog', tFields, () => tTest(p.welchTTest(controls, patients)))
  add('ANOVA', 'NeuroCog', fFields, () => {
    const v = p.oneWayAnova(x, group)
    return [v.f, v.dfB, v.dfW, v.p]
  })
  add('WelchANOVA', 'NeuroCog', fFields, () => fTest(p.welchAnova(byGroup)))
  add(
    'Tukey',
    'Friendly',
    'diff12 halfWidth12 p12 diff13 halfWidth13 p13 diff23 halfWidth23 p23',
    () =>
      p
        .oneWayAnova(correct, format)
        .tukey()
        .flatMap((v) => [v.diff, v.HSD, v.p]),
  )
  const pairsOfGroups = [
    [0, 1],
    [0, 2],
    [1, 2],
  ]
  add(
    'GamesHowell',
    'Friendly',
    'diff12 df12 q12 p12 lo12 hi12 diff13 df13 q13 p13 lo13 hi13 diff23 df23 q23 p23 lo23 hi23',
    () => {
      const model = p.welchAnova(presentations)
      return pairsOfGroups.flatMap(([i, j]) => {
        const v = model.compare(i, j)
        return [v.diff, v.df, v.q, v.p, v.low, v.high]
      })
    },
  )
  add('Adjustment', 'Friendly', 'holm12 holm13 holm23 BH12 BH13 BH23', () => {
    const pValues = pairsOfGroups.map(
      ([i, j]) => p.welchTTest(presentations[i], presentations[j]).p,
    )
    return [...p.adjustPValues(pValues, 'holm'), ...p.adjustPValues(pValues, 'BH')]
  })
  add('Repeated', 'VocabGrowth', 'F p', () => {
    const v = p.repeatedMeasuresAnova(growth)
    return [v.f, v.p]
  })
  add('TwoWay', 'NeuroCog', 'groupF groupP sexF sexP interactionF interactionP', async () =>
    factorial(await p.twoWayAnova(x, group, male)),
  )
  add(
    'Jury',
    'MockJury',
    'appearanceF appearanceP crimeF crimeP interactionF interactionP',
    async () => factorial(await p.twoWayAnova(yearsGiven, appearance, crime)),
  )
  const [sexHS, schoolHS, gradeHS, x1] = data.hsFactors
  const between = { sex: sexHS, school: schoolHS, grade: gradeHS }
  const within = ['Abstract', 'Frequent'].map((name) => ({ name, levels: ['Yes', 'No'] }))
  const terms = [
    'sex',
    'school',
    'grade',
    'sex:school',
    'sex:grade',
    'school:grade',
    'sex:school:grade',
  ]
  add(
    'Factorial',
    'HS1939',
    [...fieldsFor(terms, effectFields), ...residualFields].join(' '),
    async () => {
      const fit = await p.factorialAnova(x1, between)
      // All seven between-subjects effects share the same error term.
      return [...fit.main.flatMap(anovaEffect), ...residual(fit.main[0])]
    },
    x1.length,
  )
  add(
    'FactorialRM',
    'WordMemory',
    fieldsFor(
      ['Abstract', 'Frequent', 'Abstract:Frequent'],
      [...effectFields, ...residualFields],
    ).join(' '),
    async () => {
      const fit = await p.factorialRepeatedMeasuresAnova({ samples: data.wordConditions, within })
      return fit.main.flatMap((v) => [...anovaEffect(v), ...residual(v)])
    },
  )
  add('MixedANOVA', 'anorexia', 'groupF groupP timeF timeP interactionF interactionP', async () =>
    factorial(await p.mixedAnova([pre, post], arm)),
  )
  add('ANCOVA', 'anorexia', fFields, async () => fTest((await p.ancova(post, arm, [pre])).main))
  add('MANOVA', 'NeuroCog', 'Pillai F df1 df2 p', async () => {
    const v = (await p.manova([x, m, y], group)).mult[0]
    return [v.value, ...fTest(v)]
  })
  add('Grades', 'AddHealth', 'Pillai F df1 df2 p', async () => {
    const v = (await p.manova([depression, troubleRelaxing], grade)).mult[0]
    return [v.value, ...fTest(v)]
  })
  const zFields = 'estimate se z p lower upper'
  add('ZOne', 'NeuroCog', zFields, () => zTest(p.oneSampleZTest(x, 10, { mu: 20 })))
  add('ZTwo', 'NeuroCog', zFields, () => zTest(p.independentZTest(controls, patients, 10, 12)))
  add('Variance', 'NeuroCog', 'variance chiSquare df p lower upper', () => {
    const v = p.varianceTest(x, 100)
    return [v.variance, v.chiSquare, v.df, v.p, ...v.ci]
  })
  add('VarianceRatio', 'NeuroCog', 'ratio F df1 df2 p lower upper', () => {
    const v = p.varianceRatioTest(controls, patients)
    return [v.ratio, ...fTest(v), ...v.ci]
  })
  add('Mood', 'NeuroCog', 'median chiSquare df p', () => {
    const v = p.medianTest(byGroup)
    return [v.median, v.statistic, v.df, v.p]
  })
  const symptoms = data.adhd.slice(0, 3)
  add('Cochran', 'ADHD_df', 'chiSquare df p', () => {
    const v = p.cochranQ(symptoms)
    return [v.statistic, v.df, v.p]
  })
  add('KS2', 'NeuroCog', 'D p', () => rank(p.twoSampleKS(controls, patients)))
  add('MannWhitney', 'NeuroCog', 'U p', () => rank(p.mannWhitney(controls, patients)))
  add('Sign', 'WordMemory', 'positive negative zero proportion p lower upper', () => {
    const { positive, negative, ties, test } = p.signTest(common, rare)
    return [positive, negative, ties, test.proportion, test.p, ...test.ci]
  })
  add('Wilcoxon', 'WordMemory', 'V p', () => rank(p.wilcoxon(common, rare)))
  add('Kruskal', 'NeuroCog', 'H p', () => rank(p.kruskalWallis(byGroup)))
  add('Friedman', 'VocabGrowth', 'chiSquare p', () => rank(p.friedman(growth)))
  add('Shapiro', 'sat.act', 'W p', () => {
    const v = p.shapiroWilk(act)
    return [v.w, v.p]
  })
  add('Lilliefors', 'sat.act', 'D p', () => {
    const v = p.kolmogorovSmirnov(act)
    return [v.d, v.p]
  })
  add('Moments', 'sat.act', 'skewness skewZ skewP excess kurtZ kurtP', () => {
    const a = p.skewnessTest(act),
      b = p.kurtosisTest(act)
    return [a.skewness, a.z, a.p, b.kurtosis, b.z, b.p]
  })
  add('Levene', 'NeuroCog', fFields, () => {
    const v = p.levene(x, group)
    return [v.w, v.dfB, v.dfW, v.p]
  })
  add('PointBiserial', 'NeuroCog', 'r t p lower upper', () => corr(p.pointBiserial(x, male)))
  add('Phi', 'VerbAgg', 'phi chiSquare p fisherP', () => {
    const v = p.phiCorrelation(sex, response)
    return [v.phi, v.chiSquare, v.p, v.fisherP]
  })
  add('KendallW', 'sleep_disorder_df', 'W chiSquare df p', () => {
    const v = p.kendallW(data.sleep)
    return [v.w, v.statistic, v.df, v.p]
  })
  add('Pearson', 'sat.act', 'r t p lower upper', () => corr(p.pearson(verbal, math)))
  add('Kendall', 'NeuroCog', 'tau p', () => {
    const v = p.kendall(x, m)
    return [v.tau, v.p]
  })
  add('Spearman', 'sat.act', 'rho p', () => {
    const v = p.spearman(verbal, math)
    return [v.rho, v.p]
  })
  add('Partial', 'sat.act', 'r t p lower upper', () =>
    corr(p.partialCorrelation(verbal, math, [age, act])),
  )
  add('CompareR', 'sat.act', 'r1 r2 difference z p', () => {
    const v = p.compareCorrelations(...pairs)
    return [...v.groups.map((a) => a.r), v.difference, v.z, v.p]
  })
  add(
    'Logistic',
    'NeuroCog',
    'intercept speed age interceptSE speedSE ageSE LR AIC BIC',
    async () => {
      const v = await p.logisticRegression([x, years], event)
      return [
        ...v.coefficients.map((a) => a.estimate),
        ...v.coefficients.map((a) => a.se),
        v.chiSquare,
        v.aic,
        v.bic,
      ]
    },
  )
  add('Ordinal', 'bfi', 'N1 N2 cut1 cut2 cut3 cut4 cut5 AIC BIC', async () => {
    const v = await p.logisticRegression(items.slice(0, 2), items[4], { kind: 'ordinal' })
    return [...v.coefficients.map((a) => a.estimate), v.aic, v.bic]
  })
  add(
    'Multinomial',
    'NeuroCog',
    'intercept2 speed2 age2 intercept3 speed3 age3 AIC BIC',
    async () => {
      const v = await p.logisticRegression([x, years], group, { kind: 'multinomial' })
      return [...v.coefficients.map((a) => a.estimate), v.aic, v.bic]
    },
  )
  add('ROC', 'NeuroCog', 'auc se lower upper', () => {
    const v = p.roc(x, event)
    return [v.auc, v.se, ...v.ci]
  })
  add('SimpleOLS', 'Vocab', 'intercept education interceptSE educationSE R2 adjustedR2', () =>
    linear(p.linearRegression(education, vocabulary)),
  )
  add(
    'Quadratic',
    'StressAnxiety',
    'intercept linear quadratic',
    () => p.fitTrend(stress, anxiety, 'polynomial').coefficients,
  )
  add(
    'OLS',
    'sat.act',
    'intercept verbal math age interceptSE verbalSE mathSE ageSE R2 adjustedR2',
    () => linear(p.linearRegression([verbal, math, age], act)),
  )
  add(
    'Stepwise',
    'sat.act',
    'first second third intercept b1 b2 b3 interceptSE se1 se2 se3 R2 adjustedR2',
    () => {
      const fit = p.stepwiseRegression([verbal, math, age, gender], act, 'forward')
      return [...fit.selectedVariables.map((i) => i + 1), ...linear(fit)]
    },
  )
  add('Blocks', 'sat.act', 'R2change Fchange p', () => {
    const v = p.hierarchicalRegression([[age], [verbal, math]], act)
    return [v.r2Changes[1], v.fChanges[1], v.pChanges[1]]
  })
  add('Mediation', 'NeuroCog', 'a b direct indirect total', () => {
    const v = p.mediation(x, m, y)
    return [v.a, v.b, v.direct, v.indirect, v.total]
  })
  add('Parallel', 'NeuroCog', 'indirect se lower upper', () =>
    interval(p.multipleMediation(x, [m, w], y, boot).estimates[0].totalIndirect),
  )
  add('Moderation', 'NeuroCog', 'lowB lowSE meanB meanSE highB highSE', () =>
    p.moderation(x, w, y).slopes.flatMap((v) => [v.b, v.se]),
  )
  add('Conditional', 'Garcia', 'index se lower upper', () =>
    interval(p.moderatedMediation(protest, approval, liking, sexism, boot).index),
  )
  add(
    'HLM',
    'MathAchieve',
    'nullICC intercept SES interceptSE SESse logLik residualVar interceptVar',
    () => mixed(p.linearMixedModel(score, school, { fixed: [ses] })),
  )
  add(
    'LMM',
    'sleepstudy',
    'nullICC intercept days interceptSE daysSE logLik residualVar interceptVar slopeVar covariance',
    () => {
      const v = p.linearMixedModel(reaction, id, { fixed: [day], randomSlope: 0 })
      return [...mixed(v), v.components.slopeVariance, v.components.covariance]
    },
  )
  add('ICC', 'VocabGrowth', 'ICC1 ICC2 ICC3 ICC1k ICC2k ICC3k', () =>
    p.icc(growth).map((v) => v.icc),
  )
  add('Scoring', 'sleep_disorder_df', 'ICC1 ICC2 ICC3 ICC1k ICC2k ICC3k', () =>
    p.icc(data.sleep).map((v) => v.icc),
  )
  add('Kappa', 'schizophrenia2', 'kappa se lower upper', () => {
    const v = p.kappa(paired)
    return [v.kappa, v.se, ...v.ci]
  })
  add(
    'Weighted',
    'SexualFun',
    'linear linearSE linearLo linearHi quadratic quadraticSE quadraticLo quadraticHi',
    () =>
      ['linear', 'quadratic'].flatMap((weight) => {
        const v = p.kappa(coupleTable, weight)
        return [v.kappa, v.se, ...v.ci]
      }),
  )
  const itemFields = (key, columns = items) => columns.map((_, i) => key + (i + 1)).join(' ')
  add('Items', 'bfi', 'alpha mean sd ' + itemFields('citc') + ' ' + itemFields('deleted'), () => {
    const v = p.itemAnalysis(items, { lower: 1, upper: 6 })
    return [
      v.alpha,
      v.totalMean,
      v.totalSD,
      ...v.details.map((a) => a.citc),
      ...v.details.map((a) => a.alphaIfDeleted),
    ]
  })
  add(
    'Reverse',
    'small.msq',
    'alpha mean sd ' +
      itemFields('citc', data.mood) +
      ' ' +
      itemFields('discrimination', data.mood),
    () => {
      const v = p.itemAnalysis(data.mood, { lower: 0, upper: 3, reverse: [3, 4, 5] })
      return [
        v.alpha,
        v.totalMean,
        v.totalSD,
        ...v.details.map((a) => a.citc),
        ...v.details.map((a) => a.discrimination),
      ]
    },
  )
  add('Retest', 'VocabGrowth', 'r', () => [p.testRetest(g8, g9)])
  add('Split', 'bfi', 'spearmanBrown', () => [p.splitHalf(...halves)])
  add('Alpha', 'bfi', 'alpha', () => [p.cronbachAlpha(items)])
  add('Dichotomous', 'ADHD_df', 'alpha', () => [p.cronbachAlpha(data.adhd)])
  add('Omega', 'bfi', 'omega', () => [p.omegaTotal(items, 1).value])
  add(
    'EFA',
    'bfi',
    'KMO chiSquare ' + itemFields('loading') + ' ' + itemFields('eigenvalue') + ' suggested',
    () => {
      const v = p.efa(items, {
        factors: 1,
        rotation: 'none',
        extraction: 'ml',
        iterations: 10,
        seed: 2026,
      })
      return [v.kmo, v.chi, ...v.loadings.flat(), ...v.spectrum.map((a) => a[0]), v.suggested]
    },
  )
  function addCFA(method, sample, rows, options) {
    const groups = Object.values(options.factors)
    const indicators = groups.flat()
    const free = groups.flatMap((block) => block.slice(1))
    const ordinal = options.estimator === 'WLSMV'
    const fields = [
      'chiSquare',
      'df',
      'p',
      'CFI',
      'TLI',
      'RMSEA',
      'SRMR',
      ...(ordinal ? [] : ['AIC', 'BIC']),
      ...indicators.map((item) => 'std.' + item),
      ...free,
      ...free.map((item) => item + 'SE'),
    ]
    add(
      method,
      sample,
      fields.join(' '),
      () => {
        const { fit: v, loadings, n } = p.cfa(rows, options)
        if (
          !v.converged ||
          !v.proper ||
          n !== rows.length ||
          loadings.some((loading, i) => loading.item !== indicators[i])
        )
          throw Error('Invalid ' + method + ' fit')
        const estimated = loadings.filter((loading) => free.includes(loading.item))
        return [
          v.chiSquare,
          v.df,
          v.p,
          v.cfi,
          v.tli,
          v.rmsea,
          v.srmr,
          ...(ordinal ? [] : [v.aic, v.bic]),
          ...loadings.map((loading) => loading.standardized),
          ...estimated.map((loading) => loading.estimate),
          ...estimated.map((loading) => loading.se),
        ]
      },
      rows.length,
    )
  }
  addCFA('CFA', 'HS1939', hsRows, { factors, estimator: 'MLR' })
  addCFA('CFAml', 'HS1939', hsRows, { factors, estimator: 'ML' })
  const nItems = Object.keys(data.allItems[0])
  const itemFactor = { N: nItems }
  addCFA('FIML', 'bfi', data.allItems, { factors: itemFactor, estimator: 'MLR', missing: 'fiml' })
  addCFA('WLSMV', 'bfi', records(items, nItems), { factors: itemFactor, estimator: 'WLSMV' })
  add('SEM', 'NeuroCog', 'a direct b aSE directSE bSE indirect total', () => {
    const v = p.sem(paths, { equations: { m: ['x'], y: ['x', 'm'] }, estimator: 'ML' })
    return [
      ...v.paths.map((a) => a.estimate),
      ...v.paths.map((a) => a.se),
      ...v.effects.map((a) => a.estimate),
    ]
  })
  structural(add, p.sem, data)
  add('LPA', 'NeuroCog', 'logLik AIC BIC entropy', () => {
    const v = p.latentProfiles([x, m, y, w], { selected: 2, maxClasses: 2, starts: 5, seed: 2026 })
    const fit = v.candidates[1]
    return [fit.ll, fit.aic, fit.bic, v.entropy]
  })
  add('Power', 'VocabGrowth', 'n power', async () => {
    const effect = Math.abs(p.pairedTTest(g9, g8).cohenD)
    const v = await p.power({ kind: 'paired', mode: 'size', effect, alpha: 0.05, target: 0.8 })
    return [v.n, v.power]
  })
  add('SpearmanLarge', 'Vocab', 'rho p', () => {
    const v = p.spearman(education, vocabulary)
    return [v.rho, v.p]
  })
  add('PearsonLarge', 'Vocab', 'r t p lower upper', () => corr(p.pearson(education, vocabulary)))
  return tests
}
