# Performance

After warm-up on an Apple M3, PsychPen was **faster than R and webR in all 96 tests** across 22 public datasets.

[First 94 timings](../../psychpen/benchmarks/results/package-benchmarks.csv) · [BIG5 timings](../../psychpen/benchmarks/results/big5-benchmarks.csv) · [Data and models](#data-and-models) · [Reproduction](#reproduction) · [Numerical accuracy](accuracy.md)

## Speed

We ranked the 96 tests by R’s median time per call after warm-up, from longest to shortest, and split them into three workload groups of 32. Both comparisons use the same groups. For each test, we divided the median time for R or webR by the median time for PsychPen. We report the median of these ratios within each group and across all 96 tests.

| Workload | Tests | Median speedup vs R | Median speedup vs webR |
| -------- | ----: | ------------------: | ---------------------: |
| High     |    32 |               42.9× |                   160× |
| Medium   |    32 |               19.3× |                   108× |
| Low      |    32 |               15.4× |                   111× |
| Overall  |    96 |               20.3× |                   124× |

The chart compares median times per call after warm-up for PsychPen, R and webR. Each row has its own scale, with PsychPen as the 1× baseline. Shorter bars indicate faster computation.

[![Times per call for eight analyses, with ratios relative to PsychPen](../../../readme/en/performance.svg)](../../../readme/en/performance.svg)

## All results

N is the sample size for each analysis. Each speed ratio divides the time for R or webR by PsychPen’s time.

| Method · dataset                               |      N | Speed vs R | Speed vs webR |
| ---------------------------------------------- | -----: | ---------: | ------------: |
| Descriptive statistics · Vocab                 | 30,351 |      42.5× |          112× |
| Extended descriptives · NeuroCog               |    242 |      14.9× |          105× |
| Box plot · VerbAgg                             |    316 |      19.1× |          125× |
| Normal Q–Q plot · VerbAgg                      |    316 |      13.6× |         77.4× |
| 1D K-means · Vocab                             | 30,351 |       6.8× |         38.3× |
| Goodness of fit · NeuroCog                     |    242 |      24.6× |          124× |
| Independence · NeuroCog                        |    242 |      58.3× |          315× |
| Fisher’s exact test · VerbAgg                  |    316 |       294× |         1940× |
| Exact binomial test · NeuroCog                 |    242 |      10.8× |         56.1× |
| Two proportions · VerbAgg                      |    316 |       213× |         1210× |
| McNemar’s test · schizophrenia2                |     38 |       343× |         1750× |
| One-sample t · sat.act                         |    687 |      14.4× |          112× |
| Student’s t · NeuroCog                         |    242 |      19.8× |          136× |
| Paired t · VocabGrowth                         |     64 |      22.1× |          139× |
| Welch’s t · NeuroCog                           |    242 |      21.8× |          155× |
| One-sample Z · NeuroCog                        |    242 |      7.97× |         35.8× |
| Independent-samples Z · NeuroCog               |    242 |      9.85× |         54.4× |
| One variance · NeuroCog                        |    242 |      5.52× |         37.2× |
| Variance ratio F · NeuroCog                    |    242 |        11× |         67.2× |
| Mood’s median test · NeuroCog                  |    242 |      16.8× |         96.3× |
| Cochran’s Q · ADHD_df                          |    355 |      1980× |        12300× |
| Two-sample K–S · NeuroCog                      |    242 |      20.9× |          124× |
| Mann–Whitney U · NeuroCog                      |    242 |      61.6× |          223× |
| Sign test · WordMemory                         |     10 |      16.4× |         96.9× |
| Wilcoxon signed rank · WordMemory              |     10 |      30.8× |          183× |
| Kruskal–Wallis · NeuroCog                      |    242 |      39.3× |          147× |
| Friedman test · VocabGrowth                    |     64 |      1000× |         5880× |
| Paired t sample size · VocabGrowth             |     64 |        19× |          104× |
| Shapiro–Wilk · sat.act                         |    687 |      4.89× |         21.4× |
| Lilliefors · sat.act                           |    687 |      5.69× |         28.7× |
| Skewness & kurtosis · sat.act                  |    687 |      6.12× |           48× |
| Levene’s test · NeuroCog                       |    242 |      16.4× |         91.8× |
| One-way ANOVA · NeuroCog                       |    242 |      25.9× |          173× |
| Welch ANOVA · NeuroCog                         |    242 |      66.1× |          435× |
| Repeated measures · VocabGrowth                |     64 |       227× |          666× |
| Two-way ANOVA · NeuroCog                       |    242 |      41.1× |          248× |
| Two-way ANOVA · MockJury                       |    114 |      55.3× |          328× |
| Factorial ANOVA · HS1939                       |    300 |      11.7× |          124× |
| Factorial repeated-measures ANOVA · WordMemory |     10 |      64.6× |          326× |
| Mixed ANOVA · anorexia                         |     72 |      96.3× |          577× |
| ANCOVA · anorexia                              |     72 |      39.2× |          247× |
| MANOVA · NeuroCog                              |    242 |      19.7× |          101× |
| MANOVA · AddHealth                             |  4,344 |      4.46× |         13.5× |
| Tukey HSD · Friendly                           |     30 |       367× |         1150× |
| Games–Howell · Friendly                        |     30 |       529× |         1030× |
| Holm & BH · Friendly                           |     30 |      47.6× |          325× |
| Point-biserial correlation · NeuroCog          |    242 |      10.9× |         70.4× |
| Phi coefficient · VerbAgg                      |    316 |      54.2× |          384× |
| Kendall’s W · sleep_disorder_df                |     82 |      24.1× |          112× |
| Pearson · sat.act                              |    687 |      19.4× |          154× |
| Pearson · Vocab                                | 30,351 |      4.38× |         72.3× |
| Kendall’s τ-b · NeuroCog                       |    242 |      10.3× |         67.8× |
| Spearman · sat.act                             |    687 |      5.99× |         32.2× |
| Spearman · Vocab                               | 30,351 |      14.8× |         34.2× |
| Partial correlation · sat.act                  |    687 |      7.38× |         37.7× |
| Independent correlations · sat.act             |    687 |      11.9× |          109× |
| Simple regression · Vocab                      | 30,351 |      22.7× |         70.7× |
| Multiple regression · sat.act                  |    687 |      8.08× |           38× |
| Quadratic trend · StressAnxiety                |    166 |      30.3× |          154× |
| Forward selection · sat.act                    |    687 |      12.1× |         59.5× |
| Blockwise regression · sat.act                 |    687 |        18× |         93.1× |
| Binary logistic · NeuroCog                     |    242 |      11.8× |         49.2× |
| Ordinal logistic · bfi                         |  2,694 |      13.6× |         44.5× |
| Multinomial logistic · NeuroCog                |    242 |      3.73× |          8.7× |
| ROC curve · NeuroCog                           |    242 |      22.2× |          166× |
| Random intercept · MathAchieve                 |  7,185 |      38.4× |         70.7× |
| Random slope · sleepstudy                      |    180 |      82.2× |          278× |
| Simple mediation · NeuroCog                    |    242 |      37.4× |          193× |
| Parallel mediation · NeuroCog                  |    242 |      19.2× |         75.2× |
| Moderation · NeuroCog                          |    242 |      4.97× |         26.4× |
| Moderated mediation · Garcia                   |    129 |      13.8× |         53.1× |
| ICC · VocabGrowth                              |     64 |       136× |          370× |
| ICC · sleep_disorder_df                        |     82 |       156× |          375× |
| Cohen’s κ · schizophrenia2                     |     38 |        59× |          299× |
| Weighted κ · SexualFun                         |     91 |      37.3× |          179× |
| Item analysis · bfi                            |  2,694 |      3.15× |         95.5× |
| Reverse scoring & item analysis · small.msq    |    197 |      7.12× |           65× |
| Test–retest · VocabGrowth                      |     64 |      20.8× |          184× |
| Split-half · bfi                               |  2,694 |      2.55× |         82.3× |
| Cronbach’s α · bfi                             |  2,694 |      1.52× |         68.2× |
| Binary items, Cronbach’s α · ADHD_df           |    355 |      3.22× |          141× |
| McDonald’s ω · bfi                             |  2,694 |      2.48× |         39.2× |
| EFA · bfi                                      |  2,694 |      3.39× |         23.8× |
| CFA (ML) · HS1939                              |    301 |      42.6× |          162× |
| CFA (MLR) · HS1939                             |    301 |      40.8× |          147× |
| CFA (FIML) · bfi                               |  2,800 |      77.5× |          304× |
| CFA (WLSMV) · bfi                              |  2,694 |      43.3× |          139× |
| Path analysis · NeuroCog                       |    242 |       249× |         1050× |
| Latent mediation A→B→C · HS1939                |    301 |        38× |          157× |
| Latent mediation A→C→B · HS1939                |    301 |      46.6× |          192× |
| Serial mediation (cognition) · NeuroCog        |    242 |       210× |          928× |
| Serial mediation (vocabulary) · VocabGrowth    |     64 |       335× |         1300× |
| Multigroup paths · NeuroCog                    |    242 |       309× |         1240× |
| Latent profiles · NeuroCog                     |    242 |      7.33× |         37.3× |
| CFA (WLSMV) · BIG5                             | 19,718 |      16.2× |         30.3× |
| Latent profiles · BIG5                         | 19,718 |       4.2× |         9.85× |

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

### Data and code

Twenty CSVs come from a [pinned Rdatasets revision](https://github.com/vincentarelbundock/Rdatasets/tree/1dcc2bf5f955cc1224a3e1307256e1fe96b68dae/csv). HS1939 comes from lavaan. The [manifest](../../psychpen/benchmarks/data.mjs) checks SHA-256 digests and row counts. [BIG5](https://openpsychometrics.org/_rawdata/BIG5.zip) comes from the Open-Source Psychometrics Project. The BIG5 script checks the archive’s SHA-256 digest separately.

[Data preparation](../../psychpen/benchmarks/data.R) · [Calculations](../../psychpen/benchmarks/cases.mjs) · [Numerical checks](../../psychpen/benchmarks/methods.mjs)

Install the R packages above and jsonlite. Run these commands from the repository root to check the saved values for the first 94 tests against fresh PsychPen and R results. By default, the scripts read data from `packages/psychpen/benchmarks/datasets/` and store results in `packages/psychpen/benchmarks/results/`. Set `PSYCHPEN_DATA` to override the directory for the Rdatasets CSVs and BIG5 archive.

```sh
pnpm install --frozen-lockfile
pnpm run build:lib
node packages/psychpen/benchmarks/run.mjs --check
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

After timing, run `node packages/psychpen/benchmarks/report.mjs --docs`, then [format the reports](accuracy.md#data-and-code) and check both languages. If numerical results changed, first refresh the default outputs with `--full` and rebuild the corresponding independent references. [Verify BIG5 separately](accuracy.md#verifying-big5).
