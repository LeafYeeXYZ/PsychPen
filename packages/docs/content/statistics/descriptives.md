# Descriptive statistics and frequencies

Frequencies, exact binomial tests, two-sample proportion tests, crosstabs and signal detection accept aggregated counts. Leave the frequency column empty for individual records. For aggregated data, supply a nonnegative integer count for each row.

## Descriptive statistics

Use **By variable** to summarize numeric columns separately. **By group** summarizes one numeric variable by group. All grouped statistics use only observations in the corresponding group.

| Statistic                        | Calculation                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------- |
| Confidence interval for the mean | Based on the t distribution, with 95% confidence by default                                       |
| Median absolute deviation (MAD)  | Median of absolute deviations from the sample median, without scaling                             |
| Coefficient of variation (CV)    | Sample SD divided by the mean, calculated only for positive means and meaningful on a ratio scale |
| Skewness and excess kurtosis     | Based on standardized central moments, with zero excess kurtosis for the normal distribution      |
| Percentile                       | Score at a given percentage, interpolated linearly between observations                           |
| Percentile rank                  | Percentage of observations at or below a given score                                              |

[API · `describe`](https://psychpen.leaf.place/docs/api/functions/descriptive.describe/) · [API · `extendedDescriptives`](https://psychpen.leaf.place/docs/api/functions/descriptive.extendedDescriptives/)

## Frequencies and χ² goodness of fit

Summarize counts and percentages for a categorical variable. The χ² test compares observed counts with equal proportions or positive weights. For a ratio of 1∶2∶1, enter 1, 2 and 1, including categories with zero observations.

Each squared Pearson residual gives that category’s contribution to χ². The effect size is Cohen’s w.

[API · `frequencies`](https://psychpen.leaf.place/docs/api/functions/categorical.frequencies/) · [API · `goodnessOfFit`](https://psychpen.leaf.place/docs/api/functions/categorical.goodnessOfFit/)

## Exact binomial test

Test the proportion of a binary event using its raw code, even if the event never occurs in the sample. To test whether a pass rate exceeds 60%, use the code for a pass, a null proportion of 0.6 and the right tail.

The [two-sided exact test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/binom.test.html) sums probabilities of all outcomes no more likely than the observed count under the null. The two-sided Clopper–Pearson interval uses equal tails, so the two criteria can disagree near the cutoff.

[API · `binomialTest`](https://psychpen.leaf.place/docs/api/functions/psychpen.binomialTest/)

## Two-sample proportion test

Compare the same event in two independent groups. The difference is the first proportion minus the second, so 0.08 means the first rate is 8 percentage points higher. The [test of equal proportions](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/prop.test.html) uses Yates’ continuity correction by default.

For small expected counts, see Fisher’s exact test in Crosstabs. For paired data, use [McNemar’s test](#mcnemars-test).

[API · `twoProportionTest`](https://psychpen.leaf.place/docs/api/functions/psychpen.twoProportionTest/)

## Crosstabs and χ² test of independence

With groups in rows and pass or fail in columns, row percentages give each group’s pass and failure rates. The test uses Pearson’s χ² without continuity correction and reports Cramér’s V.

A 2 × 2 table also gives a two-sided Fisher exact test and a signed φ. Reversing either axis changes the sign of φ. If all four counts are positive, the report includes the sample odds ratio and its Wald confidence interval.

[API · `chiSquare`](https://psychpen.leaf.place/docs/api/functions/categorical.chiSquare/)

## Signal detection theory

Specify the codes for signal present and a “yes” response. Each group needs both signal and noise trials. Hit, miss, false alarm and correct rejection rates always use observed counts.

For sensitivity d′, criterion c and likelihood ratio β, the default [correction](https://doi.org/10.3758/BF03203619) replaces 0 and 1 with 0.5/N and 1 − 0.5/N, where N is the number of trials for that stimulus type. Log-linear correction adds 0.5 to all four counts. Without correction, extreme rates leave all three indices undefined.

[API · `signalDetection`](https://psychpen.leaf.place/docs/api/functions/psychpen.signalDetection/)

## Cochran’s Q test

Compare event proportions across three or more occasions for the same participants. Use one row per person and one column per occasion with consistent binary coding. Only complete rows enter the analysis. Pairwise follow-ups can use McNemar’s test with a multiple-comparison correction.

[API · `cochranQ`](https://psychpen.leaf.place/docs/api/functions/psychpen.cochranQ/)

## McNemar’s test

Use two paired columns with the same binary coding. The test compares the numbers who changed in each direction, such as fail to pass and pass to fail.

Results include a continuity-corrected χ² test and a two-sided exact binomial test. If all pairs agree, no discordant pairs remain to test.

[API · `mcnemar`](https://psychpen.leaf.place/docs/api/functions/psychpen.mcnemar/)
