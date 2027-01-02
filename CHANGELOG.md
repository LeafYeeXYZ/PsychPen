# Changelog

## [3.40.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.39.0...v3.40.0) - 2027-01-02

### Changed

- Binary logistic regression now uses the same default event in the library and the app. Text labels sort naturally, so G10 follows G2. To reproduce a previous fit, put the intended event second in `levels`.
- Grouped mediation now resamples groups in sorted order and subtracts the later group from the earlier one. Reruns can change the sign of a contrast or its bootstrap interval.
- Total ω requires at least three items and nonnegative model degrees of freedom. The app still reports α when it cannot estimate ω.

### Added

- Copy any statistical results table as displayed or at full precision. The app shows the default event and reference group for the complete cases used in the analysis.
- Use `matchesMissingCode` from `psychpen/sheet` to apply the same missing-value rules as the app. A text ID such as `001` no longer matches the number `1`.

### Fixed

- Older tabs can no longer overwrite newer data or reports. Scoring revisions stop if they would assign saved results to different observations. Regenerate previously misassigned columns from the original data.
- Exports retain columns left empty by filtering.
- Constant paired differences and constant scale totals no longer produce spurious estimates. Tied item scores receive equal weight, and bootstrap intervals respect zero endpoints.
- Standardization, latent profile analysis and Johnson–Neyman intervals are more stable under large offsets or changes of scale.
- Improved statistics search, fixed a clipped mixed ANOVA control on narrow screens and corrected guide links.

## [3.39.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.38.0...v3.39.0) - 2027-01-02

### Added

- Run principal component analysis from a correlation or covariance matrix. Review explained variance and loadings alongside a scree plot and biplot.
- Compare K-means solutions with an elbow plot and silhouette widths, or adjust the cluster count on a hierarchical dendrogram. Select a point or enter a row number to check its cluster.
- Compare training and cross-validation accuracy for linear and quadratic discriminant analysis. Saved classifications and probabilities come from models fitted without the case being predicted.
- Analyze associations between two sets of variables with canonical correlations, sequential tests, loadings and redundancy indices.
- Save scores, cluster assignments and predictions as new variables. Excluded rows stay blank. Changing the filter later leaves saved values unchanged.

### Changed

- Statistics opens on descriptive statistics. The menu puts common research analyses first. Find the combined descriptive and correlation table under Descriptives & correlations, demographic comparisons under Group comparisons & t-tests, and response checks under Screening & assumptions.

## [3.38.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.37.0...v3.38.0) - 2027-01-02

### Added

- Merge tables by ID or append rows from multiple files. Preview unmatched IDs, duplicate keys and column conflicts before applying changes. The combined table becomes the new source for restoring data. Saved reports and existing scores stay unchanged.
- Summarize trials by participant, condition and block. Review exclusions, compute condition differences and use long or wide summaries for analysis. Reaction time exclusions do not change accuracy, error or omission rates.
- Estimate sensitivity, response criterion and likelihood ratio from individual trials or counts. Choose how to handle extreme rates while retaining the observed hit, miss, false alarm and correct rejection rates.
- Run exact or seeded permutation tests for independent and paired means and Pearson correlations. Existing analyses keep their original tests unless a permutation method is selected.

### Changed

- Data actions now share one menu. Variable operations are grouped and searchable in both languages. Batch changes show the affected columns and settings before confirmation.
- The assistant can preview trial summaries and prepare data operations. Applying a summary or combining files requires confirmation in the workspace.

## [3.37.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.36.0...v3.37.0) - 2027-01-02

### Added

- Explore normal, t, chi-square, F, binomial and Poisson distributions. Drag cutoffs to measure tail or interval probabilities, or enter a probability to find quantiles. Discrete distributions show the probability actually attained.
- Compare a population, a sample and the sampling distribution of the mean. Track confidence interval coverage for a mean or a proportion across repeated samples.
- Visualize rejection regions, p-values and power for one-sample, paired and equal-group independent t-tests. Transfer a design between the simulation and the power calculator.
- Sample rows with or without replacement, or assign them to groups by size or ratio. Stratify either operation, preview the allocation and keep the original rows. Export repeated draws in order.

### Changed

- All five simulations support single steps, batch draws, playback speed and full screen. Reset with the same seed and settings to replay a sequence. Earlier normal and t simulations used unseeded draws.
- Normal and t simulations now limit population means to ±100,000 and standard deviations to 0.0001–100,000. Rescale larger inputs before replaying a simulation.

### Fixed

- Editing inputs clears outdated summary, effect size and power results. Results already saved in a report remain unchanged.
- Playback controls stay visible on narrow screens. Normal and t histograms now follow the screen theme without changing print colors.

## [3.36.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.35.0...v3.36.0) - 2027-01-02

### Added

