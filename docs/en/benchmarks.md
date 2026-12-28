[Home](../../README.md) · [API](api.md) · [简体中文](../benchmarks.md)

# PsychPen 3.23.0, R and webR

[Timing data](../package-benchmarks.csv) · [Unrounded results](../package-accuracy.csv) · [JavaScript](../../tests/packageBenchmark.mjs) · [R](../../tests/packageBenchmark.R)

## Warm calls

Median milliseconds per call over seven batches. Ratios divide R or webR time by PsychPen time. A ratio of 2× means the reference took twice as long.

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

The [broader R comparisons](../verification.md) cover different samples and statistics. For example, the earlier tests found absolute differences below 5.50 × 10⁻¹² for Shapiro–Wilk W and p, 3.62 × 10⁻¹⁴ for rank-test p-values and 1.36 × 10⁻¹¹ for general linear model p-values. The [CFA and SEM checks](../verification.md#验证性因素分析与结构方程) used 6,826 values across 27 models and 26 invariance steps. With errors divided by the larger of 1 and the absolute reference value, maxima were 2.81 × 10⁻⁷ for primary model fit and status, and 2.72 × 10⁻⁴ for latent mean comparisons using the default optimizer.

## First calls and setup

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

Setup measurements come from this run. The compiled PsychPen entry took 19.6 ms to import in a running Node process. Native R took about 120 ms from process launch to the start of the script and 90 ms to load nlme and lavaan. WebR initialized in 454 ms, downloaded and installed the two packages and their dependencies in 6.57 s, then loaded them in 198 ms. Network and caches affect the installation time.

## Data and model settings

- Apple M3, macOS arm64, Node.js 26.15.1. PsychPen used the compiled ESM entry. Native R 4.6.2 used nlme 3.1-171 and lavaan 0.7-4. WebR 0.6.1 ran R 4.6.0 in Node with nlme 3.1-171 and lavaan 0.7-3.
- [Practice data](../../public/practice.csv) provide support, motivation, efficacy and engagement. Both correlation tests use support and engagement. Spearman uses average ranks and the asymptotic p-value. Welch compares posttest scores by training group. One-way ANOVA compares posttest scores by grade. Alpha uses all eight items and the raw variance formula.
- OLS predicts engagement from support, motivation and efficacy. Binary logistic regression predicts the second pass indicator from pretest and support. R uses `lm` and `glm` with `binomial()`.
- [Longitudinal data](../../public/mixed.csv) provide performance, time and engagement. REML fits a null random-intercept model and a second model with time and engagement, a random intercept and a correlated random time slope.
- CFA uses two correlated factors with four indicators each, first loadings fixed at one, mean structure, MLR and scaled fit measures. The path model uses ML for support → motivation → engagement with the direct path, freely estimated exogenous variance and no bootstrap.
- Each engine fits the models and extracts the same fields. The timed region excludes file access, package setup, transfer to webR and report rendering. Both R runs execute the same script. Each case has a first call, a discarded batch and seven measured batches with the same batch size across engines.

## Download and web app size

| Artifact                                                           |   Bytes |         Gzip bytes |
| ------------------------------------------------------------------ | ------: | -----------------: |
| npm tarball including TypeScript source, declarations and licenses | 293,572 | Already compressed |
| Minified Spearman import from psychpen                             |   3,663 |              1,869 |
| Minified linearRegression import                                   |   8,077 |              3,476 |
| Minified cfa import from psychpen/sem                              |  45,514 |             18,955 |
| All public root exports                                            | 169,748 |             64,644 |

Rolldown 1.5.1, ES modules, gzip level 6. The unpacked npm payload totals 1,020,738 bytes. The web app builds directly from the workspace source. From 3.22.0 to 3.23.0 the initial JS and CSS grew by 16 gzip bytes, from 117,500 to 117,516. Median first layout stayed at 37.1 ms in [11 alternating runs](../package-landing.csv).

### Earlier browser migration

In the [3.20.0 → 3.21.0 browser measurements](../performance.md#3210-验证性因素分析与结构方程), the first complete report for 240 rows took 1,746.3 → 10.3 ms for continuous CFA, 2,297.2 → 17.3 ms with FIML, 14,907.9 → 74.3 ms for two-group ordinal CFA, 1,965.8 → 12.6 ms for latent SEM and 7,372.2 → 9.8 ms for 100 path bootstrap draws. Those measurements include browser report preparation.

## Reproduce

Use the repository’s Node and pnpm versions and an R installation with nlme and lavaan. WebR installs the R packages into its own temporary filesystem.

```sh
pnpm install --frozen-lockfile
pnpm run test:package
node scripts/package-size.mjs
(
  set -e
  tools=$(mktemp -d)
  trap 'rm -rf "$tools"' EXIT
  npm install --prefix "$tools" --no-audit --no-fund webr@0.6.1 ws@8.23.3
  NODE_PATH="$tools/node_modules" VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1 \
    node tests/packageBenchmark.mjs
)
```

The script writes both CSV files to `docs/`. Supply an existing output directory as its first argument to keep the published measurements.
