# Release verification

Run commands from the repository root. Use the [development checklist](development.md) for routine CI, package checks and deployment. Run performance comparisons separately on an idle machine.

## Public data checks

Check 2,277 results across 96 tests on 22 public datasets. The first 94 tests cover 778 results from timed calls and 1,309 additional results. The two [BIG5 tests](../content/accuracy.md#verifying-big5) cover the remaining 190.

- Build the library with `pnpm run build:lib`. Run `node packages/psychpen/benchmarks/run.mjs --check` to compare default PsychPen and R results with the saved values and check for wider discrepancies. The [extended CFA comparison](../../psychpen/benchmarks/results/package-cfa.csv) includes four models from the main table.
- Follow the [reference calculations](../content/accuracy.md#reproduction) to rebuild independent estimates. Use `node packages/psychpen/benchmarks/expanded/run.mjs --check` for the additional results. Check BIG5 separately.
- Run `node packages/psychpen/benchmarks/report.mjs --check --docs`. Check [pass rates](../../psychpen/benchmarks/results/package-pass-rates.csv) and both READMEs. A test passes only if every result passes. Average the unrounded proportions with equal weight per test.
- With R packages psych, GPArotation, lme4 and jsonlite, run `node packages/psychpen/benchmarks/reliability.mjs`. Compare α, total ω, six ICCs and interval limits with psych. Check fixed effects, standard errors, log likelihoods and variance components with lme4.

For the NeuroCog Mann–Whitney test, also reverse the group order. R 4.6.2 loses precision when subtracting a probability near one from one. Reversing the groups evaluates the small tail directly. Keep the original order in the public table.

## Independent checks by method

Use local R for these checks. Run `Rscript --vanilla packages/psychpen/tests/reference.R` with nlme for MathAchieve and sleepstudy mixed models, NeuroCog profile likelihoods under both variance constraints, partial correlations, Welch tests, regression, ADHD_df McNemar tests and Pearson correlation power.

Run each script below with `node packages/psychpen/tests/<name>.ts`. Compare unrounded results using the same observations and estimator. Keep default R results separate from refined fits and [independent accuracy checks](../content/accuracy.md#independent-references).

### Distributions and linear models

- `rangeReference` compares right tails and critical values with R’s `ptukey` and `qtukey` across approximation boundaries, fractional degrees of freedom and 2–141 groups. Rebuild independent values with `python3 packages/psychpen/tests/precision/studentized_range.py` and mpmath.
- `basicReference` checks [Shapiro–Wilk](https://github.com/wch/r-source/blob/trunk/src/library/stats/src/swilk.c), repeated measures, corrections and paired contrasts. Skip sphericity tests for rank-deficient designs.
- `rankReference` checks both tails, two-sided probabilities, ties and zero differences. The [exact tests](../../psychpen/tests/nativeRanks.test.ts) enumerate 126 nonempty two-group assignments and 128 sign patterns for seven tied observations. Check the transition from 49 to 50 observations and very small tails.
- `linearReference` uses sum contrasts and `drop1` for unbalanced two-way designs, orthogonal Helmert contrasts for mixed designs, `vcov` for adjusted means and conditional differences, and `summary.manova` plus `summary.aov` for joint and follow-up tests. Exercise empty cells, singleton cells, perfect fits, singular residuals and nonoverlapping covariate ranges.
- `powerReference` checks noncentral t probabilities by integration and noncentral F tails by Poisson-weighted beta probabilities. For each of the six designs, check power, sensitivity and recruitment after rounding. One fewer participant per group should miss the target.
- `plotReference` compares unrounded bins, density estimates, quantiles, regression fits, mean response intervals and moderation effects with R.

### Mediation and logistic regression

- `mediationReference` uses R’s [Mersenne Twister and rejection sampling](https://github.com/wch/r-source/blob/trunk/src/main/RNG.c). Compare row indices around sample sizes 32,768 and 65,536. With 150 draws per design, match discarded draws for moderated mediation and replacement draws for multiple mediation, then compare bootstrap standard errors and percentile intervals.
- `binaryReference` starts with `glm` defaults, then refits twice from the fitted coefficients with `epsilon = 1e-14` to refresh the working weights. Check categorical predictions against observed event proportions. A probability of 0.5 counts as an event. Treat logits within 32 machine epsilons of zero as ties.
- `categoricalReference` compares MASS `polr` and nnet `multinom` with estimates refined on the original scale using complex-step derivatives. Check reversed levels, changed reference categories and separation. Compare the full multinomial model with the intercept-only model. For NeuroCog Dx predicted by Age and Memory, six parameters minus two gives four degrees of freedom.

### Factor and mixed models

- `factorReference` needs psych, GPArotation and jsonlite. Compare Pearson and polychoric solutions for the eight- and nine-item bfi subsets, reversing E3 and E4 where present. Use one R core, seed 2026 and 40 simulations for parallel analysis. Align factor order and signs before comparing loadings. Near-equal eigenvalues and simulation cutoffs can change the selected solution.
- For the refined R comparison, solve the polychoric score equations, set principal-axis `min.err` to 10⁻¹³ with 200 iterations and Varimax `eps` to 10⁻¹⁴. Check single-factor ML and MINRES corrections only for converged interior solutions. Reject steps that violate bounds, reverse item direction or fail to reduce the residual. See [multifactor EFA](../content/accuracy.md#multifactor-efa) for independent checks.
- `mixedReference` needs nlme and jsonlite. Compare ML and REML for MathAchieve within- and between-school effects and sleepstudy trajectories on days 1–9 grouped by day 0 reaction time. Check irregular visits, negative serial correlation and single-observation subjects. Sort by time within each ID. If every gap is even, only the magnitude of the AR(1) correlation is identifiable.

### CFA and structural models

Run `latentReference` with lavaan, semTools and jsonlite. Compare group sizes, successful draws, missing positions and table lengths before checking estimates.

- For ML, MLR and FIML, vary group sizes, measurement scales, reverse scoring and missingness. Check the direction of group contrasts and Holm adjustments.
- For ordinal CFA, use Delta for single groups and Theta for multiple groups. Verify constraint order with [measEq.syntax](https://rdrr.io/cran/semTools/man/measEq.syntax.html). Use sample size minus group count for WLSMV RMSEA and its 90% interval.
- For three-group binary scalar invariance, retain the default nlminb fit and cross-check latent means with tighter BFGS settings. Sparse categories can leave latent means unstable even after convergence. The [R comparison tolerances](../../psychpen/tests/latentReference.ts) account for optimizer differences.
- For ordinal indicators with continuous exogenous variables, set `fixed.x = FALSE` and `conditional.x = FALSE`. Check 100 bootstrap draws each for single-group paths, multigroup paths, paths with missing data and latent SEM.
- Fit Speed → Attention → Memory to all 242 NeuroCog records with MLR and no direct path. lavaan 0.7-4 gives a scaled χ² of 50.199 on one degree of freedom and a 90% RMSEA interval of [0.356, 0.553].

## Browser and export checks

Run `pnpm run ci:browser` for ten rounds each in Chromium and WebKit. For interactive checks, start `vp dev --host 127.0.0.1` and open `/tests/browser.html`. The harness reads fixtures independently of the app workspace.

1. Check XLSX, CSV, Numbers and JSON round trips, malformed imports, a 34,000-row file, cancellation and retries. Cancel parallel analysis, mediation and profile fits. After each round, stop or navigation, require zero active Workers and charts. Heap samples exclude Worker and GPU memory.
2. Confirm 65 reports and 173 tables in each language. Compare [report values and plot data](../../../tests/methods.integration.test.ts), column counts, significance markers and filtering of external content. Read exported Markdown and Word files back and verify headings, table order, captions and image aspect ratios.
3. Use [NeuroCog publication tests](../../../tests/publication.test.ts) to check means, standard deviations, Pearson intervals, slopes, incremental F and mediation path products. Download a [composed report](../content/reports.md#build-a-report) and check footnotes, rounding, intervals, editable cells and page breaks.
4. Reopen older mixed ANOVA and regression records in the same browser context. Preserve original tables and redraw interaction plots. A rerun may add a regression interval to a new record. Never infer one for an old result.
5. Test figure widths of 80, 150 and 220 mm, long labels and a 20-column correlation plot. Check embedded SVG fonts and consistent markers after zooming. At 150 mm, PNG widths should be 1,772 and 3,543 pixels at 300 and 600 dpi. Changing columns must block stale exports.

To compare two production builds with local calculations, point `OLD_ASSETS` at the earlier build’s assets directory. Run with Playwright after building the current version. Compare report text and interaction plot data.

```sh
for group in 3.13 3.14 3.15 3.16 3.17 3.18 3.19 3.20 3.21
do
  NATIVE_BASELINE=1 node tests/nativeBenchmark.mjs "$OLD_ASSETS" small "$group" || exit 1
done
```

## Production preview

Run `vp run deploy:check`, then `vp preview --host 127.0.0.1`. Check both themes and languages at 320 px, 390 px and desktop width. Test keyboard focus, Escape, cancellation and reduced motion. Confirm that bfi loads 2,800 rows and 28 columns. Exercise [scale scoring](../content/variables.md#scale-scoring) and [batch reruns](../content/reports.md#batch-reruns-and-transfer). After deployment, verify the release tag, commit, dataset list, export sandbox, CSP and a non-cacheable 404 for `/build/missing.js`.
