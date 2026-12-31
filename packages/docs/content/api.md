[Home](../../../README.md) · [简体中文](zh-CN/api.md) · [Quick start (Library)](README.md#statistics-library) · [API reference](https://psychpen.leaf.place/docs/api/) · [npm](https://www.npmjs.com/package/psychpen) · [Benchmarks](benchmarks.md)

# PsychPen API reference

## Statistical methods

### Descriptive statistics and counts

| Function               | Usage                                                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `describe`             | Summarize one column with the sample size, mean, sample standard deviation and quartiles.                                                                                |
| `extendedDescriptives` | Use `percentiles` (0–100) for quantiles and `scores` for percentile ranks. Also returns the mean SE and t interval, IQR, CV, unscaled MAD, skewness and excess kurtosis. |
| `bootstrap`            | Get the estimate, standard error, bias and two-sided interval for a custom statistic. Use the percentile (default), basic or BCa method.                                 |
| `kmeans1d`             | Split one variable into `k` groups without separating ties. Labels start at 0 for the lowest group mean and follow the input order.                                      |
| `frequencies`          | Count categories in a `Map` in order of first appearance. Optional weights must be nonnegative integer counts.                                                           |
| `goodnessOfFit`        | Compare observed counts with expected proportions using Pearson’s χ². Categories have equal expected proportions unless you supply positive weights.                     |
| `binomialTest`         | Supply the event count, total and null proportion (default 0.5). Returns the observed proportion, exact p-value and Clopper–Pearson interval.                            |
| `twoProportionTest`    | Supply a pair of event counts and a pair of totals. The difference is first minus second. Continuity correction is on by default.                                        |
| `chiSquare`            | Test independence in a contingency table. For a 2 × 2 table, `association` also includes φ and Fisher’s two-sided exact p-value.                                         |
| `mcnemar`              | For paired binary outcomes, count changes in each direction separately. If neither occurs, the test returns `null`.                                                      |

### Normality and equal variances

| Function            | Usage                                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| `shapiroWilk`       | Test normality with 3–5,000 observations. The values must not all be equal.                              |
| `kolmogorovSmirnov` | Test normality with the Lilliefors correction. Requires at least five observations.                      |
| `skewnessTest`      | Test whether skewness is zero with a two-sided z test.                                                   |
| `kurtosisTest`      | Test whether excess kurtosis is zero with a two-sided z test.                                            |
| `levene`            | Compare group variances using deviations from the group mean (`'mean'`, default) or median (`'median'`). |

### Mean comparisons and rank tests

The t and Z tests compare a mean or mean difference with `mu` (default 0) at significance level `alpha` (default 0.05). The default `alternative` is `'two.sided'`. Use `'less'` or `'greater'` for a one-sided test.

| Function            | Usage                                                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `oneSampleZTest`    | Supply a sample and known population SD. Set `mu` for the null mean.                                                                           |
| `independentZTest`  | Supply two samples followed by their known population SDs. Set `mu` for the null difference.                                                   |
| `varianceTest`      | Supply a normal sample and null variance for χ², p and the variance interval.                                                                  |
| `varianceRatioTest` | Compare two independent normal samples. The first variance is the numerator. The null ratio defaults to 1.                                     |
| `medianTest`        | Pass one array per group. Handle ties with `'below'`, `'above'` or `'omit'`.                                                                   |
| `cochranQ`          | Supply one 0/1 column per condition with rows aligned by participant.                                                                          |
| `twoSampleKS`       | Compare two independent empirical distributions. Returns D, p and an exact-test flag.                                                          |
| `oneSampleTTest`    | Test the population mean against `mu`.                                                                                                         |
| `independentTTest`  | Compare two independent groups assuming equal variances. The difference is the mean of `x` minus the mean of `y`.                              |
| `welchTTest`        | Compare independent means without assuming equal variances. The test uses Welch–Satterthwaite degrees of freedom.                              |
| `pairedTTest`       | Test the mean of the paired differences `x − y`. Keep participants in the same order in both columns.                                          |
| `mannWhitney`       | Compare two independent groups using the first group’s U statistic. The third argument sets the test direction.                                |
| `signTest`          | Compare a column with a constant (default 0) or a paired column. Returns positive, negative and tied counts. With only ties, `test` is `null`. |
| `wilcoxon`          | Test paired differences `x − y` using signed ranks. Zero differences drop out. The third argument sets the test direction.                     |
| `kruskalWallis`     | Compare ranks across independent groups. Pass one array per group.                                                                             |
| `friedman`          | Compare conditions using ranks within each participant. Pass one column per condition.                                                         |

### Analysis of variance and covariance

| Function                                 | Usage                                                                                                                             |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `oneWayAnova`                            | Compare group means with one numeric outcome and one group label per observation.                                                 |
| `welchAnova`                             | For unequal variances, pass one array per group. Call `compare(i, j)` on the result for a Games–Howell comparison.                |
| `repeatedMeasuresAnova`                  | Pass one column per condition for paired comparisons. With three or more conditions, the result also includes a sphericity test.  |
| `twoWayAnova` (async)                    | Find both main effects and their interaction in `main`, and simple effects in `simple`.                                           |
| `factorialAnova` (async)                 | Pass an outcome and a record of named grouping columns. `main` contains every Type III test.                                      |
| `factorialRepeatedMeasuresAnova` (async) | Supply `within`, `samples` and optional `between`. The last factor varies fastest. Each column uses the same participant order.   |
| `mixedAnova` (async)                     | Fit one between-subjects factor and one within-subjects factor. Pass one column per occasion and one group label per participant. |
| `ancova` (async)                         | Supply covariate columns to obtain adjusted group means and tests of group differences.                                           |
| `manova` (async)                         | Test outcomes jointly (`mult`) and separately (`uni`). Add covariate columns for MANCOVA.                                         |

### Correlation

| Function                | Usage                                                                                                                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pearson`               | Get Pearson’s `r` and a two-sided p-value from at least three pairs. The Fisher confidence interval requires four or more pairs.                      |
| `PearsonCorrTest.pairs` | Import `PearsonCorrTest` from `psychpen/correlation`. Pass complete columns to iterate over tests for all pairs with zero-based indices `i < j`.      |
| `pointBiserial`         | Pass scores and a 0/1 column for Pearson inference, counts and means in code order.                                                                   |
| `phiCorrelation`        | Supply two 0/1 columns for signed φ, the table, Pearson χ² and a two-sided Fisher test.                                                               |
| `spearman`              | Get Spearman’s `rho` and a two-sided p-value. Ties receive average ranks.                                                                             |
| `kendallW`              | Pass one column per rater in matching target order for W, mean ranks and the tie-corrected Friedman test.                                             |
| `kendall`               | Compute Kendall’s τ-b from at least two pairs. The two-sided p-value is exact for fewer than 50 pairs without ties.                                   |
| `partialCorrelation`    | Estimate the correlation between two variables after controlling for one or more other variables, one per column.                                     |
| `compareCorrelations`   | Compare two independent correlations using Fisher’s z. Supply two paired columns per group. The difference is the first group’s r minus the second’s. |

### Regression and mixed models

| Function                     | Usage                                                                                                                                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `linearRegression`           | Supply one array per predictor in the same row order. Coefficients start with the intercept. Use `calc` for predictions and `diagnostics` for HC3 standard errors and influence measures.                          |
| `hierarchicalRegression`     | Add predictors one block at a time. Each step yields a model in `models` and a gain in R² in `r2Changes`.                                                                                                          |
| `stepwiseRegression`         | Select predictors in both directions (`'both'`, default), forward (`'forward'`) or backward (`'backward'`). The default p-value threshold is .05.                                                                  |
| `logisticRegression` (async) | The default binary model treats the second level as the event. Set `kind` to `'ordinal'` or `'multinomial'` for other outcomes. Categories follow ascending order unless you specify `levels`.                     |
| `roc`                        | Code events as 1 and controls as 0. The result includes the AUC, its DeLong standard error and the cutoff that maximizes Youden’s J.                                                                               |
| `linearMixedModel`           | Fit a random intercept per `group`. Use `randomSlope` to select a column in `fixed` by index and `ar1Time` for AR(1) observation times. Results include fixed effects, variance components and the null-model ICC. |

### Mediation and moderation

| Function             | Usage                                                                                                                                                                      |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mediation`          | Estimate direct, indirect and total effects. Set `bootstrap` to the number of resamples for percentile confidence intervals.                                               |
| `multipleMediation`  | Fit parallel mediators by default. Set `serial: true` for a chain or supply `group` to compare effects across groups.                                                      |
| `moderation`         | Estimate simple slopes at selected moderator values. Continuous moderators also allow Johnson–Neyman regions of significance.                                              |
| `moderatedMediation` | Use `stage` to moderate the path from X to M (`'first'`, default) or M to Y (`'second'`). Compare conditional indirect effects and check the index of moderated mediation. |

### Reliability and agreement

| Function        | Usage                                                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `itemAnalysis`  | Pass one column per item and set score limits with `lower` and `upper`. List reverse-scored items in `reverse`, counting from 0. |
| `cronbachAlpha` | Compute raw Cronbach’s α from item columns after reverse scoring.                                                                |
| `omegaTotal`    | Estimate total ω (`value`) and identify each item’s scoring direction (`keys`).                                                  |
| `testRetest`    | Estimate test–retest reliability by correlating the same participants’ scores on two occasions.                                  |
| `splitHalf`     | Apply the Spearman–Brown correction to the correlation between the two halves of a test.                                         |
| `icc`           | Pass one column per rater. Results give ICC models 1–3 for single ratings, then models 1–3 for average ratings.                  |
| `kappa`         | Measure agreement between two raters. Keep categories in the same order across rows and columns of the count table.              |

### Factor analysis, structural equations and latent profiles

| Function                 | Usage                                                                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `efa`                    | Pass one column per item. Set `factors` or let parallel analysis choose the factor count. In `loadings`, rows are items and columns are factors.      |
| `tuckerCongruence`       | Match factor order and signs and compare loadings on the same items in the same order.                                                                |
| `cfa`                    | Check model fit, factor loadings and measurement quality. Supply `group` to test measurement invariance.                                              |
| `sem`                    | Map each outcome to its list of predictors. Omit `factors` for path analysis with observed variables only.                                            |
| `longitudinalInvariance` | Test invariance across waves in one joint model for repeated measurements.                                                                            |
| `secondOrderInvariance`  | Test item and first-order factor constraints separately and compare second-order means across groups.                                                 |
| `fitMimic`               | Regress factors on observed covariates and test direct effects on selected items for uniform DIF.                                                     |
| `fitLatentInteraction`   | Estimate simple slopes and conditional indirect effects with matched product indicators.                                                              |
| `measurementModel`       | Build a `SemModel` for first-order, second-order, bifactor, method factor or MTMM analysis.                                                           |
| `fitMeasurement`         | Fit a measurement model and inspect total and subscale reliability, factor quality and applicable validity indices.                                   |
| `fitEsem`                | Fit an exploratory block and optional outcome regression jointly. Read rotated loadings, slopes and their standard errors.                            |
| `fitSem`                 | Fit a single-group `SemModel` with parameter constraints. Inspect estimates, derived effects, Wald tests and diagnostics.                             |
| `compareSem`             | Fit competing models to the same data. Read each fit in `models` and pairwise changes and eligible difference tests in `comparisons`.                 |
| `latentProfiles`         | Pass one column per indicator. Class labels in `membership` start at 1. Each row of `posterior` lists one person’s class probabilities in that order. |

Pass `cfa` and `sem` an array of records, one per participant. List each factor’s items in `factors`. Both functions default to MLR and drop records with missing values in any model variable. For continuous data with ML or MLR, use `missing: 'fiml'` to retain partial records.

- In single-group CFA, the first item sets each factor’s scale. With listwise deletion, single-group ML and MLR fit covariances only by default. Set `meanStructure: true` to estimate item intercepts as well. Multigroup ML and MLR models and all FIML models include a mean structure.
- With `estimator: 'WLSMV'`, omit `meanStructure` because the model estimates item thresholds. Single-group CFA uses Delta parameterization. Multigroup CFA uses Theta and initially fixes factor variances at 1. WLSMV uses complete rows. In SEM, supply ordinal indicators, ordinal outcomes or both.
- In SEM results, read regression paths in `paths` and indirect and total effects in `effects`. For bootstrap confidence intervals, use ML and set `bootstrap` to an integer from 100 to 10,000. The default of 0 disables resampling. Match intervals to paths or effects by `kind` and `nodes`.

#### Explore a scale

Pass `explore` the HS1939 records with complete values for `x1` through `x6`. The example targets near-zero cross-loadings for both sets of items. With `rotation: 'target'`, specify k factors and at least k − 1 independent targets per column. Use `null` for untargeted loadings. Omitting the rotation method selects Oblimin.

```js
import { efa } from 'psychpen/factors'

function explore(rows) {
  const items = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6'].map((key) => rows.map((r) => r[key]))
  return efa(items, {
    factors: 2,
    rotation: 'target',
    target: [
      [null, 0],
      [null, 0],
      [null, 0],
      [0, null],
      [0, null],
      [0, null],
    ],
    retention: ['map', 'ekc', 'vss'],
    scores: 'regression',
    bootstrap: 500,
    seed: 2026,
  })
}
```

- Set `ordinal: true` for all ordinal items. For mixed data use `ordinalItems` instead, for example `[0, 3]` for ordinal items in columns one and four and continuous items elsewhere. In either case `parallel: 'permutation'` preserves each item’s distribution and re-estimates correlations. Check `correlationMatrix` and `parallel.valid`.
- `retention` reports separate recommendations from MAP, EKC and VSS. Set `vssMax` to limit the VSS search. In `diagnostics`, factor numbers start at 1. Complexity is (Σλ²)² / Σλ⁴, `gap` is the difference between the two largest absolute loadings and the `crossLoading` threshold defaults to .30. Read one item per row in `scores.weights` and one participant per row in `scores.values`. For Bartlett scores use `scores: 'bartlett'`.
- Set `bootstrap` to 10–10,000 draws. The default `confidence` is .95. Check `admissible`, `valid` and `failures` before reading `lower`, `upper`, mean `congruence` by factor and the proportion retaining the same `primary` factor by item. Passing numeric loadings in `reference` gives the same comparison as `tuckerCongruence(reference, result.loadings)`. Its `order` is zero-based and `aligned` applies the matched column order and signs.

#### Measurement models and reliability

`fitMeasurement` and `fitEsem` use complete rows in one group, defaulting to MLR. ML also accepts sample moments. Pass the individual HS1939 records to `analyze`. Of the 500 first-order CFA draws, 497 are usable. The first item set has standardized composite reliability .626 with a 95% percentile interval of [.552, .695].

```js
import { compareSem, fitEsem, fitMeasurement, measurementModel } from 'psychpen/sem'

function analyze(rows) {
  const factors = {
    visual: ['x1', 'x2', 'x3'],
    text: ['x4', 'x5', 'x6'],
    speed: ['x7', 'x8', 'x9'],
  }
  const cfa = fitMeasurement(rows, {
    kind: 'cfa',
    factors,
    estimator: 'ML',
    bootstrap: 500,
    seed: 2026,
  })
  const higher = measurementModel({ kind: 'secondOrder', factors, estimator: 'ML' })
  const comparison = compareSem(rows, [cfa.model, higher])
  const esem = fitEsem(rows, {
    items: Object.values(factors).flat().slice(0, 8),
    factors: 3,
    outcome: 'x9',
    estimator: 'ML',
  })
  return { validity: cfa.validity, comparison, esem }
}
```

- `fitMeasurement` returns the expanded `model`, the SEM `fit` and `validity`. If `fit.diagnostics.identified` or `fit.diagnostics.proper` is false, `validity` is `undefined`. Add `residuals: [['x1', 'x2']]` to estimate a residual covariance. Choose `estimator: 'WLSMV'` for ordinal items.
- In `validity.total` and `validity.factors`, `cr` uses standardized items and `rawCr` uses original continuous item units. WLSMV results refer to latent responses only. First-order item sets in CFA and second-order models also have `ave` and `validity.htmt`. With individual data, set `bootstrap` to 100–10,000. At least 90% usable draws are required for the applicable 95% intervals in `crCI`, `aveCI` and `ci` for each HTMT.
- For `kind: 'bifactor'`, list only the specific factors in `factors`. Set `general` to name the general factor (G by default). Inspect `omegaH`, `ecv`, `puc` and item-level `iecv` under `validity.general` and `omegaHS` for each subscale. Factor quality indices include `fd` and, where applicable, `h`.
- `fitEsem` uses continuous indicators. An optional continuous `outcome` comes last in diagnostic matrices. Varimax is the default. For bifactor-ESEM set `rotation: 'biquartimin'` and include the general factor in `factors`. Both rotations are orthogonal. Read loadings and slopes in original units in `parameters`.

In the expanded second-order model, `G: []` in `factors` declares a factor with no direct items. Use `scaling: 'variance'` and give at least three first-order factors a regression on G in `terms`, for example `{ lhs: 'visual', op: '~', rhs: 'G' }`.

This design assigns the same items by trait and by method. Each method measures all three traits. Methods may correlate. For independent method factors use `kind: 'method'`, which also allows `methods` to cover just the affected subset of items.

```js
const mtmm = measurementModel({
  kind: 'mtmm',
  factors: { A: ['a1', 'a2', 'a3'], B: ['b1', 'b2', 'b3'], C: ['c1', 'c2', 'c3'] },
  methods: { self: ['a1', 'b1', 'c1'], parent: ['a2', 'b2', 'c2'], teacher: ['a3', 'b3', 'c3'] },
})
```

#### Measurement invariance and differential item functioning

Pass the HS1939 records to `checkItems`. The first model lets the intercept of x6 vary by school, keeping x4 and x5 as anchors. The second tests a higher-order structure across schools. The third checks whether x1 predicts x5 at a given level of the text factor.

```js
import { cfa, secondOrderInvariance, fitMimic } from 'psychpen/sem'

function checkItems(rows) {
  const text = ['x4', 'x5', 'x6']
  const groups = { group: 'school', referenceGroup: 'Pasteur', estimator: 'ML' }
  const partial = cfa(rows, {
    ...groups,
    factors: { text },
    invariance: 'scalar',
    release: [{ group: 'Grant-White', item: 'x6', parameter: 'intercept' }],
  })
  const higher = secondOrderInvariance(rows, {
    ...groups,
    factors: { visual: ['x1', 'x2', 'x3'], text, speed: ['x7', 'x8', 'x9'] },
  })
  const mimic = fitMimic(rows, {
    estimator: 'ML',
    factors: { text },
    causes: ['x1'],
    dif: [{ item: 'x5', cause: 'x1' }],
  })
  return { partial, higher, mimic }
}
```

- Set `referenceGroup` to a group label as a string. By default the first sorted group is the reference. Specify each exception in `release` by nonreference group and item. Use `loading`, `intercept` or `residual`. For ordinal CFA use `parameter: 'threshold', threshold: 2` for the second threshold. Omit the number to free all thresholds. Retain at least two anchors per factor in each group.
- In `pairwiseMeans`, `estimate` is the latent mean in `group` minus that in `against`. Check `level` for full or partial scalar invariance. `standardized.estimate` divides the difference by the reference factor SD (`referenceSD`).
- `secondOrderInvariance` uses complete rows. Choose ML or MLR for continuous items and WLSMV for ordinal items. In `release`, `item` can also name a first-order factor. Only items have thresholds. Check `invariance` before interpreting `pairwiseMeans`. In HS1939, requiring the first-order intercepts to be equal worsens fit (Δχ²(2) = 40.50, p < .001), so the second-order mean comparison warrants caution.
- `fitMimic` uses complete rows. Inspect `effects` for factor regressions and `anchors` for the items without a direct path from each cause. `dif` includes Holm-adjusted p-values. `difference`, when available, tests all specified direct paths against zero.

For repeated measurement, use one complete row per person and match at least three items by position within each factor. Choose ML or MLR for continuous items, WLSMV for ordinal items. The example pairs a1 with b1 and frees the posttest intercept of b3. Read adjacent comparisons in `steps` and latent changes in `pairwiseMeans`.

```js
import { longitudinalInvariance } from 'psychpen/sem'

function change(rows) {
  return longitudinalInvariance(rows, {
    waves: { pre: { F: ['a1', 'a2', 'a3'] }, post: { F: ['b1', 'b2', 'b3'] } },
    reference: 'pre',
    release: [{ item: 'b3', parameter: 'intercept' }],
  })
}
```

#### Path constraints and indirect effects

With HS1939, constrain only the direct path x1 → x9 across schools and contrast two indirect routes within each school.

```js
import { sem } from 'psychpen/sem'

function compareRoutes(rows) {
  return sem(rows, {
    group: 'school',
    equations: { x4: ['x1'], x5: ['x1'], x9: ['x4', 'x5', 'x1'] },
    equalPaths: [[['x1', 'x9']]],
    indirectContrasts: [{ first: ['x1', 'x4', 'x9'], second: ['x1', 'x5', 'x9'] }],
  })
}
```

- Each block in `equalPaths` equates at least two unstandardized coefficients. Enter `[from, to]` for all groups or `[from, to, group]` for one. A coefficient may appear only once. The main estimates include the constraints. `likelihoodRatio` compares the joint restrictions to the free model. `pathTests` gives each block’s Wald test and differences from its first coefficient in the free model.
- `contrasts` subtracts `second` from `first` for routes with the same endpoints. To compare groups, supply both `firstGroup` and `secondGroup`. In `paths`, `effects` and `contrasts`, read `standardized`, `standardizedSE` and `standardizedCI` for fully standardized estimates and delta-method inference. ML resampling adds intervals for unstandardized differences in `bootstrap.contrasts`.
- For a binary or ordinal observed outcome use `sem(rows, { estimator: 'WLSMV', equations: { y: ['x'] }, orderedOutcomes: ['y'], group: 'g' })`. Omit `group` for a single sample. Interpret slopes on the underlying response scale.

#### Latent moderation

The example tests moderation of X → m. Use MLR (default) or ML with complete continuous observations for the two indicator sets, m and y. The moderator values use centered marker units. Read the simple slopes and conditional indirect effects in `probes` and the change in the indirect effect per unit of W in `index`.

```js
import { fitLatentInteraction } from 'psychpen/sem'

function probe(rows) {
  return fitLatentInteraction(rows, {
    factors: { X: ['x1', 'x2', 'x3'], W: ['w1', 'w2', 'w3'] },
    predictor: 'X',
    moderator: 'W',
    mediator: 'm',
    outcome: 'y',
    stage: 'first',
    values: [-1, 0, 1],
  })
}
```

Omit `mediator` and `stage` for simple moderation. For moderation of M → y, add a latent M to `factors` and set `mediator: 'M', stage: 'second'`. Each factor in the product needs the same number of indicators, at least three.

#### Custom models

`fitSem(data, model)` and `compareSem(data, models)` accept one record per participant. Both use listwise deletion and default to MLR. To use a covariance matrix, select ML and supply `variables`, `covariance` and the sample size `n`. The default divisor is `n − 1`. Set `divisor: 'n'` for covariances already divided by `n`. Include `means` in the same variable order for a mean structure.

This path model estimates an indirect effect of 0.30 and a total effect of 0.40. The Wald test assesses whether the direct path is zero. The second model fixes that path at zero for a likelihood-ratio test.

```js
import { compareSem, fitSem } from 'psychpen/sem'

const data = {
  variables: ['x', 'm', 'y'],
  covariance: [
    [4, 2, 1.6],
    [2, 4, 2.6],
    [1.6, 2.6, 4],
  ],
  n: 201,
}
const paths = [
  { lhs: 'm', op: '~', rhs: 'x', label: 'a' },
  { lhs: 'y', op: '~', rhs: 'm', label: 'b' },
]
const direct = { lhs: 'y', op: '~', rhs: 'x' }
const full = {
  name: 'M1',
  estimator: 'ML',
  terms: [...paths, { ...direct, label: 'c' }],
  defined: { indirect: 'a*b', total: 'a*b+c' },
  wald: ['c'],
}
const reduced = {
  name: 'M2',
  estimator: 'ML',
  terms: [...paths, { ...direct, fixed: 0 }],
}
const result = fitSem(data, full)
console.log(result.defined, result.wald)
console.log(compareSem(data, [full, reduced]).comparisons)
```

To require the direct and indirect effects to be equal during estimation, use `fitSem(data, { ...full, constraints: { c: 'a*b' } })`. ML and MLR allow acyclic formulas over free parameter labels. Omit `start` on the dependent parameter. The fitted c in `constraints` and the indirect effect in `defined` both equal 0.226. A formula in `defined` alone leaves the fit unchanged.

Expressions can refer to free parameter labels and earlier definitions. Use numbers, parentheses and `+`, `-`, `*`, `/`. `defined` returns estimates, delta-method standard errors and 95% intervals. `wald` jointly tests that all listed expressions equal zero. Read the rows and columns of `diagnostics.implied`, `diagnostics.residuals` and `diagnostics.standardizedResiduals` in `result.variables` order.

### Power and multiple testing

| Function        | Usage                                                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `adjustPValues` | Adjust p-values for multiple tests with `'bonferroni'`, `'holm'` or `'BH'`. The default `'none'` keeps the original values. |
| `power` (async) | Estimate sample size, power or the minimum detectable effect for the [selected design and mode](#power-and-sample-size).    |

## Figure statistics

See the [plot guide](plots.md) to draw these charts in the app.

| Function                            | Usage                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `meanSummary`                       | Get the sample size, mean and sample standard deviation. With one observation, `sd` is `undefined`.                                                                                                                                                                                                                                                                                |
| `meanError`                         | Get the error bar half-width for a two-sided 95% t interval (`'ci'`), one standard error (`'se'`) or a positive multiple of the SD. A zero multiplier, fewer than two observations or a missing SD gives `undefined`.                                                                                                                                                              |
| `boxSummary`                        | Read the lower whisker, Q1, median, Q3 and upper whisker in order from `box`. Values beyond the whiskers appear in `outliers`.                                                                                                                                                                                                                                                     |
| `histogram`                         | Each bin has bounds (`lower`, `upper`), a frequency (`count`) and a density (`density`). Set either `bins` or `width` for up to 200 bins. Automatic binning uses Freedman–Diaconis, Sturges for zero IQR and one bin for constant values.                                                                                                                                          |
| `densityCurve`                      | Get the bandwidth and coordinates of a Gaussian kernel density curve. The default bandwidth uses the sample SD and interquartile range. For constant data, supply a positive bandwidth.                                                                                                                                                                                            |
| `quantilePairs`                     | Choose 4–1,000 quantile pairs for a Q–Q plot. The reference line passes through the quartiles. Use `null` on one axis for standard normal quantiles and `scale` to standardize the samples.                                                                                                                                                                                        |
| `likertSummary`                     | Get the score, count, proportion and centered bar endpoints for each response level. Use 2–9 consecutive integer scores, default 1–5.                                                                                                                                                                                                                                              |
| `fitTrend`                          | Fit a line (`'linear'`, default), a quadratic (`'polynomial'`), a logarithmic curve (`'logarithmic'`) or an exponential curve (`'exponential'`, fitting log Y with weights Y). Results include coefficients, origins `x0` and `y0`, and `predict`. Only linear fits with at least three observations give pointwise 95% confidence intervals for the mean response via `interval`. |
| `LinearRegressionOne.slopeInterval` | Import the class from `psychpen/regression`. This method returns a two-sided t interval for the slope (default α = .05) or `undefined` for a perfect fit.                                                                                                                                                                                                                          |

## Power and sample size

All three modes of `power` require a study design (`kind`) and significance level (`alpha`).

| Quantity                           | `mode`          | Required inputs                                |
| ---------------------------------- | --------------- | ---------------------------------------------- |
| Minimum sample size `n`            | `'size'`        | Effect size `effect` and target power `target` |
| Power `power`                      | `'power'`       | Effect size `effect` and sample size `number`  |
| Minimum detectable effect `effect` | `'sensitivity'` | Target power `target` and sample size `number` |

For independent t tests and ANOVA, `number`, `n` and the recruitment target `recruit` are per group. When estimating sample size, enter expected attrition as a percentage in `loss`.

## Message language

Messages default to English. Set the language separately in each Worker with [`setMessageLanguage`](https://psychpen.leaf.place/docs/api/functions/locale.setMessageLanguage/).