- Score multiple scales and dimensions together. Set the minimum number of answered items and choose a sum or mean for each score. Save the rules as a reusable template.
- Create dummy variables with a selectable reference category. Missing values stay blank in every indicator column.
- Screen responses for repeated patterns, low variability, missing answers, failed attention checks, unusual completion times and possible duplicates.
- Explore missingness by respondent, variable and pattern, plot the distribution and run Little’s MCAR test.
- Flag outliers using z-scores, interquartile ranges, median absolute deviations or Mahalanobis distances. Screening and outlier flags retain all rows. Download row-level details for all three checks.
- Combine descriptive statistics and correlations in one table with optional reliability coefficients. Pairwise deletion shows the sample size for each correlation.
- Compare multiple outcomes across demographic groups with parametric or rank tests, effect sizes, pairwise comparisons and multiple-testing corrections.

### Changed

- Revising a scale under the same name replaces its dimensions and recalculates subsequent steps. Rename the scale and its dimensions to keep both versions. Recalculating saved scores may change the last decimal places because summation is more precise.

## [3.35.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.34.0...v3.35.0) - 2027-01-02

### Added

- Run t-tests, Z-tests, one-way ANOVA and Pearson correlation tests or estimate confidence intervals from summary statistics without importing individual observations.
- Calculate effect sizes and confidence intervals, convert between measures and use the results for power or sample size analysis.
- Specify planned or orthogonal contrasts, test polynomial trends or compare groups with a control using Dunnett’s method in one-way ANOVA.
- Compare two Pearson correlations from the same sample, with or without a shared variable.
- Save and export tool results without a dataset. Export the report before importing data, which clears the current report.

### Changed

- Correlation matrices show the sample size for each pair. Listwise deletion remains the default. With pairwise deletion, sample sizes can differ across pairs. Heatmaps inherit the selected setting.
- Reports include effect size intervals for supported t-tests, fixed-effects models and hierarchical regression.

## [3.34.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.33.0...v3.34.0) - 2027-01-01

### Breaking changes

- Upgrade to Node.js 22 or later before installing PsychPen 3.34.0.
- The web assistant now uses the Responses API. If your custom endpoint only supports Chat Completions, switch to a provider that supports streaming Responses and function calling. Enter the base URL without `/responses`.

### Added

- Read Excel, CSV, TXT, SPSS (SAV), Stata (DTA), Parquet and JSON files and write XLSX, CSV and JSON with `psychpen/sheet`. Readers infer cell types by default. Pass `{ raw: true }` to skip conversion. The separate `psychpen/zip` entry point reads and creates ZIP archives. Both work without runtime dependencies.
- Explore mediation and moderation models with interactive diagrams.
- Adjust the assistant’s reasoning effort on supported models.

### Changed

- The web app defaults the random seed to the local date in YYYYMMDD format. To reproduce an earlier analysis, enter its original seed and keep the data order and settings unchanged.
- The web app reads CSV and TXT files in chunks and renders only the visible part of large tables.
- Reports render equations in the web app and preserve TeX expressions in Word exports.

### Fixed

- Preserved JSON integers outside the safe integer range as text so distinct IDs stay distinct.
- Kept named columns in header order when importing Excel and delimited text, even when the first value or the entire column is missing.

## [3.33.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.32.0...v3.33.0) - 2027-01-01

### Changed

- Replaced automatic analysis history with a statistical report. Select **Add to report** to keep a result or plot. Reorder items and export to Word or Markdown. PsychPen imports valid records for the current dataset into the report on first use.
- Reports now use three decimal places. You can still copy supported tables at full precision.
- Separated performance benchmarks from numerical accuracy checks. The bilingual API reference now draws directly from source comments and includes parameter descriptions.

### Fixed

- Restored the last statistical result and its settings when returning from another page, including after opening a histogram.
- Kept the workspace visible while switching pages or statistical methods.

## [3.32.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.31.0...v3.32.0) - 2026-12-31

### Added

- Extended exploratory factor analysis to datasets with both continuous and ordinal items. Added factor count comparisons, target rotation and bootstrap checks of loading stability.
- Added `fitSem` and `compareSem` for custom structural equation models with equality constraints, derived effects, residuals, modification indices, score tests and Wald tests.
- Added second-order, bifactor, method factor, multitrait–multimethod and exploratory structural equation models. New analyses cover reliability, validity, partial and longitudinal measurement invariance, and latent mean comparisons.
- Added MIMIC models for differential item functioning, contrasts of indirect effects and latent interactions. The web app supports bilingual reports, saved analyses and exports for the new models.

### Changed

- Kept zero counts in empty contingency table cells when estimating ordinal correlations. Reanalyzing sparse ordinal items with different numbers of categories may yield different correlations.

## [3.31.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.30.0...v3.31.0) - 2026-12-31

### Added

- Added `PearsonCorrTest.pairs()` in `psychpen/correlation` to test all variable pairs using the same complete observations.

### Changed

- Extended WebAssembly SIMD acceleration to more matrix operations in factor analysis, regression, ANOVA, mixed models and structural equation modeling. EFA, ordinal models and SEM bootstrapping can use up to eight threads.
- Grouped 96 benchmarks by R runtime. For the 32 longest tests in R, median speedups were 40.1× over R and 133× over webR.

## [3.30.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.29.0...v3.30.0) - 2026-12-31

### Breaking changes

