# Structural equation modeling (SEM)

**Path analysis and SEM** uses equations to estimate direct and indirect effects and compare paths across groups. **Custom models and diagnostics** accepts JSON specifications for parameter constraints, model comparisons, measurement invariance, latent interactions and complex measurement models.

## Path analysis and SEM

Specify one equation per outcome, with no cycles. For example, two equations test whether study habits mediate the association between motivation and engagement.

- Study habits ← motivation
- Engagement ← motivation + study habits

Use the three observed scores directly for path analysis. For latent constructs, assign at least two indicators per factor. The first loading is fixed at 1. Two indicators alone may leave a factor unidentified. Predictors can correlate. The model also allows correlated residuals between indicators or between endogenous variables.

Continuous models default to MLR and listwise deletion. ML and full information maximum likelihood (FIML) for missing data are also available. The report separates direct, specific indirect, combined indirect and total effects. With zero degrees of freedom, overall fit cannot test the model. Interpret the path and effect estimates and their intervals.

### Compare paths and indirect effects

Multigroup analysis tests joint equality of all structural paths by default and compares each unstandardized coefficient with its counterpart in the first group. The model assumes equal loadings for continuous indicators and equal loadings and thresholds for ordinal indicators. [Multigroup CFA](cfa.md#multigroup-measurement-invariance) can test these assumptions.

- **Path equality constraints** can apply to selected paths and groups. Each unstandardized coefficient can belong to only one set. Main estimates come from the constrained model. A joint test compares it with the free model. Wald tests evaluate each set in the free model.
- **Specific indirect effect contrasts** subtract route B from route A. Routes must share both endpoints. Leave both groups blank to compare within each group, or specify both to compare across groups, including the same route in different groups.
- **Fully standardized effects** use the model-implied predictor and outcome SDs. Delta-method intervals include parameter covariances and uncertainty in the estimated SDs.
- **Bootstrap percentile intervals** use original units and require ML. The default is off (0 draws). For 100 to 10,000 draws, resampling uses whole rows with replacement within groups. Below 90% usable draws, only the count is reported.

### Ordinal indicators and outcomes

WLSMV uses complete rows. Code each indicator and each column selected under **Ordinal or binary outcomes** with 2 to 8 ordered numeric categories, identical across groups. Other observed variables enter as continuous. For a binary exogenous predictor with equal counts in a group, WLSMV uses its observed variance in that group and estimates its mean and covariances.

**Slopes for ordinal outcomes** describe the underlying continuous response. They do not measure changes in category probabilities. Its residual variance is fixed at 1 and thresholds vary by group. When the outcome predicts another variable, the underlying response serves as the predictor.

Single-group models without ordinal outcomes use Delta parameterization. Other WLSMV models use Theta. In multigroup models with ordinal indicators, the first loading sets each factor’s scale. The first group fixes indicator residual variances at 1 and latent intercepts at 0. Other groups estimate both.

### RMSEA confidence intervals

RMSEA intervals in CFA and SEM follow lavaan defaults. MLR, including FIML, inverts the unscaled χ² with adjusted degrees of freedom. WLSMV inverts the scaled and shifted χ² and subtracts the group count from the sample size. Models with zero degrees of freedom omit the interval.

[lavaan · Mediation](https://lavaan.ugent.be/tutorial/mediation.html) · [lavaan · Multiple groups](https://lavaan.ugent.be/tutorial/groups.html)

[API · `sem`](https://psychpen.leaf.place/docs/api/functions/sem.sem/)

## Custom models and diagnostics (SEM)

**Models (JSON array)** accepts one or more model objects. Models with a `kind` field must run individually. **Generate model** replaces the JSON used for estimation. Changes to the form take effect only after regeneration.

The default estimator is MLR. Individual records use listwise deletion. Custom single-group models, measurement models and ESEM also accept sample moments with ML. Under **Use a covariance matrix**, specify `variables`, `covariance` and `n`, plus `means` for a mean structure. The default covariance divisor is n − 1. Use `"divisor": "n"` for n. Sample moments replace the open dataset until cleared.

### Equal loadings example

Do `jittery` and `nervous` load equally on the anxiety factor in **small.msq**? Treating the ratings as continuous, M1 estimates the loadings separately. M2 gives both the label `a` to equate the unstandardized loadings.

```json
[
  {
    "name": "M1",
    "estimator": "ML",
    "factors": {
      "F1": ["anxious", "jittery", "nervous"],
      "F2": ["calm", "relaxed", "at.ease"]
    }
  },
  {
    "name": "M2",
    "estimator": "ML",
    "factors": {
      "F1": ["anxious", "jittery", "nervous"],
      "F2": ["calm", "relaxed", "at.ease"]
    },
    "terms": [
      { "lhs": "F1", "op": "=~", "rhs": "jittery", "label": "a" },
      { "lhs": "F1", "op": "=~", "rhs": "nervous", "label": "a" }
    ]
  }
]
```

For 197 complete cases, Δχ²(1) = 0.0024, p = .961. The data give little evidence against equal loadings. For a one-factor model with at least three indicators, **Compare free and equal loadings** under **Build an example from columns** tests the second and third loadings.

### Specify parameters

`factors` lists the indicators for each factor. The first loading defaults to 1 and exogenous factors covary freely. Use `"scaling": "variance"` to fix the factor variance at 1 (the disturbance variance for an endogenous factor). Setting `"orthogonal": true` suppresses automatic covariances between exogenous factors.

Each entry in `terms` sets or overrides one parameter.

| `op`   | Left side `lhs`    | Right side `rhs`         | Parameter                                             |
| ------ | ------------------ | ------------------------ | ----------------------------------------------------- |
| `=~`   | Factor             | Indicator                | Loading, including cross-loadings                     |
| `~`    | Outcome            | Predictor                | Regression coefficient in an acyclic model            |
| `~~`   | Variable           | Same or another variable | Variance or covariance, including residual covariance |
| `~1`   | Variable or factor | Omit                     | Intercept or latent mean                              |
| &#124; | Ordinal item       | `t1`, `t2`, etc.         | Thresholds in increasing order                        |

Observed predictors require explicit covariances. For a residual covariance between items x and y, add `{"lhs":"x","op":"~~","rhs":"y"}` to `terms` in a custom model. With `"kind":"cfa"`, use `"residuals":[["x","y"]]`.

- **Free parameters** accept a `label` and a starting value `start`. Fixed parameters take `fixed` alone, without `label` or `start`.
- **Constraints during estimation** can use shared labels. ML and MLR also accept arithmetic expressions. For example, `"constraints": {"c": "a*b"}` equates the direct effect c to the indirect effect a × b. Omit the starting value for c and avoid circular dependencies.
- **Post-estimation contrasts** leave parameters free. Give the example loadings distinct labels `a` and `b`. Then `"defined": {"gap": "a-b"}` returns their difference, standard error and 95% confidence interval, and `"wald": ["a-b"]` tests whether that difference is zero. For direct versus indirect effects, use `"defined": {"gap": "c-a*b"}`.

For ML or MLR, `"meanStructure": true` estimates observed intercepts. A latent mean requires a reference point, such as a fixed marker intercept.

In custom WLSMV models, all observed variables are ordinal indicators. Delta parameterization fixes each underlying response variance at 1. Omit `meanStructure`. Regressions, variances and means apply only to factors. For example, to estimate the mean with `{"lhs":"F1","op":"~1"}`, anchor the first threshold of `anxious` at 0.

### Read the diagnostics

Parameter interpretation requires convergence, local identification and an admissible solution. Nonpositive residual variances or factor correlations outside the valid range indicate possible problems.

**Residuals** equal sample covariances minus model-implied covariances. ML and MLR use n as the divisor. WLSMV compares underlying response correlations. Standardization divides each residual by the product of the two sample SDs. A positive off-diagonal value means the model underestimates that covariance.

Identified, admissible ML fits provide two additional diagnostics. Formula constraints rule out both, and large models may omit them.

- A [modification index (MI)](https://lavaan.ugent.be/tutorial/modindices.html) estimates the drop in χ² from freeing one fixed parameter. In M1, the residual covariance of `jittery` and `relaxed` has MI = 6.91 and expected parameter change (EPC) = −0.081, or −0.236 after scaling by the residual SDs.
- A [score test](https://search.r-project.org/CRAN/refmans/lavaan/html/lavTestScore.html) assesses releasing one equality while retaining the other constraints. Either release in M2 gives the same test, so only the second loading, `nervous`, appears. For three or more terms sharing a label, each identifiable release appears separately.

[API · `fitSem`](https://psychpen.leaf.place/docs/api/functions/psychpen.fitSem/)

### Compare models

Single-group comparisons require the same observed variables, cases, estimator and mean structure. The report subtracts the model with fewer degrees of freedom from the model with more (M2 − M1 here). For ties, it subtracts the earlier entry from the later one. Negative ΔCFI or positive ΔRMSEA indicates worse fit on that index. Lower AIC and BIC are preferable (ML and MLR only).

A [χ² difference test](https://search.r-project.org/CRAN/refmans/lavaan/html/lavTestLRT.html) requires nested models. ML uses the likelihood ratio, MLR the Satorra–Bentler (2001) correction and WLSMV the Satorra (2000) scaled and shifted test. Subtracting two corrected χ² values gives an invalid test. If nesting is unclear or the correction fails, compare fit indices.

[API · `compareSem`](https://psychpen.leaf.place/docs/api/functions/psychpen.compareSem/)

## Repeated measures and higher-order invariance

Both designs require complete individual records. Use ML or MLR for continuous items and WLSMV with Theta parameterization for ordinal items. Compare fit at successive steps. Under full or partial scalar invariance, standardized latent mean contrasts use the corresponding factor SD at the reference wave or in the reference group.

### Longitudinal measurement invariance

`"kind": "longitudinal"` requires at least two waves and one row per participant. Reuse factor names across waves with separate columns and at least three items per factor, paired in order. Ordinal categories must match across waves. The joint model estimates factor correlations and residual covariances between repeated measures of each item.

[Multigroup CFA](cfa.md#multigroup-measurement-invariance) anchor rules apply. The first wave is the default `reference`. Use actual column names from other waves in `release`. At the scalar step, this example frees only the intercept of the third posttest item.

```json
[
  {
    "kind": "longitudinal",
    "waves": { "pre": { "F": ["a1", "a2", "a3"] }, "post": { "F": ["b1", "b2", "b3"] } },
    "reference": "pre",
    "release": [{ "item": "b3", "parameter": "intercept" }]
  }
]
```

[API · `longitudinalInvariance`](https://psychpen.leaf.place/docs/api/functions/psychpen.longitudinalInvariance/)

### Second-order measurement invariance

`"kind": "secondOrderInvariance"` requires a grouping column `group` and accepts an optional `referenceGroup`. Specify at least three first-order factors with two or more items each.

- At each level, item constraints precede the corresponding first-order factor constraints. The last two steps constrain item residual variances and then factor disturbance variances.
- A separate threshold test requires at least three shared thresholds on one item. With any binary item, the first test after the configural model jointly constrains thresholds, first-order loadings and item intercepts before testing second-order loadings.
- Each `release` names an item or first-order factor and a nonreference group. Keep at least two anchors per factor at each level. The first indicator with a shared loading across all groups sets the scale.

[API · `secondOrderInvariance`](https://psychpen.leaf.place/docs/api/functions/psychpen.secondOrderInvariance/)

## MIMIC and differential item functioning

`"kind": "mimic"` tests whether a covariate predicts an item response at a fixed latent trait level (uniform DIF). Each factor needs at least three items. For each covariate, retain at least one anchor per factor without a corresponding direct effect. The choice of anchors affects DIF conclusions.

All `causes` predict each factor. Covariates can correlate, as can factor disturbances. Use complete individual records and ML or MLR for continuous items. WLSMV treats all items as ordinal and estimates direct effects on the underlying Delta response scale. Covariates enter as continuous variables. WLSMV uses the observed variance of a binary covariate with equal counts.

The form pairs each selected cause with each selected DIF item. Use `dif` to specify a subset. In **HS1939**, this example tests the direct effect of `x1` on `x5` with `x4` and `x6` as anchors. Multiple direct effects receive a joint test and Holm-adjusted individual tests.

```json
[
  {
    "kind": "mimic",
    "estimator": "ML",
    "factors": { "text": ["x4", "x5", "x6"] },
    "causes": ["x1"],
    "dif": [{ "item": "x5", "cause": "x1" }]
  }
]
```

[API · `fitMimic`](https://psychpen.leaf.place/docs/api/functions/psychpen.fitMimic/)

## Latent interactions and moderated mediation

`"kind": "interaction"` uses complete continuous observations from one group with MLR (default) or ML. Define the latent predictor X and moderator W in `factors`. Each factor requires at least three items. Interacting factors need equal item counts. The model centers the items, multiplies pairs in order and centers the products. The first product loading is fixed at 1 and the rest are free.

- **Simple slopes** use `predictor`, `moderator` and `outcome`. The form accepts an observed outcome. JSON also supports a latent outcome. The default `values` of −1, 0 and 1 refer to one unit below the mean, the mean and one unit above in centered moderator marker units.
- **First-stage moderation** is the default with a `mediator` (`"stage": "first"`). W moderates X → M, where M can be observed or latent.
- **Second-stage moderation** (`"stage": "second"`) applies to M → Y. M must be latent and its indicators pair with W’s.

The index of moderated mediation gives the change in the conditional indirect effect per unit increase in W. Delta-method intervals account for parameter covariance and treat products as observed indicators.

[API · `fitLatentInteraction`](https://psychpen.leaf.place/docs/api/functions/psychpen.fitLatentInteraction/)

## Second-order CFA, bifactor and method factors

**Build a measurement model** accepts complete rows from one group or sample moments with ML. Use ML or MLR for continuous items and WLSMV for all ordinal items. Assign each item to one trait or specific factor. Items, traits, methods and the general factor must have distinct names. Exogenous factor variances and first-order factor disturbance variances are fixed at 1.

| Model                                                                                | Structure and constraints                                                                                                                                                                              |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| First-order CFA (`cfa`)                                                              | Traits can correlate. Use three or more items for a single trait or at least two per trait for multiple traits.                                                                                        |
| Second-order CFA (`secondOrder`)                                                     | At least three first-order factors with two or more items each. The second-order factor affects items through first-order factors.                                                                     |
| Bifactor (`bifactor`)                                                                | At least three specific factors with three or more items each. Each item also loads on the general factor. All factors are mutually orthogonal.                                                        |
| Method factors (`method`)                                                            | At least three items per method and at most one method per item. Methods are orthogonal to each other and to the correlated traits.                                                                    |
| [Multitrait–multimethod](https://pmc.ncbi.nlm.nih.gov/articles/PMC5965564/) (`mtmm`) | At least three traits and three methods. Each item uses one method and each method measures all traits. Traits can correlate with traits and methods with methods. Trait–method correlations are zero. |

In **HS1939**, assign `x1`–`x3`, `x4`–`x6` and `x7`–`x9` to three factors. Both first-order and second-order CFA give χ²(24) = 85.306 with ML on 301 cases. Three higher-order paths can reproduce the three factor correlations here, so fit alone cannot distinguish the models.

[API · `measurementModel`](https://psychpen.leaf.place/docs/api/functions/psychpen.measurementModel/)

### Which score can I interpret?

After [aligning item directions](../variables.md#scale-scoring), count each item once in the total and only assigned items in a subscale. Reliability and validity estimates require a proper, locally identified solution.

**Bifactor example.** Use the A, C and E scales in **bfi** as three specific factors with five items each. Reverse A1, C4, C5, E1 and E2 using 7 − x, treat the six levels as continuous and fit with ML. Across 2,563 complete cases, standardized total CR is .852 and ωH is .601. The difference of .251 means that specific factors account for 25.1% of total score variance.

- **Composite reliability (CR)** is the share of model-implied variance in an unweighted sum of standardized items attributable to substantive factors. Method effects and residual covariances contribute to the denominator. Raw CR uses original item units. WLSMV describes underlying continuous responses. Its estimates do not apply directly to sums of category codes.
- **Bifactor indices** distinguish the general and specific contributions to CR. Hierarchical ωH gives the general factor’s share of total score variance. Subscale ωHS gives a specific factor’s unique share of subscale variance. ECV and I-ECV give the general factor’s share of common variance across the scale and within each item. PUC is the proportion of item pairs without a shared specific factor and is omitted with correlated residuals. See [Rodriguez, Reise & Haviland (2016)](https://doi.org/10.1037/met0000045).
- **Construct replicability (H)** uses each factor’s standardized loadings. First-order factors serve as indicators of the second-order factor. Models with method factors or correlated residuals omit H. **Factor score determinacy (FD)** is the model-implied correlation of a factor with its regression score based on all indicators.
- **Average variance extracted (AVE)** is the mean squared standardized loading. **[HTMT](https://rdrr.io/cran/semTools/man/htmt.html)** uses absolute sample correlations, dividing the mean between-trait correlation by the geometric mean of the two within-trait means. WLSMV uses polychoric correlations. Both indices apply to first-order item sets in first- and second-order CFA. Residual correlations can also affect item correlations.

With individual records, 100 to 10,000 bootstrap draws provide 95% percentile intervals for standardized CR and applicable AVE and HTMT estimates. Each draw refits the model on resampled complete rows. All intervals share the same usable draws, excluding lost categories, failed fits, improper or unidentified solutions and undefined statistics. Intervals require at least 90% usable draws.

[API · `fitMeasurement`](https://psychpen.leaf.place/docs/api/functions/psychpen.fitMeasurement/)

## ESEM and bifactor-ESEM

`"kind": "esem"` uses one block of continuous indicators and an optional continuous outcome. ML or MLR jointly estimates all loadings and the regression of the outcome on all factors. The outcome contributes to overall fit. Only indicator loadings determine the rotation.

- [ESEM](https://doi.org/10.1080/10705510903008204) requires at least two factors. The default Varimax rotation seeks simple structure across all factors.
- [Bifactor-ESEM](https://doi.org/10.1007/s11336-011-9218-4) requires at least three factors including the general factor. Bi-quartimin seeks simplicity only among specific factors, allowing items to cross-load on several specific factors.

Both rotations use Kaiser normalization and orthogonal unit-variance factors. Slopes represent predicted changes in outcome units per factor SD. Delta-method standard errors account for rotation at the current local solution and exclude switches between competing optima.

In **HS1939**, use `x1`–`x8` as indicators, `x9` as the outcome and three factors with ML. Both rotations give χ²(12) = 22.897. The slopes change because each loading pattern defines the factors differently.

[API · `fitEsem`](https://psychpen.leaf.place/docs/api/functions/psychpen.fitEsem/)
