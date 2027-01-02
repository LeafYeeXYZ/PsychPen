# Tools

All tools work without an imported dataset. Recalculate after editing inputs for summary data, effect sizes or power. Results already added to a report stay unchanged.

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

## Distribution plot

Binomial and Poisson distributions require integer cutoffs. Left and right tails include the cutoff. Inside includes both endpoints and outside excludes them. Probabilities include tails beyond the plot.

For a target probability p, the left tail uses the p quantile and the right tail uses the 1 − p quantile. When solving for two endpoints, the two tails share the outside probability equally. The cutoffs need not be symmetric. A discrete quantile is the smallest integer whose cumulative probability reaches the specified level. The actual probability can differ from the target.

[API · `distributionProbability`](https://psychpen.leaf.place/docs/api/functions/psychpen.distributionProbability/) · [API · `distributionDensity`](https://psychpen.leaf.place/docs/api/functions/psychpen.distributionDensity/)

## Statistics and p-values

The conversion table doubles the smaller tail probability for two-tailed p-values. For F, df₁ and df₂ are the numerator and denominator degrees of freedom. The app uses signed t for the upper tail. The library function `t2p(t, df, false)` uses its absolute value.

| Distribution    | Tails             | Statistic → probability                                                     | Probability → critical value                                                |
| --------------- | ----------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Standard normal | Lower             | [API · `z2p`](https://psychpen.leaf.place/docs/api/functions/psychpen.z2p/) | [API · `p2z`](https://psychpen.leaf.place/docs/api/functions/psychpen.p2z/) |
| t               | Upper, two-tailed | [API · `t2p`](https://psychpen.leaf.place/docs/api/functions/psychpen.t2p/) | [API · `p2t`](https://psychpen.leaf.place/docs/api/functions/psychpen.p2t/) |
| F               | Upper, two-tailed | [API · `f2p`](https://psychpen.leaf.place/docs/api/functions/psychpen.f2p/) | [API · `p2f`](https://psychpen.leaf.place/docs/api/functions/psychpen.p2f/) |
| χ²              | Upper             | [API · `c2p`](https://psychpen.leaf.place/docs/api/functions/psychpen.c2p/) | [API · `p2c`](https://psychpen.leaf.place/docs/api/functions/psychpen.p2c/) |

## Simulations

Reset with the same settings and seed to replay the sequence. Pausing or changing speed retains the samples. Changing the population, sampling design or seed clears them. Leaving the simulation clears its samples.

In the central limit theorem and confidence interval coverage simulations, sample size counts observations per sample. Repetitions set the target number of samples. Lowering the target below the current count clears the samples.

### Normal distribution

Each draw adds one observation. The histogram and sample statistics use all observations drawn so far.

[API · `normalSimulation`](https://psychpen.leaf.place/docs/api/functions/psychpen.normalSimulation/)

### t distribution

Each draw takes df + 1 observations from a normal population. The t statistics and sample means use the same samples.

[API · `normalSimulation`](https://psychpen.leaf.place/docs/api/functions/psychpen.normalSimulation/)

### Central limit theorem

For a binomial population, the trial count applies to each observation. The simulated SE is the sample SD of all sample means, available after two draws.

[API · `samplingSimulation`](https://psychpen.leaf.place/docs/api/functions/psychpen.samplingSimulation/)

### Confidence interval coverage

A normal mean uses a two-sided t interval. A proportion uses a [Wilson interval](https://itl.nist.gov/div898/handbook/prc/section2/prc241.htm) without continuity correction. An endpoint equal to the true value counts as coverage. The plot shows the latest 24 intervals, while observed coverage uses all draws. With discrete counts, long-run coverage can differ from the chosen confidence level.

[API · `samplingSimulation`](https://psychpen.leaf.place/docs/api/functions/psychpen.samplingSimulation/)

### Hypothesis testing and power

The one-sample, paired and equal-group independent t-tests use the same models as [Power and sample size](#power-and-sample-size). Use a nonnegative d. One-tailed tests use the upper tail in the prespecified positive direction. The curves coincide at d = 0. Transferring the design back to the power calculator requires d ≥ 0.000001.

Compare the simulated rejection rate with α under the null and with power under the alternative. Switching the sampling distribution clears the counts. Editing the observed t pauses sampling and updates the test decision without changing the simulated rejection rate.

[API · `tTestPower`](https://psychpen.leaf.place/docs/api/functions/psychpen.tTestPower/) · [API · `tTestObservation`](https://psychpen.leaf.place/docs/api/functions/psychpen.tTestObservation/)
