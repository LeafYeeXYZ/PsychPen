# Confirmatory factor analysis (CFA)

Test a prespecified factor structure with each item assigned to one factor. A single factor requires at least three items. With several factors, each requires at least two items, and a one-factor model using the same items is available for comparison. These minimum counts alone do not guarantee identification. Use a [custom model](sem.md) for cross-loadings or residual correlations.

## Estimation and model fit

| Items                           | Estimator                                      | Missing data                                                              |
| ------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------- |
| Continuous                      | Robust maximum likelihood (MLR, default) or ML | Listwise deletion (default) or full information maximum likelihood (FIML) |
| Ordinal, 2 to 8 levels per item | WLSMV                                          | Listwise deletion                                                         |

The first loading of each factor is fixed at 1 except in multigroup ordinal models. Single-group WLSMV uses Delta parameterization, fixing each underlying response variance at 1. Theta parameterization fixes residual variances at 1 instead. Compare standardized loadings across these parameterizations because the scaling affects raw loadings and standard errors.

The report includes χ², degrees of freedom, CFI, TLI, RMSEA with its interval, SRMR, standardized loadings and factor correlations. MLR and WLSMV report corrected χ² and scaled fit indices. Only ML and MLR provide AIC and BIC. Nonconvergence or negative variances can make fit statistics and parameter estimates unreliable.

## Multigroup measurement invariance

Rows missing a group label are excluded. Each group requires more usable cases than items and variation in every item. Ordinal categories must match across groups. By default, the first valid group in sorted order serves as the reference and testing proceeds through strict invariance.

| Level      | [Cumulative constraints for continuous items](https://lavaan.ugent.be/tutorial/groups.html) |
| ---------- | ------------------------------------------------------------------------------------------- |
| Configural | Same item–factor assignments across groups                                                  |
| Metric     | Add equal factor loadings                                                                   |
| Scalar     | Add equal item intercepts                                                                   |
| Strict     | Add equal residual variances                                                                |

Multigroup ordinal models use Wu and Estabrook’s (2016) identification method with Theta parameterization and factor variances initially fixed at 1. See [semTools::measEq.syntax](https://rdrr.io/cran/semTools/man/measEq.syntax.html).

- If every item has at least three categories, thresholds are constrained before loadings. A separate threshold test requires at least three shared thresholds on at least one item.
- If any item is binary, the scalar step constrains thresholds, loadings and intercepts together. The available levels are configural, scalar and strict.

When both models converge, the nested test and changes in CFI, RMSEA and SRMR show the impact of each additional set of constraints. Changes equal the current value minus the preceding value.

## Partial invariance

Constraints can be released for individual items in nonreference groups. Each group needs at least two anchor items per factor with equal loadings across that group and the reference group. Scalar invariance also requires equal anchor intercepts. Only the strict step allows residual variances to be freed.

- **Continuous items.** To free the first loading, move another anchor item to the first position.
- **Ordinal items.** Threshold numbers start at 1. A blank number releases all thresholds. Polytomous anchors need at least two shared thresholds. Binary anchors must share their single threshold. Freeing a loading requires at least two shared thresholds and freeing an intercept requires at least one. A binary item can have a free threshold or a free intercept while its loading stays equal.

## Latent mean comparisons

The full or partial scalar model supplies the latent means even when testing continues through strict invariance. Each effect size divides the pairwise difference by the factor’s standard deviation in the reference group. The report gives pointwise 95% confidence intervals and applies Holm adjustment to p-values across all unstandardized mean comparisons.

For example, fit one factor by ML to `x4`, `x5` and `x6` in `HS1939`. Group by `school`, use Pasteur as the reference and free the intercept of `x6` in Grant-White. The estimated mean in Grant-White exceeds that in Pasteur by 0.570 (SE = 0.120), or 0.604 reference-group standard deviations.

## Composite reliability and discriminant validity

For items with a single loading and independent residuals, the following measures use fully standardized loadings λ after aligning item directions. Under WLSMV, both refer to underlying continuous responses.

- **Composite reliability** CR = (Σλ)² / [(Σλ)² + Σ(1 − λ²)].
- **Average variance extracted** (AVE) is the mean of λ².

[HTMT](https://rdrr.io/cran/semTools/man/htmt.html) divides the mean absolute correlation between items from different factors by the geometric mean of the two within-factor means of absolute correlations. WLSMV uses polychoric correlations. FIML derives correlations from the unrestricted covariance estimates.

[API · `cfa`](https://psychpen.leaf.place/docs/api/functions/sem.cfa/)
