[Home](../../README.md) · [API](api.md) · [简体中文](../benchmarks.md)

# Statistical benchmarks

After warm-up, PsychPen 3.23.0 took less time than R and webR in all 13 cases on the same simulated data. **R was faster on the first call in four cases**, including regression with three predictors and 12,000 rows. Across 95 numerical checks, the largest absolute difference was about 0.000000803 for the scaled CFA χ².

## Repeated analyses

Fitting a two-factor CFA for 240 participants took 1.70 ms in PsychPen, 113.75 ms in R and 373.00 ms in webR. With 12,000 rows, Spearman correlation took 1.39, 2.34 and 5.00 ms respectively.

Times are median milliseconds per call across seven batches. We divided each batch time by the number of calls. A ratio of 2× means the reference took twice as long as PsychPen. Times cover model fitting and extracting results, excluding file reads, package loading and report generation.

| Method             |      N | PsychPen |      R |   webR | R / PsychPen | webR / PsychPen |
| ------------------ | -----: | -------: | -----: | -----: | -----------: | --------------: |
| Pearson            |    240 |   0.0032 | 0.0561 | 0.3300 |        17.7× |          103.9× |
| Spearman           |    240 |   0.0225 | 0.0716 | 0.4133 |         3.2× |           18.3× |
| Welch t-test       |    240 |   0.0181 | 0.0410 | 0.2400 |         2.3× |           13.3× |
| One-way ANOVA      |    240 |   0.0124 | 0.2046 | 1.1900 |        16.4× |           95.7× |
| Cronbach’s α       |    240 |   0.0266 | 0.0551 | 0.5417 |         2.1× |           20.4× |
| OLS · 3 predictors |    240 |   0.0187 | 0.2547 | 1.4200 |        13.6× |           75.8× |
| Binary logistic    |    240 |   0.0836 | 0.5045 | 2.1333 |         6.0× |           25.5× |
| Mixed model · REML |    169 |   0.9514 | 15.420 | 48.333 |        16.2× |           50.8× |
| CFA · MLR          |    240 |   1.7019 | 113.75 | 373.00 |        66.8× |          219.2× |
| Path model · ML    |    240 |   0.2932 | 20.404 | 74.000 |        69.6× |          252.4× |
| Pearson            | 12,000 |   0.0889 | 0.2077 | 2.8333 |         2.3× |           31.9× |
| Spearman           | 12,000 |   1.3948 | 2.3393 | 5.0000 |         1.7× |            3.6× |
| OLS · 3 predictors | 12,000 |   0.6445 | 1.2053 | 4.5000 |         1.9× |            7.0× |

The 12,000-row cases repeat the 240-row simulation 50 times to measure scaling. Those repetitions preserve the original correlations and coefficients. For the 169-row mixed model, 36 participants contribute repeated observations.

## First calls

On the first regression with three predictors and 12,000 rows, R took 1.38 ms and PsychPen took 3.97 ms. After warm-up the times were 1.21 and 0.64 ms respectively. R was also faster on the first Spearman correlation, Welch t test and Cronbach’s α with 240 participants.

First call per case in the listed order, in milliseconds. Earlier cases may initialize shared functions. The webR clock has millisecond resolution, so use the warm batches for short calls.

| Method             |      N | PsychPen |      R |   webR |
| ------------------ | -----: | -------: | -----: | -----: |
| Pearson            |    240 |   0.3496 | 2.1389 | 3.0000 |
| Spearman           |    240 |   0.2682 | 0.1750 | 1.0000 |
| Welch t-test       |    240 |   0.5992 | 0.4082 | 1.0000 |
| One-way ANOVA      |    240 |   0.4662 | 1.4712 | 3.0000 |
| Cronbach’s α       |    240 |   0.3177 | 0.0791 | 1.0000 |
| OLS · 3 predictors |    240 |   0.8360 | 3.7439 | 8.0002 |
| Binary logistic    |    240 |   1.4290 | 1.8340 | 6.0000 |
| Mixed model · REML |    169 |   5.5215 | 23.842 | 69.000 |
| CFA · MLR          |    240 |   7.4103 | 167.13 | 468.00 |
| Path model · ML    |    240 |   1.2120 | 25.269 | 77.000 |
| Pearson            | 12,000 |   0.1243 | 0.2200 | 3.0000 |
| Spearman           | 12,000 |   1.8334 | 2.3274 | 5.0000 |
| OLS · 3 predictors | 12,000 |   3.9688 | 1.3831 | 5.0000 |

