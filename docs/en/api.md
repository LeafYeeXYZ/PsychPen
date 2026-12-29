[Home](../../README.md) · [简体中文](../api.md) · [API reference](https://psychpen.leaf.place/docs/en/api/) · [npm](https://www.npmjs.com/package/psychpen) · [Benchmarks](benchmarks.md)

# PsychPen library examples

Install with `npm install psychpen`. Use Node.js 20+ or a browser with ES2023 support. Import from `psychpen` or append a module name from the table, such as `psychpen/correlation`.

```js
import { spearman, linearRegression } from 'psychpen'

const x = [1, 2, 3, 4, 5]
const y = [1, 3, 2, 5, 4]
const { rho, p } = spearman(x, y)
const model = linearRegression(x, y)

console.log(rho, p, model.r2)
console.log(model.calc([6]))
```

## Inputs and results

- Each numeric variable is a `number[]`. Pass multiple predictors as `[x1, x2]`. Match observations by index. Independent samples can have different lengths.
- Supply finite numbers. Drop incomplete pairs together. CFA and SEM accept arrays of records and use listwise deletion by default. For continuous data with ML or MLR, use `missing: 'fiml'` to retain partial records.
- Predictor and item indices start at zero. Group labels are strings or numbers. Logistic regression uses ascending order unless you specify `levels`.
- The t-test defaults are `{ mu: 0, alpha: 0.05, alternative: 'two.sided' }`. Use `'less'` or `'greater'` for one-sided tests. Results use unrounded numbers. Intervals list the lower bound first.
- The `?` suffix indicates an optional argument. Calls with `await` return a Promise. Run large synchronous models in a Worker to keep a browser interface responsive. Diagnostic messages default to English. Use `setMessageLanguage('zh')` to change them in the current thread.

## Methods

| Module          | Call                                                          | Inputs and results                                                                                                                             |
| --------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `descriptive`   | `describe(x)`                                                 | Sample size, missing-free numeric summaries, quartiles, mean and sample SD.                                                                    |
| `descriptive`   | `kmeans1d(x, k)`                                              | Since 3.25.0. Returns group labels in input order, with 0 for the lowest group. Equal values stay together.                                    |
| `categorical`   | `frequencies(labels, counts?)`                                | Returns a Map in order of first occurrence. Counts are nonnegative integers.                                                                   |
| `categorical`   | `goodnessOfFit(counts, weights?)`                             | Pearson goodness of fit. Expected proportions default to equal weights.                                                                        |
| `categorical`   | `chiSquare(table)`                                            | Tests independence. For 2 × 2 tables, association includes φ and the two-sided Fisher p-value.                                                 |
| `categorical`   | `mcnemar(b, c)`                                               | Enter the two discordant counts. Returns null if both are zero.                                                                                |
| `tests`         | `oneSampleTTest(x, options?)`                                 | Use mu for the null mean. Default 0.                                                                                                           |
| `tests`         | `independentTTest(a, b, options?)`                            | Pooled variance. The difference is mean(a) − mean(b).                                                                                          |
| `tests`         | `pairedTTest(x, y, options?)`                                 | Tests the mean of x − y. Keep participants in the same order.                                                                                  |
| `tests`         | `welchTTest(a, b, options?)`                                  | Unequal variances with Welch–Satterthwaite degrees of freedom.                                                                                 |
| `tests`         | `shapiroWilk(x)`, `kolmogorovSmirnov(x)`                      | Normality tests. Shapiro–Wilk accepts 3–5,000 values.                                                                                          |
| `tests`         | `kurtosisTest(x)`, `skewnessTest(x)`                          | Standardized tests of kurtosis and skewness.                                                                                                   |
| `tests`         | `levene(y, group, center?)`                                   | Use mean or median for the group center.                                                                                                       |
| `anova`         | `oneWayAnova(y, group)`                                       | One numeric outcome and one group label per observation.                                                                                       |
| `anova`         | `welchAnova([a, b, c])`                                       | Independent group samples. Use compare(i, j) for Games–Howell.                                                                                 |
| `anova`         | `repeatedMeasuresAnova(waves)`                                | One column per condition. Returns pairs and, for three or more waves, sphericity results.                                                      |
| `anova`         | `await twoWayAnova(y, groupA, groupB)`                        | Main effects and interaction in main, simple effects in simple.                                                                                |
| `anova`         | `await mixedAnova(waves, group)`                              | One between-subjects factor, one within-subjects factor.                                                                                       |
| `anova`         | `await ancova(y, group, [x])`                                 | Covariate-adjusted group means and tests.                                                                                                      |
| `anova`         | `await manova([y1, y2], group, controls?)`                    | Multivariate tests in mult and univariate tests in uni. Add covariates for MANCOVA.                                                            |
| `ranks`         | `mannWhitney(a, b)`, `wilcoxon(x, y)`                         | Independent U and paired signed-rank tests. The optional third argument sets the alternative.                                                  |
| `ranks`         | `kruskalWallis(groups)`, `friedman(waves)`                    | Use separate samples for Kruskal–Wallis and paired columns for Friedman.                                                                       |
| `correlation`   | `pearson(x, y)`, `spearman(x, y)`                             | Read r or rho and p. Spearman assigns average ranks for ties.                                                                                  |
| `correlation`   | `partialCorrelation(x, y, [z])`                               | Partial r controlling for one or more columns.                                                                                                 |
| `correlation`   | `compareCorrelations([x1, y1], [x2, y2])`                     | Fisher z comparison of independent correlations, first minus second.                                                                           |
| `regression`    | `linearRegression(x, y)`, `linearRegression([x, z], y)`       | Intercept first, then slopes in predictor order. Use calc([x0, z0]) to predict and diagnostics() for HC3 and influence measures.               |
| `regression`    | `hierarchicalRegression([[x], [z, w]], y)`                    | Enter predictor blocks in order. Read models and r2Changes.                                                                                    |
| `regression`    | `stepwiseRegression([x, z], y, method?, threshold?)`          | Choose forward, backward or both. Default is both at .05.                                                                                      |
| `logistic`      | `await logisticRegression([x, z], group, options?)`           | The second level is the binary event. Use kind and levels for ordinal or multinomial models.                                                   |
| `logistic`      | `roc(scores, events, options?)`                               | Code events as 1, controls as 0. Returns AUC, DeLong SE and Youden cutoff.                                                                     |
| `mediation`     | `mediation(x, m, y, options?)`                                | Returns direct, indirect and total effects. Set bootstrap for percentile intervals.                                                            |
| `mediation`     | `multipleMediation(x, [m1, m2], y, options?)`                 | Parallel by default. Set serial to true for ordered paths or group for contrasts.                                                              |
| `regression`    | `moderation(x, w, y, options?)`                               | Returns simple slopes and Johnson–Neyman regions for continuous moderators.                                                                    |
| `mediation`     | `moderatedMediation(x, m, y, w, options?)`                    | Set stage to first or second. Read the index and conditional indirect effects.                                                                 |
| `mixed`         | `linearMixedModel(y, id, options?)`                           | Random intercept by ID. Options include fixed, randomSlope, ar1Time and method. Returns fixed effects, variance components and null-model ICC. |
| `reliability`   | `icc(ratings)`, `kappa(table, weight?)`                       | ICC returns single then average measures for models 1, 2 and 3. Kappa uses the same category order in both margins.                            |
| `reliability`   | `itemAnalysis(items, { lower, upper, reverse })`              | Supply the scale bounds and optional zero-based reverse item indices.                                                                          |
| `reliability`   | `testRetest(x, y)`, `splitHalf(x, y)`, `cronbachAlpha(items)` | Returns a coefficient. Split-half uses the Spearman–Brown correction.                                                                          |
| `factors`       | `omegaTotal(items, factors?)`                                 | Read value for total ω and keys for item directions.                                                                                           |
| `factors`       | `efa(items, options?)`                                        | One column per item. Set factors or use parallel analysis. Loadings are arranged by item and factor.                                           |
| `sem`           | `cfa(rows, { factors, estimator })`                           | Returns fit, loadings and measurement quality. Add group to test invariance.                                                                   |
| `sem`           | `sem(rows, { equations, factors })`                           | Each equation maps one outcome to its predictors. Omit factors for observed-variable path analysis.                                            |
| `profiles`      | `latentProfiles([x, y], options?)`                            | Each posterior row follows the displayed class order. Membership starts at 1.                                                                  |
| `power`         | `await power(options)`                                        | Solve for size, power or sensitivity. Independent tests and ANOVA return n per group.                                                          |
| `distributions` | `adjustPValues(p, method)`                                    | Choose bonferroni, holm, BH or none.                                                                                                           |

## Figure statistics

Use the unrounded results in Node.js or a browser. The [plot guide](plots.md) shows the same quantities in the app.

```ts
import { histogram, meanSummary, meanError } from 'psychpen/descriptive'
import { fitTrend } from 'psychpen/regression'

const x = [1, 2, 3, 4, 5]
const y = [1, 3, 2, 5, 4]
const { n, mean, sd } = meanSummary(y)
const half = meanError(n, sd, 'ci')
const counts = histogram(y, { bins: 2 }).map((bin) => bin.count) // [2, 3]
const fit = fitTrend(x, y)
const predicted = fit.predict(3) // 3
const interval = fit.interval(3)
```

| Function                                              | Result                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `meanSummary(x)`, `meanError(n, sd, kind)`            | Sample size, mean, sample SD and error bar half-width. Use `'ci'` for a two-sided 95% t interval, `'se'` for one SE or a positive SD multiplier. A zero multiplier, n < 2 or an absent SD gives `undefined`.                                                                                                            |
| `boxSummary(x)`                                       | The `box` array holds lower whisker, Q1, median, Q3 and upper whisker. Values beyond the whiskers appear in `outliers`.                                                                                                                                                                                                 |
| `histogram(x, options?)`                              | Returns `lower`, `upper`, `count` and `density` per bin. Automatic bins use Freedman–Diaconis, Sturges when the IQR is zero and a single bin for a constant sample. Supply either `bins` or `width`, up to 200 bins.                                                                                                    |
| `densityCurve(x, bandwidth?)`                         | Returns a Gaussian kernel bandwidth and coordinates. The default bandwidth uses the sample SD and IQR. A constant sample requires a positive bandwidth.                                                                                                                                                                 |
| `quantilePairs(x, y, count, scale)`                   | Returns 4–1,000 pairs and quartile reference points. Use `null` for a standard normal axis. Set `scale` to standardize the samples.                                                                                                                                                                                     |
| `likertSummary(x, first?, levels?)`                   | Scores, counts, proportions and centered segment limits. The default is 1–5. Choose 2–9 consecutive integer levels.                                                                                                                                                                                                     |
| `fitTrend(x, y, method?)`                             | Choose `linear` (default), `logarithmic`, `exponential` or `polynomial` (quadratic). Returns coefficients, numeric origins `x0` and `y0`, and a predictor. Exponential fits use Y weights for log Y. Only a linear fit with n > 2 supplies a pointwise 95% confidence interval for the mean response via `interval(x)`. |
| `new LinearRegressionOne(x, y).slopeInterval(alpha?)` | Import from `psychpen/regression`. Returns a two-sided t interval for the slope at α = .05 by default, or `undefined` for a perfect fit.                                                                                                                                                                                |

## Models and sample size

Here, each record in `rows` contains M1–M3, E1–E3, x, m and y. The first item sets the scale of each factor in single-group CFA. WLSMV uses Delta for single-group CFA and Theta with unit factor variances for identification in multigroup CFA. The path model regresses m on x and y on both x and m.

```ts
import { power } from 'psychpen/power'
import { cfa, sem } from 'psychpen/sem'

const measurement = cfa(rows, {
  factors: { motivation: ['M1', 'M2', 'M3'], engagement: ['E1', 'E2', 'E3'] },
  estimator: 'MLR',
})
const paths = sem(rows, {
  equations: { m: ['x'], y: ['x', 'm'] },
  estimator: 'ML',
  bootstrap: 1000,
  seed: 2026,
})
const plan = await power({
  kind: 'correlation',
  mode: 'size',
  effect: 0.3,
  target: 0.8,
  alpha: 0.05,
})

console.log(measurement.fit.cfi, paths.effects, plan.n) // n = 85
```

Single-group CFA with ML or MLR and listwise deletion fits covariances only by default. Set `meanStructure: true` to estimate item intercepts as well. Multigroup ML and MLR models and FIML require a mean structure. WLSMV uses thresholds, so omit this option.

CFA and SEM default to MLR. Use WLSMV for ordinal indicators. SEM bootstrapping uses ML with 100–10,000 draws or 0 to turn it off. Read regression paths in `paths` and indirect and total effects in `effects`. Bootstrap intervals identify each path or effect by `kind` and `nodes`.

## Run the full example suite

From the repository root, run the commands below to install the tarball in a temporary directory, exercise [all 48 methods and power analysis](../../tests/packageExamples.mjs) and compile the [standalone TypeScript example](../../tests/packageConsumer.mts).

```sh
pnpm install --frozen-lockfile
pnpm run test:package
```