- Replaced `acceleratedOrdinal` with `latentModel` and `acceleratedProfiles` with `estimateProfiles`. Copy input columns before calling `estimateProfiles` to preserve their original values.
- Removed the submodule exports `sphere`, `ss`, `ssDiff`, `sp`, `noncentralPower`, `mediationBootstrap` and `latentColumns`.

### Added

- Added exact binomial and sign tests, two-proportion tests, Z and variance tests, the median test, Cochran’s Q and the two-sample Kolmogorov–Smirnov test to the web app and library.
- Added Kendall’s τ-b and W, point-biserial correlation and φ.
- Added `bootstrap` for percentile, basic and BCa confidence intervals for custom statistics.

### Changed

- Enabled WebAssembly for WLSMV, latent profile analysis and bootstrapping where available. Latent profile analysis and bootstrapping can use up to eight threads.

## [3.29.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.28.1...v3.29.0) - 2026-12-31

### Added

- Added factorial, repeated-measures and mixed-design ANOVA to the web app and library through `factorialAnova` and `factorialRepeatedMeasuresAnova`. Results include Type III tests for main effects and interactions, with sphericity corrections for repeated measures.
- Added dataset search by name and grouped all ANOVA methods in one menu.

### Changed

- Improved WLSMV precision for models with ordinal and continuous variables. In the bfi mixed SEM, the relative error in adjusted χ² fell from 6.62 × 10⁻⁸ to 1.93 × 10⁻¹³.

## [3.28.1](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.28.0...v3.28.1) - 2026-12-29

### Changed

- Expanded bilingual API documentation and editor tooltips to cover parameters, return values and edge cases. Examples show how to retrieve p-values and confidence intervals.
- Made English the default guide language and moved the Simplified Chinese guide to `/docs/zh-CN/`.

## [3.28.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.27.1...v3.28.0) - 2026-12-29

### Added

- Added memory estimates based on sample size and model dimensions in the web app.
- Added 190 BIG5 results verified against independent high-precision references. All 2,130 results across 79 tests on 22 public datasets met their accuracy targets.

### Changed

- Reduced memory use for large multilevel and longitudinal models by processing design matrices in blocks.

## [3.27.1](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.27.0...v3.27.1) - 2026-12-29

### Changed

- Improved precision in multifactor EFA, mixed models, CFA, SEM and latent profile analysis. The 90% confidence intervals for RMSEA under MLR and WLSMV now follow lavaan’s conventions.
- Set the error limit for all continuous statistics to 10⁻¹². All 1,940 results across 77 tests on 21 public datasets met their targets, including 202 results from six structural equation models.

## [3.27.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.26.2...v3.27.0) - 2026-12-29

### Changed

- Switched single-group CFA with ML or MLR and listwise deletion to covariance-only fitting, matching lavaan’s default. This changes SRMR, AIC and BIC. Set `meanStructure: true` to reproduce earlier results. Multigroup CFA with continuous indicators and FIML retain item intercepts.
- Switched single-group ordinal CFA to lavaan’s default Delta parameterization. Refitting WLSMV models may change unstandardized loadings, standard errors and Wald tests. Standardized loadings and model fit remain equivalent for regular solutions. Multigroup ordinal CFA retains Theta.
- Improved precision for single-factor EFA, McDonald’s ω, binary logistic regression, and the probabilities and critical values used in Tukey HSD and Games–Howell tests. All 468 results across 21 public datasets met their accuracy targets.

## [3.26.2](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.26.1...v3.26.2) - 2026-12-29

### Changed

- Refined the final Newton step in ordinal and multinomial logistic regression when it improves precision. Across 98 models, the largest absolute difference in coefficients or thresholds from independently refined estimates fell from 1.62 × 10⁻¹² to 4.26 × 10⁻¹⁴.
- Highlighted the 17 results that differed from R by more than 10⁻⁶ in the agreement chart. Hatching identifies the 14 where PsychPen was closer to the independent reference.

## [3.26.1](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.26.0...v3.26.1) - 2026-12-28

### Changed

- Improved estimates of random intercept and slope variances in mixed models, including those with AR(1) residuals and unevenly spaced visits.
- Improved posterior probabilities and entropy in latent profile analysis by refining class proportions, means and variances after the log likelihood stabilizes.

## [3.26.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.25.0...v3.26.0) - 2026-12-28

### Changed

- Improved accuracy for extreme probabilities and changes of scale. Of 454 results, 347 were within 10⁻⁹ of R. Across 35 CFA models, standardized loadings differed from lavaan by at most 1.04 × 10⁻⁵.
- Published results for 72 tests on 21 public datasets. After warm-up on an Apple M3, PsychPen was fastest in all 72 tests, with median speedups of 19.2× over R and 110× over webR.

### Fixed

- Fixed order-dependent item discrimination by splitting tied scores proportionally at group cutoffs.

## [3.25.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.24.0...v3.25.0) - 2026-12-28

### Added

- Added `kmeans1d(values, k)` to `psychpen` and `psychpen/descriptive` for grouping a single variable with the smallest within-group sum of squares.
- Added a searchable API reference and comparisons with R and webR to the online documentation.

### Changed

