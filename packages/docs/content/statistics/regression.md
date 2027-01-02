# Correlation and regression

## Correlation

Correlation matrices require at least two numeric variables. Listwise deletion (default) uses the same complete rows for all pairs. With pairwise deletion, sample sizes can vary by pair. Partial correlations also require complete controls.

Pearson, Spearman and Kendall’s τ-b use unadjusted two-sided p-values by default. Optional adjustments are Holm, Bonferroni and Benjamini–Hochberg (BH). Confidence intervals apply to individual pairs.

### Pearson correlation

Pearson’s r measures linear association and requires at least three complete rows for testing. The default two-sided test assumes zero population correlation under the null. It provides Fisher z intervals with at least four rows and |r| < 1. The [permutation test](tests.md#permutation-tests) shuffles one column to test independence. A [scatter plot](../plots.md#scatter) can reveal curvature or influential observations.

[API · `pearson`](https://psychpen.leaf.place/docs/api/functions/correlation.pearson/) · [API · `correlationPairs`](https://psychpen.leaf.place/docs/api/functions/correlation.correlationPairs/) · [API · `correlationPermutationTest`](https://psychpen.leaf.place/docs/api/functions/psychpen.correlationPermutationTest/)

### Point-biserial correlation

The point-biserial coefficient is the Pearson correlation between a numeric variable and a binary variable coded 0 and 1. For exam score and tutoring attendance, a positive value means that the group coded 1 scored higher on average. Reversing the codes reverses the sign. The report lists codes, counts and group means. At least three complete pairs are required, and Fisher z intervals require four.

[API · `pointBiserial`](https://psychpen.leaf.place/docs/api/functions/psychpen.pointBiserial/)

### Phi coefficient

Use two binary columns with one row per observation. Positive φ means the two events coded 1 occur together more often than expected under independence. Reversing one column reverses the sign.

The report includes a 2 × 2 table, Pearson χ² without continuity correction and a two-sided Fisher exact test. The exact test suits sparse expected counts. Use [crosstabs](descriptives.md) for summarized counts.

[API · `phiCorrelation`](https://psychpen.leaf.place/docs/api/functions/psychpen.phiCorrelation/)

### Spearman rank correlation

Spearman’s ρ measures monotonic association using numeric ranks, averaging ties. At least three complete rows are required. With up to nine observations and no ties, the two-sided p-value comes from enumerating rank permutations. Other samples use a t approximation.

[API · `spearman`](https://psychpen.leaf.place/docs/api/functions/correlation.spearman/) · [API · `correlationPairs`](https://psychpen.leaf.place/docs/api/functions/correlation.correlationPairs/)

### Kendall’s τ-b rank correlation

Kendall’s τ-b compares counts of concordant and discordant pairs and adjusts for ties. Positive values indicate similar ordering. Fewer than 50 complete rows without ties yield an exact two-sided test. Other samples use a tie-adjusted normal approximation. See [R: cor.test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/cor.test.html).

[API · `kendall`](https://psychpen.leaf.place/docs/api/functions/psychpen.kendall/) · [API · `correlationPairs`](https://psychpen.leaf.place/docs/api/functions/correlation.correlationPairs/)

### Partial correlations

Partial correlations are Pearson correlations of residuals from regressing each variable on the same controls. Use at least two variables of interest and one numeric control. Categorical controls require [dummy coding](../variables.md#dummy-coding). Perfectly collinear controls or constant residuals prevent estimation.

With n complete observations and k controls, the test has n − k − 2 degrees of freedom. Two-sided p-values use Holm adjustment by default. Alternatives are Bonferroni, BH or no adjustment. Each pair has an approximate 95% Fisher z confidence interval unless the test has one degree of freedom or the correlation is perfect.

[API · `partialCorrelation`](https://psychpen.leaf.place/docs/api/functions/correlation.partialCorrelation/) · [API · `correlationPairs`](https://psychpen.leaf.place/docs/api/functions/correlation.correlationPairs/)

### Compare correlations

Fisher’s z test compares Pearson correlations in two independent groups. Supply two numeric columns and a grouping variable. Each group requires at least four complete pairs and |r| < 1. The reported difference subtracts the second group’s correlation from the first.

[API · `compareCorrelations`](https://psychpen.leaf.place/docs/api/functions/correlation.compareCorrelations/)

For two Pearson correlations from the same sample, the difference is the first minus the second. Use rows complete on all selected variables. With one shared variable, [Williams’ t-test](https://rdrr.io/cran/cocor/man/cocor.dep.groups.overlap.html) requires at least four rows. With no shared variables, the [Dunn–Clark z-test](https://rdrr.io/cran/cocor/man/cocor.dep.groups.nonoverlap.html) uses a large-sample approximation and requires at least five rows.

[API · `compareDependentCorrelations`](https://psychpen.leaf.place/docs/api/functions/psychpen.compareDependentCorrelations/)

## Regression

### Simple linear regression

Ordinary least squares fits Y = b₀ + b₁X. X and Y must be distinct, nonconstant numeric columns with at least three complete observations. For prediction, the reported equation retains more precision than the coefficient table. A perfect fit retains the equation and goodness-of-fit statistics, with unreliable significance tests flagged.

[API · `linearRegression`](https://psychpen.leaf.place/docs/api/functions/regression.linearRegression/)

### Multiple linear regression

With k candidate predictors, at least k + 2 complete rows are required. Entry methods differ in how they build the model.

- **Standard regression** enters all predictors together by default. Each coefficient adjusts for the other predictors.
- **Stepwise regression** supports forward selection, backward elimination and bidirectional selection. The p-value threshold for both entry and removal is .05.
- **Sequential regression** adds predictors one at a time in the specified order. Each ΔR² depends on the predictors already in the model.

The final model includes coefficient intervals, standardized coefficients, partial and semipartial correlations, tolerance and VIF. The residual plot shows raw residuals against fitted values. For predictors with large values, such as timestamps, the equation may center the predictor. Retain the subtraction of its mean when predicting.

[API · `linearRegression`](https://psychpen.leaf.place/docs/api/functions/regression.linearRegression/) · [API · `stepwiseRegression`](https://psychpen.leaf.place/docs/api/functions/regression.stepwiseRegression/)

### Hierarchical regression

Enter predictors in nonoverlapping blocks. Each step retains earlier blocks and uses the same complete observations. For example, predict final grades from pretest scores and age, then add motivation and engagement. The second step’s ΔR² and F test for change quantify what motivation and engagement add.

The first comparison uses the intercept-only model as the baseline. Each later step compares against the preceding model. Incremental f² = ΔR² / (1 − current R²). Its 95% confidence interval treats the predictors as fixed.

#### Robust inference and influential cases in multiple and hierarchical regression

The final models include HC3 robust standard errors, confidence intervals and Cook’s distances. Observation numbers count complete rows used for fitting after filtering, skipping excluded rows.

[API · `hierarchicalRegression`](https://psychpen.leaf.place/docs/api/functions/regression.hierarchicalRegression/)

### Logistic regression

Use a categorical outcome with numeric predictors, one categorical predictor or both. The first level of the categorical predictor is the default reference. The app sorts levels from complete cases by numeric value or Chinese collation, treating embedded digits as numbers. Sparse categories or complete separation can destabilize estimates.

- **Binary.** The default event is the second level after sorting. When specifying `levels` in `logisticRegression`, put the event second. The report gives odds ratios and intervals, plus the event probability at the numeric predictors’ means and the categorical predictor’s reference level. In-sample classification treats a predicted probability ≥ .5 as an event.
- **Ordinal.** Code 3 to 20 ordered categories in increasing numeric order. Positive coefficients in the cumulative logit proportional odds model indicate a shift toward higher categories. Thresholds separate adjacent categories.
- **Multinomial.** For 3 to 20 unordered categories, the first valid category serves as the reference for all relative risk ratios. The overall likelihood ratio test compares the fitted model with an intercept-only model. With K categories and p predictor columns including dummies but excluding the intercept, df = (K − 1) × p.

[API · `logisticRegression`](https://psychpen.leaf.place/docs/api/functions/logistic.logisticRegression/)

### ROC curve

Specify a binary outcome, the event and a prediction score, with at least two observations per class. Higher scores indicate events by default. Lower scores can also indicate events. Scores equal to the threshold count as positive.

Tied event–control pairs contribute 0.5 to the AUC numerator. The report gives the DeLong standard error, an approximate 95% confidence interval, and sensitivity and specificity at the cutoff maximizing Youden’s index (sensitivity + specificity − 1) and at an optional user-specified cutoff. A cutoff selected on this sample requires independent validation.

[API · `roc`](https://psychpen.leaf.place/docs/api/functions/logistic.roc/)
