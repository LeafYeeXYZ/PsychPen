[Home](../../../README.md) · [API](api.md) · [简体中文](zh-CN/benchmarks.md)

# Performance and numerical accuracy

After warm-up on an Apple M3, PsychPen was **faster than R and webR in all 96 tests** across 22 public datasets.

PsychPen passed all **2,277 checks in 96 tests**. R passed every check in **77 tests** with default settings and **78** with [adjusted settings](#adjusted-r-settings). Mean pass rates across tests were **100.00%**, **87.11%** and **88.43%**, respectively.

[First 94 timings](../../psychpen/benchmarks/results/package-benchmarks.csv) · [BIG5 timings](../../psychpen/benchmarks/results/big5-benchmarks.csv) · [Accuracy table](#numerical-accuracy-and-comparison-with-r) · [Results by test](../../psychpen/benchmarks/results/package-pass-rates.csv) · [Data and models](#data-and-models) · [Reproduction](#reproduction)

## Speed

We ranked the 96 tests by R’s median time per call after warm-up, from longest to shortest, and split them into three workload groups of 32. Both comparisons use the same groups. For each test, we divided the median time for R or webR by the median time for PsychPen. We report the median of these ratios within each group and across all 96 tests.

| Workload | Tests | Median speedup vs R | Median speedup vs webR |
| -------- | ----: | ------------------: | ---------------------: |
| High     |    32 |               40.1× |                   133× |
| Medium   |    32 |               19.3× |                   108× |
| Low      |    32 |               15.4× |                   111× |
| Overall  |    96 |               20.3× |                   122× |

The chart compares median times per call after warm-up for PsychPen, R and webR. Each row has its own scale, with PsychPen as the 1× baseline. Shorter bars indicate faster computation.

[![Times per call for eight analyses, with ratios relative to PsychPen](../../../readme/en/performance.svg)](../../../readme/en/performance.svg)

## Numerical accuracy and comparison with R

All 2,277 planned results have independent references and matching definitions in PsychPen and R. A test passes only when every result meets the [same limits](development.md#numerical-accuracy-and-performance) in that program. For the mean, divide the number of passes by the number of results in each test, then average the 96 fractions without rounding. Each test has equal weight.

Counts, sample sizes, integer degrees of freedom and deterministic discrete choices must match exactly. The error limit for all continuous statistics is 10⁻¹².

The [results by test](../../psychpen/benchmarks/results/package-pass-rates.csv) give counts, maximum scaled errors and fields above their limits. PsychPen passed 2,277 checks, R passed 1,796 with defaults and 1,836 after adjustment. For example, in the sleepstudy random-slope model R passed 13 of 31 checks with defaults and all 31 after adjustment.

We checked 873 primary results and 1,404 additional results. The first 94 tests contributed [778 results from timed calls](../../psychpen/benchmarks/cases.mjs) and [1,309 additional results](../../psychpen/benchmarks/results/package-expanded.csv). The two [BIG5 tests](../../psychpen/benchmarks/results/big5-precision.csv) contributed 95 of each, identified by `section`. Additional results include standard errors, interval endpoints, simple effects, pairwise contrasts and diagnostics. Each endpoint counts once. We omit duplicate fields and the mirrored half of symmetric matrices.

In the additional results, `rSource` distinguishes fitted outputs and standard summaries (`output`) from [R calculations](../../psychpen/benchmarks/expanded/expanded.R) using the data or fitted parameters (`formula`). Blank `adjustedR` cells use the default value. The [reference calculations](../../psychpen/benchmarks/expanded/reference.py) use the same precision checks as the timed subset.

### Accuracy of the 873 results from timed calls

PsychPen passed all 873 checks. R passed 603 (69.07%) with default settings and 620 (71.02%) after adjustment. See references and errors for the [first 94 tests](../../psychpen/benchmarks/results/package-precision.csv) and [both BIG5 tests](../../psychpen/benchmarks/results/big5-precision.csv).

**Numerical accuracy** measures how close each result is to an independent reference. We applied the [same limits](development.md#numerical-accuracy-and-performance) to both programs, using direct calculations for 452 results and high-precision numerical solutions for 421.

**Agreement with R** measures the absolute difference between the two default outputs. For 662 results (75.83%), the difference was at most 10⁻⁸. In all 39 cases where it exceeded 10⁻⁶, PsychPen was closer to the independent reference.

The table groups 873 results into 446 rows by method and statistic. The first two numeric columns show PsychPen’s absolute errors against the independent references. The last two show absolute differences between PsychPen and R. **Each column reports its own maximum** in the original units, rounded after taking the maximum. The maxima may come from different parameters, items or datasets. A dash means the comparison does not apply or we did not adjust R’s settings. Zero indicates matching values.

[Default outputs for the first 94 tests](../../psychpen/benchmarks/results/package-accuracy.csv) · [BIG5 results](../../psychpen/benchmarks/results/big5-precision.csv) · [How we calculated the references](#independent-references)

| Method                            | Statistic                             | vs. direct calculation | vs. high-precision solution | vs. R (default) |         vs. R (adjusted) |
| --------------------------------- | ------------------------------------- | ---------------------: | --------------------------: | --------------: | -----------------------: |
| Descriptive statistics            | Mean                                  |           2.23 × 10⁻¹⁶ |                           – |    1.15 × 10⁻¹⁴ |                        – |
| Descriptive statistics            | SD                                    |           2.41 × 10⁻¹⁶ |                           – |    2.98 × 10⁻¹⁴ |                        – |
| Descriptive statistics            | Median                                |                      0 |                           – |               0 |                        – |
| Descriptive statistics            | Q1                                    |                      0 |                           – |               0 |                        – |
| Descriptive statistics            | Q3                                    |                      0 |                           – |               0 |                        – |
| Descriptive statistics            | Minimum                               |                      0 |                           – |               0 |                        – |
| Descriptive statistics            | Maximum                               |                      0 |                           – |               0 |                        – |
| Descriptive statistics            | Distinct values                       |                      0 |                           – |               0 |                        – |
| Descriptive statistics            | Mode                                  |                      0 |                           – |               0 |                        – |
| Extended descriptives             | SE                                    |           4.39 × 10⁻¹⁷ |                           – |    2.22 × 10⁻¹⁶ |                        – |
| Extended descriptives             | Lower limit                           |                      – |                3.27 × 10⁻¹⁵ |    7.11 × 10⁻¹⁵ |                        – |
| Extended descriptives             | Upper limit                           |                      – |                2.45 × 10⁻¹⁵ |    7.11 × 10⁻¹⁵ |                        – |
| Extended descriptives             | IQR                                   |                      0 |                           – |               0 |                        – |
| Extended descriptives             | CV                                    |           1.26 × 10⁻¹⁷ |                           – |    5.55 × 10⁻¹⁷ |                        – |
| Extended descriptives             | MAD                                   |                      0 |                           – |               0 |                        – |
| Extended descriptives             | Skewness                              |           1.48 × 10⁻¹⁵ |                           – |    3.66 × 10⁻¹⁵ |                        – |
| Extended descriptives             | Excess kurtosis                       |           2.46 × 10⁻¹⁵ |                           – |    6.22 × 10⁻¹⁵ |                        – |
| Extended descriptives             | 90th percentile                       |                      0 |                           – |               0 |                        – |
| Extended descriptives             | Percentile rank of 40                 |           1.82 × 10⁻¹⁵ |                           – |               0 |                        – |
| Box plot                          | Lower whisker                         |                      0 |                           – |               0 |                        – |
| Box plot                          | Q1                                    |                      0 |                           – |               0 |                        – |
| Box plot                          | Median                                |                      0 |                           – |               0 |                        – |
| Box plot                          | Q3                                    |                      0 |                           – |               0 |                        – |
| Box plot                          | Upper whisker                         |                      0 |                           – |               0 |                        – |
| Box plot                          | Outlier count                         |                      0 |                           – |               0 |                        – |
| Normal Q–Q plot                   | Theoretical quantile                  |                      – |                1.23 × 10⁻¹⁵ |    8.88 × 10⁻¹⁶ |                        – |
| Normal Q–Q plot                   | Sample quantile                       |           5.41 × 10⁻¹⁶ |                           – |       4 × 10⁻¹⁵ |                        – |
| 1D K-means                        | Cluster size                          |                      0 |                           – |               0 |                        – |
| 1D K-means                        | Cluster center                        |           4.47 × 10⁻¹⁶ |                           – |               0 |                        – |
| Goodness of fit                   | χ²                                    |           2.24 × 10⁻¹⁴ |                           – |    1.42 × 10⁻¹⁴ |                        – |
| Goodness of fit                   | df                                    |                      0 |                           – |               0 |                        – |
| Goodness of fit                   | p                                     |                      – |                8.09 × 10⁻³² |    5.47 × 10⁻³² |                        – |
| Goodness of fit                   | w                                     |           7.03 × 10⁻¹⁷ |                           – |               0 |                        – |
| Independence                      | χ²                                    |           7.77 × 10⁻¹⁶ |                           – |               0 |                        – |
| Independence                      | df                                    |                      0 |                           – |               0 |                        – |
| Independence                      | p                                     |                      – |                4.18 × 10⁻¹⁶ |       5 × 10⁻¹⁶ |                        – |
| Independence                      | V                                     |           2.48 × 10⁻¹⁷ |                           – |               0 |                        – |
| Fisher’s exact test               | p                                     |           2.89 × 10⁻¹⁶ |                           – |    2.22 × 10⁻¹⁶ |                        – |
| Exact binomial test               | Proportion                            |           3.67 × 10⁻¹⁸ |                           – |               0 |                        – |
| Exact binomial test               | p                                     |           1.92 × 10⁻¹⁶ |                           – |    1.11 × 10⁻¹⁶ |                        – |
| Exact binomial test               | Lower limit                           |                      – |                4.25 × 10⁻¹⁷ |               0 |                        – |
| Exact binomial test               | Upper limit                           |                      – |                7.94 × 10⁻¹⁷ |               0 |                        – |
| Two proportions                   | Proportion difference                 |           9.67 × 10⁻¹⁹ |                           – |    5.55 × 10⁻¹⁷ |                        – |
| Two proportions                   | χ²                                    |           5.83 × 10⁻¹⁸ |                           – |    1.39 × 10⁻¹⁷ |                        – |
| Two proportions                   | p                                     |                      – |                1.17 × 10⁻¹⁶ |    1.11 × 10⁻¹⁶ |                        – |
| Two proportions                   | Lower limit                           |                      – |                1.29 × 10⁻¹⁷ |               0 |                        – |
| Two proportions                   | Upper limit                           |                      – |                1.48 × 10⁻¹⁷ |    1.11 × 10⁻¹⁶ |                        – |
| McNemar’s test                    | χ²                                    |           9.69 × 10⁻¹⁶ |                           – |               0 |                        – |
| McNemar’s test                    | p                                     |                      – |                2.85 × 10⁻²¹ |    3.39 × 10⁻²⁰ |                        – |
| McNemar’s test                    | Exact p                               |           6.78 × 10⁻²¹ |                           – |    3.39 × 10⁻²¹ |                        – |
| One-sample t                      | t                                     |           1.42 × 10⁻¹⁴ |                           – |    2.84 × 10⁻¹⁴ |                        – |
| One-sample t                      | df                                    |                      0 |                           – |               0 |                        – |
| One-sample t                      | p                                     |                      – |               1.91 × 10⁻²²⁶ |   3.01 × 10⁻²²⁶ |                        – |
| One-sample t                      | Lower limit                           |                      – |                3.17 × 10⁻¹⁶ |    3.55 × 10⁻¹⁵ |                        – |
| One-sample t                      | Upper limit                           |                      – |                 8.6 × 10⁻¹⁶ |    3.55 × 10⁻¹⁵ |                        – |
| Student’s t                       | t                                     |           8.36 × 10⁻¹⁶ |                           – |    1.95 × 10⁻¹⁴ |                        – |
| Student’s t                       | df                                    |                      0 |                           – |               0 |                        – |
| Student’s t                       | p                                     |                      – |                9.38 × 10⁻³¹ |    1.21 × 10⁻²⁸ |                        – |
| Student’s t                       | Lower limit                           |                      – |                9.09 × 10⁻¹⁶ |    2.84 × 10⁻¹⁴ |                        – |
| Student’s t                       | Upper limit                           |                      – |                1.74 × 10⁻¹⁵ |    3.02 × 10⁻¹⁴ |                        – |
| Paired t                          | t                                     |            1.1 × 10⁻¹⁵ |                           – |               0 |                        – |
| Paired t                          | df                                    |                      0 |                           – |               0 |                        – |
| Paired t                          | p                                     |                      – |                1.43 × 10⁻²⁸ |    1.21 × 10⁻²⁷ |                        – |
| Paired t                          | Lower limit                           |                      – |                5.88 × 10⁻¹⁷ |    2.22 × 10⁻¹⁶ |                        – |
| Paired t                          | Upper limit                           |                      – |                4.21 × 10⁻¹⁷ |    2.22 × 10⁻¹⁶ |                        – |
| Welch’s t                         | t                                     |            2.2 × 10⁻¹⁵ |                           – |    1.95 × 10⁻¹⁴ |                        – |
| Welch’s t                         | df                                    |           9.84 × 10⁻¹⁴ |                           – |    2.84 × 10⁻¹⁴ |                        – |
| Welch’s t                         | p                                     |                      – |                3.97 × 10⁻²⁹ |    3.83 × 10⁻²⁸ |                        – |
| Welch’s t                         | Lower limit                           |                      – |                5.24 × 10⁻¹⁶ |    2.66 × 10⁻¹⁴ |                        – |
| Welch’s t                         | Upper limit                           |                      – |                2.12 × 10⁻¹⁵ |    3.02 × 10⁻¹⁴ |                        – |
| One-sample Z                      | Mean or mean difference               |           4.11 × 10⁻¹⁶ |                           – |    7.11 × 10⁻¹⁵ |                        – |
| One-sample Z                      | SE                                    |           4.39 × 10⁻¹⁷ |                           – |               0 |                        – |
| One-sample Z                      | z                                     |           3.22 × 10⁻¹⁵ |                           – |    1.07 × 10⁻¹⁴ |                        – |
| One-sample Z                      | p                                     |                      – |               4.32 × 10⁻²³² |   1.48 × 10⁻²³¹ |                        – |
| One-sample Z                      | Lower limit                           |                      – |                1.26 × 10⁻¹⁵ |    7.11 × 10⁻¹⁵ |                        – |
| One-sample Z                      | Upper limit                           |                      – |                2.08 × 10⁻¹⁵ |    7.11 × 10⁻¹⁵ |                        – |
| Independent-samples Z             | Mean or mean difference               |           1.32 × 10⁻¹⁵ |                           – |    2.84 × 10⁻¹⁴ |                        – |
| Independent-samples Z             | SE                                    |           2.17 × 10⁻¹⁶ |                           – |    2.22 × 10⁻¹⁶ |                        – |
| Independent-samples Z             | z                                     |           1.48 × 10⁻¹⁵ |                           – |    1.95 × 10⁻¹⁴ |                        – |
| Independent-samples Z             | p                                     |                      – |                 4.6 × 10⁻³⁰ |    6.76 × 10⁻²⁹ |                        – |
| Independent-samples Z             | Lower limit                           |                      – |                1.25 × 10⁻¹⁵ |    2.84 × 10⁻¹⁴ |                        – |
| Independent-samples Z             | Upper limit                           |                      – |                 1.4 × 10⁻¹⁵ |    3.02 × 10⁻¹⁴ |                        – |
| One variance                      | Sample variance                       |           4.97 × 10⁻¹⁵ |                           – |    8.53 × 10⁻¹⁴ |                        – |
| One variance                      | χ²                                    |           1.71 × 10⁻¹⁴ |                           – |    2.27 × 10⁻¹³ |                        – |
| One variance                      | df                                    |                      0 |                           – |               0 |                        – |
| One variance                      | p                                     |                      – |                3.81 × 10⁻²⁰ |    2.78 × 10⁻¹⁹ |                        – |
| One variance                      | Lower limit                           |                      – |                2.62 × 10⁻¹⁵ |    7.11 × 10⁻¹⁴ |                        – |
| One variance                      | Upper limit                           |                      – |                3.91 × 10⁻¹⁴ |    8.53 × 10⁻¹⁴ |                        – |
| Variance ratio F                  | Variance ratio                        |           9.85 × 10⁻¹⁷ |                           – |               0 |                        – |
| Variance ratio F                  | F                                     |           9.85 × 10⁻¹⁷ |                           – |               0 |                        – |
| Variance ratio F                  | df1                                   |                      0 |                           – |               0 |                        – |
| Variance ratio F                  | df2                                   |                      0 |                           – |               0 |                        – |
| Variance ratio F                  | p                                     |                      – |                4.89 × 10⁻¹⁶ |    7.77 × 10⁻¹⁶ |                        – |
| Variance ratio F                  | Lower limit                           |                      – |                1.53 × 10⁻¹⁶ |    2.22 × 10⁻¹⁶ |                        – |
| Variance ratio F                  | Upper limit                           |                      – |                4.54 × 10⁻¹⁷ |    2.22 × 10⁻¹⁶ |                        – |
| Mood’s median test                | Median                                |                      0 |                           – |               0 |                        – |
| Mood’s median test                | χ²                                    |           4.44 × 10⁻¹⁵ |                           – |               0 |                        – |
| Mood’s median test                | df                                    |                      0 |                           – |               0 |                        – |
| Mood’s median test                | p                                     |                      – |                3.11 × 10⁻²³ |    1.16 × 10⁻²³ |                        – |
| Cochran’s Q                       | χ²                                    |            5.3 × 10⁻¹⁵ |                           – |               0 |                        – |
| Cochran’s Q                       | df                                    |                      0 |                           – |               0 |                        – |
| Cochran’s Q                       | p                                     |                      – |                1.35 × 10⁻³¹ |    6.47 × 10⁻³² |                        – |
| Two-sample K–S                    | D                                     |           1.04 × 10⁻¹⁷ |                           – |    2.78 × 10⁻¹⁶ |                        – |
| Two-sample K–S                    | p                                     |                      – |                6.55 × 10⁻²⁷ |    3.49 × 10⁻²⁵ |                        – |
| Mann–Whitney U                    | U                                     |                      0 |                           – |               0 |                        – |
| Mann–Whitney U                    | p                                     |                      – |                1.03 × 10⁻²⁹ |    1.03 × 10⁻¹⁶ |                        – |
| Sign test                         | Positive signs                        |                      0 |                           – |               0 |                        – |
| Sign test                         | Negative signs                        |                      0 |                           – |               0 |                        – |
| Sign test                         | Ties                                  |                      0 |                           – |               0 |                        – |
| Sign test                         | Proportion                            |           2.47 × 10⁻¹⁷ |                           – |               0 |                        – |
| Sign test                         | p                                     |                      0 |                           – |               0 |                        – |
| Sign test                         | Lower limit                           |                      – |                1.99 × 10⁻¹⁸ |    5.55 × 10⁻¹⁷ |                        – |
| Sign test                         | Upper limit                           |                      – |                   2 × 10⁻¹⁶ |    1.11 × 10⁻¹⁶ |                        – |
| Wilcoxon signed rank              | V                                     |                      0 |                           – |               0 |                        – |
| Wilcoxon signed rank              | p                                     |                      0 |                           – |               0 |                        – |
| Kruskal–Wallis                    | H                                     |           4.64 × 10⁻¹⁵ |                           – |    1.35 × 10⁻¹³ |                        – |
| Kruskal–Wallis                    | p                                     |                      – |                9.34 × 10⁻²⁹ |     2.1 × 10⁻²⁷ |                        – |
| Friedman test                     | χ²                                    |           6.68 × 10⁻¹⁵ |                           – |               0 |                        – |
| Friedman test                     | p                                     |                      – |                3.09 × 10⁻³⁵ |    1.43 × 10⁻³⁵ |                        – |
| Paired t sample size              | Sample size                           |                      – |                           0 |               0 |                        – |
| Paired t sample size              | Power                                 |                      – |                6.32 × 10⁻¹⁶ |    1.12 × 10⁻¹³ |                        – |
| Shapiro–Wilk                      | W                                     |                      – |                9.13 × 10⁻¹⁶ |               0 |                        – |
| Shapiro–Wilk                      | p                                     |                      – |                2.89 × 10⁻²⁵ |    4.85 × 10⁻²⁷ |                        – |
| Lilliefors                        | D                                     |                      – |                1.54 × 10⁻¹⁶ |    3.11 × 10⁻¹⁵ |                        – |
| Lilliefors                        | p                                     |                      – |                2.99 × 10⁻²⁹ |    6.53 × 10⁻²⁸ |                        – |
| Skewness & kurtosis               | Skewness                              |           1.84 × 10⁻¹⁵ |                           – |    2.44 × 10⁻¹⁵ |                        – |
| Skewness & kurtosis               | Skewness z                            |           2.01 × 10⁻¹⁴ |                           – |    2.58 × 10⁻¹⁴ |                        – |
| Skewness & kurtosis               | Skewness p                            |                      – |                1.29 × 10⁻²⁵ |    1.66 × 10⁻²⁵ |                        – |
| Skewness & kurtosis               | Excess kurtosis                       |           1.69 × 10⁻¹⁴ |                           – |    1.91 × 10⁻¹⁴ |                        – |
| Skewness & kurtosis               | Kurtosis z                            |           9.03 × 10⁻¹⁴ |                           – |    1.02 × 10⁻¹³ |                        – |
| Skewness & kurtosis               | Kurtosis p                            |                      – |                7.95 × 10⁻¹⁶ |    8.99 × 10⁻¹⁶ |                        – |
| Levene’s test                     | F                                     |           1.02 × 10⁻¹⁵ |                           – |    1.11 × 10⁻¹⁶ |                        – |
| Levene’s test                     | df1                                   |                      0 |                           – |               0 |                        – |
| Levene’s test                     | df2                                   |                      0 |                           – |               0 |                        – |
| Levene’s test                     | p                                     |                      – |                1.04 × 10⁻¹⁵ |    6.11 × 10⁻¹⁶ |                        – |
| One-way ANOVA                     | F                                     |            2.6 × 10⁻¹⁴ |                           – |    1.35 × 10⁻¹³ |                        – |
| One-way ANOVA                     | df1                                   |                      0 |                           – |               0 |                        – |
| One-way ANOVA                     | df2                                   |                      0 |                           – |               0 |                        – |
| One-way ANOVA                     | p                                     |                      – |                2.07 × 10⁻²⁸ |    1.01 × 10⁻²⁷ |                        – |
| Welch ANOVA                       | F                                     |           4.58 × 10⁻¹⁵ |                           – |    1.42 × 10⁻¹³ |                        – |
| Welch ANOVA                       | df1                                   |                      0 |                           – |               0 |                        – |
| Welch ANOVA                       | df2                                   |           3.54 × 10⁻¹⁵ |                           – |               0 |                        – |
| Welch ANOVA                       | p                                     |                      – |                2.21 × 10⁻²⁷ |    9.55 × 10⁻²⁶ |                        – |
| Repeated measures                 | F                                     |           7.11 × 10⁻¹⁵ |                           – |    1.56 × 10⁻¹³ |                        – |
| Repeated measures                 | p                                     |                      – |                5.94 × 10⁻⁴⁷ |    4.81 × 10⁻⁴⁶ |                        – |
| Two-way ANOVA                     | F                                     |           4.32 × 10⁻¹⁵ |                           – |    1.49 × 10⁻¹³ |                        – |
| Two-way ANOVA                     | p                                     |                      – |                 1.1 × 10⁻¹⁵ |    7.26 × 10⁻¹⁴ |                        – |
| Factorial ANOVA                   | Effect SS                             |           2.15 × 10⁻¹⁵ |                           – |    3.24 × 10⁻¹³ |                        – |
| Factorial ANOVA                   | df1                                   |                      0 |                           – |               0 |                        – |
| Factorial ANOVA                   | Effect MS                             |           2.15 × 10⁻¹⁵ |                           – |    3.24 × 10⁻¹³ |                        – |
| Factorial ANOVA                   | F                                     |           1.62 × 10⁻¹⁵ |                           – |    2.43 × 10⁻¹³ |                        – |
| Factorial ANOVA                   | p                                     |                      – |                5.85 × 10⁻¹⁶ |    1.14 × 10⁻¹¹ |                        – |
| Factorial ANOVA                   | Partial η²                            |           5.58 × 10⁻¹⁸ |                           – |    8.32 × 10⁻¹⁶ |                        – |
| Factorial ANOVA                   | Error SS                              |           4.28 × 10⁻¹⁴ |                           – |    3.98 × 10⁻¹³ |                        – |
| Factorial ANOVA                   | df2                                   |                      0 |                           – |               0 |                        – |
| Factorial ANOVA                   | Error MS                              |           1.01 × 10⁻¹⁶ |                           – |    1.33 × 10⁻¹⁵ |                        – |
| Factorial repeated-measures ANOVA | Effect SS                             |           1.14 × 10⁻¹³ |                           – |    3.98 × 10⁻¹³ |                        – |
| Factorial repeated-measures ANOVA | df1                                   |                      0 |                           – |               0 |                        – |
| Factorial repeated-measures ANOVA | Effect MS                             |           1.14 × 10⁻¹³ |                           – |    3.98 × 10⁻¹³ |                        – |
| Factorial repeated-measures ANOVA | F                                     |           1.82 × 10⁻¹⁵ |                           – |    7.55 × 10⁻¹⁵ |                        – |
| Factorial repeated-measures ANOVA | p                                     |                      – |                6.59 × 10⁻¹⁶ |    1.08 × 10⁻¹⁵ |                        – |
| Factorial repeated-measures ANOVA | Partial η²                            |           1.45 × 10⁻¹⁶ |                           – |    5.55 × 10⁻¹⁶ |                        – |
| Factorial repeated-measures ANOVA | Error SS                              |           5.46 × 10⁻¹³ |                           – |    1.36 × 10⁻¹² |                        – |
| Factorial repeated-measures ANOVA | df2                                   |                      0 |                           – |               0 |                        – |
| Factorial repeated-measures ANOVA | Error MS                              |           6.69 × 10⁻¹⁴ |                           – |    1.71 × 10⁻¹³ |                        – |
| Mixed ANOVA                       | F                                     |            2.8 × 10⁻¹⁵ |                           – |    3.91 × 10⁻¹⁴ |                        – |
| Mixed ANOVA                       | p                                     |                      – |                1.42 × 10⁻¹⁷ |    1.08 × 10⁻¹⁶ |                        – |
| ANCOVA                            | F                                     |           1.59 × 10⁻¹⁵ |                           – |    2.66 × 10⁻¹⁵ |                        – |
| ANCOVA                            | df1                                   |                      0 |                           – |               0 |                        – |
| ANCOVA                            | df2                                   |                      0 |                           – |               0 |                        – |
| ANCOVA                            | p                                     |                      – |                9.02 × 10⁻¹⁹ |    1.73 × 10⁻¹⁸ |                        – |
| MANOVA                            | Pillai                                |            7.8 × 10⁻¹⁸ |                           – |    1.14 × 10⁻¹⁵ |                        – |
| MANOVA                            | F                                     |           2.88 × 10⁻¹⁵ |                           – |    5.04 × 10⁻¹³ |                        – |
| MANOVA                            | df1                                   |                      0 |                           – |               0 |                        – |
| MANOVA                            | df2                                   |                      0 |                           – |               0 |                        – |
| MANOVA                            | p                                     |                      – |                1.64 × 10⁻²⁵ |    1.56 × 10⁻²⁴ |                        – |
| Tukey HSD                         | Mean difference                       |           1.07 × 10⁻¹⁵ |                           – |    1.78 × 10⁻¹⁵ |                        – |
| Tukey HSD                         | Interval half-width                   |                      – |                   1 × 10⁻¹⁵ |    6.73 × 10⁻¹¹ |                        – |
| Tukey HSD                         | p                                     |                      – |                6.08 × 10⁻¹⁷ |     3.4 × 10⁻¹³ |                        – |
| Games–Howell                      | Mean difference                       |           1.07 × 10⁻¹⁵ |                           – |    1.78 × 10⁻¹⁵ |                        – |
| Games–Howell                      | df                                    |            3.7 × 10⁻¹⁵ |                           – |    3.55 × 10⁻¹⁵ |                        – |
| Games–Howell                      | q                                     |           1.01 × 10⁻¹⁵ |                           – |    8.88 × 10⁻¹⁶ |                        – |
| Games–Howell                      | p                                     |                      – |                1.58 × 10⁻¹⁶ |    4.81 × 10⁻¹³ |                        – |
| Games–Howell                      | Lower limit                           |                      – |                8.99 × 10⁻¹⁵ |     1.17 × 10⁻⁷ |                        – |
| Games–Howell                      | Upper limit                           |                      – |                1.11 × 10⁻¹⁴ |     1.17 × 10⁻⁷ |                        – |
| Holm & BH                         | Holm p                                |                      – |                6.46 × 10⁻¹⁶ |    6.94 × 10⁻¹⁶ |                        – |
| Holm & BH                         | BH p                                  |                      – |                3.74 × 10⁻¹⁶ |    3.75 × 10⁻¹⁶ |                        – |
| Point-biserial correlation        | r                                     |           4.19 × 10⁻¹⁸ |                           – |    6.94 × 10⁻¹⁸ |                        – |
| Point-biserial correlation        | t                                     |           6.94 × 10⁻¹⁷ |                           – |    9.71 × 10⁻¹⁷ |                        – |
| Point-biserial correlation        | p                                     |                      – |                1.39 × 10⁻¹⁸ |    2.22 × 10⁻¹⁶ |                        – |
| Point-biserial correlation        | Lower limit                           |                      – |                9.34 × 10⁻¹⁸ |    5.55 × 10⁻¹⁷ |                        – |
| Point-biserial correlation        | Upper limit                           |                      – |                4.23 × 10⁻¹⁸ |    5.55 × 10⁻¹⁷ |                        – |
| Phi coefficient                   | Phi coefficient                       |           1.65 × 10⁻¹⁸ |                           – |    1.11 × 10⁻¹⁶ |                        – |
| Phi coefficient                   | χ²                                    |           9.45 × 10⁻¹⁷ |                           – |    1.39 × 10⁻¹⁷ |                        – |
| Phi coefficient                   | p                                     |                      – |                3.24 × 10⁻¹⁶ |    2.22 × 10⁻¹⁶ |                        – |
| Phi coefficient                   | Fisher’s two-sided p                  |           2.89 × 10⁻¹⁶ |                           – |    2.22 × 10⁻¹⁶ |                        – |
| Kendall’s W                       | W                                     |            1.2 × 10⁻¹⁷ |                           – |               0 |                        – |
| Kendall’s W                       | χ²                                    |           6.46 × 10⁻¹⁵ |                           – |               0 |                        – |
| Kendall’s W                       | df                                    |                      0 |                           – |               0 |                        – |
| Kendall’s W                       | p                                     |                      – |                2.97 × 10⁻²⁸ |    2.63 × 10⁻²⁸ |                        – |
| Pearson                           | r                                     |            1.7 × 10⁻¹⁶ |                           – |    2.06 × 10⁻¹⁴ |                        – |
| Pearson                           | t                                     |           3.47 × 10⁻¹⁴ |                           – |     5.3 × 10⁻¹² |                        – |
| Pearson                           | p                                     |                      – |                3.21 × 10⁻⁹⁵ |    5.02 × 10⁻⁹⁵ |                        – |
| Pearson                           | Lower limit                           |                      – |                2.57 × 10⁻¹⁶ |    2.07 × 10⁻¹⁴ |                        – |
| Pearson                           | Upper limit                           |                      – |                6.98 × 10⁻¹⁷ |    2.04 × 10⁻¹⁴ |                        – |
| Kendall’s τ-b                     | τ-b                                   |           8.91 × 10⁻¹⁸ |                           – |               0 |                        – |
| Kendall’s τ-b                     | p                                     |                      – |                7.77 × 10⁻⁴¹ |    3.44 × 10⁻⁴⁰ |                        – |
| Spearman                          | ρ                                     |            1.9 × 10⁻¹⁷ |                           – |    5.55 × 10⁻¹⁷ |                        – |
| Spearman                          | p                                     |                      – |                4.75 × 10⁻⁸⁵ |    1.11 × 10⁻⁸⁴ |                        – |
| Partial correlation               | r                                     |           6.92 × 10⁻¹⁷ |                           – |    1.67 × 10⁻¹⁶ |                        – |
| Partial correlation               | t                                     |           2.55 × 10⁻¹⁵ |                           – |    7.11 × 10⁻¹⁵ |                        – |
| Partial correlation               | p                                     |                      – |                 4.5 × 10⁻⁵¹ |    1.47 × 10⁻⁵⁰ |                        – |
| Partial correlation               | Lower limit                           |                      – |                7.44 × 10⁻¹⁷ |    1.67 × 10⁻¹⁶ |                        – |
| Partial correlation               | Upper limit                           |                      – |                7.55 × 10⁻¹⁷ |    1.11 × 10⁻¹⁶ |                        – |
| Independent correlations          | r                                     |           1.66 × 10⁻¹⁶ |                           – |    1.55 × 10⁻¹⁵ |                        – |
| Independent correlations          | Difference in r                       |           2.99 × 10⁻¹⁶ |                           – |    2.22 × 10⁻¹⁵ |                        – |
| Independent correlations          | z                                     |           6.96 × 10⁻¹⁵ |                           – |    4.73 × 10⁻¹⁴ |                        – |
| Independent correlations          | p                                     |                      – |                3.16 × 10⁻¹⁵ |    2.07 × 10⁻¹⁴ |                        – |
| Simple regression                 | Intercept                             |           7.98 × 10⁻¹⁷ |                           – |    1.36 × 10⁻¹² |                        – |
| Simple regression                 | Slope                                 |           4.39 × 10⁻¹⁷ |                           – |    9.56 × 10⁻¹⁴ |                        – |
| Simple regression                 | Intercept SE                          |           1.38 × 10⁻¹⁷ |                           – |       1 × 10⁻¹⁴ |                        – |
| Simple regression                 | Slope SE                              |           9.52 × 10⁻¹⁹ |                           – |    2.51 × 10⁻¹⁶ |                        – |
| Simple regression                 | R²                                    |           5.46 × 10⁻¹⁶ |                           – |    8.88 × 10⁻¹⁵ |                        – |
| Simple regression                 | Adjusted R²                           |           5.97 × 10⁻¹⁶ |                           – |    8.88 × 10⁻¹⁵ |                        – |
| Multiple regression               | Intercept                             |           7.99 × 10⁻¹⁵ |                           – |    1.78 × 10⁻¹⁵ |                        – |
| Multiple regression               | Slope                                 |           2.59 × 10⁻¹⁷ |                           – |    6.94 × 10⁻¹⁷ |                        – |
| Multiple regression               | Intercept SE                          |           6.53 × 10⁻¹⁷ |                           – |               0 |                        – |
| Multiple regression               | Slope SE                              |           1.51 × 10⁻¹⁸ |                           – |    1.73 × 10⁻¹⁸ |                        – |
| Multiple regression               | R²                                    |           7.08 × 10⁻¹⁷ |                           – |    2.78 × 10⁻¹⁶ |                        – |
| Multiple regression               | Adjusted R²                           |           1.01 × 10⁻¹⁶ |                           – |    3.33 × 10⁻¹⁶ |                        – |
| Quadratic trend                   | Intercept                             |            3.7 × 10⁻¹⁶ |                           – |    3.71 × 10⁻¹⁶ |                        – |
| Quadratic trend                   | Linear coefficient                    |           6.42 × 10⁻¹⁶ |                           – |    4.36 × 10⁻¹⁶ |                        – |
| Quadratic trend                   | Quadratic coefficient                 |           3.08 × 10⁻¹⁶ |                           – |    4.44 × 10⁻¹⁶ |                        – |
| Forward selection                 | Selected predictor index              |                      0 |                           – |               0 |                        – |
| Forward selection                 | Intercept                             |           1.15 × 10⁻¹⁴ |                           – |    7.11 × 10⁻¹⁵ |                        – |
| Forward selection                 | Slope                                 |           3.98 × 10⁻¹⁷ |                           – |    6.94 × 10⁻¹⁷ |                        – |
| Forward selection                 | Intercept SE                          |           1.76 × 10⁻¹⁶ |                           – |    2.22 × 10⁻¹⁶ |                        – |
| Forward selection                 | Slope SE                              |           1.51 × 10⁻¹⁸ |                           – |    1.56 × 10⁻¹⁷ |                        – |
| Forward selection                 | R²                                    |           7.08 × 10⁻¹⁷ |                           – |    2.78 × 10⁻¹⁶ |                        – |
| Forward selection                 | Adjusted R²                           |           1.01 × 10⁻¹⁶ |                           – |    3.33 × 10⁻¹⁶ |                        – |
| Blockwise regression              | ΔR²                                   |           1.54 × 10⁻¹⁶ |                           – |    2.78 × 10⁻¹⁶ |                        – |
| Blockwise regression              | ΔF                                    |           9.58 × 10⁻¹⁴ |                           – |    1.14 × 10⁻¹³ |                        – |
| Blockwise regression              | p                                     |                      – |                4.68 × 10⁻⁹³ |    4.82 × 10⁻⁹³ |                        – |
| Binary logistic                   | Intercept                             |                      – |                1.33 × 10⁻¹⁵ |     1.18 × 10⁻⁸ | 3.55 × 10⁻¹⁵<sup>a</sup> |
| Binary logistic                   | Slope                                 |                      – |                1.93 × 10⁻¹⁷ |    3.44 × 10⁻¹⁰ | 1.91 × 10⁻¹⁷<sup>a</sup> |
| Binary logistic                   | Intercept SE                          |                      – |                2.08 × 10⁻¹⁶ |     2.35 × 10⁻⁵ |  1.02 × 10⁻⁹<sup>a</sup> |
| Binary logistic                   | Slope SE                              |                      – |                4.28 × 10⁻¹⁸ |     7.01 × 10⁻⁷ | 3.03 × 10⁻¹¹<sup>a</sup> |
| Binary logistic                   | Likelihood ratio χ²                   |                      – |                 9.4 × 10⁻¹⁵ |    1.42 × 10⁻¹² | 1.36 × 10⁻¹²<sup>a</sup> |
| Binary logistic                   | AIC                                   |                      – |                1.45 × 10⁻¹⁴ |    5.68 × 10⁻¹⁴ | 1.14 × 10⁻¹³<sup>a</sup> |
| Binary logistic                   | BIC                                   |                      – |                1.67 × 10⁻¹⁴ |    1.14 × 10⁻¹³ | 1.14 × 10⁻¹³<sup>a</sup> |
| Ordinal logistic                  | Slope                                 |                      – |                3.86 × 10⁻¹⁶ |     3.79 × 10⁻⁶ |   9.5 × 10⁻⁹<sup>b</sup> |
| Ordinal logistic                  | Threshold                             |                      – |                2.61 × 10⁻¹⁵ |     1.13 × 10⁻⁵ |  1.07 × 10⁻⁷<sup>b</sup> |
| Ordinal logistic                  | AIC                                   |                      – |                1.49 × 10⁻¹³ |     1.05 × 10⁻⁷ | 5.64 × 10⁻¹¹<sup>b</sup> |
| Ordinal logistic                  | BIC                                   |                      – |                6.75 × 10⁻¹³ |     1.05 × 10⁻⁷ | 5.64 × 10⁻¹¹<sup>b</sup> |
| Multinomial logistic              | Intercept                             |                      – |                1.05 × 10⁻¹⁵ |     7.02 × 10⁻⁶ |     2 × 10⁻⁷<sup>c</sup> |
| Multinomial logistic              | Slope                                 |                      – |                3.18 × 10⁻¹⁷ |      7.5 × 10⁻⁷ |  3.39 × 10⁻⁹<sup>c</sup> |
| Multinomial logistic              | AIC                                   |                      – |                1.14 × 10⁻¹⁴ |     3.54 × 10⁻⁹ | 2.27 × 10⁻¹³<sup>c</sup> |
| Multinomial logistic              | BIC                                   |                      – |                1.69 × 10⁻¹⁴ |     3.54 × 10⁻⁹ | 2.27 × 10⁻¹³<sup>c</sup> |
| ROC curve                         | AUC                                   |           3.38 × 10⁻¹⁷ |                           – |    2.22 × 10⁻¹⁵ |                        – |
| ROC curve                         | SE                                    |           1.88 × 10⁻¹⁸ |                           – |               0 |                        – |
| ROC curve                         | Lower limit                           |                      – |                4.24 × 10⁻¹⁷ |    2.22 × 10⁻¹⁵ |                        – |
| ROC curve                         | Upper limit                           |                      – |                2.52 × 10⁻¹⁷ |    2.22 × 10⁻¹⁵ |                        – |
| Random intercept                  | Null model ICC                        |                      – |                5.77 × 10⁻¹⁶ |    9.16 × 10⁻¹⁶ | 9.16 × 10⁻¹⁶<sup>f</sup> |
| Random intercept                  | Intercept                             |                      – |                2.36 × 10⁻¹⁶ |    1.95 × 10⁻¹⁴ | 5.33 × 10⁻¹⁵<sup>f</sup> |
| Random intercept                  | Slope                                 |                      – |                2.65 × 10⁻¹⁵ |    1.39 × 10⁻¹³ | 5.33 × 10⁻¹⁵<sup>f</sup> |
| Random intercept                  | Intercept SE                          |                      – |                6.54 × 10⁻¹⁶ |       7 × 10⁻¹⁴ | 6.94 × 10⁻¹⁶<sup>f</sup> |
| Random intercept                  | Slope SE                              |                      – |                7.35 × 10⁻¹⁷ |     1.1 × 10⁻¹⁵ | 1.94 × 10⁻¹⁶<sup>f</sup> |
| Random intercept                  | Log likelihood                        |                      – |                2.31 × 10⁻¹² |    7.28 × 10⁻¹² |            0<sup>f</sup> |
| Random intercept                  | Residual variance                     |                      – |                2.55 × 10⁻¹⁴ |    5.97 × 10⁻¹³ | 4.26 × 10⁻¹⁴<sup>f</sup> |
| Random intercept                  | Random intercept variance             |                      – |                3.25 × 10⁻¹⁴ |    4.23 × 10⁻¹² | 2.93 × 10⁻¹⁴<sup>f</sup> |
| Random slope                      | Null model ICC                        |                      – |                8.69 × 10⁻¹⁷ |    1.32 × 10⁻¹³ | 6.66 × 10⁻¹⁶<sup>f</sup> |
| Random slope                      | Intercept                             |           2.05 × 10⁻¹⁴ |                           – |               0 | 8.53 × 10⁻¹⁴<sup>f</sup> |
| Random slope                      | Slope                                 |           3.99 × 10⁻¹⁵ |                           – |    7.11 × 10⁻¹⁵ |            0<sup>f</sup> |
| Random slope                      | Intercept SE                          |           7.17 × 10⁻¹⁶ |                           – |     4.05 × 10⁻⁵ | 2.66 × 10⁻¹⁵<sup>f</sup> |
| Random slope                      | Slope SE                              |           2.51 × 10⁻¹⁵ |                           – |     6.15 × 10⁻⁶ | 1.33 × 10⁻¹⁵<sup>f</sup> |
| Random slope                      | Log likelihood                        |           8.48 × 10⁻¹⁴ |                           – |     1.32 × 10⁻⁹ |            0<sup>f</sup> |
| Random slope                      | Residual variance                     |           7.35 × 10⁻¹³ |                           – |         0.00138 | 4.55 × 10⁻¹³<sup>f</sup> |
| Random slope                      | Random intercept variance             |           1.27 × 10⁻¹³ |                           – |          0.0104 |            0<sup>f</sup> |
| Random slope                      | Random slope variance                 |           4.79 × 10⁻¹⁴ |                           – |     3.59 × 10⁻⁴ | 1.07 × 10⁻¹³<sup>f</sup> |
| Random slope                      | Intercept–slope covariance            |            1.4 × 10⁻¹⁴ |                           – |          0.0017 | 2.31 × 10⁻¹⁴<sup>f</sup> |
| Simple mediation                  | a                                     |           1.88 × 10⁻¹⁷ |                           – |    3.33 × 10⁻¹⁶ |                        – |
| Simple mediation                  | b                                     |            2.2 × 10⁻¹⁶ |                           – |    5.55 × 10⁻¹⁶ |                        – |
| Simple mediation                  | Direct effect                         |           6.45 × 10⁻¹⁸ |                           – |    2.78 × 10⁻¹⁶ |                        – |
| Simple mediation                  | Indirect effect                       |           1.64 × 10⁻¹⁶ |                           – |    3.05 × 10⁻¹⁶ |                        – |
| Simple mediation                  | Total effect                          |            1.2 × 10⁻¹⁶ |                           – |    3.33 × 10⁻¹⁶ |                        – |
| Parallel mediation                | Indirect effect                       |                      – |                 7.5 × 10⁻¹⁷ |               0 |                        – |
| Parallel mediation                | SE                                    |                      – |                3.68 × 10⁻¹⁸ |    3.47 × 10⁻¹⁷ |                        – |
| Parallel mediation                | Lower limit                           |                      – |                4.23 × 10⁻¹⁷ |    8.33 × 10⁻¹⁷ |                        – |
| Parallel mediation                | Upper limit                           |                      – |                1.49 × 10⁻¹⁶ |    5.55 × 10⁻¹⁷ |                        – |
| Moderation                        | Slope                                 |           2.38 × 10⁻¹⁶ |                           – |    1.94 × 10⁻¹⁵ |                        – |
| Moderation                        | Slope SE                              |           1.61 × 10⁻¹⁷ |                           – |    1.67 × 10⁻¹⁶ |                        – |
| Moderated mediation               | Index of moderated mediation          |                      – |                1.19 × 10⁻¹⁶ |    6.66 × 10⁻¹⁶ |                        – |
| Moderated mediation               | SE                                    |                      – |                3.13 × 10⁻¹⁷ |    8.33 × 10⁻¹⁷ |                        – |
| Moderated mediation               | Lower limit                           |                      – |                4.03 × 10⁻¹⁷ |    2.98 × 10⁻¹⁶ |                        – |
| Moderated mediation               | Upper limit                           |                      – |                1.27 × 10⁻¹⁶ |    2.22 × 10⁻¹⁵ |                        – |
| ICC                               | ICC1                                  |           9.77 × 10⁻¹⁷ |                           – |    4.44 × 10⁻¹⁶ |                        – |
| ICC                               | ICC2                                  |           1.33 × 10⁻¹⁶ |                           – |    5.55 × 10⁻¹⁶ |                        – |
| ICC                               | ICC3                                  |            1.3 × 10⁻¹⁶ |                           – |    5.55 × 10⁻¹⁶ |                        – |
| ICC                               | ICC1k                                 |           1.09 × 10⁻¹⁶ |                           – |    1.11 × 10⁻¹⁶ |                        – |
| ICC                               | ICC2k                                 |            7.2 × 10⁻¹⁷ |                           – |    2.22 × 10⁻¹⁶ |                        – |
| ICC                               | ICC3k                                 |           6.53 × 10⁻¹⁷ |                           – |    2.22 × 10⁻¹⁶ |                        – |
| Cohen’s κ                         | κ                                     |           2.48 × 10⁻¹⁶ |                           – |    4.16 × 10⁻¹⁷ |                        – |
| Cohen’s κ                         | SE                                    |           7.21 × 10⁻¹⁸ |                           – |               0 |                        – |
| Cohen’s κ                         | Lower limit                           |                      – |                2.07 × 10⁻¹⁶ |    1.39 × 10⁻¹⁷ |                        – |
| Cohen’s κ                         | Upper limit                           |                      – |                2.89 × 10⁻¹⁶ |    5.55 × 10⁻¹⁷ |                        – |
| Weighted κ                        | Linear κ                              |           1.61 × 10⁻¹⁶ |                           – |    1.67 × 10⁻¹⁶ |                        – |
| Weighted κ                        | Linear κ SE                           |           3.53 × 10⁻¹⁸ |                           – |    1.39 × 10⁻¹⁷ |                        – |
| Weighted κ                        | Linear κ Lower limit                  |                      – |                 2.3 × 10⁻¹⁶ |    2.22 × 10⁻¹⁶ |                        – |
| Weighted κ                        | Linear κ Upper limit                  |                      – |                1.19 × 10⁻¹⁶ |    1.67 × 10⁻¹⁶ |                        – |
| Weighted κ                        | Quadratic κ                           |           8.54 × 10⁻¹⁷ |                           – |               0 |                        – |
| Weighted κ                        | Quadratic κ SE                        |           1.72 × 10⁻¹⁸ |                           – |    1.39 × 10⁻¹⁷ |                        – |
| Weighted κ                        | Quadratic κ Lower limit               |                      – |                1.55 × 10⁻¹⁶ |               0 |                        – |
| Weighted κ                        | Quadratic κ Upper limit               |                      – |                4.03 × 10⁻¹⁷ |               0 |                        – |
| Item analysis                     | α                                     |           1.35 × 10⁻¹⁶ |                           – |    1.89 × 10⁻¹⁵ |                        – |
| Item analysis                     | Mean                                  |           3.48 × 10⁻¹⁶ |                           – |    3.55 × 10⁻¹⁵ |                        – |
| Item analysis                     | SD                                    |           5.55 × 10⁻¹⁶ |                           – |    1.33 × 10⁻¹⁴ |                        – |
| Item analysis                     | Corrected item–total r                |           5.24 × 10⁻¹⁵ |                           – |    1.15 × 10⁻¹⁴ |                        – |
| Item analysis                     | α if deleted                          |           5.33 × 10⁻¹⁵ |                           – |    6.88 × 10⁻¹⁵ |                        – |
| Reverse scoring & item analysis   | α                                     |           5.03 × 10⁻¹⁷ |                           – |    3.33 × 10⁻¹⁶ |                        – |
| Reverse scoring & item analysis   | Mean                                  |           2.39 × 10⁻¹⁶ |                           – |               0 |                        – |
| Reverse scoring & item analysis   | SD                                    |           4.47 × 10⁻¹⁷ |                           – |    2.22 × 10⁻¹⁵ |                        – |
| Reverse scoring & item analysis   | Corrected item–total r                |           1.22 × 10⁻¹⁵ |                           – |    8.88 × 10⁻¹⁶ |                        – |
| Reverse scoring & item analysis   | Discrimination                        |           1.28 × 10⁻¹⁶ |                           – |    1.11 × 10⁻¹⁶ |                        – |
| Test–retest                       | r                                     |           1.05 × 10⁻¹⁶ |                           – |    2.22 × 10⁻¹⁶ |                        – |
| Split-half                        | Spearman–Brown                        |           1.27 × 10⁻¹⁶ |                           – |    2.66 × 10⁻¹⁵ |                        – |
| Cronbach’s α                      | α                                     |           1.35 × 10⁻¹⁶ |                           – |    1.89 × 10⁻¹⁵ |                        – |
| Binary items, Cronbach’s α        | α                                     |           4.61 × 10⁻¹⁷ |                           – |               0 |                        – |
| McDonald’s ω                      | ω                                     |                      – |                2.35 × 10⁻¹⁷ |     8.85 × 10⁻⁸ | 2.41 × 10⁻¹⁰<sup>e</sup> |
| EFA                               | KMO                                   |           4.69 × 10⁻¹⁷ |                           – |    3.11 × 10⁻¹⁵ |                        – |
| EFA                               | χ²                                    |           1.74 × 10⁻¹³ |                           – |    1.19 × 10⁻¹⁰ |                        – |
| EFA                               | Loading                               |                      – |                1.53 × 10⁻¹⁶ |     7.67 × 10⁻⁷ | 1.17 × 10⁻¹⁰<sup>d</sup> |
| EFA                               | Eigenvalue                            |                      – |                4.73 × 10⁻¹⁶ |    1.78 × 10⁻¹⁴ |                        – |
| EFA                               | Suggested factors                     |                      – |                           0 |               0 |                        – |
| CFA (ML)                          | χ²                                    |                      – |                4.41 × 10⁻¹⁵ |    1.78 × 10⁻¹⁰ |                        – |
| CFA (ML)                          | df                                    |                      0 |                           – |               0 |                        – |
| CFA (ML)                          | p                                     |                      – |                4.87 × 10⁻²³ |    5.68 × 10⁻¹⁹ |                        – |
| CFA (ML)                          | CFI                                   |                      – |                8.33 × 10⁻¹⁷ |    2.02 × 10⁻¹³ |                        – |
| CFA (ML)                          | TLI                                   |                      – |                1.25 × 10⁻¹⁶ |    3.03 × 10⁻¹³ |                        – |
| CFA (ML)                          | RMSEA                                 |                      – |                7.54 × 10⁻¹⁸ |    1.34 × 10⁻¹³ |                        – |
| CFA (ML)                          | SRMR                                  |                      – |                8.57 × 10⁻¹⁸ |    9.73 × 10⁻¹⁰ |                        – |
| CFA (ML)                          | AIC                                   |                      – |                 3.6 × 10⁻¹³ |    1.78 × 10⁻¹⁰ |                        – |
| CFA (ML)                          | BIC                                   |                      – |                5.85 × 10⁻¹³ |    1.78 × 10⁻¹⁰ |                        – |
| CFA (ML)                          | Standardized loading                  |                      – |                2.82 × 10⁻¹⁵ |     3.44 × 10⁻⁷ |                        – |
| CFA (ML)                          | Unstandardized loading                |                      – |                 6.6 × 10⁻¹⁵ |     6.29 × 10⁻⁷ |                        – |
| CFA (ML)                          | Loading SE                            |                      – |                 1.2 × 10⁻¹⁵ |      1.3 × 10⁻⁷ |                        – |
| CFA (MLR)                         | Scaled χ²                             |                      – |                4.19 × 10⁻¹³ |     9.52 × 10⁻⁶ |                        – |
| CFA (MLR)                         | df                                    |                      0 |                           – |               0 |                        – |
| CFA (MLR)                         | p                                     |                      – |                6.65 × 10⁻²² |    1.54 × 10⁻¹⁴ |                        – |
| CFA (MLR)                         | CFI                                   |                      – |                3.59 × 10⁻¹⁶ |     1.13 × 10⁻⁸ |                        – |
| CFA (MLR)                         | TLI                                   |                      – |                5.94 × 10⁻¹⁶ |     1.69 × 10⁻⁸ |                        – |
| CFA (MLR)                         | RMSEA                                 |                      – |                3.11 × 10⁻¹⁶ |     7.05 × 10⁻⁹ |                        – |
| CFA (MLR)                         | SRMR                                  |                      – |                8.57 × 10⁻¹⁸ |    9.73 × 10⁻¹⁰ |                        – |
| CFA (MLR)                         | AIC                                   |                      – |                 3.6 × 10⁻¹³ |    1.78 × 10⁻¹⁰ |                        – |
| CFA (MLR)                         | BIC                                   |                      – |                5.85 × 10⁻¹³ |    1.78 × 10⁻¹⁰ |                        – |
| CFA (MLR)                         | Standardized loading                  |                      – |                2.82 × 10⁻¹⁵ |     3.44 × 10⁻⁷ |                        – |
| CFA (MLR)                         | Unstandardized loading                |                      – |                 6.6 × 10⁻¹⁵ |     6.29 × 10⁻⁷ |                        – |
| CFA (MLR)                         | Loading SE                            |                      – |                3.89 × 10⁻¹⁵ |     2.59 × 10⁻⁷ |                        – |
| CFA (FIML)                        | Scaled χ²                             |                      – |                2.88 × 10⁻¹¹ |     2.91 × 10⁻⁵ |                        – |
| CFA (FIML)                        | df                                    |                      0 |                           – |               0 |                        – |
| CFA (FIML)                        | p                                     |                      – |                 1.9 × 10⁻⁷⁸ |    1.92 × 10⁻⁷² |                        – |
| CFA (FIML)                        | CFI                                   |                      – |                1.16 × 10⁻¹⁴ |     4.26 × 10⁻⁸ |                        – |
| CFA (FIML)                        | TLI                                   |                      – |                2.33 × 10⁻¹⁴ |     8.53 × 10⁻⁸ |                        – |
| CFA (FIML)                        | RMSEA                                 |                      – |                6.84 × 10⁻¹⁵ |     6.89 × 10⁻⁹ |                        – |
| CFA (FIML)                        | SRMR                                  |                      – |                5.87 × 10⁻¹⁵ |      1.2 × 10⁻⁹ |                        – |
| CFA (FIML)                        | AIC                                   |                      – |                1.16 × 10⁻¹⁰ |    2.84 × 10⁻¹⁰ |                        – |
| CFA (FIML)                        | BIC                                   |                      – |                1.14 × 10⁻¹⁰ |    2.84 × 10⁻¹⁰ |                        – |
| CFA (FIML)                        | Standardized loading                  |                      – |                 1.4 × 10⁻¹⁴ |     7.13 × 10⁻⁸ |                        – |
| CFA (FIML)                        | Unstandardized loading                |                      – |                2.81 × 10⁻¹⁴ |     1.46 × 10⁻⁷ |                        – |
| CFA (FIML)                        | Loading SE                            |                      – |                6.73 × 10⁻¹⁶ |     3.05 × 10⁻⁹ |                        – |
| CFA (WLSMV)                       | Scaled χ²                             |                      – |                8.55 × 10⁻¹¹ |     3.83 × 10⁻⁶ |                        – |
| CFA (WLSMV)                       | df                                    |                      0 |                           – |               0 |                        – |
| CFA (WLSMV)                       | p                                     |                      – |               1.65 × 10⁻¹²⁶ |   7.39 × 10⁻¹²² |                        – |
| CFA (WLSMV)                       | CFI                                   |                      – |                8.98 × 10⁻¹⁵ |    1.91 × 10⁻¹⁰ |                        – |
| CFA (WLSMV)                       | TLI                                   |                      – |                 1.8 × 10⁻¹⁴ |    3.81 × 10⁻¹⁰ |                        – |
| CFA (WLSMV)                       | RMSEA                                 |                      – |                1.58 × 10⁻¹⁴ |    7.09 × 10⁻¹⁰ |                        – |
| CFA (WLSMV)                       | SRMR                                  |                      – |                 2.3 × 10⁻¹⁶ |    9.97 × 10⁻¹¹ |                        – |
| CFA (WLSMV)                       | Standardized loading                  |                      – |                5.41 × 10⁻¹⁵ |     2.06 × 10⁻⁹ |                        – |
| CFA (WLSMV)                       | Unstandardized loading                |                      – |                7.38 × 10⁻¹⁵ |     2.26 × 10⁻⁹ |                        – |
| CFA (WLSMV)                       | Loading SE                            |                      – |                1.13 × 10⁻¹⁵ |    4.02 × 10⁻¹¹ |                        – |
| Path analysis                     | a                                     |           5.36 × 10⁻¹⁶ |                           – |               0 |                        – |
| Path analysis                     | Direct effect                         |           1.38 × 10⁻¹⁵ |                           – |    8.88 × 10⁻¹⁶ |                        – |
| Path analysis                     | b                                     |           1.39 × 10⁻¹⁵ |                           – |    7.77 × 10⁻¹⁶ |                        – |
| Path analysis                     | Path a SE                             |           1.67 × 10⁻¹⁷ |                           – |    6.94 × 10⁻¹⁸ |                        – |
| Path analysis                     | Direct effect SE                      |           4.74 × 10⁻¹⁷ |                           – |    1.25 × 10⁻¹⁶ |                        – |
| Path analysis                     | Path b SE                             |           4.25 × 10⁻¹⁷ |                           – |    6.94 × 10⁻¹⁷ |                        – |
| Path analysis                     | Indirect effect                       |           8.35 × 10⁻¹⁶ |                           – |    5.55 × 10⁻¹⁶ |                        – |
| Path analysis                     | Total effect                          |           5.47 × 10⁻¹⁶ |                           – |    3.33 × 10⁻¹⁶ |                        – |
| Latent mediation A→B→C            | Path coefficient                      |                      – |                1.63 × 10⁻¹⁵ |     1.41 × 10⁻⁷ |                        – |
| Latent mediation A→B→C            | SE                                    |                      – |                2.86 × 10⁻¹⁶ |     5.87 × 10⁻⁸ |                        – |
| Latent mediation A→B→C            | z                                     |                      – |                3.03 × 10⁻¹⁴ |     3.35 × 10⁻⁶ |                        – |
| Latent mediation A→B→C            | Standardized coefficients and effects |                      – |                2.26 × 10⁻¹⁵ |     1.57 × 10⁻⁷ |                        – |
| Latent mediation A→B→C            | Indirect effect                       |                      – |                8.45 × 10⁻¹⁶ |     1.57 × 10⁻⁸ |                        – |
| Latent mediation A→B→C            | Total effect                          |                      – |                1.89 × 10⁻¹⁵ |     1.25 × 10⁻⁷ |                        – |
| Latent mediation A→B→C            | χ²                                    |                      – |                2.32 × 10⁻¹³ |    1.15 × 10⁻¹⁰ |                        – |
| Latent mediation A→B→C            | df                                    |                      0 |                           – |               0 |                        – |
| Latent mediation A→C→B            | Path coefficient                      |                      – |                3.29 × 10⁻¹⁵ |     1.02 × 10⁻⁷ |                        – |
| Latent mediation A→C→B            | SE                                    |                      – |                3.96 × 10⁻¹⁶ |     4.64 × 10⁻⁸ |                        – |
| Latent mediation A→C→B            | z                                     |                      – |                3.55 × 10⁻¹⁴ |     8.69 × 10⁻⁷ |                        – |
| Latent mediation A→C→B            | Standardized coefficients and effects |                      – |                3.06 × 10⁻¹⁵ |     9.91 × 10⁻⁸ |                        – |
| Latent mediation A→C→B            | Indirect effect                       |                      – |                7.74 × 10⁻¹⁶ |     2.03 × 10⁻⁸ |                        – |
| Latent mediation A→C→B            | Total effect                          |                      – |                1.24 × 10⁻¹⁶ |     8.15 × 10⁻⁸ |                        – |
| Latent mediation A→C→B            | χ²                                    |                      – |                2.32 × 10⁻¹³ |    9.93 × 10⁻¹¹ |                        – |
| Latent mediation A→C→B            | df                                    |                      0 |                           – |               0 |                        – |
| Serial mediation (cognition)      | Path coefficient                      |           2.24 × 10⁻¹⁵ |                           – |    2.72 × 10⁻¹⁵ |                        – |
| Serial mediation (cognition)      | SE                                    |           7.74 × 10⁻¹⁷ |                           – |    9.02 × 10⁻¹⁷ |                        – |
| Serial mediation (cognition)      | z                                     |           4.43 × 10⁻¹⁴ |                           – |    5.33 × 10⁻¹⁴ |                        – |
| Serial mediation (cognition)      | Standardized coefficients and effects |           2.44 × 10⁻¹⁵ |                           – |    3.33 × 10⁻¹⁵ |                        – |
| Serial mediation (cognition)      | Indirect effect                       |           1.26 × 10⁻¹⁵ |                           – |    1.58 × 10⁻¹⁵ |                        – |
| Serial mediation (cognition)      | Total effect                          |           8.06 × 10⁻¹⁶ |                           – |    1.22 × 10⁻¹⁵ |                        – |
| Serial mediation (cognition)      | χ²                                    |           4.96 × 10⁻¹³ |                           – |    5.12 × 10⁻¹³ |                        – |
| Serial mediation (cognition)      | df                                    |                      0 |                           – |               0 |                        – |
| Serial mediation (vocabulary)     | Path coefficient                      |           1.44 × 10⁻¹⁵ |                           – |    4.16 × 10⁻¹⁵ |                        – |
| Serial mediation (vocabulary)     | SE                                    |            1.5 × 10⁻¹⁶ |                           – |    2.08 × 10⁻¹⁶ |                        – |
| Serial mediation (vocabulary)     | z                                     |           2.49 × 10⁻¹⁴ |                           – |    6.66 × 10⁻¹⁴ |                        – |
| Serial mediation (vocabulary)     | Standardized coefficients and effects |           1.49 × 10⁻¹⁵ |                           – |    3.44 × 10⁻¹⁵ |                        – |
| Serial mediation (vocabulary)     | Indirect effect                       |           1.09 × 10⁻¹⁵ |                           – |    3.33 × 10⁻¹⁵ |                        – |
| Serial mediation (vocabulary)     | Total effect                          |           2.67 × 10⁻¹⁶ |                           – |       2 × 10⁻¹⁵ |                        – |
| Serial mediation (vocabulary)     | χ²                                    |            1.3 × 10⁻¹³ |                           – |    1.99 × 10⁻¹³ |                        – |
| Serial mediation (vocabulary)     | df                                    |                      0 |                           – |               0 |                        – |
| Multigroup paths                  | Path coefficient                      |            5.6 × 10⁻¹⁶ |                           – |    2.05 × 10⁻¹⁵ |                        – |
| Multigroup paths                  | SE                                    |           1.04 × 10⁻¹⁶ |                           – |    2.36 × 10⁻¹⁶ |                        – |
| Multigroup paths                  | z                                     |           1.92 × 10⁻¹⁴ |                           – |    2.13 × 10⁻¹⁴ |                        – |
| Multigroup paths                  | Standardized coefficients and effects |           7.95 × 10⁻¹⁶ |                           – |     1.5 × 10⁻¹⁵ |                        – |
| Multigroup paths                  | Indirect effect                       |            4.8 × 10⁻¹⁶ |                           – |    1.64 × 10⁻¹⁵ |                        – |
| Multigroup paths                  | Total effect                          |           2.31 × 10⁻¹⁶ |                           – |    2.33 × 10⁻¹⁵ |                        – |
| Multigroup paths                  | Group difference                      |           4.06 × 10⁻¹⁶ |                           – |       2 × 10⁻¹⁵ |                        – |
| Multigroup paths                  | χ²                                    |                      – |                   3 × 10⁻¹⁴ |    7.59 × 10⁻¹³ |                        – |
| Multigroup paths                  | df                                    |                      0 |                           – |               0 |                        – |
| Latent profiles                   | Log likelihood                        |                      – |                2.38 × 10⁻¹³ |     3.77 × 10⁻⁹ |                        – |
| Latent profiles                   | AIC                                   |                      – |                4.75 × 10⁻¹³ |     7.53 × 10⁻⁹ |                        – |
| Latent profiles                   | BIC                                   |                      – |                7.05 × 10⁻¹³ |     7.53 × 10⁻⁹ |                        – |
| Latent profiles                   | Entropy                               |                      – |                4.93 × 10⁻¹⁶ |     4.83 × 10⁻⁸ |                        – |
| CFA (WLSMV) · BIG5                | Scaled χ²                             |                      – |                 7.82 × 10⁻⁹ |         0.00178 |  4.91 × 10⁻⁴<sup>g</sup> |
| CFA (WLSMV) · BIG5                | df                                    |                      0 |                           – |               0 |            0<sup>g</sup> |
| CFA (WLSMV) · BIG5                | p                                     |                      – |             3.01 × 10⁻¹⁵⁴¹⁷ |               0 |            0<sup>g</sup> |
| CFA (WLSMV) · BIG5                | CFI                                   |                      – |                1.74 × 10⁻¹⁴ |     4.89 × 10⁻⁹ | 5.11 × 10⁻¹⁰<sup>g</sup> |
| CFA (WLSMV) · BIG5                | TLI                                   |                      – |                 1.9 × 10⁻¹⁴ |     5.29 × 10⁻⁹ | 5.53 × 10⁻¹⁰<sup>g</sup> |
| CFA (WLSMV) · BIG5                | RMSEA                                 |                      – |                5.14 × 10⁻¹⁵ |     1.17 × 10⁻⁹ | 3.23 × 10⁻¹⁰<sup>g</sup> |
| CFA (WLSMV) · BIG5                | SRMR                                  |                      – |                1.45 × 10⁻¹⁵ |    8.34 × 10⁻¹⁰ | 1.71 × 10⁻¹⁰<sup>g</sup> |
| CFA (WLSMV) · BIG5                | Standardized loading                  |                      – |                3.73 × 10⁻¹⁴ |        1 × 10⁻⁶ |  1.06 × 10⁻⁸<sup>g</sup> |
| CFA (WLSMV) · BIG5                | Unstandardized loading                |                      – |                7.69 × 10⁻¹⁴ |     3.92 × 10⁻⁶ |  2.23 × 10⁻⁸<sup>g</sup> |
| CFA (WLSMV) · BIG5                | Loading SE                            |                      – |                2.62 × 10⁻¹⁵ |      3.9 × 10⁻⁷ | 6.08 × 10⁻¹⁰<sup>g</sup> |
| Latent profiles · BIG5            | Log likelihood                        |                      – |                7.64 × 10⁻¹⁰ |     5.63 × 10⁻⁷ |  1.66 × 10⁻⁹<sup>h</sup> |
| Latent profiles · BIG5            | AIC                                   |                      – |                 1.53 × 10⁻⁹ |     1.13 × 10⁻⁶ |  3.32 × 10⁻⁹<sup>h</sup> |
| Latent profiles · BIG5            | BIC                                   |                      – |                 1.54 × 10⁻⁹ |     1.13 × 10⁻⁶ |  3.32 × 10⁻⁹<sup>h</sup> |
| Latent profiles · BIG5            | Entropy                               |                      – |                5.35 × 10⁻¹⁵ |     3.62 × 10⁻⁶ |  1.17 × 10⁻⁷<sup>h</sup> |

### Adjusted R settings

We refitted nine models using the settings for the [first 94 tests](../../psychpen/benchmarks/precision/adjusted.R) and [BIG5](../../psychpen/benchmarks/precision/big5.R). The adjusted runs supplied 367 of the 2,277 results. The other 1,910 retained their default values. Of the 873 primary results, 145 came from the adjusted runs. Their pass count rose from 16 to 33. The other 728 retained their default values.

- <sup>a</sup> Binary logistic regression, `stats::glm` with `glm.control(epsilon = 1e-14)`.
- <sup>b</sup> Ordinal logistic regression, `MASS::polr` with `control = list(reltol = 1e-12)`.
- <sup>c</sup> Multinomial logistic regression, `nnet::multinom` with `reltol = 1e-12`.
- <sup>d</sup> Single-factor ML loadings, `stats::factanal` with `control = list(opt = list(factr = 1000))`.
- <sup>e</sup> Single-factor ω, MINRES with L-BFGS-B in `stats::optim` and `control = list(factr = 1000)`.
- <sup>f</sup> Mixed models, `nlme::lme` with `lmeControl(niterEM = 100)`.
- <sup>g</sup> For BIG5 WLSMV, we switched `lavaan::cfa` from nlminb to BFGS with `control = list(reltol = 1e-14, maxit = 2000L)`.
- <sup>h</sup> For BIG5 latent profiles, we kept all 20 starts and used BFGS in `stats::optim` with `control = list(reltol = 1e-14)`.

The adjusted results exclude the extra Newton steps reported below. All timings use default settings.

With defaults, 40 absolute differences exceeded 0.00005. These included 26 loading z scores, the scaled and shifted χ² and one profile mean on BIG5, eight results from the random-slope model and two each from binary and ordinal logistic regression. After adjustment, only the BIG5 χ² difference remained above this threshold, falling from 0.00178 to 0.000491. Absolute differences measure agreement between programs. Pass rates measure accuracy against independent references.

### Confirmatory factor analysis

Standardized loadings describe how strongly each item relates to its factor. The χ² statistic measures model misfit. ΔLoading and ΔSE give the largest absolute differences across items in standardized loadings and in the standard errors of unstandardized loadings, respectively.

| CFA · dataset    |      N |  PsychPen χ² |         R χ² |          Δχ² |    ΔLoading |          ΔSE |
| ---------------- | -----: | -----------: | -----------: | -----------: | ----------: | -----------: |
| ML · HS1939      |    301 |    85.305522 |    85.305522 | 1.78 × 10⁻¹⁰ | 3.44 × 10⁻⁷ |   1.3 × 10⁻⁷ |
| MLR · HS1939     |    301 |    87.131594 |    87.131603 |  9.52 × 10⁻⁶ | 3.44 × 10⁻⁷ |  2.59 × 10⁻⁷ |
| MLR + FIML · bfi |  2,800 |   322.671337 |   322.671308 |  2.91 × 10⁻⁵ | 7.13 × 10⁻⁸ |  3.05 × 10⁻⁹ |
| WLSMV · bfi      |  2,694 |   547.768009 |   547.768013 |  3.83 × 10⁻⁶ | 2.06 × 10⁻⁹ | 4.02 × 10⁻¹¹ |
| WLSMV · BIG5     | 19,718 | 73473.870236 | 73473.868459 |      0.00178 |    1 × 10⁻⁶ |   3.9 × 10⁻⁷ |

For the WLSMV model on bfi, both PsychPen and lavaan fix the total variance of each underlying response at 1 (Delta parameterization). The largest absolute differences for N2–N5 were 2.26 × 10⁻⁹ for unstandardized loadings and 4.02 × 10⁻¹¹ for their standard errors.

The [extended comparison](../../psychpen/benchmarks/results/package-cfa.csv) covers 35 models, including the first four above. The largest differences were **1.04 × 10⁻⁵** across 260 standardized loadings and **0.00119** for χ². Both occurred in the 15-item, three-factor bfi model. Sample sizes and degrees of freedom matched in all models.

### Structural equation modeling

All 202 results across six ML models met the error limit of 10⁻¹². The largest scaled error was 3.01 × 10⁻¹⁴ for the likelihood ratio test of equal paths across groups.

| Dataset                  | Model                                                                 | Checks |
| ------------------------ | --------------------------------------------------------------------- | -----: |
| NeuroCog                 | Simple mediation with observed variables                              |     39 |
| HS1939                   | Two mediation models with different orderings of three latent factors |     44 |
| NeuroCog and VocabGrowth | One serial mediation model per dataset, each with a direct path       |     68 |
| NeuroCog                 | Two groups with free or equal path coefficients                       |     51 |

The [independent calculation](../../psychpen/benchmarks/precision/structural.py) derives latent paths from factor covariances and observed paths from conditional regressions. We check estimates, standardized effects, standard errors, z statistics, χ² and degrees of freedom. The two latent models use visual (A), textual (B) and speed (C) factors. The serial models follow the order of the four cognitive tests or grades 8 to 11. The multigroup model compares paths by sex.

An [independent WLSMV check](../../psychpen/benchmarks/precision/wlsmv.py) uses 2,447 complete bfi records. Items N1–N4 and E1–E4 measure two factors. The adjusted χ² references are 923.433694176568 for the two-factor CFA and 901.773769559334 for the mixed SEM with age and education. PsychPen’s relative error was below 2 × 10⁻¹³ in both models. Run `pnpm run ci:accuracy` to recompute the references at 100 and 150 digits. These checks are excluded from the public benchmark totals.

#### Custom models and diagnostics

All 100 [custom model checks](../../psychpen/benchmarks/sem.mjs) passed. We refit five public models with `fitSem` and `compareSem`, reusing 91 references for the HS1939 three-factor CFA (ML and MLR), both latent mediation models and the bfi WLSMV model. The two mediation models have the same degrees of freedom, so the comparison omits the difference test.

In the HS1939 ML model, the modification indices were 36.4110 for the visual factor loading on x9 and 34.1451 for the x7–x8 residual covariance. The [nine diagnostic checks](../../psychpen/benchmarks/results/sem-diagnostics.csv) cover both indices, expected parameter changes in original and standardized units, and the implied covariance and raw and standardized residuals for x7 and x8. The [independent calculation](../../psychpen/benchmarks/precision/latent.py) uses expected information at 100 and 150 digits. The largest absolute difference from R was 0.0000153 for the second modification index.

Separate checks cover [equal loadings, derived parameters, score and Wald tests](../../psychpen/tests/precision/semConstraints.py) and [nested comparisons with ML, MLR and WLSMV](../../psychpen/tests/precision/semComparison.py). These checks and the custom model fits are excluded from the timing and accuracy totals.

### Mixed models

The largest difference in the sleepstudy random-slope model was in the random intercept variance. PsychPen estimated 612.08994 ms² and R estimated 612.07951 ms². The difference of 0.0104 ms² was 0.0017% of the R estimate.

All 18 participants were measured on the same 10 days, so this model has a closed-form REML solution. The random intercept variance is approximately 612.089938662525 ms². PsychPen’s absolute error was 1.27 × 10⁻¹³ ms². Increasing R’s initial EM iterations to 100 gave the same estimate as PsychPen for this variance.

### Binary logistic regression

For 242 NeuroCog participants, we predicted membership in the control group from processing speed and age. PsychPen’s largest absolute errors were 1.33 × 10⁻¹⁵ across the three coefficients and 2.08 × 10⁻¹⁶ across their standard errors.

The intercept SE differed from R’s default by 2.35 × 10⁻⁵. Deviance can stabilize while coefficients are still changing, and `glm` uses the previous iteration’s weights for standard errors. Tightening the convergence tolerance in R reduced the difference to 1.02 × 10⁻⁹.

### Ordinal logistic regression

The model predicted the six response levels of N5 from N1 and N2 in 2,694 complete bfi records. Across the five thresholds and the N1 coefficient, the largest absolute error was 2.61 × 10⁻¹⁵ for PsychPen and 1.13 × 10⁻⁵ for R at its defaults.

Tightening the convergence tolerance in `MASS::polr` reduced the largest absolute difference from PsychPen to 1.07 × 10⁻⁷. In a separate check, three Newton steps from R’s default estimates brought the difference down to 2.33 × 10⁻¹⁵.

### Multinomial logistic regression

The model predicted group membership from processing speed and age for 242 NeuroCog participants, with the control group as the reference. The table compares both intercepts with the independent solution.

| Intercept       | PsychPen absolute error | R absolute error at default settings |
| --------------- | ----------------------: | -----------------------------------: |
| Schizophrenia   |            7.59 × 10⁻¹⁶ |                          7.02 × 10⁻⁶ |
| Schizoaffective |            1.05 × 10⁻¹⁵ |                          3.73 × 10⁻⁶ |

Tightening the convergence tolerance in `nnet::multinom` reduced the largest absolute difference from PsychPen across the two intercepts to 2.00 × 10⁻⁷. In a separate check, three Newton steps from the default estimates reduced it to 2.66 × 10⁻¹⁴.

### Single-factor EFA and McDonald’s ω

For 2,694 complete responses to bfi items N1–N5, all five PsychPen loadings and ω were within 2 × 10⁻¹⁶ of their references. We estimated loadings by maximum likelihood (ML) and calculated ω from communalities estimated by minimum residuals (MINRES).

| Statistic                                  | PsychPen absolute error | R absolute error at default settings |
| ------------------------------------------ | ----------------------: | -----------------------------------: |
| EFA, maximum error across five ML loadings |            1.53 × 10⁻¹⁶ |                          7.67 × 10⁻⁷ |
| McDonald’s ω                               |            2.35 × 10⁻¹⁷ |                          8.85 × 10⁻⁸ |

R used `stats::factanal` for ML and L-BFGS-B in `stats::optim` for MINRES. Even with [tighter convergence tolerances](#adjusted-r-settings), the absolute errors in R exceeded 10⁻¹² for all five loadings and ω.

### Multifactor EFA

All 105 solutions across four public datasets met the [error limit](development.md#numerical-accuracy-and-performance) of 10⁻¹². The largest error was 1.75 × 10⁻¹³ with Pearson correlations and 3.75 × 10⁻¹³ with polychoric correlations. This check is separate from the 2,277 accuracy checks.

| Dataset         | Complete cases | Items | Factors | Maximum error, Pearson | Maximum error, polychoric |
| --------------- | -------------: | ----: | ------: | ---------------------: | ------------------------: |
| NeuroCog        |            242 |     7 |       2 |           1.75 × 10⁻¹³ |                         – |
| HS1939          |            301 |     9 |       3 |           1.72 × 10⁻¹⁴ |                         – |
| small.msq       |            194 |    12 |       2 |           4.48 × 10⁻¹⁵ |              3.75 × 10⁻¹³ |
| bfi (E and N)   |          2,617 |    10 |       2 |           2.84 × 10⁻¹⁵ |              1.49 × 10⁻¹³ |
| bfi (all items) |          2,436 |    25 |       5 |           6.00 × 10⁻¹⁴ |                         – |

Each of the seven correlation matrices used three extraction methods (MINRES, principal axis and ML) with no rotation, Varimax, Promax, Oblimin and Geomin Q. With the factor count fixed, we checked KMO, Bartlett’s test, observed eigenvalues, loadings, communalities, uniquenesses, structure matrices, factor correlations, explained variance and fit statistics. Error is `|estimate − reference| / max(1, |reference|)`. The check excludes simulated parallel analysis quantiles.

The [independent calculation](../../psychpen/benchmarks/precision/multifactor.py) recomputes correlations and solves for local optima at 100 and 150 decimal digits. At an interior solution, the principal-axis fixed point satisfies the MINRES score equations. Run `node packages/psychpen/benchmarks/precision/multifactor.mjs` to reproduce the table.

## All results

N is the sample size for each analysis. Each speed ratio divides the time for R or webR by PsychPen’s time. ΔR is the largest absolute difference between the default PsychPen and R results in each test, using only the 873 results from timed calls. Zero means all selected values matched.

Differences use the units of the original statistic. The [first 94 tests](../../psychpen/benchmarks/results/package-accuracy.csv) and [two BIG5 tests](../../psychpen/benchmarks/results/big5-precision.csv) give the statistic and both values.

| Method · dataset                               |      N | Speed vs R | Speed vs webR |           ΔR |
| ---------------------------------------------- | -----: | ---------: | ------------: | -----------: |
| Descriptive statistics · Vocab                 | 30,351 |      42.5× |          112× | 2.98 × 10⁻¹⁴ |
| Extended descriptives · NeuroCog               |    242 |      14.9× |          105× | 7.11 × 10⁻¹⁵ |
| Box plot · VerbAgg                             |    316 |      19.1× |          125× |            0 |
| Normal Q–Q plot · VerbAgg                      |    316 |      13.6× |         77.4× |    4 × 10⁻¹⁵ |
| 1D K-means · Vocab                             | 30,351 |       6.8× |         38.3× |            0 |
| Goodness of fit · NeuroCog                     |    242 |      24.6× |          124× | 1.42 × 10⁻¹⁴ |
| Independence · NeuroCog                        |    242 |      58.3× |          315× |    5 × 10⁻¹⁶ |
| Fisher’s exact test · VerbAgg                  |    316 |       294× |         1940× | 2.22 × 10⁻¹⁶ |
| Exact binomial test · NeuroCog                 |    242 |      10.8× |         56.1× | 1.11 × 10⁻¹⁶ |
| Two proportions · VerbAgg                      |    316 |       213× |         1210× | 1.11 × 10⁻¹⁶ |
| McNemar’s test · schizophrenia2                |     38 |       343× |         1750× | 3.39 × 10⁻²⁰ |
| One-sample t · sat.act                         |    687 |      14.4× |          112× | 2.84 × 10⁻¹⁴ |
| Student’s t · NeuroCog                         |    242 |      19.8× |          136× | 3.02 × 10⁻¹⁴ |
| Paired t · VocabGrowth                         |     64 |      22.1× |          139× | 2.22 × 10⁻¹⁶ |
| Welch’s t · NeuroCog                           |    242 |      21.8× |          155× | 3.02 × 10⁻¹⁴ |
| One-sample Z · NeuroCog                        |    242 |      7.97× |         35.8× | 1.07 × 10⁻¹⁴ |
| Independent-samples Z · NeuroCog               |    242 |      9.85× |         54.4× | 3.02 × 10⁻¹⁴ |
| One variance · NeuroCog                        |    242 |      5.52× |         37.2× | 2.27 × 10⁻¹³ |
| Variance ratio F · NeuroCog                    |    242 |        11× |         67.2× | 7.77 × 10⁻¹⁶ |
| Mood’s median test · NeuroCog                  |    242 |      16.8× |         96.3× | 1.16 × 10⁻²³ |
| Cochran’s Q · ADHD_df                          |    355 |      1980× |        12300× | 6.47 × 10⁻³² |
| Two-sample K–S · NeuroCog                      |    242 |      20.9× |          124× | 2.78 × 10⁻¹⁶ |
| Mann–Whitney U · NeuroCog                      |    242 |      61.6× |          223× | 1.03 × 10⁻¹⁶ |
| Sign test · WordMemory                         |     10 |      16.4× |         96.9× | 1.11 × 10⁻¹⁶ |
| Wilcoxon signed rank · WordMemory              |     10 |      30.8× |          183× |            0 |
| Kruskal–Wallis · NeuroCog                      |    242 |      39.3× |          147× | 1.35 × 10⁻¹³ |
| Friedman test · VocabGrowth                    |     64 |      1000× |         5880× | 1.43 × 10⁻³⁵ |
| Paired t sample size · VocabGrowth             |     64 |        19× |          104× | 1.12 × 10⁻¹³ |
| Shapiro–Wilk · sat.act                         |    687 |      4.89× |         21.4× | 4.85 × 10⁻²⁷ |
| Lilliefors · sat.act                           |    687 |      5.69× |         28.7× | 3.11 × 10⁻¹⁵ |
| Skewness & kurtosis · sat.act                  |    687 |      6.12× |           48× | 1.02 × 10⁻¹³ |
| Levene’s test · NeuroCog                       |    242 |      16.4× |         91.8× | 6.11 × 10⁻¹⁶ |
| One-way ANOVA · NeuroCog                       |    242 |      25.9× |          173× | 1.35 × 10⁻¹³ |
| Welch ANOVA · NeuroCog                         |    242 |      66.1× |          435× | 1.42 × 10⁻¹³ |
| Repeated measures · VocabGrowth                |     64 |       227× |          666× | 1.56 × 10⁻¹³ |
| Two-way ANOVA · NeuroCog                       |    242 |      41.1× |          248× | 1.49 × 10⁻¹³ |
| Two-way ANOVA · MockJury                       |    114 |      55.3× |          328× | 4.02 × 10⁻¹⁴ |
| Factorial ANOVA · HS1939                       |    300 |      11.7× |          124× | 1.14 × 10⁻¹¹ |
| Factorial repeated-measures ANOVA · WordMemory |     10 |      64.6× |          326× | 1.36 × 10⁻¹² |
| Mixed ANOVA · anorexia                         |     72 |      96.3× |          577× | 3.91 × 10⁻¹⁴ |
| ANCOVA · anorexia                              |     72 |      39.2× |          247× | 2.66 × 10⁻¹⁵ |
| MANOVA · NeuroCog                              |    242 |      19.7× |          101× | 3.38 × 10⁻¹⁴ |
| MANOVA · AddHealth                             |  4,344 |      4.46× |         13.5× | 5.04 × 10⁻¹³ |
| Tukey HSD · Friendly                           |     30 |       367× |         1150× | 6.73 × 10⁻¹¹ |
| Games–Howell · Friendly                        |     30 |       529× |         1030× |  1.17 × 10⁻⁷ |
| Holm & BH · Friendly                           |     30 |      47.6× |          325× | 6.94 × 10⁻¹⁶ |
| Point-biserial correlation · NeuroCog          |    242 |      10.9× |         70.4× | 2.22 × 10⁻¹⁶ |
| Phi coefficient · VerbAgg                      |    316 |      54.2× |          384× | 2.22 × 10⁻¹⁶ |
| Kendall’s W · sleep_disorder_df                |     82 |      24.1× |          112× | 2.63 × 10⁻²⁸ |
| Pearson · sat.act                              |    687 |      19.4× |          154× | 3.55 × 10⁻¹⁵ |
| Pearson · Vocab                                | 30,351 |      4.38× |         72.3× |  5.3 × 10⁻¹² |
| Kendall’s τ-b · NeuroCog                       |    242 |      10.3× |         67.8× | 3.44 × 10⁻⁴⁰ |
| Spearman · sat.act                             |    687 |      5.99× |         32.2× | 1.11 × 10⁻⁸⁴ |
| Spearman · Vocab                               | 30,351 |      14.8× |         34.2× | 5.55 × 10⁻¹⁷ |
| Partial correlation · sat.act                  |    687 |      7.38× |         37.7× | 7.11 × 10⁻¹⁵ |
| Independent correlations · sat.act             |    687 |      11.9× |          109× | 4.73 × 10⁻¹⁴ |
| Simple regression · Vocab                      | 30,351 |      22.7× |         70.7× | 1.36 × 10⁻¹² |
| Multiple regression · sat.act                  |    687 |      8.08× |           38× | 1.78 × 10⁻¹⁵ |
| Quadratic trend · StressAnxiety                |    166 |      30.3× |          154× | 4.44 × 10⁻¹⁶ |
| Forward selection · sat.act                    |    687 |      12.1× |         59.5× | 7.11 × 10⁻¹⁵ |
| Blockwise regression · sat.act                 |    687 |        18× |         93.1× | 1.14 × 10⁻¹³ |
| Binary logistic · NeuroCog                     |    242 |      11.8× |         49.2× |  2.35 × 10⁻⁵ |
| Ordinal logistic · bfi                         |  2,694 |      13.6× |         44.5× |  1.13 × 10⁻⁵ |
| Multinomial logistic · NeuroCog                |    242 |      3.73× |          8.7× |  7.02 × 10⁻⁶ |
| ROC curve · NeuroCog                           |    242 |      22.2× |          166× | 2.22 × 10⁻¹⁵ |
| Random intercept · MathAchieve                 |  7,185 |      38.4× |         70.7× | 7.28 × 10⁻¹² |
| Random slope · sleepstudy                      |    180 |      82.2× |          278× |       0.0104 |
| Simple mediation · NeuroCog                    |    242 |      37.4× |          193× | 5.55 × 10⁻¹⁶ |
| Parallel mediation · NeuroCog                  |    242 |      19.2× |         75.2× | 8.33 × 10⁻¹⁷ |
| Moderation · NeuroCog                          |    242 |      4.97× |         26.4× | 1.94 × 10⁻¹⁵ |
| Moderated mediation · Garcia                   |    129 |      13.8× |         53.1× | 2.22 × 10⁻¹⁵ |
| ICC · VocabGrowth                              |     64 |       136× |          370× | 1.11 × 10⁻¹⁶ |
| ICC · sleep_disorder_df                        |     82 |       156× |          375× | 5.55 × 10⁻¹⁶ |
| Cohen’s κ · schizophrenia2                     |     38 |        59× |          299× | 5.55 × 10⁻¹⁷ |
| Weighted κ · SexualFun                         |     91 |      37.3× |          179× | 2.22 × 10⁻¹⁶ |
| Item analysis · bfi                            |  2,694 |      3.15× |         95.5× | 1.33 × 10⁻¹⁴ |
| Reverse scoring & item analysis · small.msq    |    197 |      7.12× |           65× | 2.22 × 10⁻¹⁵ |
| Test–retest · VocabGrowth                      |     64 |      20.8× |          184× | 2.22 × 10⁻¹⁶ |
| Split-half · bfi                               |  2,694 |      2.55× |         82.3× | 2.66 × 10⁻¹⁵ |
| Cronbach’s α · bfi                             |  2,694 |      1.52× |         68.2× | 1.89 × 10⁻¹⁵ |
| Binary items, Cronbach’s α · ADHD_df           |    355 |      3.22× |          141× |            0 |
| McDonald’s ω · bfi                             |  2,694 |      1.69× |         26.7× |  8.85 × 10⁻⁸ |
| EFA · bfi                                      |  2,694 |      3.22× |         22.6× |  7.67 × 10⁻⁷ |
| CFA (ML) · HS1939                              |    301 |      34.4× |          131× |  6.29 × 10⁻⁷ |
| CFA (MLR) · HS1939                             |    301 |      33.5× |          121× |  9.52 × 10⁻⁶ |
| CFA (FIML) · bfi                               |  2,800 |      73.8× |          290× |  2.91 × 10⁻⁵ |
| CFA (WLSMV) · bfi                              |  2,694 |      41.8× |          134× |  3.83 × 10⁻⁶ |
| Path analysis · NeuroCog                       |    242 |       246× |         1040× | 8.88 × 10⁻¹⁶ |
| Latent mediation A→B→C · HS1939                |    301 |      30.8× |          128× |  3.35 × 10⁻⁶ |
| Latent mediation A→C→B · HS1939                |    301 |      37.9× |          156× |  8.69 × 10⁻⁷ |
| Serial mediation (cognition) · NeuroCog        |    242 |       202× |          891× | 5.12 × 10⁻¹³ |
| Serial mediation (vocabulary) · VocabGrowth    |     64 |       317× |         1230× | 1.99 × 10⁻¹³ |
| Multigroup paths · NeuroCog                    |    242 |       284× |         1140× | 7.59 × 10⁻¹³ |
| Latent profiles · NeuroCog                     |    242 |      7.33× |         37.3× |  4.83 × 10⁻⁸ |
| CFA (WLSMV) · BIG5                             | 19,718 |      16.1× |         30.1× |      0.00178 |
| Latent profiles · BIG5                         | 19,718 |       4.2× |         9.85× |  3.62 × 10⁻⁶ |

## Data and models

The engines read the same double-precision values in the same row order. We kept complete cases on the selected variables except for full information maximum likelihood (FIML). Participant IDs aligned paired observations.

### Personality and ability

- [BIG5 · Open-Source Psychometrics Project, Big Five Personality Test (2014)](https://openpsychometrics.org/_rawdata/) has 19,718 complete responses to all 50 items. The WLSMV model fits three correlated factors (E, N and A) to the first 30 items, ten per factor. Latent profile analysis uses five standardized scale totals after reverse scoring and fits one and two classes with equal variances. All engines use 20 starts for two classes. PsychPen uses seed 1234. R and webR use lavaan for WLSMV and BFGS for latent profiles, with symmetric initial class means at 20 equally spaced magnitudes from 0.2 to 1.
- [psych · bfi](https://vincentarelbundock.github.io/Rdatasets/doc/psych/bfi.html) supplies five SAPA neuroticism items from the IPIP, N1–N5. Of 2,800 participants, 106 skipped at least one item. FIML used all records. Other analyses used 2,694 complete records. Split-half reliability compares N1 + N3 with N2 + N4. Ordinal logistic regression predicts N5 from N1 and N2.
- [psych · sat.act](https://vincentarelbundock.github.io/Rdatasets/doc/psych/sat.act.html) has 687 of 700 records complete on ACT, SAT verbal and quantitative scores, age and gender. The one-sample test compares ACT with 20. Partial correlation controls for age and ACT. Regression predicts ACT from both SAT scores and age. Blockwise regression enters age first. Forward selection also considers gender, with entry at p < .05.
- [carData · Vocab](https://vincentarelbundock.github.io/Rdatasets/doc/carData/Vocab.html) provides education and vocabulary scores from the US General Social Survey. We also check the sizes and centers of three vocabulary score clusters against Ckmeans.1d.dp.
- [heplots · VocabGrowth](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/VocabGrowth.html) follows 64 pupils from grades 8 to 11. The paired test, test–retest correlation and sample size calculation use grades 8 and 9. The two-sided test uses α = .05 and target power .80.
- [lavaan · HolzingerSwineford1939](https://lavaan.ugent.be/tutorial/cfa.html), abbreviated HS1939, includes 301 students. Tests x1–x3, x4–x6 and x7–x9 measure three correlated factors for visual ability, verbal ability and speed. The three-way ANOVA of x1 by sex, school and grade uses the 300 students with complete data on these variables.

### Experiments and longitudinal studies

- [carData · Friendly](https://vincentarelbundock.github.io/Rdatasets/doc/carData/Friendly.html) compares words recalled across three presentation formats using Tukey HSD and Games–Howell. Three pairwise Welch tests use Holm and BH adjustments.
- [heplots · MockJury](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/MockJury.html) compares recommended sentences across appearance conditions and crime types using two-way ANOVA.
- [Stat2Data · WordMemory](https://vincentarelbundock.github.io/Rdatasets/doc/Stat2Data/WordMemory.html) gives recall rates for common and rare abstract words for 10 participants. The sign test and exact Wilcoxon signed-rank test omit one zero difference. The repeated-measures ANOVA matches all four conditions by participant to test abstractness, frequency and their interaction.
- [lme4 · VerbAgg](https://vincentarelbundock.github.io/Rdatasets/doc/lme4/VerbAgg.html) contributes one response per participant to item S1WantCurse. Fisher’s exact test and signed φ compare the binary response by gender. The proportion test compares Y rates for women and men. Box and normal Q–Q plots use trait anger.
- [psych · Garcia](https://vincentarelbundock.github.io/Rdatasets/doc/psych/Garcia.html) links protest (prot2) to perceived appropriateness (respappr) and then liking. Perceived sexism moderates the first path.
- [betareg · StressAnxiety](https://vincentarelbundock.github.io/Rdatasets/doc/betareg/StressAnxiety.html) uses stress and its square to predict anxiety on the published transformed scale.
- [lme4 · sleepstudy](https://lme4.github.io/lme4/reference/sleepstudy.html) supplies 180 daily reaction times for 18 participants over 10 days. The model includes a fixed effect of day and correlated random intercepts and slopes.
- [nlme · MathAchieve](https://vincentarelbundock.github.io/Rdatasets/doc/nlme/MathAchieve.html) uses socioeconomic status to predict mathematics achievement for 7,185 students in 160 schools, with a random school intercept. Both mixed models fit null and target models by REML.

### Cognition and clinical studies

- [heplots · AddHealth](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/AddHealth.html) compares how often students in grades 7–12 felt depressed or had trouble relaxing. The multivariate test uses Pillai’s trace.
- [heplots · NeuroCog](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/NeuroCog.html) compares processing speed by diagnosis. The one-sample Z test uses a null mean of 20 and SD of 10, and the two-group test uses SDs of 10 and 12. The variance and ratio tests use null values of 100 and 1. Mood’s test splits all three groups at the pooled median, counting ties below. The two-sample K–S test compares controls with patients. Extended summaries use speed, its 90th percentile and the percentile rank of 40. Kendall’s τ-b relates speed to attention. The point-biserial correlation pairs speed with the indicator for Male. The exact binomial test compares the proportion coded Male with 0.6. Two-group tests and ROC analysis pool both patient groups and code controls as 1. Logistic regression uses speed and age. Mediation and path models link speed, attention and memory, with verbal scores as a second mediator or moderator. Latent profiles use these four standardized indicators, two classes, equal diagonal covariance matrices and five starts per engine.
- [MASS · anorexia](https://vincentarelbundock.github.io/Rdatasets/doc/MASS/anorexia.html) compares pre- and post-treatment weights across three treatment groups. ANCOVA adjusts for baseline weight.
- [HSAUR · schizophrenia2](https://vincentarelbundock.github.io/Rdatasets/doc/HSAUR/schizophrenia2.html) supplies thought disorder status at baseline and month 10 for 38 of 44 patients. McNemar’s test and Cohen’s κ use these pairs.

### Scoring and reliability

- [psych · small.msq](https://vincentarelbundock.github.io/Rdatasets/doc/psych/small.msq.html) uses six mood items, reversing calm, relaxed and at.ease. Item discrimination compares the top and bottom 27% by total score. Ties at each cutoff share the remaining weight.
- [NeuroDataSets · ADHD_df](https://vincentarelbundock.github.io/Rdatasets/doc/NeuroDataSets/ADHD_df.html) supplies 18 binary items for 355 children to calculate Cronbach’s α. Cochran’s Q uses the first three items, checked with the equivalent Friedman test in R.
- [NeuroDataSets · sleep_disorder_df](https://vincentarelbundock.github.io/Rdatasets/doc/NeuroDataSets/sleep_disorder_df.html) compares manual, automated and semi-automated scores for latency to persistent sleep using six intraclass correlations (ICCs). Kendall’s W compares the rankings of participants across the three scoring methods.
- [vcd · SexualFun](https://vincentarelbundock.github.io/Rdatasets/doc/vcd/SexualFun.html) provides a four-category frequency table for 94 couples. We check κ with linear and quadratic weights. N counts pairs.

## Reproduction

### Timing

The run used an Apple M3, macOS 27.3.1 and arm64. webR 0.6.1 ran in Node.js 26.15.1. PsychPen ran in Chrome 159 for BIG5 and the same version of Node.js for the other tests. R 4.6.2 used lavaan 0.7-4. R 4.6.0 in webR used lavaan 0.7-3. Both used nlme 3.1-171, nortest 1.0-4, MASS 7.3-66, nnet 7.3-21 and Ckmeans.1d.dp 4.3.6.

For the first 94 tests, each engine recorded its first call, then increased the number of calls until a warm-up batch lasted at least 25 ms. The next seven batches used that count. We divided each elapsed time by the call count. For [both BIG5 tests](../../psychpen/benchmarks/results/big5-benchmarks.csv), each engine made one warm-up call followed by seven timed calls.

First calls can reuse functions initialized by earlier tests. The webR clock resolves about 1 ms, so use batch timings for short computations.

Timing includes fitting and extracting results. It excludes startup, loading packages, file access, preparing groups and tables, transferring data to webR and rendering reports. Functions differ in the extra diagnostics they return. R and webR share the model code for the [first 94 tests](../../psychpen/benchmarks/run.R) and [BIG5](../../psychpen/benchmarks/big5.R). Only timing comparisons include webR.

### Statistical settings

Tests are two-sided where applicable, with 95% intervals. Power for the paired t test includes both rejection regions. Two-way and higher-order between-subjects ANOVAs use sum contrasts and Type III tests. Parallel and moderated mediation use 100 row resamples with replacement and seed 2026 to check draws and interval endpoints. Simple mediation and path analysis run without resampling.

The benchmark uses ANOVA estimates for ICC and a one-factor minimum residual model for McDonald’s ω. Mixed models use nlme in R. A [separate check](../../psychpen/benchmarks/reliability.mjs) uses psych and lme4 and also covers ICC confidence intervals.

The main EFA comparison fits one unrotated maximum likelihood factor. Parallel analysis uses the 95th percentile of 10 normal reference samples with seed 2026. For CFA, both programs use the same items, factors and estimator. Other options retain their defaults. MLR and WLSMV comparisons use scaled χ², CFI, TLI and RMSEA. R’s `pchisq` gives the upper-tail probability directly. For 90% RMSEA intervals, we use lavaan’s default limits directly. MLR, including FIML, uses the unscaled χ² and adjusted degrees of freedom. WLSMV uses the scaled and shifted χ² and subtracts the number of groups from the sample size.

### Independent references

[Factorial ANOVA](../../psychpen/benchmarks/precision/factorial.py) uses independent nonorthogonal cell contrasts to check sums of squares, degrees of freedom, mean squares, F, p and partial η². The seven effects in HS1939 share one residual sum of squares, degrees of freedom and mean square, giving 45 results. Each of the three effects in WordMemory has its own error term, giving 27 results. Only one R result exceeded the limit across both tests. The p value from `drop1` for the school effect differed from the reference by 1.14 × 10⁻¹¹.

The [reference scripts](../../psychpen/benchmarks/precision/verify.py) read the same binary64 inputs as the benchmarks. We computed at 100 decimal digits and repeated at 150. The relative difference must be at most 10⁻³⁰ for nonzero results. Zeros must match exactly. Working precision does not guarantee 100 correct digits.

- **Direct calculations** (`direct`) use formulas or finite enumeration. For example, the random intercept variance in sleepstudy has a closed-form REML solution. For one-dimensional K-means, we enumerated every partition of the vocabulary scores into three contiguous clusters and chose the one with the smallest within-cluster sum of squares.
- **High-precision numerical solutions** (`numeric`) cover tail probabilities, quantiles and iterative fits. We solved the score equations independently for all three logistic models and derived binary logistic standard errors from the information matrix at the solution. For single-factor analysis we recomputed correlations from item responses and fitted ML and MINRES models separately.
- **Resampling** uses fixed draws. For Shapiro–Wilk and Lilliefors we checked only the evaluation of the specified approximations. The latent profile reference checks a local solution.

For the three groups in Friendly, we [cross-checked](../../psychpen/benchmarks/precision/anova.py) the upper-tail probabilities and critical values used by Tukey HSD and Games–Howell in two ways. We integrated over the angle and separately over the density of the studentized range. The R comparison uses the default results from `ptukey` and `qtukey`.

The CSVs retain nonzero references for 38 p values below the smallest positive binary64 value. They cover the Pearson and Spearman tests on Vocab, the scaled and shifted χ² and 27 loading tests on BIG5, and eight other tests.

### Data and code

Twenty CSVs come from a [pinned Rdatasets revision](https://github.com/vincentarelbundock/Rdatasets/tree/1dcc2bf5f955cc1224a3e1307256e1fe96b68dae/csv). HS1939 comes from lavaan. The [manifest](../../psychpen/benchmarks/data.mjs) checks SHA-256 digests and row counts. [BIG5](https://openpsychometrics.org/_rawdata/BIG5.zip) comes from the Open-Source Psychometrics Project. The BIG5 script checks the archive’s SHA-256 digest separately.

The [extended CFA comparison](../../psychpen/benchmarks/cfa.R) uses the five bfi personality scales, HS1939 cognitive tests, small.msq mood items and ADHD_df behavior items. Each model uses the sample available for its items. Checks cover loadings, χ², CFI, TLI and RMSEA. The timing and agreement summaries exclude this separate comparison.

[Data preparation](../../psychpen/benchmarks/data.R) · [Calculations](../../psychpen/benchmarks/cases.mjs) · [Numerical checks](../../psychpen/benchmarks/methods.mjs)

Install the R packages above and jsonlite. Run these commands from the repository root to check the saved values for the first 94 tests against fresh PsychPen and R results. By default, the scripts read data from `packages/psychpen/benchmarks/datasets/` and store results in `packages/psychpen/benchmarks/results/`. Set `PSYCHPEN_DATA` to override the directory for the Rdatasets CSVs and BIG5 archive.

```sh
pnpm install --frozen-lockfile
pnpm run build:lib
node packages/psychpen/benchmarks/run.mjs --check
```

Rebuilding the [independent references and errors](../../psychpen/benchmarks/results/package-precision.csv) and adjusted R outputs for the first 94 tests requires Python 3 with `mpmath==1.3.0`. These commands preserve the default outputs and timings and update the benchmark tables and charts in both languages. Check the figures in both READMEs and the summary above against the script output.

```sh
node packages/psychpen/benchmarks/precision/run.mjs
node packages/psychpen/benchmarks/expanded/run.mjs
node packages/psychpen/benchmarks/report.mjs --docs
vp fmt README.md README.zh-CN.md packages/docs/content/benchmarks.md packages/docs/content/zh-CN/benchmarks.md
```

### Updating timings

When only PsychPen changes, run `pnpm run build:lib` on the same machine and retime the affected cases. The default preserves every R and webR timing and all accuracy files. This example updates only the PsychPen timings for two ANOVA cases.

```sh
node packages/psychpen/benchmarks/run.mjs --only Factorial FactorialRM
```

Use `WLSMVBig5` or `LPABig5` for one [BIG5 model](#personality-and-ability), or `BIG5` for both. [Timing BIG5](../../psychpen/benchmarks/big5.mjs) requires Chrome and Playwright. Omit `--only` for all 96 tests. To compare revisions without updating public timings, append case IDs to `pnpm run ci:bench`.

For new cases or changes to the data, model settings, R, webR, dependencies, hardware or timing procedures, use `--full` to time all three engines. The default run does not start R or webR to detect version changes. Append `--only` and case IDs after `--full` to select cases. These commands install webR in a temporary directory and retime all 96 tests.

```sh
(
  set -e
  tools=$(mktemp -d)
  trap 'rm -rf "$tools"' EXIT
  npm install --prefix "$tools" webr@0.6.1
  export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
  NODE_PATH="$tools/node_modules" node packages/psychpen/benchmarks/run.mjs --full
)
```

After timing, run `node packages/psychpen/benchmarks/report.mjs --docs`, format the files as above and check both summaries. If numerical results changed, first refresh the default outputs with `--full` and rebuild the corresponding independent references. Follow the separate BIG5 procedure below for its numerical results.

### Verifying BIG5

The [independent script](../../psychpen/benchmarks/precision/big5.py) fits both models from the original responses at 100 and 150 decimal digits. For WLSMV, it estimates polychoric correlations from 435 item-pair contingency tables, reconstructs the asymptotic covariance matrix, fits the three-factor model and computes the scaled and shifted χ² and robust standard errors. For latent profiles, it initializes Newton’s method from multiple EM fits, solves the score equations, checks that the observed information is positive definite and orders classes by mean extraversion. The largest relative difference between nonzero references at the two precisions was 2.46 × 10⁻⁴⁶.

The [BIG5 checks](../../psychpen/benchmarks/results/big5-precision.csv) cover 159 WLSMV results and 31 latent profile results. They require Chrome, Playwright and the Python packages `mpmath==1.3.0`, `numpy==2.6.0` and `gmpy2==2.3.2`. These commands extract PsychPen and [R](../../psychpen/benchmarks/precision/big5.R) results without changing timings. The script writes the CSV only after the references agree and all PsychPen checks pass.

```sh
work=$(mktemp -d)
node packages/psychpen/benchmarks/big5.mjs --precision "$work"
python3 packages/psychpen/benchmarks/precision/big5.py "$work"
cp "$work/big5-precision.csv" packages/psychpen/benchmarks/results/
node packages/psychpen/benchmarks/report.mjs --docs
vp fmt README.md README.zh-CN.md packages/docs/content/benchmarks.md packages/docs/content/zh-CN/benchmarks.md
```

### Scale development checks

All 222 ML parameter estimates and standard errors passed the 10⁻¹² limit on [four constructed measurement models](../../psychpen/tests/precision/measurement.py). The largest error was 1.81 × 10⁻¹⁴. The largest absolute difference between PsychPen and R (lavaan) was 7.78 × 10⁻⁸. Each covariance matrix comes from a known second-order, bifactor, method factor or multitrait–multimethod model. These checks and the additional examples below are separate from the public benchmark totals.

- [ESEM](../../psychpen/tests/latent/esem.py) uses eight continuous indicators and one outcome. The reference imposes the rotation equations in a bordered information matrix to check rotated loadings, regression slopes, residual variances and ML and MLR standard errors under Varimax and bi-quartimin.
- [Score reliability](../../psychpen/tests/precision/validity.py) uses known bifactor loadings and residuals for standardized and raw sums. The interval checks use 100 fixed sets of row indices and analytic three-indicator solutions for CR and AVE, plus sample correlations for HTMT.
- [Factor scores and item diagnostics](../../psychpen/benchmarks/precision/factorScores.py) use a known oblique structure and a Varimax solution, respectively. [Ordinal parallel analysis](../../psychpen/benchmarks/precision/ordinalParallel.py) uses balanced binary items and permutations from R. [Mixed correlations](../../psychpen/tests/precision/mixedEfa.py) use two continuous and two ordinal items. A sparse 4 × 2 table checks the magnitude of the correlation under reverse scoring and when continuous items are added.
- Two separate bfi subsets check [MAP, EKC and VSS](../../psychpen/tests/precision/retention.py) and [oblique target rotation, Tucker congruence and aligned percentile intervals](../../psychpen/tests/rotationReference.mjs). The rotation check uses ten fixed draws to verify the calculation. Use more draws when estimating intervals for a study.

Install the [benchmark dependencies](#reproduction) and the R packages psych and GPArotation. Run `pnpm run ci:accuracy` from the repository root to recompute the references at 100 and 150 decimal digits. Run `pnpm run test:lib` to compare PsychPen with the saved references.

### Measurement invariance and structural effects

The estimates and intervals checked against independent references met the 10⁻¹² error limit. All 80 [path and contrast results](../../psychpen/tests/precision/pathContrasts.py) and 192 [latent interaction results](../../psychpen/tests/precision/interaction.py) passed. These checks use 100 and 150 decimal digits. They do not count toward public benchmark totals. Install the R packages lavaan, semTools and jsonlite along with the dependencies above, then run `pnpm run ci:accuracy` and `pnpm run test:lib`.

- [Partial invariance](../../psychpen/tests/precision/partial.py) checks all three group pairs and propagates uncertainty in the reference standard deviation. A [four-category example](../../psychpen/tests/precision/partialOrdinal.py) frees one threshold and checks the WLSMV corrections. [Longitudinal models](../../psychpen/tests/precision/longitudinal.py) retain the covariance between waves. [Continuous](../../psychpen/tests/precision/secondOrder.py) and [ordinal](../../psychpen/tests/precision/secondOrderOrdinal.py) second-order models check the scale and uncertainty of the general factor mean.
- [MIMIC](../../psychpen/tests/precision/mimic.py) tests direct effects on items. [Ordinal SEM](../../psychpen/tests/precision/ordinalSem.py) checks binary and three-category outcomes, balanced binary predictors, standardized slopes and corrected group comparisons. Additional HS1939 group comparisons use R as a cross-check. Some fit and difference statistics for these data lack independent high-precision references.
- With a freely estimated path model that fits exactly at two degrees of freedom, PsychPen gives MLR Δχ² = 6.16011. R (lavaan 0.7-4) gives 2.03083 with `lavTestLRT` and 6.16011 when both model traces enter the Satorra–Bentler (2001) correction. For the [nonlinear constraint](../../psychpen/tests/precision/semNonlinear.py) `c = a*b`, the MLR standard error of the total effect differs from R by 3.05 × 10⁻⁵. PsychPen accounts for the curvature of the constraint. Linearizing it in the reference calculation reduces the difference to 1.35 × 10⁻¹⁰. A second HS1939 model with nearly exact fit checks χ² and p for ML and MLR.
- [Score tests](../../psychpen/tests/precision/semDiagnostics.py) check each identifiable release of three equal loadings while the other two remain equal.

### Edge cases

The [two-sample K–S tests](../../psychpen/tests/omnibus.test.ts) enumerate small samples with ties and check the switch to the limiting distribution. For 1–100 versus 14–113, the two-sided limiting probability rounds to 0.3667210856 at both 100 and 150 digits, matching PsychPen. R 4.6.2 returns 0.3667264439. The [variance-ratio tests](../../psychpen/tests/parametric.test.ts) check the upper confidence limit against a closed form for F(1, 1). These constructed samples are excluded from public totals.

With mpmath installed, run `python3 packages/psychpen/benchmarks/precision/factorial.py` to check 730 results at 100 and 150 digits across six constructed designs with up to four factors, including sphericity corrections. Run `node packages/psychpen/tests/factorialReference.mjs` with carData, car, afex and emmeans installed in R to check mixed-design tests, estimated marginal means and pairwise comparisons on the constructed OBrienKaiser example. Neither check contributes to the public benchmark totals.

The [multifactor EFA tests](../../psychpen/tests/nativeFactors.test.ts) use orthogonal columns to construct a five-factor model with 20 items and exact fit. They check χ² against zero at a sample size of 2,048 and separately check constrained estimates when a uniqueness reaches its lower bound.

The [extraction stress test](../../psychpen/tests/precision/factorStress.mjs) fits MINRES, ML and principal axis models to 100 simulated datasets with 2, 3, 5, 8 or 12 factors. All 296 interior solutions had stationarity residuals below 10⁻¹³. Three other fits had a minimum uniqueness at or below 0.005, and one principal axis fit did not converge. We report these residuals separately from errors against the independent references.

The [studentized range tests](../../psychpen/tests/nativeStatistics.test.ts) cover 2 to 141 groups, fractional degrees of freedom, large samples and very small tail probabilities. Run `python3 packages/psychpen/tests/precision/studentized_range.py` to reproduce the [independent references](../../psychpen/tests/precision/studentized_range.py) used to assess accuracy. Run `node packages/psychpen/tests/rangeReference.ts` for a separate comparison with R’s default results.

With 141 groups and 2.001 degrees of freedom, the independent 95th percentile was 23.32115237. PsychPen’s absolute error was 2.50 × 10⁻¹⁴. R 4.6.2 returned 22.69387848 at its defaults.

[Large-sample tests](../../psychpen/tests/acceleration.test.ts) check fixed effects and variance components against closed-form solutions for balanced multilevel and longitudinal models with 100,002 IDs and five measurements per ID. They also fit a single profile with 50,001 cases. With WebAssembly enabled and disabled, the tests compare WLSMV across block boundaries, class assignments in latent profile analysis and [bootstrap draws and intervals in mediation models](../../psychpen/tests/nativeMediation.test.ts).

[Numerical edge cases](../../psychpen/tests/numericalEdges.test.ts) cover tiny tails, tied cutoffs and large shifts of scale. [Mixed model tests](../../psychpen/tests/mixed.test.ts) also cover missed visits and zero variance components. These checks are excluded from the results and charts above.