- Switched the web app to optimal one-dimensional K-means with groups numbered from zero in ascending order. Recomputing an older variable may change group membership or labels.
- Focused the first invalid field on submission and aligned Markdown rendering in report previews and Word exports.

## [3.24.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.23.0...v3.24.0) - 2026-12-28

### Added

- Expanded the selection to 18 plot types, including histograms, paired plots, rainclouds, correlation heatmaps and forest plots. Figures support custom print widths and export to SVG or to PNG at 300 or 600 dpi.
- Added figures to Word and Markdown reports and coefficient plots with 95% confidence intervals to regression results. Changing the data or settings blocks downloads of outdated figures.
- Added a plotting API for bins, densities, quantiles, trend lines and intervals.

### Changed

- Replaced 3D views with grouped heatmaps and scatterplot matrices.

## [3.23.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.22.0...v3.23.0) - 2026-12-28

### Added

- Published `psychpen` on npm as typed ES modules with no runtime dependencies. The library covers all 48 statistical methods and power analysis, using the same code as the web app.
- Added CFA benchmarks for 240 simulated observations. Median warm runtimes were 1.70 ms for PsychPen, 113.75 ms for R and 373.00 ms for webR. The largest absolute difference across 95 unrounded results was below 8.04 × 10⁻⁷.

## [3.22.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.21.0...v3.22.0) - 2026-12-28

### Added

- Added an English and Simplified Chinese language switch for analyses, plots, tools and exports. Saved reports and source data retain their original text.

### Changed

- Kept the active navigation label visible on narrow screens, distinguished disabled tabs and focused reports on the current analysis.

## [3.21.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.20.0...v3.21.0) - 2026-12-28

### Changed

- Moved CFA and SEM to native browser calculations, including ML, MLR, FIML, ordinal WLSMV, multigroup measurement invariance and path bootstrapping. On 240 observations, the first continuous CFA report took 10.3 ms, down from 1,746.3 ms.
- Simplified reports by omitting engine details, redundant group columns for single-group models and inapplicable WLSMV information criteria. Archived reports retain their original text.
- Standardized dropdowns and Escape key behavior in the report editor.

### Removed

- Removed webR and runtime R package downloads. All 48 statistical methods and the power calculator now run locally without R.

## [3.20.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.19.0...v3.20.0) - 2026-12-28

### Changed

- Moved EFA, total omega, hierarchical linear models and linear mixed models to browser Workers. On 240 observations, the first ordinal EFA report took 50.3 ms, down from 4,757.9 ms.
- Reduced the default factor count for short scales and used actual visit intervals for AR(1) residuals in mixed models.
- Replaced the default example with 300 simulated observations and simplified the landing page.

## [3.19.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.18.0...v3.19.0) - 2026-12-28

### Changed

- Moved ordinal and multinomial logistic regression and all six power and sample size designs off webR. First reports for the two regression models fell from about 1.35 s to under 4 ms on 240 observations.

### Fixed

- Corrected the degrees of freedom for the overall likelihood-ratio test in multinomial logistic regression by accounting for the intercept-only model. Rerun saved analyses to obtain corrected results.

## [3.18.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.17.0...v3.18.0) - 2026-12-28

### Added

- Added checks for quasi-complete separation in binary logistic regression.

### Changed

- Switched binary logistic regression to native browser calculations, retaining event and reference group settings, odds ratios, intervals, predicted probabilities and classification tables. First reports on 240 observations took 2.1–2.6 ms, down from about 778 ms.

### Fixed

- Classified ties at the probability threshold as events to prevent rounding errors from reversing predictions.

## [3.17.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.16.0...v3.17.0) - 2026-12-28

### Changed

- Moved multiple and moderated mediation to browser Workers, eliminating the lavaan download for parallel and serial mediation, group contrasts and models 7 and 14.
- Preserved R’s seeded bootstrap row order and replacement draws. On 240 observations with 1,000 draws, first reports took 13.3–19.9 ms, down from 944.7–2,187.3 ms.

## [3.16.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.15.0...v3.16.0) - 2026-12-28

### Changed

- Moved two-way and mixed-design ANOVA, ANCOVA, MANOVA and MANCOVA off webR. First reports on 240 observations took 1.2–2.2 ms, down from 596.7–630.7 ms.
- Flagged cases where sphericity tests or approximate multivariate F statistics could not be estimated.

### Fixed

- Prevented rounding errors in perfectly fitted models from being treated as testable residual variation.

## [3.15.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.14.0...v3.15.0) - 2026-12-28

### Changed

- Moved Mann–Whitney U, Wilcoxon signed-rank, Kruskal–Wallis H and Friedman tests off webR, preserving exact and approximate inference, tie handling, effect sizes and multiple-comparison adjustments.
- Reduced the time to the first rank-test report on 240 observations from 634.9–791.9 ms to 0.8–1.7 ms.

## [3.14.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.13.0...v3.14.0) - 2026-12-28

### Changed

- Moved Shapiro–Wilk tests, six intraclass correlation coefficients and repeated-measures ANOVA off webR, including sphericity tests, Greenhouse–Geisser and Huynh–Feldt corrections and pairwise Holm comparisons.
- Reduced first-run times on 240 observations from 586.3–1,524.8 ms to 1.0–1.6 ms.

