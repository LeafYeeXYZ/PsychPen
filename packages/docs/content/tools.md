# Tools

All tools work without an imported dataset.

## Summary data analysis

Use sample sizes and summary statistics for t-tests, Z-tests, one-way ANOVA or Pearson correlation. You can also estimate confidence intervals for a mean, a difference between independent means, a variance, an SD or a proportion.

- Paired t-tests use the number of complete pairs, the mean difference and the SD of the differences. Alternatively, supply both measurement SDs and their correlation in place of the difference SD.
- Z-tests require known population SDs.
- Intervals for differences between independent means use Welch’s method by default.
- Variance and SD intervals assume normality. Proportions use a [Wilson interval](https://itl.nist.gov/div898/handbook/prc/section2/prc241.htm) without continuity correction.

[API · `summaryAnalysis`](https://psychpen.leaf.place/docs/api/functions/psychpen.summaryAnalysis/)

## Effect size calculator

Estimate effect sizes and confidence intervals from means and SDs, F statistics or Pearson correlations.

- Paired d<sub>z</sub> uses the SD of the differences, independent-groups d uses the pooled SD and Glass’s Δ uses the SD of control group B. Differences are A − B.
- Intervals for fixed between-subjects effects and regression use the [noncentral F distribution](https://doi.org/10.1037/1082-989X.9.2.164). For incremental f², use the F for change at that step.
- Conversions give point estimates only. Converting between d and a point-biserial correlation requires both group sizes, with A coded 1 and B coded 0.

**Use for power analysis** transfers the magnitude of a compatible effect to [Power and sample size](#power-and-sample-size).

[API · `effectSize`](https://psychpen.leaf.place/docs/api/functions/effects.effectSize/)

## Power and sample size

- **A priori analysis** gives the smallest integer sample size that achieves the target power at the assumed effect size. It also adjusts recruitment for expected attrition.
- **Sensitivity analysis** gives the minimum detectable effect for a fixed sample size and target power.
- **Power analysis** estimates power for a fixed sample size and assumed effect size.

| Design                            | Effect size                                             | Minimum sample size                        |
| --------------------------------- | ------------------------------------------------------- | ------------------------------------------ |
| One-sample t-test                 | Cohen’s d                                               | 2 participants                             |
| Paired t-test                     | Mean difference divided by the SD of paired differences | 2 pairs                                    |
| Independent t-test (equal groups) | Cohen’s d                                               | 2 per group                                |
| Pearson correlation               | Absolute population correlation                         | 4 pairs of observations                    |
| One-way ANOVA (equal groups)      | Cohen’s f                                               | 2 per group                                |
| Incremental multiple regression   | f² = ΔR² / (1 − full model R²)                          | Number of predictors in the full model + 2 |

The sample size limit is 1,000,000. For balanced designs, sample sizes, recruitment counts and the limit all apply per group. The predictor count includes the added predictors and excludes the intercept.

The t-tests and Pearson correlation support two-tailed (default) and one-tailed tests. Calculations use noncentral distributions for t and F tests and a bias-corrected Fisher z approximation for Pearson correlation.

[API · `power`](https://psychpen.leaf.place/docs/api/functions/power.power/)

## Normal distribution

Draw 1, 10, 100 or 1,000 observations at a time from a normal population with a specified mean and standard deviation. The histogram and sample statistics update as observations accumulate. Changing the population parameters clears the sample.

In one draw of 1,000 observations with μ = 0 and σ = 2, the sample mean was 0.0184 and the sample standard deviation was 1.9528.

[API · `randomNormal`](https://psychpen.leaf.place/docs/api/functions/distributions.randomNormal/)

## t distribution

Each draw takes n = df + 1 observations from a normal population and computes t = (x̄ − μ) / (s / √n). Switch between t statistics and sample means to compare the two sampling distributions for the same draws. Changing the population parameters or degrees of freedom clears the samples.

For σ = 2 and df = 30, each sample has 31 observations. Compare the standard deviation of the sample means and the mean estimated standard error with the theoretical standard error of 2 / √31 ≈ 0.3592.

## Statistics and p-values

Convert a statistic to a probability or find the critical value for a given probability. Two-tailed calculations split the probability equally between the tails. For example, with df = 30, a two-tailed p-value of .05 gives t critical values of ±2.042272. For F, df₁ and df₂ are the numerator and denominator degrees of freedom, respectively.

The web app uses the signed t statistic for the upper tail. The library function `t2p(t, df, false)` uses its absolute value. For a negative t, subtract the returned probability from 1 to obtain the upper tail.

| Distribution    | Tails             | Statistic → probability                                                     | Probability → critical value                                                |
| --------------- | ----------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Standard normal | Lower             | [API · `z2p`](https://psychpen.leaf.place/docs/api/functions/psychpen.z2p/) | [API · `p2z`](https://psychpen.leaf.place/docs/api/functions/psychpen.p2z/) |
| t               | Upper, two-tailed | [API · `t2p`](https://psychpen.leaf.place/docs/api/functions/psychpen.t2p/) | [API · `p2t`](https://psychpen.leaf.place/docs/api/functions/psychpen.p2t/) |
| F               | Upper, two-tailed | [API · `f2p`](https://psychpen.leaf.place/docs/api/functions/psychpen.f2p/) | [API · `p2f`](https://psychpen.leaf.place/docs/api/functions/psychpen.p2f/) |
| χ²              | Upper             | [API · `c2p`](https://psychpen.leaf.place/docs/api/functions/psychpen.c2p/) | [API · `p2c`](https://psychpen.leaf.place/docs/api/functions/psychpen.p2c/) |
