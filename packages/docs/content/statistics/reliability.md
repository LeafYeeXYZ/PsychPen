# Reliability and agreement

Items aligned during [scale scoring](../variables.md#scale-scoring) need no further reversal. Internal consistency, split-half, test–retest and parallel-forms reliability can all be estimated by group.

## Item analysis

Analyze one subscale at a time, with at least two items, three complete cases and variation in total scores. Items share a score range, by default 1 to 5. Reversals specified here apply only to this analysis.

- **Difficulty P** = (item mean − minimum) / (maximum − minimum). For 0/1 items this is the proportion correct.
- **Discrimination D** divides the difference in item means between the high and low groups by the width of the score range. Each group contains about 27% of cases at one end of the total-score distribution. Ties at a cutoff share the remaining weight equally.
- **Corrected item–total correlation (CITC)** is the Pearson correlation between the item and the sum of the other items. The report gives α after deletion when at least two remaining items yield a nonconstant total.

[API · `itemAnalysis`](https://psychpen.leaf.place/docs/api/functions/reliability.itemAnalysis/)

## Internal consistency

Cronbach’s α uses the unstandardized scores of at least two items. Standardized total ω uses the item correlation matrix and requires at least three items and more complete cases than items.

The default number of factors for ω is one for three or four items, two for five items and three for six or more items. For a unidimensional scale, specify one factor. Models with negative degrees of freedom yield no ω estimate.

For total ω, item signs follow the loadings on the single factor or, in multifactor models, the general factor. The report lists automatic reversals, which leave the original responses and α scoring unchanged.

[API · `cronbachAlpha`](https://psychpen.leaf.place/docs/api/functions/reliability.cronbachAlpha/) · [API · `omegaTotal`](https://psychpen.leaf.place/docs/api/functions/factors.omegaTotal/)

## Split-half reliability

Split items into equal, nonoverlapping halves, for example by odd and even item number. With Pearson correlation r between the two half totals, the Spearman–Brown estimate for the full scale is 2r / (1 + r). It is undefined at r = −1.

[API · `splitHalf`](https://psychpen.leaf.place/docs/api/functions/reliability.splitHalf/)

## Test–retest or parallel forms

Reliability is the Pearson correlation between the same participants’ scores on two occasions or two parallel forms. Each group needs at least two complete pairs and variation in both scores. An intervention between occasions can produce real changes that affect the test–retest correlation.

[API · `testRetest`](https://psychpen.leaf.place/docs/api/functions/reliability.testRetest/)

## Kendall’s W

Use one row per subject and one column per rater, with at least two raters scoring in the same direction. Only complete rows contribute. Scores are ranked within each rater, averaging ties. The report includes the tie-corrected Friedman χ² and asymptotic p-value.

W near 1 indicates similar rankings. For example, teachers may rank essays identically despite a systematic ten-point difference in scores. Use an absolute-agreement ICC for agreement in score levels and [Kendall’s τ-b](regression.md#kendalls-τ-b-rank-correlation) for rank correlation between two variables.

[API · `kendallW`](https://psychpen.leaf.place/docs/api/functions/psychpen.kendallW/)

## Intraclass correlation (ICC)

Use one column per rater or occasion, with at least two columns and three subjects with complete ratings. Choose the model for the rating design and the estimate for a single rating or the mean of k ratings.

| Rating design                                                                            | Single rating | Mean rating |
| ---------------------------------------------------------------------------------------- | ------------- | ----------- |
| One-way random, potentially different raters per subject, absolute agreement             | ICC(1,1)      | ICC(1,k)    |
| Two-way random, common raters, absolute agreement generalized to other raters            | ICC(2,1)      | ICC(2,k)    |
| Two-way mixed, fixed raters, consistency allowing systematic differences in score levels | ICC(3,1)      | ICC(3,k)    |

All six ANOVA estimates include F tests and 95% confidence intervals in the order used by [psych::ICC](https://rdrr.io/cran/psych/man/ICC.html).

[API · `icc`](https://psychpen.leaf.place/docs/api/functions/reliability.icc/)

## Cohen’s kappa

Use two rater columns with matching category codes. Nominal categories use unweighted κ by default. For ordinal categories, code levels in increasing numeric order and weight disagreements by rank distance or squared rank distance. Distances depend on the order of observed levels, regardless of the spacing between codes.

κ = (observed agreement − chance agreement) / (1 − chance agreement). The approximate 95% confidence interval uses the large-sample delta method and is omitted when the standard error is zero.

[API · `kappa`](https://psychpen.leaf.place/docs/api/functions/reliability.kappa/)