## [3.13.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.12.0...v3.13.0) - 2026-12-28

### Changed

- Moved McNemar’s test, partial correlation matrices, Welch’s one-way ANOVA, Games–Howell comparisons and Pearson correlation power calculations off webR.
- Improved the precision of t critical values. The last digits of some regression intervals and Johnson–Neyman bounds may change.

### Fixed

- Prevented untestable comparisons from affecting adjusted p-values for other comparisons.
- Fixed a table heading that prevented Pearson correlation power reports from displaying.

## [3.12.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.11.0...v3.12.0) - 2026-12-27

### Changed

- Unified PNG export for 2D plots, 3D plots and report figures. Encoded images asynchronously and released graphics resources sooner.
- Reduced memory use when importing large SAV files and improved responsiveness during data processing and scale scoring.
- Streamlined regression and bootstrap calculations and simplified report rendering while preserving tables, superscripts, subscripts and significance markers.

### Fixed

- Improved 3D axis label contrast in dark mode and updated labels on theme changes.
- Stopped labeling SAV variables as nominal when the measurement level was unspecified.

## [3.11.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.10.0...v3.11.0) - 2026-12-27

### Changed

- Loaded the workspace on demand to reduce the initial download.
- Moved spreadsheet imports and exports to background threads and made exports cancellable.
- Reduced repeated calculations during data preparation and Pearson correlation analysis. Preserved random seeds when restoring filters.

### Fixed

- Released the previous dataset when clearing or replacing data.

## [3.10.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.9.0...v3.10.0) - 2026-12-27

### Added

- Added expandable results for analyses and plots, with `Esc` to return to settings and a pinned first column in wide tables.
- Added report editing directly from results and separate mobile views for figures, editing and previews.
- Added analysis history search by method and variable combination. Limited selection and bulk actions to matching records.
- Added recent analyses, `/` search for plots and methods, and variable search by label, role or measurement level.

## [3.9.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.8.0...v3.9.0) - 2026-12-27

### Added

- Added editable Word and Markdown reports with configurable table and figure order, precision, significance markers and notes. Flagged differences in filters and samples before export.
- Preserved unrounded table values for 11 analyses, including correlations, regressions and mediation. Added spreadsheet copying, separate columns for interval bounds and repeated table headers across pages.
- Linked AI interpretations to reports and table rows from the current exchange. Flagged unresolved references and historical results.
- Added a 240-row simulated dataset and examples for all 48 analyses.

## [3.8.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.7.0...v3.8.0) - 2026-12-27

### Added

- Added SAV label and missing-value review, scale scoring and reusable templates. Added checks for reverse scoring, valid item counts, out-of-range responses, straightlining and response times.
- Added checks for duplicate participant visits, attrition and group changes across waves. Preserved source row numbers when reshaping between wide and long formats.
- Added a 12-row sample questionnaire, report comparisons and replay of scoring and reshaping steps.
- Added the option to match latent profile posterior probabilities to unique IDs for local review and export.

### Removed

- Removed word clouds, leaving 11 plot types.

## [3.7.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.6.1...v3.7.0) - 2026-12-27

### Added

- Added local history for all 48 analyses, including reports from assistant runs. Excluded individual posterior probabilities from saved records. Supported restoring settings, checking data revisions and sample sizes, and rerunning or cancelling analyses in sequence.
- Added JSON export and import of analysis steps. Checked the source data before replaying missing-value handling, interpolation, derived variables, calculated columns and filters.
- Added random seeds for sampling and simple mediation bootstraps.
- Added a preview of data sent to the AI assistant and controls to restrict visible variables, hide filters and disable tool access.

## [3.6.1](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.6.0...v3.6.1) - 2026-12-27

### Changed

- Moved parsing of files larger than 1 MiB to a background thread and allowed cancellation during import.
- Reduced memory use for descriptive statistics and filtering.
- Improved focus on invalid fields, keyboard feedback and touch targets.

## [3.6.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.5.0...v3.6.0) - 2026-12-27

### Added

- Added hierarchical linear models with null-model ICCs, within- and between-group effects, random slopes and cross-level interactions.
- Added linear mixed models for longitudinal data with linear or categorical time, group-by-time interactions, AR(1) residuals and predicted trajectories.
- Added latent profile analysis for one to eight Gaussian components. Reported information criteria, relative entropy, stability across starting values and classification uncertainty. Made individual posterior probabilities downloadable from the current analysis.
- Added two simulated datasets and AI support for all three new models, with confirmation before opening examples.
- Added previews of variable settings and valid and missing counts, plus progress indicators that respect reduced-motion preferences.

### Changed

- Made omega estimation cancellable and released idle R sessions after 60 seconds or a dataset change.
- Moved simple mediation, latent profile analysis and word cloud tokenization to background threads.

### Fixed

- Fixed repeated chart layout during rapid resizing and improved narrow-screen display of wide tables and assistant settings.

## [3.5.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.4.0...v3.5.0) - 2026-12-27

### Added

