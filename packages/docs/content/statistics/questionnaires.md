# Questionnaire research

Response screening and outlier analysis flag records and retain all rows. To inspect original responses and missingness, define [missing codes](../variables.md#define-missing-values) and run the checks before imputation.

## Response screening

Use items with the same response scale in the order presented, before reverse scoring. Missing answers break runs of identical responses. The within-person sample SD uses answered items and requires at least two.

By default, flags identify identical answers throughout, entirely missing responses and possible duplicates. All rows with the same complete sequence of answers on the selected items are flagged as possible duplicates. Short sequences can match by chance, so consider [other indicators](https://doi.org/10.1037/a0028085) as well.

Run length and missingness trigger flags at or above their cutoffs, SD at or below its cutoff. Attention checks use the recorded codes and count omitted answers as failures. Durations use the source column’s units. Missing or out-of-range durations are flagged.

[API · `screenResponses`](https://psychpen.leaf.place/docs/api/functions/screening.screenResponses/)

## Missing data analysis

A pattern identifies which variables are missing together. Rows with no observations contribute to missing rates and pattern counts but are excluded from the test.

[Little’s test](https://doi.org/10.1080/01621459.1988.10478722) compares observed means across missingness patterns under a multivariate normal model for quantitative variables. A significant result argues against missing completely at random (MCAR). A nonsignificant result does not establish MCAR.

[API · `missingData`](https://psychpen.leaf.place/docs/api/functions/missingData.missingData/)

## Outlier analysis

Each column uses its own observed values. Default flags identify absolute z-scores above 3, values more than 1.5 interquartile ranges beyond either quartile and absolute [modified z-scores](https://itl.nist.gov/div898/handbook/eda/section3/eda35h.htm) above 3.5. A zero SD or median absolute deviation (MAD) rules out the corresponding z-score check.

Mahalanobis distances use the sample covariance matrix of complete rows. Squared distances use an approximate χ² reference with one degree of freedom per variable. The default upper-tail probability is .001 per row, without adjustment for multiple testing.

[API · `outliers`](https://psychpen.leaf.place/docs/api/functions/outliers.outliers/)

## Descriptive statistics and correlations

Listwise deletion, the default, uses the same rows for means, sample SDs and correlations. Pairwise deletion summarizes each column separately and uses complete pairs for each correlation. The lower triangle shows correlations and, with pairwise deletion, the upper triangle shows pair counts. Spearman ranks are computed within each pair’s sample. Significance markers use unadjusted two-sided tests.

For a reliability diagonal, supply coefficients or estimate raw Cronbach’s α from [consistently keyed items](../variables.md#scale-scoring). Each α uses respondents in that variable’s descriptive sample with complete item data. Item missingness leaves the correlation samples unchanged.

[API · `correlationTable`](https://psychpen.leaf.place/docs/api/functions/correlation.correlationTable/)

## Demographic group comparisons

Each grouping variable and outcome are tested separately using rows complete on those two columns. Use [factorial ANOVA](anova.md) to account for other grouping variables or test interactions.

Welch tests are the default. Two-group t tests report Cohen’s d using the pooled SD. ANOVA reports sample η². Rank tests report Mann–Whitney U with rank-biserial correlation or Kruskal–Wallis H with rank ε². Signed effects compare the earlier group in the table with the later one.

For three or more groups, pairwise tests follow the selected test family. By default, Holm adjustment applies across all overall tests and separately to the pairwise comparisons within each combination.

[API · `demographicDifferences`](https://psychpen.leaf.place/docs/api/functions/demographics.demographicDifferences/)
