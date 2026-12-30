// Read the same fits as the timed cases, outside the timing loop.
import assert from 'node:assert/strict'

import { cases } from '../cases.mjs'

const keys = (v, names) => Object.fromEntries(names.split(' ').map((k) => [k, v[k]]))
const enumerate = (name, values, fn = (v) => v) =>
  Object.fromEntries(values.map((v, i) => [name + (i + 1), fn(v, i)]))
const test = (v) => keys(v, 'df1 df2 f p eta')
const interval = (v) => ({ estimate: v.estimate, se: v.se, low: v.ci[0], high: v.ci[1] })
const paths = (v) => ({ ...interval(v), standardized: v.standardized })
const odds = (v, binary, ordinal) => ({
  ...enumerate('term', v.coefficients, (c, i) => ({
    ...(!binary && { se: c.se }),
    z: c.z,
    p: c.p,
    ...((ordinal ? i < 2 : i % 3 !== 0) && { oddsRatio: c.oddsRatio }),
  })),
  ...(!binary && { LR: v.chiSquare }),
  df: v.df,
  p: v.p,
  ...(binary && {
    ...enumerate('count', v.prediction.counts.flat()),
    ...enumerate('prob', v.prediction.prob),
  }),
})
const model = (v) => ({
  ...enumerate('term', v.coefficients, (b, i) => ({
    b,
    se: v.standardErrors[i],
    t: v.tValues[i],
    p: v.pValues[i],
  })),
  ...keys(v, 'r2 r2adj F p'),
})
const ols = (v, full = false) => ({
  ...enumerate('term', v.tValues, (t, i) => ({ t, p: v.pValues[i] })),
  ...keys(v, 'F p dfR dfE SSr SSe SSt dfT'),
  ...(full && {
    ...enumerate('vif', v.vif),
    ...enumerate(
      'cov',
      v.slopeCovariance.flatMap((r, i) => r.slice(i)),
    ),
  }),
})
const mixed = (v) => ({
  ...enumerate('fixed', v.fixed, (c) => ({ ...keys(c, 'df t p'), low: c.ci[0], high: c.ci[1] })),
  ...keys(v.fit, 'aic bic'),
  ...(Number.isFinite(v.components.correlation) && { correlation: v.components.correlation }),
  ...keys(v, 'n groups'),
  block: keys(v.tests[0], 'df1 df2 f p'),
  ...keys(v.fit, 'extreme maxResidual'),
})
const factor = (v) => ({
  ...enumerate('main', v.main, (t) => keys(t, 'ss df1 df2 mse eta')),
  ...enumerate('cell', v.counts.flat(), (n, i) => ({
    n,
    mean: v.means.flat()[i],
    sd: v.deviations.flat()[i],
  })),
  ...enumerate('simple', v.simple, (s) => ({
    ...keys(s.test, 'ss df1 df2 mse f p eta'),
    ...enumerate('pair', s.pairs, (t) => keys(t, 'diff se df t p')),
  })),
})
const manova = (v) => ({
  ...enumerate('mult', v.mult.slice(1), (t) => keys(t, 'value f df1 df2 p')),
  ...enumerate('uni', v.uni, test),
})
const contrast = (c) => keys(c, 'difference se low high p')
const icc = (v) => ({
  ...enumerate('icc', v, (c) => keys(c, 'low high')),
  ...enumerate('test', v.slice(0, 2), (c) => keys(c, 'f df1 df2 p')),
})
const item = (v, k) => ({
  ...enumerate('item', v.details, (t) => keys(t, 'mean sd difficulty ' + k)),
  ...keys(v, 'itemMean tailSize n'),
})
const cfa = (v) => ({
  ...enumerate(
    'loading',
    v.loadings.filter((t) => t.se > 0),
    (t) => keys(t, 'z p'),
  ),
  low: v.fit.rmseaCI[0],
  high: v.fit.rmseaCI[1],
  ...enumerate('correlation', v.correlations, (t) => t.r),
  ...enumerate('quality', v.quality, (t) => keys(t, 'cr ave')),
  ...enumerate('htmt', v.htmt, (t) => t.value),
})
const groupT = (v) => keys(v, 'meanA meanB stdA stdB meanDiff sem cohenD r2 dfA dfB')
const pearson = (v) => keys(v, 'df r2')
const agreement = (v) => keys(v, 'observed expected')
const extract = {
  Describe: (v) => keys(v, 'sum variance range n'),
  Frequency: (v) => ({
    ...enumerate('expected', v.expected),
    ...enumerate('residual', v.residuals),
    n: v.n,
  }),
  Independence: (v) => ({
    ...enumerate('expected', v.expected.flat()),
    ...enumerate('row', v.byRow),
    ...enumerate('column', v.byColumn),
    n: v.n,
  }),
  OneSample: (v) => keys(v, 'mean std sem cohenD r2'),
  Student: groupT,
  Welch: groupT,
  Paired: (v) => keys(v, 'meanA meanB stdA stdB meanDiff stdDiff sem cohenD r2'),
  MannWhitney: (v) => keys(v, 'effect tied'),
  Wilcoxon: (v) => keys(v, 'effect zero tied'),
  Kruskal: (v) => ({ df: v.df, ...enumerate('rank', v.meanRanks) }),
  Friedman: (v) => ({ df: v.df, ...enumerate('rank', v.meanRanks) }),
  Lilliefors: (v) => keys(v, 'mean std count'),
  Levene: (v) => ({
    ...enumerate('group', v.groupsCount, (n, i) => ({
      n,
      mean: v.groupsMeanR[i],
      median: v.groupsMedianR[i],
      devMean: v.groupsMeanC[i],
      devMedian: v.groupsMedianC[i],
    })),
    dfT: v.dfT,
  }),
  ANOVA: (v) => ({
    ...keys(v, 'SSb SSw SSt MSb MSw MSt r2 cohenF dfT'),
    ...enumerate('group', v.groupsMean, (mean, i) => ({
      mean,
      n: v.groupsCount[i],
      sum: v.groupsSum[i],
    })),
    ...enumerate('pair', v.cohenD, (t) => keys(t, 'diff d')),
  }),
  WelchANOVA: (v) => enumerate('group', v.groups, (t) => keys(t, 'mean sd n v')),
  Repeated: (v) => ({
    ...keys(v.model, 'SSb MSb dfB SSsubj MSsubj dfSubj SSerror MSerror dfError'),
    sphericity: keys(v.sphericity, 'w p'),
    ...enumerate('correction', v.sphericity.corrections, (t) => keys(t, 'epsilon df1 df2 p')),
    ...enumerate('mean', v.model.groupsMean),
    ...enumerate('pair', v.pairs, (t, i) => ({
      ...keys(t, 'diff variance se t p'),
      d: v.model.cohenD[i].d,
    })),
    ...keys(v.model, 'r2 r2adj cohenF'),
  }),
  TwoWay: factor,
  Jury: factor,
  MixedANOVA: factor,
  ANCOVA: (v) => ({
    eta: v.main.eta,
    slope: test(v.slope),
    ...enumerate('group', v.means, (t) => keys(t, 'n raw value se low high')),
    ...enumerate('pair', v.pairs, contrast),
    ...enumerate('point', [...new Set(v.simple.map((t) => t.point))]),
    ...enumerate('simple', v.simple, contrast),
  }),
  MANOVA: manova,
  Grades: manova,
  Tukey: (v) => enumerate('q', v.tukey(), (t) => t.q),
  Pearson: pearson,
  PearsonLarge: pearson,
  Partial: (v) => ({ df: v.df }),
  CompareR: (v) => enumerate('group', v.groups, (t) => keys(t, 'z n')),
  SimpleOLS: (v) => ols(v),
  OLS: (v) => ols(v, true),
  Stepwise: (v) => ols(v),
  Blocks: (v) => enumerate('step', v.models, (t) => ({ ...model(t), ...keys(t, 'dfR dfE') })),
  Logistic: (v) => odds(v, true, false),
  Ordinal: (v) => odds(v, false, true),
  Multinomial: (v) => odds(v, false, false),
  ROC: (v) => ({
    ...keys(v.best, 'cutoff sensitivity specificity youden tp fp tn fn'),
    ...keys(v, 'positive negative'),
  }),
  HLM: mixed,
  LMM: mixed,
  Parallel: ({ estimates: [v] }) => ({
    ...enumerate('path', v.paths, paths),
    ...enumerate('indirect', v.indirect, paths),
    total: paths(v.total),
    standardizedIndirect: v.totalIndirect.standardized,
  }),
  Moderation: (v) => ({
    ...enumerate('slope', v.slopes, (t) => keys(t, 't p low high at')),
    ...enumerate('step', v.fit.models, model),
    deltaR2: v.fit.r2Changes[1],
    deltaF: v.fit.fChanges[1],
    deltaP: v.fit.pChanges[1],
    ...enumerate('border', v.regions.borders),
  }),
  Conditional: (v) => ({
    direct: interval(v.direct),
    ...enumerate('probe', v.conditional, (t) => ({
      at: t.at,
      slope: interval(t.slope),
      indirect: interval(t.indirect),
    })),
    ...enumerate('model', [v.a, v.b], (rows) => ({
      ...enumerate('term', rows, ([b, se, t, p]) => ({ b, se, t, p })),
      r2: rows[0][4],
      df: rows[0][5],
    })),
  }),
  ICC: icc,
  Scoring: icc,
  Kappa: (v) => ({ ...agreement(v), n: v.n }),
  Weighted: (a, b) => ({ linear: agreement(a), quadratic: agreement(b), n: a.n }),
  Items: (v) => item(v, 'discrimination'),
  Reverse: (v) => item(v, 'alphaIfDeleted'),
  EFA: (v) => ({
    df: v.df,
    p: v.pValue,
    ...enumerate('item', v.items, ([msa, h, u]) => ({ msa, h, u })),
    fit: Object.fromEntries(
      ['chiSquare', 'df', 'p', 'rmsea', 'cfi', 'tli', 'rms'].map((k, i) => [k, v.fit[0][i + 1]]),
    ),
    ...enumerate('root', v.spectrum, (t) => t[1]),
    variance: v.variance[0][0],
    proportion: v.variance[0][1],
  }),
  CFA: cfa,
  CFAml: cfa,
  FIML: cfa,
  WLSMV: cfa,
  SEM: (v) => ({
    ...enumerate('path', v.paths.concat(v.effects), (t, i) => ({
      ...keys(t, 'z p standardized'),
      low: t.ci[0],
      high: t.ci[1],
      ...(i >= 3 && { se: t.se }),
    })),
    ...enumerate('r2_', v.r2, (t) => t.r2),
    ...keys(v.fit, 'aic bic'),
  }),
  LPA: (v) => ({
    ...enumerate('mean', v.means.flat()),
    ...enumerate('sd', v.sd[0]),
    ...enumerate('count', v.counts),
    ...enumerate('average', v.average),
    sabic: v.candidates[1].sabic,
    one: keys(v.candidates[0], 'll aic bic sabic parameters'),
    parameters: v.candidates[1].parameters,
    bestK: v.bestK,
  }),
}
function flatten(row, obj, prefix = '') {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix + k
    if (v && typeof v === 'object') flatten(row, v, key + '.')
    else {
      assert(!Object.hasOwn(row, key) && Number.isFinite(v), key)
      row[key] = v
    }
  }
}
// Observe the untimed API returns without changing the measured callbacks.
export async function additional(library, data) {
  const out = {}
  const calls = []
  const capture = Object.fromEntries(
    Object.entries(library).map(([name, fn]) => [
      name,
      (...args) => {
        const result = fn(...args)
        calls.push(result)
        return result
      },
    ]),
  )
  const tests = cases(capture, data)
  for (const [id, select] of Object.entries(extract)) {
    calls.length = 0
    await tests[id].fn()
    const fits = await Promise.all(calls)
    const row = {}
    flatten(row, select(...fits.slice(id === 'Frequency' ? -1 : 0)))
    out[id] = row
  }
  return out
}