- Added first- and second-stage moderated mediation with continuous or binary moderators, conditional indirect effects, the index of moderated mediation and bootstrap intervals.
- Added path analysis and structural equation modeling with multigroup path comparisons, indirect and total effects, and explained variance.
- Added custom probe values and Johnson–Neyman regions for continuous moderators.
- Added CR, AVE, HTMT and latent mean comparisons under scalar invariance to CFA.

### Changed

- Updated default models for Ollama, DeepSeek, Alibaba Cloud Model Studio and OpenAI while preserving existing settings.
- Enabled streaming and consecutive tool calls through the Responses API for OpenAI GPT-6 models. Kept Chat Completions for other endpoints.

### Fixed

- Fixed RMSEA confidence intervals that incorrectly showed an upper bound of zero for some scaled CFA and SEM fit statistics.

### Removed

- Removed the SiliconFlow preset.

## [3.4.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v3.3.0...v3.4.0) - 2026-12-27

### Added

- Added a standalone power calculator for sample size, sensitivity, expected power and recruitment targets adjusted for attrition.
- Added Welch ANOVA with Games–Howell comparisons, ANCOVA, MANOVA, MANCOVA, partial correlation matrices and tests comparing independent correlations.
- Added Shapiro–Wilk and McNemar tests, binary, ordinal and multinomial logistic regression, ROC curves, item analysis, six ICC types, and unweighted and weighted Cohen’s κ.
- Added sphericity tests, Greenhouse–Geisser and Huynh–Feldt corrections, and Holm-adjusted pairwise comparisons for repeated measures.
- Added multiplicity adjustments for correlation matrices, odds ratios with confidence intervals for 2×2 tables, and HC3 robust inference and Cook’s distance for multiple and blockwise regression.

### Changed

- Extended Tukey comparisons in one-way ANOVA to unequal group sizes.

## [3.3.0](https://github.com/LeafYeeXYZ/PsychPen/compare/81af45251e4d3534a14423fca96238443c0b1483...v3.3.0) - 2026-12-20

### Added

- Added frequency tables, χ² goodness-of-fit and independence tests, Fisher’s exact test for 2×2 tables, and Spearman correlation.
- Added Mann–Whitney, Wilcoxon signed-rank, Kruskal–Wallis and Friedman tests, plus two-way and mixed-design ANOVA.
- Added blockwise regression, regression diagnostics, moderation, simple slopes and interaction plots.
- Added parallel and serial mediation with covariates, grouping and between-group comparisons of indirect effects.
- Added EFA and CFA with parallel analysis, scree plots and multigroup measurement invariance testing.

### Changed

- Extended the AI assistant to all 31 analyses. Enabled further adjustments in the statistics workspace and separate Markdown and PNG downloads.
- Organized plots and analyses by category, with keyboard navigation and search across Chinese and English aliases.
- Flagged potentially misleading proportions mediated when direct and indirect effects had opposite signs or the total effect was unstable.

## [3.2.0](https://github.com/LeafYeeXYZ/PsychPen/compare/8829533675fae47d421edcd31f0c45300bdc8ea8...81af45251e4d3534a14423fca96238443c0b1483) - 2026-12-19

### Added

- Added Mermaid diagrams and LaTeX formulas to assistant replies. Preserved the original Markdown when copying answers.

### Changed

- Labeled estimated token counts and hid cache hit rates when the provider supplied no cache statistics.
- Improved Chinese Markdown, streaming and syntax highlighting. Enabled independent horizontal scrolling for wide tables, long formulas and code blocks.

### Fixed

- Fixed clipped list numbers and misaligned scrollbars in the assistant.
- Restored report contrast in dark mode and synchronized syntax highlighting and scrollbars with theme changes.

## [3.1.0](https://github.com/LeafYeeXYZ/PsychPen/compare/556c0ee70f682518452cf1468171351bbb0270b0...8829533675fae47d421edcd31f0c45300bdc8ea8) - 2026-12-19

### Added

- Extended the AI assistant across all five workspaces, covering 17 analyses and 12 plot types. Enabled follow-up changes and exports based on current reports and plot settings.
- Added automatic conversation summaries at an estimated 400,000 input tokens, targeting 200,000 tokens. Kept original messages and reports accessible and used local excerpts if summarization failed.
- Added a panel for input tokens, cache hit rates and summarization usage, plus controls to stop and edit requests.

### Changed

- Required confirmation before the assistant loaded examples, modified data or exported files.

### Fixed

- Marked results as historical after data or filter changes and prevented stale reports from overwriting newer work.
- Corrected significance decisions for perfect regression fits, the display of very small slopes and sorting in grouped plots.

## [3.0.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.10.0...556c0ee70f682518452cf1468171351bbb0270b0) - 2026-12-19

### Added

- Added simple linear regression to the AI assistant and a preset for local Ollama models.

### Changed

- Integrated statistical and spreadsheet features from PsychLib and PsychSheet into five workspaces for data, variables, plots, statistics and tools.
- Expanded data and variable tables to fill the workspace and improved keyboard and touch navigation in method selectors.
- Moved AI provider settings into the assistant and highlighted the file drop area on the home page.
- Migrated hosting to Cloudflare Workers with automatic checks and deployment on pushes to `main`.

