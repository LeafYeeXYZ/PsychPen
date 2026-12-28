[Home](../../README.md) · [API](api.md) · [简体中文](../benchmarks.md)

# Performance and numerical agreement

After warm-up, PsychPen was **fastest in all 72 tests** across 21 public datasets. Median speedups were **19.2×** over R and **110×** over webR.

Of 454 results, **372 (81.94%) were within 10⁻⁸ of R**. **Only 17 differed by more than 10⁻⁶**. Precision limits in R’s default settings account for 14 of the differences in the [chart below](#numerical-agreement).

[Timings](../package-benchmarks.csv) · [R comparison](../package-accuracy.csv) · [Data and models](#data-and-models) · [Reproduction](#reproduction)

## Speed

The chart shows the eight analyses that took PsychPen the longest after warm-up. Each group has its own scale. Shorter bars indicate faster computation. Labels give the median time per call and its ratio to PsychPen’s time in the same test.

[![Times and ratios for PsychPen, R and webR](../../readme/en/performance.svg)](../../readme/en/performance.svg)

## Numerical agreement

Of the 17 differences above 10⁻⁶, six came from the random-slope model, six from ordinal logistic regression, three from confirmatory factor analysis and two from multinomial logistic regression.

Bars show absolute differences from R’s default estimates on a logarithmic scale starting at 10⁻⁶. Differences retain the units of each statistic and are ranked before rounding.

> \* For all six estimates from the random-slope model, PsychPen had smaller absolute errors than R at its default settings, using the closed-form REML solution as the reference. After increasing the number of initial EM iterations in R’s `nlme` from 25 to 100, all six absolute differences between PsychPen and R were below 10⁻¹².
>
> \*\* The five thresholds and N1 coefficient in the bfi ordinal logistic model and both intercepts in the NeuroCog multinomial logistic model were within 10⁻¹⁴ of independent solutions computed with 70 decimal digits of precision. After three Newton steps from the default estimates of `MASS::polr` and `nnet::multinom` in R, the refined estimates differed from PsychPen by less than 10⁻¹⁴ and 10⁻¹³, respectively.

[![The 17 results that differ from R by more than 10⁻⁶, largest difference first](../../readme/en/agreement.svg)](../../readme/en/agreement.svg)

### Confirmatory factor analysis

Standardized loadings describe how strongly each item relates to its factor. The χ² statistic measures model misfit. The table gives the largest absolute difference in standardized loadings across items for each model.

| CFA · dataset    |     N | PsychPen χ² |       R χ² |          Δχ² |    ΔLoading |         ΔSE |
| ---------------- | ----: | ----------: | ---------: | -----------: | ----------: | ----------: |
| ML · HS1939      |   301 |   85.305522 |  85.305522 | 1.79 × 10⁻¹⁰ | 3.44 × 10⁻⁷ |  1.3 × 10⁻⁷ |
| MLR · HS1939     |   301 |   87.131594 |  87.131603 |  9.52 × 10⁻⁶ | 3.44 × 10⁻⁷ | 2.59 × 10⁻⁷ |
| MLR + FIML · bfi | 2,800 |  322.671337 | 322.671308 |  2.91 × 10⁻⁵ | 7.13 × 10⁻⁸ | 3.05 × 10⁻⁹ |
| WLSMV · bfi      | 2,694 |  547.768009 | 547.768013 |  3.83 × 10⁻⁶ | 2.06 × 10⁻⁹ |           — |

ΔSE is the largest absolute difference between standard errors of unstandardized loadings. For ordinal items the programs use different scales for the underlying responses, so this table compares only standardized loadings and χ².

The [individual results](../package-accuracy.csv) include 14 pairs of raw values without a difference. In the two HS1939 models, PsychPen estimates item intercepts and lavaan in R omits the [mean structure](https://lavaan.ugent.be/tutorial/means.html) by default. This affects SRMR, AIC and BIC. The other eight pairs are unstandardized ordinal loadings and their standard errors.

The [extended comparison](../package-cfa.csv) covers 35 models, including the four above. The largest differences were **1.04 × 10⁻⁵** across 260 standardized loadings and **0.00119** for χ². Both occurred in the 15-item, three-factor bfi model. Sample sizes and degrees of freedom matched in all models.

### Mixed models

In the sleepstudy random-slope model, PsychPen estimated the random intercept variance at 612.08994 ms² and R at 612.07951 ms². The difference of 0.0104 ms² was 0.0017% of the R estimate. The log likelihoods differed by 1.32 × 10⁻⁹.

All 18 participants were measured on the same 10 days, so this model has a closed-form REML solution. The random intercept variance is approximately 612.089938662525 ms². PsychPen matched this value to 12 decimal places, as did R with `lmeControl(niterEM = 100)`. With 100 initial EM iterations, the largest absolute difference between PsychPen and R across the six estimates was 3.41 × 10⁻¹³ ms² for the residual variance. The chart uses R’s defaults.

### Ordinal logistic regression

The model used N1 and N2 to predict the six response levels of N5 in 2,694 complete bfi records. We independently solved the score equations derived from the category probabilities using 70 decimal digits of precision. Across the six estimates shown, the largest absolute difference from this solution was 2.61 × 10⁻¹⁵ for PsychPen and 1.13 × 10⁻⁵ for R at its default settings.

Tightening the convergence tolerance in R’s `MASS::polr` to `reltol = 1e-12` reduced the largest absolute difference between PsychPen and R to 1.07 × 10⁻⁷. In a separate check, we took three Newton steps starting from the default `MASS::polr` estimates. The largest absolute difference from PsychPen was then 2.33 × 10⁻¹⁵. The chart retains R’s default estimates.

### Multinomial logistic regression

The model predicted group membership from processing speed and age for 242 NeuroCog participants, with the control group as the reference. We independently solved the score equations using 70 decimal digits of precision.

| Intercept       | PsychPen absolute error | R absolute error at default settings |
| --------------- | ----------------------: | -----------------------------------: |
| Schizophrenia   |            7.59 × 10⁻¹⁶ |                          7.02 × 10⁻⁶ |
| Schizoaffective |            1.05 × 10⁻¹⁵ |                          3.73 × 10⁻⁶ |

Setting `reltol = 1e-12` in `nnet::multinom` reduced the largest absolute difference from PsychPen across the two intercepts to 2.00 × 10⁻⁷. In a separate check, three Newton steps from the default estimates reduced it to 2.66 × 10⁻¹⁴.

### Single-factor EFA and McDonald’s ω

Across 2,694 complete responses to bfi items N1–N5, all five PsychPen loadings and ω were within 2 × 10⁻¹⁶ of the independent estimates. The independent calculation used 70 decimal digits of precision throughout, starting with the correlations between items. Maximum likelihood (ML) estimated loadings and uniquenesses jointly. Minimum residual estimation (MINRES) minimized the sum of squared off-diagonal residuals. We used the resulting communalities to calculate ω.

| Statistic                                  | PsychPen absolute error | R absolute error at default settings |
| ------------------------------------------ | ----------------------: | -----------------------------------: |
| EFA, maximum error across five ML loadings |            1.53 × 10⁻¹⁶ |                          7.67 × 10⁻⁷ |
| McDonald’s ω                               |            2.35 × 10⁻¹⁷ |                          8.85 × 10⁻⁸ |

The R comparison retains the default convergence settings of `stats::factanal` for ML and of L-BFGS-B in `stats::optim` for the MINRES fit used to calculate ω. For interior solutions of single-factor models, PsychPen tries one Newton step. This took about 0.8 microseconds for these five items. Parallel analysis skips this step.

## All results

N counts the observations used. Each speed ratio divides the reference time by PsychPen’s time. ΔR is the largest absolute difference from R in that test. A zero means every checked value matched exactly.

Differences use the units of the original statistic. The [individual results](../package-accuracy.csv) give the statistic and both values.

| Method · dataset                            |      N | Speed vs R | Speed vs webR |           ΔR |
| ------------------------------------------- | -----: | ---------: | ------------: | -----------: |
| Descriptive statistics · Vocab              | 30,351 |      41.8× |          110× | 2.98 × 10⁻¹⁴ |
| Box plot · VerbAgg                          |    316 |      26.1× |          171× |            0 |
| Normal Q–Q plot · VerbAgg                   |    316 |      13.4× |         72.1× |    4 × 10⁻¹⁵ |
| 1D K-means · Vocab                          | 30,351 |      5.96× |         31.8× |            0 |
| Goodness of fit · NeuroCog                  |    242 |        22× |          110× | 1.42 × 10⁻¹⁴ |
| Independence · NeuroCog                     |    242 |      58.1× |          311× |    5 × 10⁻¹⁶ |
| Fisher’s exact test · VerbAgg               |    316 |       296× |         1930× | 2.22 × 10⁻¹⁶ |
| McNemar’s test · schizophrenia2             |     38 |       342× |         1740× | 3.39 × 10⁻²⁰ |
| One-sample t · sat.act                      |    687 |      14.3× |          114× | 2.84 × 10⁻¹⁴ |
| Student’s t · NeuroCog                      |    242 |      19.5× |          123× | 3.02 × 10⁻¹⁴ |
| Paired t · VocabGrowth                      |     64 |      22.5× |          140× | 2.22 × 10⁻¹⁶ |
| Welch’s t · NeuroCog                        |    242 |      21.9× |          153× | 3.02 × 10⁻¹⁴ |
| Mann–Whitney U · NeuroCog                   |    242 |      60.3× |          214× | 1.03 × 10⁻¹⁶ |
| Wilcoxon signed rank · WordMemory           |     10 |      30.7× |          176× |            0 |
| Kruskal–Wallis · NeuroCog                   |    242 |      36.9× |          139× | 1.35 × 10⁻¹³ |
| Friedman test · VocabGrowth                 |     64 |       980× |         5720× | 1.43 × 10⁻³⁵ |
| Paired t sample size · VocabGrowth          |     64 |      21.7× |          108× | 1.12 × 10⁻¹³ |
| Shapiro–Wilk · sat.act                      |    687 |      4.41× |         19.6× | 4.85 × 10⁻²⁷ |
| Lilliefors · sat.act                        |    687 |       5.6× |         28.9× | 3.11 × 10⁻¹⁵ |
| Skewness & kurtosis · sat.act               |    687 |      7.05× |         56.8× | 1.02 × 10⁻¹³ |
| Levene’s test · NeuroCog                    |    242 |      13.7× |         76.8× | 6.11 × 10⁻¹⁶ |
| One-way ANOVA · NeuroCog                    |    242 |      16.8× |          111× | 1.35 × 10⁻¹³ |
| Welch ANOVA · NeuroCog                      |    242 |      88.1× |          546× | 1.42 × 10⁻¹³ |
| Repeated measures · VocabGrowth             |     64 |       295× |          993× | 1.56 × 10⁻¹³ |
| Two-way ANOVA · NeuroCog                    |    242 |      32.9× |          167× | 1.49 × 10⁻¹³ |
| Two-way ANOVA · MockJury                    |    114 |      49.2× |          262× | 4.02 × 10⁻¹⁴ |
| Mixed ANOVA · anorexia                      |     72 |      90.2× |          495× | 3.91 × 10⁻¹⁴ |
| ANCOVA · anorexia                           |     72 |      37.3× |          197× | 2.66 × 10⁻¹⁵ |
| MANOVA · NeuroCog                           |    242 |      17.7× |         87.1× | 3.38 × 10⁻¹⁴ |
| MANOVA · AddHealth                          |  4,344 |      2.72× |         8.08× | 5.04 × 10⁻¹³ |
| Tukey HSD · Friendly                        |     30 |      5.11× |         15.5× | 2.27 × 10⁻¹³ |
| Games–Howell · Friendly                     |     30 |      3.49× |         6.23× | 5.43 × 10⁻¹¹ |
| Holm & BH · Friendly                        |     30 |      48.4× |          338× | 6.94 × 10⁻¹⁶ |
| Pearson · sat.act                           |    687 |        19× |          149× | 3.55 × 10⁻¹⁵ |
| Pearson · Vocab                             | 30,351 |      4.39× |         72.2× |  5.3 × 10⁻¹² |
| Spearman · sat.act                          |    687 |      5.86× |         30.7× | 1.11 × 10⁻⁸⁴ |
| Spearman · Vocab                            | 30,351 |      14.9× |         32.7× | 5.55 × 10⁻¹⁷ |
| Partial correlation · sat.act               |    687 |      7.24× |         36.9× | 7.11 × 10⁻¹⁵ |
| Independent correlations · sat.act          |    687 |      11.9× |          109× | 4.73 × 10⁻¹⁴ |
| Simple regression · Vocab                   | 30,351 |      22.5× |         70.8× | 1.36 × 10⁻¹² |
| Multiple regression · sat.act               |    687 |      7.54× |           36× | 1.78 × 10⁻¹⁵ |
| Quadratic trend · StressAnxiety             |    166 |      29.4× |          147× | 4.44 × 10⁻¹⁶ |
| Forward selection · sat.act                 |    687 |      11.6× |         57.1× | 7.11 × 10⁻¹⁵ |
| Blockwise regression · sat.act              |    687 |      17.5× |         87.5× | 1.14 × 10⁻¹³ |
| Binary logistic · NeuroCog                  |    242 |      9.59× |         38.9× | 1.42 × 10⁻¹² |
| Ordinal logistic · bfi                      |  2,694 |      14.4× |         47.8× |  1.13 × 10⁻⁵ |
| Multinomial logistic · NeuroCog             |    242 |      3.69× |         8.92× |  7.02 × 10⁻⁶ |
| ROC curve · NeuroCog                        |    242 |      21.5× |          168× | 2.22 × 10⁻¹⁵ |
| Random intercept · MathAchieve              |  7,185 |      26.3× |         58.1× | 7.28 × 10⁻¹² |
| Random slope · sleepstudy                   |    180 |      56.5× |          207× |       0.0104 |
| Simple mediation · NeuroCog                 |    242 |      35.5× |          186× | 5.55 × 10⁻¹⁶ |
| Parallel mediation · NeuroCog               |    242 |      6.59× |         24.4× | 8.33 × 10⁻¹⁷ |
| Moderation · NeuroCog                       |    242 |      4.76× |         24.6× | 1.94 × 10⁻¹⁵ |
| Moderated mediation · Garcia                |    129 |       6.4× |         24.8× | 2.22 × 10⁻¹⁵ |
| ICC · VocabGrowth                           |     64 |       127× |          365× | 1.11 × 10⁻¹⁶ |
| ICC · sleep_disorder_df                     |     82 |       150× |          380× | 5.55 × 10⁻¹⁶ |
| Cohen’s κ · schizophrenia2                  |     38 |      56.3× |          336× | 5.55 × 10⁻¹⁷ |
| Weighted κ · SexualFun                      |     91 |      36.5× |          167× | 2.22 × 10⁻¹⁶ |
| Item analysis · bfi                         |  2,694 |      2.79× |         84.4× | 1.33 × 10⁻¹⁴ |
| Reverse scoring & item analysis · small.msq |    197 |       7.3× |         64.8× | 2.22 × 10⁻¹⁵ |
| Test–retest · VocabGrowth                   |     64 |      20.6× |          189× | 2.22 × 10⁻¹⁶ |
| Split-half · bfi                            |  2,694 |      2.58× |         79.8× | 2.66 × 10⁻¹⁵ |
| Cronbach’s α · bfi                          |  2,694 |      1.58× |         71.1× | 1.89 × 10⁻¹⁵ |
| Binary items, Cronbach’s α · ADHD_df        |    355 |      2.84× |          138× |            0 |
| McDonald’s ω · bfi                          |  2,694 |      2.67× |         42.9× |  8.85 × 10⁻⁸ |
| EFA · bfi                                   |  2,694 |       2.2× |         15.7× |  7.67 × 10⁻⁷ |
| CFA (ML) · HS1939                           |    301 |      28.4× |          112× |  6.29 × 10⁻⁷ |
| CFA (MLR) · HS1939                          |    301 |        16× |         60.1× |  9.52 × 10⁻⁶ |
| CFA (FIML) · bfi                            |  2,800 |        36× |          142× |  2.91 × 10⁻⁵ |
| CFA (WLSMV) · bfi                           |  2,694 |      26.1× |         83.2× |  3.83 × 10⁻⁶ |
| Path analysis · NeuroCog                    |    242 |       261× |         1020× | 8.88 × 10⁻¹⁶ |
| Latent profiles · NeuroCog                  |    242 |      7.24× |         33.8× |  4.83 × 10⁻⁸ |

## Data and models

All three engines read the same double-precision values in the same row order. We kept complete cases on the selected variables except for full information maximum likelihood (FIML). Participant IDs aligned paired observations.

### Personality and ability

- [psych · bfi](https://vincentarelbundock.github.io/Rdatasets/doc/psych/bfi.html) supplies five SAPA neuroticism items from the IPIP, N1–N5. Of 2,800 participants, 106 skipped at least one item. FIML used all records. Other analyses used 2,694 complete records. Split-half reliability compares N1 + N3 with N2 + N4. Ordinal logistic regression predicts N5 from N1 and N2.
- [psych · sat.act](https://vincentarelbundock.github.io/Rdatasets/doc/psych/sat.act.html) has 687 of 700 records complete on ACT, SAT verbal and quantitative scores, age and gender. The one-sample test compares ACT with 20. Partial correlation controls for age and ACT. Regression predicts ACT from both SAT scores and age. Blockwise regression enters age first. Forward selection also considers gender, with entry at p < .05.
- [carData · Vocab](https://vincentarelbundock.github.io/Rdatasets/doc/carData/Vocab.html) provides education and vocabulary scores from the US General Social Survey. We also check the sizes and centers of three vocabulary score clusters against Ckmeans.1d.dp.
- [heplots · VocabGrowth](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/VocabGrowth.html) follows 64 pupils from grades 8 to 11. The paired test, test–retest correlation and sample size calculation use grades 8 and 9. The two-sided test uses α = .05 and target power .80.
- [lavaan · HolzingerSwineford1939](https://lavaan.ugent.be/tutorial/cfa.html), abbreviated HS1939, includes 301 students. Tests x1–x3, x4–x6 and x7–x9 measure three correlated factors for visual ability, verbal ability and speed.

### Experiments and longitudinal studies

- [carData · Friendly](https://vincentarelbundock.github.io/Rdatasets/doc/carData/Friendly.html) compares words recalled across three presentation formats using Tukey HSD and Games–Howell. Three pairwise Welch tests use Holm and BH adjustments.
- [heplots · MockJury](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/MockJury.html) compares recommended sentences across appearance conditions and crime types using two-way ANOVA.
- [Stat2Data · WordMemory](https://vincentarelbundock.github.io/Rdatasets/doc/Stat2Data/WordMemory.html) gives recall rates for common and rare abstract words for 10 participants. The exact Wilcoxon signed-rank test omits one zero difference.
- [lme4 · VerbAgg](https://vincentarelbundock.github.io/Rdatasets/doc/lme4/VerbAgg.html) contributes one response per participant to item S1WantCurse. Fisher’s exact test compares the binary response by gender. Box and normal Q–Q plots use trait anger.
- [psych · Garcia](https://vincentarelbundock.github.io/Rdatasets/doc/psych/Garcia.html) links protest (prot2) to perceived appropriateness (respappr) and then liking. Perceived sexism moderates the first path.
- [betareg · StressAnxiety](https://vincentarelbundock.github.io/Rdatasets/doc/betareg/StressAnxiety.html) uses stress and its square to predict anxiety on the published transformed scale.
- [lme4 · sleepstudy](https://lme4.github.io/lme4/reference/sleepstudy.html) supplies 180 daily reaction times for 18 participants over 10 days. The model includes a fixed effect of day and correlated random intercepts and slopes.
- [nlme · MathAchieve](https://vincentarelbundock.github.io/Rdatasets/doc/nlme/MathAchieve.html) uses socioeconomic status to predict mathematics achievement for 7,185 students in 160 schools, with a random school intercept. Both mixed models fit null and target models by REML.

### Cognition and clinical studies

- [heplots · AddHealth](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/AddHealth.html) compares how often students in grades 7–12 felt depressed or had trouble relaxing. The multivariate test uses Pillai’s trace.
- [heplots · NeuroCog](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/NeuroCog.html) compares processing speed by diagnosis. Two-group tests and ROC analysis pool both patient groups and code controls as 1. Logistic regression uses speed and age. Mediation and path models link speed, attention and memory, with verbal scores as a second mediator or moderator. Latent profiles use these four standardized indicators, two classes, equal diagonal covariance matrices and five starts per engine.
- [MASS · anorexia](https://vincentarelbundock.github.io/Rdatasets/doc/MASS/anorexia.html) compares pre- and post-treatment weights across three treatment groups. ANCOVA adjusts for baseline weight.
- [HSAUR · schizophrenia2](https://vincentarelbundock.github.io/Rdatasets/doc/HSAUR/schizophrenia2.html) supplies thought disorder status at baseline and month 10 for 38 of 44 patients. McNemar’s test and Cohen’s κ use these pairs.

### Scoring and reliability

- [psych · small.msq](https://vincentarelbundock.github.io/Rdatasets/doc/psych/small.msq.html) uses six mood items, reversing calm, relaxed and at.ease. Item discrimination compares the top and bottom 27% by total score. Ties at each cutoff share the remaining weight.
- [NeuroDataSets · ADHD_df](https://vincentarelbundock.github.io/Rdatasets/doc/NeuroDataSets/ADHD_df.html) supplies 18 binary items for 355 children to calculate Cronbach’s α.
- [NeuroDataSets · sleep_disorder_df](https://vincentarelbundock.github.io/Rdatasets/doc/NeuroDataSets/sleep_disorder_df.html) compares manual, automated and semi-automated scores for latency to persistent sleep using six intraclass correlations (ICCs).
- [vcd · SexualFun](https://vincentarelbundock.github.io/Rdatasets/doc/vcd/SexualFun.html) provides a four-category frequency table for 91 couples. We check κ with linear and quadratic weights. N counts pairs.

## Reproduction

### Timing

The run used an Apple M3, macOS 27.3.1 and arm64. PsychPen and webR 0.6.1 ran in Node.js 26.15.1. R 4.6.2 used lavaan 0.7-4. R 4.6.0 in webR used lavaan 0.7-3. Both used nlme 3.1-171, nortest 1.0-4, MASS 7.3-66, nnet 7.3-21 and Ckmeans.1d.dp 4.3.6.

Each engine recorded its first call, then increased the number of calls until a warm-up batch lasted at least 25 ms. The next seven batches used that count. We divided each elapsed time by the call count. For each test, we divided the median time for R or webR by the median time for PsychPen, then took the median of the 72 ratios.

First calls can reuse functions initialized by earlier tests. The webR clock resolves about 1 ms, so use batch timings for short computations.

Timing includes fitting and extracting results. It excludes startup, loading packages, file access, preparing groups and tables, transferring data to webR and rendering reports. Functions differ in the extra diagnostics they return. R and webR run the same [R script](../../tests/packageBenchmark.R). Only timing comparisons include webR.

### Statistical settings

Tests are two-sided where applicable, with 95% intervals. Power for the paired t test includes both rejection regions. Two-way ANOVA uses sum contrasts and Type III tests. Parallel and moderated mediation use 100 row resamples with replacement and seed 2026 to check draws and interval endpoints. Simple mediation and path analysis run without resampling.

The chart uses ANOVA estimates for ICC and a one-factor minimum residual model for McDonald’s ω. Mixed models use nlme in R. A [separate check](../../tests/benchmarks/reliability.mjs) uses psych and lme4 and also covers ICC confidence intervals.

Exploratory factor analysis fits one unrotated maximum likelihood factor. Parallel analysis uses the 95th percentile of 10 normal reference samples with seed 2026. For CFA, both programs use the same items, factors and estimator. Other options retain their defaults. MLR and WLSMV comparisons use scaled χ², CFI, TLI and RMSEA. R’s `pchisq` gives the upper-tail probability directly.

### Data and code

Twenty CSVs come from a [pinned Rdatasets revision](https://github.com/vincentarelbundock/Rdatasets/tree/1dcc2bf5f955cc1224a3e1307256e1fe86b68dae/csv). HS1939 comes from lavaan. The [manifest](../../tests/benchmarks/data.mjs) checks SHA-256 digests and row counts.

The [extended CFA comparison](../../tests/benchmarks/cfa.R) uses the five bfi personality scales, HS1939 cognitive tests, small.msq mood items and ADHD_df behavior items. Each model uses the sample available for its items. Checks cover loadings, χ², CFI, TLI and RMSEA. The timing and agreement summaries exclude this separate comparison.

[Data preparation](../../tests/benchmarks/data.R) · [Calculations](../../tests/benchmarks/cases.mjs) · [Numerical checks](../../tests/benchmarks/methods.mjs)

Install the R packages above and jsonlite. Run these commands from the repository root to check the saved values against fresh PsychPen and R results. The script downloads the data by default. Set `PSYCHPEN_DATA` to a directory of original CSVs to reuse local copies.

```sh
pnpm install --frozen-lockfile
pnpm run build:lib
node tests/packageBenchmark.mjs --check
```

These commands install webR in a temporary directory, rerun the timings and regenerate the charts and tables in both languages.

```sh
(
  set -e
  tools=$(mktemp -d)
  trap 'rm -rf "$tools"' EXIT
  npm install --prefix "$tools" webr@0.6.1
  export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
  NODE_PATH="$tools/node_modules" node tests/packageBenchmark.mjs
  node tests/benchmarks/report.mjs
  vp fmt docs/benchmarks.md docs/en/benchmarks.md
)
```

### Edge cases

[Constructed examples](../../tests/numericalEdges.test.ts) cover tiny tails, tied cutoffs and large shifts of scale. [Mixed model tests](../../tests/mixed.test.ts) also cover missed visits and zero variance components. These checks are excluded from the results and charts above.