## Numerical agreement

The table reports the largest absolute difference in each case before rounding. Counts include estimates, tests, standard errors, degrees of freedom and interval endpoints selected in the benchmark. The largest difference was in scaled CFA χ². PsychPen returned 18.236605761, R returned 18.236606564 and webR returned 18.236606564.

| Method             |      N | Values | Max abs. Δ vs R | Max abs. Δ vs webR |
| ------------------ | -----: | -----: | --------------: | -----------------: |
| Pearson            |    240 |      5 |        8.75e-11 |           8.75e-11 |
| Spearman           |    240 |      2 |        5.55e-17 |           5.55e-17 |
| Welch t-test       |    240 |      5 |        8.53e-14 |           8.53e-14 |
| One-way ANOVA      |    240 |      4 |        2.06e-14 |           2.05e-14 |
| Cronbach’s α       |    240 |      1 |               0 |           2.22e-16 |
| OLS · 3 predictors |    240 |     10 |        7.11e-14 |           6.75e-14 |
| Binary logistic    |    240 |      9 |        1.14e-12 |           5.68e-14 |
| Mixed model · REML |    169 |      9 |        5.49e-08 |           5.42e-08 |
| CFA · MLR          |    240 |     25 |        8.03e-07 |           8.03e-07 |
| Path model · ML    |    240 |      8 |        7.99e-15 |           5.33e-15 |
| Pearson            | 12,000 |      5 |        1.12e-11 |           1.12e-11 |
| Spearman           | 12,000 |      2 |        5.55e-17 |           5.55e-17 |
| OLS · 3 predictors | 12,000 |     10 |        1.63e-12 |           1.72e-12 |

## Data and reproducibility

Download the [batch timings](../package-benchmarks.csv) and [unrounded results](../package-accuracy.csv). The [tested release](https://github.com/LeafYeeXYZ/PsychPen/tree/v3.23.0) includes the [JavaScript](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.23.0/tests/packageBenchmark.mjs) and [R](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.23.0/tests/packageBenchmark.R) scripts.

- Apple M3, macOS arm64, Node.js 26.15.1. PsychPen used the compiled ESM entry. Native R 4.6.2 used nlme 3.1-171 and lavaan 0.7-4. WebR 0.6.1 ran R 4.6.0 in Node with nlme 3.1-171 and lavaan 0.7-3.
- [Practice data](../../public/practice.csv) provide support, motivation, efficacy and engagement. Both correlation tests use support and engagement. Spearman uses average ranks and the asymptotic p-value. Welch compares posttest scores by training group. One-way ANOVA compares posttest scores by grade. Alpha uses all eight items and the raw variance formula.
- OLS predicts engagement from support, motivation and efficacy. Binary logistic regression predicts the second pass indicator from pretest and support. R uses `lm` and `glm` with `binomial()`.
- [Longitudinal data](../../public/mixed.csv) provide performance, time and engagement. REML fits a null random-intercept model and a second model with time and engagement, a random intercept and a correlated random time slope.
- CFA uses two correlated factors with four indicators each, first loadings fixed at one, mean structure, MLR and scaled fit measures. The path model uses ML for support → motivation → engagement with the direct path, freely estimated exogenous variance and no bootstrap.
- Each engine fits the models and extracts the same fields. The timed region excludes file access, package setup, transfer to webR and report rendering. Both R runs execute the same script. Each case has a first call, a discarded batch and seven measured batches with the same batch size across engines.