### Fixed

- Fixed lag when dragging horizontal table scrollbars and corrected formatting in statistical results.

## [2.10.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.9.0...v2.10.0) - 2025-11-23

### Added

- Added live progress updates while webR loads.

### Changed

- Preloaded selected R packages and made loading notices less intrusive.
- Clarified whether the bootstrap confidence interval for an indirect effect includes zero.
- Included sample sizes alongside alpha and omega for each group in reliability reports.

### Fixed

- Improved recovery instructions when webR failed to load.
- Corrected data formatting on the home page and fixed layout issues.

## [2.9.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.8.0...v2.9.0) - 2025-08-14

### Added

- Added local calculation of McDonald’s omega with webR and the R package `psych`.
- Added stacked line charts and adjustable y-axis limits for line charts.

### Changed

- Updated word segmentation to handle larger texts in word clouds.
- Combined ANOVA post hoc comparisons in a single table and clarified Bonferroni significance thresholds.
- Updated the AI assistant to suggest the one-sample Kolmogorov–Smirnov test first for normality checks.

### Fixed

- Corrected the display of p-values rounded to 1 and significance markers in Scheffé comparisons.
- Fixed evaluation errors in complex expressions.

## [2.8.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.7.0...v2.8.0) - 2025-07-06

### Added

- Added Markdown as a custom export format.
- Displayed counts of included and excluded rows in the data filter.
- Enabled word cloud filters even when word segmentation is off.
- Enabled the AI assistant to run normality and equal-variance tests, including Levene’s test.

### Changed

- Reduced token use by loading page instructions on navigation and retrieving analysis results on demand.
- Improved formula rendering in chat.

### Fixed

- Fixed grouped Kolmogorov–Smirnov requests in chat that incorrectly ran skewness and kurtosis tests.
- Corrected the display of t statistics in multiple linear regression.
- Allowed computed variables to return missing values.
- Fixed the loading screen in dark mode.

## [2.7.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.6.0...v2.7.0) - 2025-05-05

### Added

- Added support for reasoning models and one-click setup for common AI providers.
- Enabled the AI assistant to generate and export custom datasets using code.

### Changed

- Reduced the amount of documentation sent to the assistant and made tool validation errors more specific.
- Refined the formatting of statistical results.

### Fixed

- Corrected the instructions for custom exports.

## [2.6.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.5.0...v2.6.0) - 2025-04-26

### Added

- Enabled the AI assistant to run one-sample, paired, independent-samples and Welch’s t-tests.
- Enabled the assistant to inspect active filters and run simple mediation analyses with results in chat.
- Added checks for unmatched parentheses in expressions.

### Changed

- Expanded the assistant setup guide and improved expression formatting.

### Fixed

- Fixed the width of point size controls in several charts.

## [2.5.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.4.0...v2.5.0) - 2025-04-06

### Added

- Added example prompts to empty chats and controls to cancel requests, copy messages and delete messages.

### Changed

- Made APA formatting the default for numeric results and italicized statistical symbols.

### Fixed

- Fixed computed variables failing when filters were active.
- Saved data format upgrades to local storage.

## [2.4.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.3.0...v2.4.0) - 2025-04-02

### Added

- Added a guide link to the import screen and an export button to the analysis screen.
- Gave the AI assistant access to the first and third quartiles of variables.

### Fixed

- Allowed missing values in filter expressions and reported invalid expressions to prevent unintended row exclusions.
- Cleared the loading indicator after the assistant applied a filter.
- Corrected colors in dark mode.

## [2.3.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.2.0...v2.3.0) - 2025-03-30

### Added

- Added sample datasets that open with one click.
- Enabled the AI assistant to define and impute missing values and call several tools in sequence.
- Added app-wide error handling.

### Fixed

- Cleared stale statistical results when leaving an analysis page.
- Reduced assistant validation errors and clarified the messages.

## [2.2.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.1.0...v2.2.0) - 2025-03-25

### Added

- Added stepwise and hierarchical multiple linear regression.
- Added confidence intervals for each parameter in simple mediation and sums in descriptive statistics.
- Added TeX rendering in chat and gave the assistant access to the current page and analysis results.

### Changed

- Set the default number of bootstrap draws for simple mediation to 5,000.
- Improved tool argument validation and reliability with smaller AI models.

### Fixed

- Corrected return values for computed variables and prevented duplicate derived variables.
- Fixed chart exports with OKLCH colors and restored the option to disable word segmentation in word clouds.
- Fixed tool schema errors and restored disabled controls after failures.

## [2.1.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.0.0...v2.1.0) - 2025-03-08

### Added

- Added standard multiple linear regression.
- Added support for summary statistics of interval and ratio variables in computed expressions.
- Restored the last imported dataset after a page refresh.
- Enabled the AI assistant to filter data, create variables and manage centered, standardized and discretized copies.

### Changed

- Required confirmation for selected assistant actions and cleared the conversation when clearing data.
- Unified expression syntax for filters and computed variables and validated filters before applying them.
- Expanded setup guidance for the AI assistant and R server.

### Fixed

- Prevented duplicate definitions of derived variables.

## [2.0.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.9.0...v2.0.0) - 2025-02-22

### Added

- Introduced an AI assistant with streaming replies, access to the user guide and suggestions based on variable information.
- Enabled the assistant to navigate between pages and export data.

### Changed

- Preserved previous selections when navigating between pages.

### Fixed

- Fixed errors caused by differences between preview and production builds.

## [1.9.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.8.0...v1.9.0) - 2025-02-20

### Added

- Added repeated-measures ANOVA and Q–Q plots.
- Added an interactive Student’s t-distribution demonstration.

### Changed

- Sped up sampling in the t-distribution demonstration.

### Fixed

- Corrected the layout of the normal distribution demonstration.

## [1.8.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.7.0...v1.8.0) - 2024-12-23

### Added

- Added computed variables, shared missing-value codes for all variables and an option to clear all filters.
- Added error bars at ±1.96 and ±2.58 standard deviations to bar charts.
- Added a startup loading screen.
- Introduced an optional R server for estimating McDonald’s omega with a user-specified factor count. Allowed administrators to set the server password through an environment variable.

### Changed

- Improved safeguards for user expressions and clarified R error messages.
- Sped up descriptive statistics and variable sorting.

### Fixed

- Corrected missing-value handling in computed variables.

## [1.7.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.6.0...v1.7.0) - 2024-11-25

### Added

- Added Tukey’s HSD for pairwise comparisons after one-way ANOVA.
- Expanded descriptive statistics and added grouped bar charts with error bars.
- Added row filters, multi-variable imputation and custom word cloud filters.

### Changed

- Improved word segmentation and punctuation filtering in word clouds.
- Made the theme follow system changes and clarified how to interpret Levene’s test.

### Fixed

- Corrected standardized indirect effects in mediation analysis and the calculation of bootstrap confidence intervals.
- Fixed missing-value filtering and error bar placement in bar charts.
- Prevented small proportions of unique values from displaying as zero and corrected scrollbar colors in dark mode.

## [1.6.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.5.0...v1.6.0) - 2024-11-08

### Added

- Added Welch’s t-test, one-way ANOVA with Scheffé and Bonferroni post hoc tests and conversion between chi-square statistics and p-values.

### Changed

- Moved numerical calculations to WebAssembly and sped up bootstrapping.

### Fixed

- Corrected the tail selection for F-tests and the sorting of numeric values.
- Fixed freezes during mediation analysis on large datasets.

### Removed

- Removed manual significance level inputs.

## [1.5.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.4.0...v1.5.0) - 2024-10-29

### Added

- Added simple mediation analysis, skewness and kurtosis tests, and reliability analysis by group.
- Added sequential entry of predictors in two-predictor linear regression and expanded the interpretation of results.
- Added Parquet import and an option to turn off word segmentation in word clouds.

### Fixed

- Corrected elapsed time measurements.

## [1.4.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.3.0...v1.4.0) - 2024-10-26

### Added

- Added linear regression with one or two predictors and tools for binning continuous variables.
- Added pie charts and bar charts with error bars.

### Changed

- Lowered the threshold for large files from 1 MiB to 512 KiB.

### Fixed

- Corrected scrolling issues.

## [1.3.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.2.0...v1.3.0) - 2024-10-24

### Added

- Added a dedicated descriptive statistics page and a tool for converting between test statistics and p-values.
- Added test–retest, alternate-form, split-half and internal consistency reliability analyses.
- Introduced a preview of multiple linear regression with a choice of optimizers.
- Added parallel coordinates plots and support for repeated measures in line charts and box plots.
- Added dark mode and a warning for outdated browsers.

### Fixed

- Corrected data type inference in the grid and separated within-subject and between-subject inputs for Levene’s test.

## [1.2.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.1.0...v1.2.0) - 2024-10-19

### Added

- Added instructions for each variable transformation.

## [1.1.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.0.0...v1.1.0) - 2024-10-19

### Added

- Added Pearson correlation tests and regression lines for scatterplots.
- Added 3D bar charts and word clouds with Chinese word segmentation, text orientation controls and filters for punctuation, numbers and English words.
- Added centered and standardized variables and support for UTF-8 text files.

### Changed

- Improved table rendering performance with AG Grid.

### Fixed

- Corrected descriptive statistics for derived variables and fixed horizontal text placement in word clouds.

## [1.0.0](https://github.com/LeafYeeXYZ/PsychPen/tree/v1.0.0) - 2024-10-17

### Added

- Introduced data import, including Stata and SPSS files, and export to multiple formats.
- Added a variable view, descriptive statistics, custom missing-value codes and four imputation methods.
- Added one-sample, paired and independent-samples t-tests with effect sizes, the Kolmogorov–Smirnov test for normality and Levene’s test for equal variances.
- Added line charts, box plots, 2D and 3D scatterplots, image export and an interactive normal distribution demonstration.
- Added calculation timing, completion notices and error messages.

### Fixed

- Corrected variable type detection, filtering and missing-value handling in paired t-tests and grouped plots.
- Fixed Lagrange interpolation when too few data points were available and corrected layout issues on small screens.
