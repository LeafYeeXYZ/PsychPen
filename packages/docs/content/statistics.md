# Statistics

## Overview

In **Statistics**, open the menu at the top left. Choose a category or search for a method such as Welch, ANOVA or CFA. Press `/` outside an input field to search, use the arrow keys to browse, Enter to select and Esc to close. **Recent** lists the last five distinct methods used with this dataset since opening the page.

| Question                                                                     | Where to start                                                                                                                                       |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| How common is each response? Do proportions differ?                          | [Descriptives](#descriptives) for counts, crosstabs and paired binary responses                                                                      |
| Do the distributions or variances fit the model?                             | [Assumptions](#assumptions) and [distribution plots](plots.md#distribution)                                                                          |
| Are population SDs known, or is variance the outcome?                        | [Z and variance tests](#z-and-variance-tests)                                                                                                        |
| Do two means differ?                                                         | [t-tests](#t-tests) for independent groups or paired measurements                                                                                    |
| Do groups differ across conditions or over time?                             | [ANOVA](#anova), including ANCOVA for covariates and MANOVA for multiple outcomes                                                                    |
| Do observations in one group tend to rank higher?                            | [Rank tests](#rank-tests) for independent or repeated observations                                                                                   |
| How are variables related?                                                   | [Correlation](#correlation) for association, [Regression](#regression) for prediction, [Mediation](#mediation) for indirect effects and interactions |
| Are observations clustered or repeated?                                      | [Mixed models](#mixed-models) for individuals within groups or one row per visit                                                                     |
| Do raters agree? How consistent are scale scores?                            | [Reliability and agreement](#reliability-and-agreement) for ratings, scale scores and items                                                          |
| Do items measure the proposed factors? Are there distinct response profiles? | [Latent models](#latent-models) for factor analysis, structural equations and profiles                                                               |

To plan a sample size before collecting data, open [Tools](tools.md).

1. Check missing codes and filters in [Variables](variables.md). Select the columns and options, then click **Calculate**. Cancel a long calculation to keep the settings and revise them.
2. Check the sample size, group order and reference categories. Read estimates, confidence intervals and effect sizes together. The symbols `*`, `**` and `***` indicate p < .05, .01 and .001, respectively. For multiple comparisons, check which p-values the report adjusts.
3. Use **Expand results** to inspect a wide table and Esc to return to the settings. Copy the result, download Markdown or select **Add to report** to [combine results and export Word or Markdown](reports.md).

The **Random seed** field defaults to your local date in YYYYMMDD format. To reproduce a result on another day, enter the original seed and keep the data order and settings unchanged.

When you return to **Statistics** from **Plots** or another page, the last result and its settings are still available. Switching methods, changing the data or filters, or refreshing the page clears the current result.

## Descriptives

### Descriptive statistics

Select several numeric columns or one numeric column and a grouping variable. Compare valid counts before interpreting means, standard deviations and quartiles. You can also display the number of distinct values, sum, median, variance, mode, minimum, maximum and range.

Choose the SE and confidence interval to assess the precision of the mean. The interval uses the t distribution and defaults to 95%. IQR is Q3 − Q1. MAD is the unscaled median absolute deviation. CV divides the sample SD by a positive mean and is meaningful on a ratio scale. Skewness and excess kurtosis use standardized central moments. Normal excess kurtosis is zero.

Choose custom percentiles and enter 10 and 90 for P10 and P90. Values between observations use linear interpolation. To find the percentage scoring at or below 80, choose percentile ranks and enter 80. Grouped analyses calculate each statistic within each group.

### Frequencies and χ² goodness of fit

Select a categorical variable to see counts and percentages. Leave the frequency column blank for individual responses. For summarized data, supply nonnegative integer counts.

To test a proposed distribution, choose equal proportions or specify a positive weight for each category. For a 1∶2∶1 ratio, enter 1, 2 and 1. Include expected categories with no observations. Inspect the expected counts and Pearson residuals to see which categories contribute most to χ². Cohen’s w describes the size of the discrepancy.

### Exact binomial test

To test whether a pass rate exceeds 60%, select the binary outcome, enter the raw value for a pass, set the null proportion to 0.6 and choose the right tail. Leave the count column blank for individual records. Use nonnegative integer counts for aggregated data. You can enter an unobserved target value if nobody passed.

The report gives the event count, proportion, exact p-value and Clopper–Pearson confidence interval. The two-sided test sums the probabilities of outcomes no more likely than the observed count under the null. The two-sided interval uses equal tails, so the two criteria can disagree near the cutoff. See [R: binom.test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/binom.test.html).

### Two-sample proportion test

To compare pass rates, choose the binary outcome, target event and class. Add counts for aggregated data. Check group order. A difference of 0.08 means the first rate is 8 percentage points higher. The report gives an interval for the difference and a test of equal rates with Yates’ correction enabled by default. For sparse counts see Fisher’s test in Crosstabs. Use McNemar for paired responses. See [R: prop.test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/prop.test.html).

### Crosstabs and χ² test of independence

Put the grouping variable in rows and the outcome in columns. For example, read row percentages to compare pass rates across groups. Check the observed and expected counts alongside Pearson’s χ² and Cramér’s V.

A 2 × 2 table also gives a two-sided Fisher exact test and a signed φ. Reversing either axis changes the sign of φ. If all four counts are positive, the report includes the sample odds ratio and its Wald interval.

### Cochran’s Q test

To compare pass rates on three occasions, use one row per student and one column per occasion with the same two codes throughout. Select at least three columns and the event. Only complete rows enter the analysis. A significant Q indicates that rates differ across occasions. For pairwise follow-up, use McNemar’s test and adjust for multiple comparisons.

### McNemar’s test

For two binary measurements on the same people, select one column per occasion with matching codes. Compare the counts of people who changed in each direction. The report gives a continuity-corrected test and a two-sided exact binomial test.

## Assumptions

Use a histogram or [Q–Q plot](plots.md#distribution) to assess the size and pattern of departures from normality. A large p-value alone cannot establish normality or equal variances.

### Shapiro–Wilk test

Select numeric columns or a numeric variable and a grouping column. Each sample needs 3 to 5,000 valid observations with nonzero variance. Read W and its p-value alongside the plot.

### Kolmogorov–Smirnov test

Each sample needs at least five valid observations with nonzero variance. The test uses the Lilliefors correction because the sample supplies both the mean and standard deviation of the reference normal distribution.

### Kurtosis and skewness tests

Skewness describes asymmetry. Excess kurtosis helps assess tail behavior relative to a normal distribution. Check each estimate, its standardized statistic and p-value alongside the sample size and distribution plot.

### Levene’s test

Compare variances across independent groups. Select one column per independent sample or a numeric outcome and a grouping column. Choose each group’s mean or median as the center for absolute deviations.

## Z and variance tests

### One-sample Z test

Select a numeric column and enter the null mean and known population SD. For example, test a mean of 100 given a population SD of 15. If you estimate the SD from this sample, use a one-sample t-test.

### Independent-samples Z test

Select the outcome and group. Enter both known population SDs in the displayed group order. The difference is first minus second, with a null difference of zero by default. If the population SDs are unknown, consider Welch’s t-test.

### One-sample variance test

Use independent observations from a normal population. For a target SD of 5, enter a null variance of 25. The χ² interval also refers to the variance.

### Variance ratio F test

Use two independent normal samples. The first variance is the numerator. A null ratio of 1 tests equality. The [F test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/var.test.html) is sensitive to departures from normality. Consider a median-centered Levene test if normality is doubtful.

## t-tests

Tests are two-sided by default. Choose a one-sided direction before inspecting the results. The p-value and confidence interval follow the same direction. For independent groups the difference is the first displayed group mean minus the second.

### One-sample t-test

Select a numeric column and enter the reference mean. The estimated difference shows how far the sample mean lies above or below that value.

### Independent-samples t-test

Select a numeric outcome and a grouping variable with two independent groups. This test pools the group variances under an equal-variance assumption.

### Paired-samples t-test

Select two measurements from the same participants, one row per person. The difference is A − B. For change over time, select the later measurement first so that a positive difference indicates an increase. Check the number of complete pairs.

### Welch’s t-test

Use the same columns as for the independent-samples t-test when you want to allow unequal variances. Welch’s test estimates uncertainty separately for each group, so the degrees of freedom can be fractional.

## ANOVA

Use ANCOVA to adjust for covariates and MANOVA to test several outcomes together. Each model and its follow-up comparisons use the same complete observations.

Identify which factors vary between participants and which vary within each participant. For two-way and mixed designs, check the interaction first. Both use type III sums of squares and give equal weight to the levels of the other factor when testing main effects.

### One-way ANOVA

Select a numeric outcome and one grouping factor. Check group means and the overall F test. Choose Scheffé, Bonferroni or Tukey comparisons to identify differences between groups. Tukey uses the [Tukey–Kramer adjustment](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/TukeyHSD.html) for unequal group sizes.

### Welch’s ANOVA

Choose this method for independent groups with unequal variances. Each group needs at least two observations and some variation. Inspect the overall test and Games–Howell comparisons. With two groups the comparison is equivalent to Welch’s t-test. With more groups, a pair with fewer than two degrees of freedom has no adjusted p-value or interval.

### Two-way ANOVA

Select a numeric outcome and two between-subjects factors, such as grade and teaching method. Every combination needs observations. Examine cell means and simple effects to see how the effect of one factor varies across levels of the other.

### Factorial ANOVA

Choose one numeric outcome and at least two between-subjects factors. Each row represents an independent participant. Cell sizes may differ, but every combination needs data and the residual degrees of freedom must be positive. The full model includes every interaction. For three factors, start with the three-way interaction to see whether a two-way interaction changes across levels of the third factor.

### Repeated-measures ANOVA

Use one row per participant and select at least two measurement columns in condition or time order. Only complete rows contribute. With three or more conditions, check Mauchly’s test. If sphericity is doubtful, read the Greenhouse–Geisser or Huynh–Feldt corrected degrees of freedom and p-value.

The final paired comparisons use the differences for each pair and apply Holm correction to testable pairs. Optional Scheffé, Bonferroni and Tukey comparisons use a shared error mean square.

### Factorial repeated-measures ANOVA

Use one row per participant. Name each within-subjects factor and press Enter after each level. For valence (positive, negative) and occasion (pre, post, follow-up), assign six columns with occasion varying fastest. Start with the three positive measurements, then the three negative measurements. Match names such as `positive_pre` automatically or select the columns in order. Check the preview and drag or move a column to correct its position.

Add grouping columns for a mixed design. A single within-subjects factor can be combined with multiple grouping factors. Only participants with complete measurements and group labels enter the analysis. Levene’s test compares between-subjects cells separately for each measurement.

Each within-subjects term has its own error and, with more than one contrast, a Mauchly test and GG, HF and lower-bound corrections. Interactions with between-subjects factors share the correction for the same within-subjects term. Corrections change the degrees of freedom and p-value while leaving F unchanged.

#### Follow-up tests and plots

Both factorial methods use Type III tests and equal weights over unspecified levels. Under **Marginal means and simple effects**, select A as the term and B and C as conditioning factors to test A in each B × C cell. Select A and B as the term and C as the conditioning factor to test the A × B interaction at each level of C. Pairs compare combinations of the selected levels.

Tests pool residuals from the full model. Where applicable, GG correction precedes adjustment across the selected tests. Pairs are adjusted within each slice. Choose Holm (default), Bonferroni, Benjamini–Hochberg or no adjustment. Confidence intervals are pointwise.

In **Interaction plot**, choose the horizontal axis, lines and optional panels. Hold other factors at specific levels or average over them. Error bars show 95% confidence intervals by default. You can switch to standard errors or hide the bars.

### Mixed ANOVA

Select a grouping factor and at least two measurement columns in time order. Each group needs at least two participants with complete measurements. The group-by-time interaction tests whether groups change differently. A [grouped line chart](plots.md#lines) shows the direction and size of the changes. With three or more occasions, check the sphericity test and Greenhouse–Geisser correction.

For both two-way and mixed ANOVA, the report adjusts all simple effects together. It adjusts pairwise comparisons separately within each fixed level. Choose Holm, Bonferroni or Benjamini–Hochberg correction.

### Analysis of covariance (ANCOVA)

Select the outcome, group and numeric covariates. For example, compare posttest scores after adjusting for pretest scores. Check the group-by-covariate interactions first. Adjusted means assume common slopes and evaluate each covariate at its overall mean. If slopes differ, examine how the group difference changes across the range shared by the groups.

### Multivariate ANOVA (MANOVA)

Select at least two numeric outcomes and one grouping factor. Adding covariates fits a MANCOVA with common slopes. Read a joint test such as Pillai’s trace before the Holm-adjusted tests for individual outcomes. Check for redundant outcomes and ensure the residual degrees of freedom are at least the number of outcomes.

## Rank tests

Tied observations receive average ranks. A difference in ranks can reflect differences in distribution shape. Interpreting it as a difference in medians requires additional assumptions.

### Mood’s median test

Choose a numeric column and at least two independent groups. The uncorrected Pearson χ² compares the counts on either side of the pooled median. Ties count toward the lower category by default. You can include them above or omit them. Report this choice when ties are frequent.

### Two-sample Kolmogorov–Smirnov test

Compare entire distributions across two independent groups. Two-sided D is the largest absolute gap between the empirical cumulative distributions. For a one-sided test, greater means a larger cumulative proportion in the first group, which corresponds to lower scores. As in [R](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/ks.test.html), the test uses exact probabilities when the product of group sizes is below 10,000. Many ties can affect the large-sample approximation.

### Mann–Whitney U test

Select a numeric outcome and a grouping column for two independent groups. U refers to the first group, A. A positive rank-biserial correlation means that observations in A tend to be higher. The test uses the exact distribution when both groups have fewer than 50 observations.

### Sign test

Compare one column with a fixed value or select two paired columns. With posttest first and pretest second, positive signs indicate increases and negative signs indicate decreases. Only complete cases enter the counts. Ties are counted separately. Choose the right tail to test whether increases are more frequent.

The test uses direction alone. The proportion and its interval refer to positive signs among nonzero differences, with a null proportion of 0.5. If all observations tie, no differences remain to test.

### Wilcoxon signed-rank test

Select paired measurements A and B. The test rounds differences A − B to 12 significant digits, drops zeros and ranks absolute differences. V sums the ranks of positive differences. Fewer than 50 nonzero differences give an exact test. For larger samples, both two-sample rank tests use a normal approximation with continuity correction.

### Kruskal–Wallis H test

For several independent groups, select a numeric outcome and a grouping column. The test ranks observations across all groups. Inspect H, rank ε² and the pairwise Mann–Whitney comparisons.

### Friedman test

Select one column per condition. The test ranks conditions within each participant using complete rows. Check Kendall’s W and the pairwise Wilcoxon comparisons. If columns represent raters and rows represent targets, use **Kendall’s W** under **Reliability and agreement** to rank targets within each rater.

For both Kruskal–Wallis and Friedman comparisons, choose Holm, Bonferroni or Benjamini–Hochberg correction. A pair with no testable difference appears as “—” and still counts toward the planned comparisons.

## Correlation

For a correlation matrix, select at least two numeric columns. Only rows complete across those columns are used. Adding another variable can change the sample for every pair.

### Pearson correlation

Use Pearson’s r for a linear association. Select the significance level and inspect each coefficient, p-value and confidence interval. A [scatter plot](plots.md#scatter) can reveal curvature or influential observations.

### Point-biserial correlation

Select a continuous score and a binary variable, such as exam score and tutoring attendance. Check the 0/1 coding, counts and group means. The coefficient equals the Pearson correlation with that coding. A positive r means a higher mean in group 1. Reversing the codes reverses the sign. Use at least three complete pairs. Fisher intervals require four or more.

### Phi coefficient

Select two binary variables, such as tutoring attendance and exam success, with one row per person. Check both 0/1 assignments. Positive φ means the two events coded 1 occur together more often than expected under independence. Reversing one column reverses the sign. Read the 2 × 2 table, uncorrected Pearson χ² and two-sided Fisher exact test. Prefer the exact test for sparse expected counts. Use Crosstabs for summarized counts.

### Spearman rank correlation

Use Spearman’s ρ for a monotonic association. Ties receive average ranks. With up to nine observations and no ties, the two-sided p-value is exact. Other samples use a t approximation.

Pearson, Spearman and Kendall p-values are unadjusted by default. You can choose Holm, Bonferroni or Benjamini–Hochberg correction. Confidence intervals apply to individual pairs.

### Kendall’s τ-b rank correlation

Select at least two columns coded in rank order. τ-b compares concordant and discordant pairs and adjusts for ties. Positive values indicate a tendency to order observations alike. Each pair of columns uses an exact two-sided test for fewer than 50 complete rows without ties. Otherwise it uses a tie-adjusted normal approximation. See [R: cor.test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/cor.test.html).

### Partial correlations

Select the variables of interest and at least one numeric control. First create dummy variables for categorical controls. The matrix correlates the residuals after adjusting each variable for the same controls. With n complete observations and k controls, the test has n − k − 2 degrees of freedom. Holm correction is the default.

### Compare correlations

Select two numeric variables and a grouping column. Fisher’s z tests the difference between Pearson correlations in two independent groups. Each group needs at least four complete pairs and an absolute correlation below 1.

## Regression

### Simple linear regression

Select one predictor X and a numeric outcome Y. Use the equation in the report for prediction because the coefficient table rounds values. If the fit is perfect, some significance tests may be unavailable.

### Multiple linear regression

Select the outcome and predictors. Enter all predictors together, use forward, backward or bidirectional selection, or add predictors one at a time in the selected order. In sequential regression the order determines how much additional variance each predictor explains.

Inspect coefficient intervals, standardized coefficients, partial and semipartial correlations, tolerance and VIF. Plot residuals against fitted values to check for patterns. If an equation centers a predictor with large values, retain the subtraction inside the parentheses when predicting.

### Hierarchical regression

Add predictors in blocks. For example, predict final grades from pretest scores and age in the first block, then add motivation and engagement in the second. Keep each predictor in one block. Read ΔR² and the incremental F test to assess what the second block adds. All steps use the same complete observations.

The final multiple and hierarchical regression models include HC3 robust standard errors and Cook’s distances. Observation numbers refer to complete records after filtering.

### Logistic regression

Choose the outcome and numeric or categorical predictors. Set the reference level for each categorical predictor.

- For a **binary** outcome, choose the event. The default is the second valid level. Odds ratios refer to that event. The classification table uses a probability cutoff of 0.5 and describes performance on the fitted sample.
- For an **ordinal** outcome, code at least three categories in increasing numeric order. A positive coefficient in the proportional odds model indicates a shift toward higher categories.
- For a **multinomial** outcome, each relative risk ratio compares a category with the first valid category. If estimates are unstable, check sparse cells and whether any predictor separates the categories.

### ROC curve

Select a binary outcome, the event and a prediction score. Specify whether high or low scores indicate the event. Review the AUC, DeLong standard error and confidence interval. Compare sensitivity and specificity at relevant thresholds, including the one maximizing Youden’s index. Validate a threshold chosen on this sample using independent data.

## Mixed models

Use a continuous outcome, at least three group or participant IDs and enough repeated observations. Both methods allow a random intercept and one correlated random slope. Check the number of IDs, observations per ID, convergence and boundary estimates. An incomplete visit can be excluded while other visits by the same participant remain in the analysis.

Compare fixed effects using ML on the same observations with the same random effects and residual structure. Keep fixed effects unchanged when comparing random effects. Mixed models and latent profiles have an estimated working memory limit of 512 MiB per fit. The browser also needs room for the data and report.

### Multilevel linear model (HLM)

Use one row per person and a higher-level ID. In the public dataset `MathAchieve`, select `School` as the ID and `MathAch` as the outcome. Leave predictors empty to estimate the fraction of variance in achievement attributable to school differences.

Add `SES` at the student level. The default decomposition separates differences among students in the same school from differences between school averages. School-level predictors must be constant within schools. Pair one with a student-level predictor to test a cross-level interaction.

### Linear mixed model (LMM)

Use one row per visit. In `sleepstudy`, choose `Subject` as the participant ID, `Days` as time and `Reaction` as the outcome. A random time slope allows rates of change to vary across participants. With a grouping factor, the time-by-group interaction compares slopes across groups.

Time starts at the earliest observed value. Use continuous time for a linear trend or categorical time to compare up to 12 occasions. An AR(1) residual structure requires integer times unique within each person. Preserve gaps between visits because the correlation depends on elapsed time.

## Mediation

### Simple mediation

Select the predictor X, mediator M and outcome Y. Set the number of bootstrap draws. Inspect the indirect effect and its percentile interval. If direct and indirect effects have opposite signs, the total can be close to zero. Report each effect and its interval separately.

### Multiple mediation

Select X, Y and the mediators. Even with one mediator, this method lets you add controls to every equation or compare groups. In a parallel model, each mediator connects X to Y separately. A serial model fits all forward paths in the chosen order, with up to eight mediators. With M₁ followed by M₂, inspect the paths through M₁ alone, M₂ alone and M₁ → M₂.

The default is 5,000 valid bootstrap draws. Group comparisons resample within each group and estimate A − B directly. The percentile intervals apply to individual unstandardized effects or contrasts.

### Moderation

Select X, Y and the moderator W. Use the joint F test of the interaction to assess whether slopes differ. For categorical W, select a reference group and compare group slopes. For continuous W, inspect slopes at the mean and one standard deviation above and below it or enter up to ten values on the original scale.

Read Johnson–Neyman limits within the observed range of W. The tests at individual values use a two-sided .05 level without adjustment for multiple comparisons.

### Moderated mediation

Select the path that W moderates. For example, does social support change the association between stress and sleep quality (first stage) or between sleep quality and study engagement (second stage)?

Check the bootstrap interval for the index of moderated mediation. For continuous W, the index gives the change in the indirect effect per unit of W. For binary W, it gives the difference from the reference group. Intervals require at least 90% valid draws.

## Reliability and agreement

Check item direction, score bounds and missing codes in [Variables](variables.md). Avoid reversing items already aligned during scale scoring.

### Item analysis

Select one subscale, set score bounds and mark any items still needing reversal. The report reverses those items for this analysis only. For binary items scored 0 and 1, P gives the proportion correct. For rating scales it locates the mean within the score range. The corrected item–total correlation relates each item to the sum of the remaining items.

### Internal consistency

Select the items in one scale to estimate Cronbach’s α. Enable omega for standardized total ω. The default factor count is three for six or more items, two for five items and one for shorter scales. For a unidimensional scale, specify one factor. Check the items automatically reversed for omega. Their original values and the scoring for α stay unchanged.

### Split-half reliability

Assign equal numbers of items to the two halves, for example by odd and even item number. The report applies the Spearman–Brown correction to the correlation between half scores.

### Test–retest or parallel forms

Select paired scores from the same people at two times or on two parallel forms. If an intervention occurred between measurements, genuine change may affect the test–retest correlation.

### Kendall’s W

For example, let three teachers score the same essays. Use one row per essay and one column per teacher, with higher scores indicating the same direction. Select at least two columns. Only complete rows are used. Scores are ranked within each rater, averaging ties. W near 1 indicates similar ordering even if raters systematically assign different scores. The report includes the tie-corrected Friedman χ² and its asymptotic p-value. For agreement in score levels, consider an absolute-agreement ICC. For rank correlation between two variables, use Kendall’s τ-b.

### Intraclass correlation (ICC)

Use one row per participant and one column per rater. The report gives six ICCs with F tests and 95% intervals in the order used by [psych::ICC](https://rdrr.io/cran/psych/man/ICC.html). Choose a row based on whether everyone had the same raters, whether results should generalize to other raters, whether absolute agreement matters and whether you will use one rating or an average.

### Cohen’s kappa

Select two ratings with the same category codes. Use unweighted kappa for nominal categories. For ordered categories, code levels in increasing order and choose linear or quadratic weights. Distances depend on the order of observed levels.

## Latent models

### Exploratory factor analysis (EFA)

Select at least three items with nonzero variance and more complete cases than items. For mixed data, mark the ordinal items and leave at least one continuous item. Code ordered categories in increasing order, with 2 to 8 levels per item. Continuous pairs use Pearson correlations, ordinal pairs use polychoric correlations and mixed pairs use polyserial correlations. For ordinal pairs, thresholds come from the observed marginal frequencies. Empty cells in the joint table remain empty, including in mixed data. If the matrix is not positive definite, check for duplicate items and sparse categories.

Choose minimum residual, principal axis or maximum likelihood extraction. The app defaults to oblique Geomin and the library to Oblimin. Specify the same rotation to reproduce a solution across both.

#### How many factors?

Leave the count blank to use parallel analysis within the range of models with nonnegative degrees of freedom. The scree plot compares common-factor eigenvalues with simulated 95th percentiles. Count consecutive values above their thresholds starting from the first. The default uses 100 independent normal samples. For ordinal or mixed data, permutation shuffles each column independently, preserving category frequencies, and re-estimates the correlations. Check the number of usable simulations. At least ten are required.

Use **Additional retention criteria** to see how other rules compare. To compare fit without changing the selected count, add candidates under **Compare other factor counts**.

For p items, RMSR is the square root of the sum of squared residual correlations over distinct pairs divided by p(p − 1). This matches `psych::fa` with a correlation matrix. Multiply by √2 for the root mean square over the p(p − 1)/2 distinct pairs.

- [Velicer’s MAP](https://doi.org/10.1007/BF02293557) minimizes the average squared off-diagonal partial correlation after removing successive principal components, starting at zero. A split within tied eigenvalues or zero residual variance makes that step undefined.
- The [empirical Kaiser criterion (EKC)](https://doi.org/10.1037/met0000074) counts consecutive eigenvalues of the original correlation matrix above rank-specific thresholds. Treat it as approximate for ordinal or mixed data.
- [Very simple structure (VSS)](https://doi.org/10.1207/s15327906mbr1404_2) uses your extraction method and Varimax. It keeps the largest one or two absolute loadings per item and compares the reproduced matrix with the full correlation matrix, including the diagonal. Look for the peak at each complexity. By default it checks up to eight factors, subject to model degrees of freedom.

#### Which items need revision?

Review KMO, item sampling adequacy, Bartlett’s test of sphericity and communalities. For oblique solutions, read the pattern loadings alongside structure loadings and factor correlations. Fit statistics and the sphericity test for ordinal data use estimated correlations. To test a prespecified ordinal model with WLSMV, choose CFA.

The primary and secondary loadings are the two largest in absolute value. A secondary magnitude of at least .30 flags a cross-loading by default. Loadings of .48 and −.41 give a gap of .07. Complexity is near 1 when one loading dominates and near 2 when two dominate equally. Check the wording and content of an item with a small gap before dropping it.

For oblique target rotation, specify at least two factors. Enter one row per item in selection order, one column per factor, separated by spaces or commas. Numbers are targets to approach and `*` leaves a loading untargeted. For k factors give each column at least k − 1 independent targets. For **HS1939** with `x1` through `x6` in order and two factors, enter `* 0` on each of the first three lines and `0 *` on each of the last three. The estimated cross-loadings can differ from zero.

#### Stability and scores

Open **Cross-loadings, scores and stability**. To compare an independent solution, enter its numeric pattern loadings in the same item order with the same factor count. The analysis matches factor order and sign to maximize the sum of absolute [Tucker congruence coefficients](https://doi.org/10.1027/1614-2241.2.2.57). Values near 1 indicate similar loading patterns.

For bootstrap intervals, resample participants while holding the factor count fixed. Each draw re-estimates the matrix and loadings, aligns the unrotated solution by orthogonal Procrustes, rotates it and matches factor order and sign. Inspect the valid count and reasons for failure before interpreting percentile intervals, mean congruence and the proportion of draws in which each item keeps its primary factor. Intervals require an admissible original solution and at least 90% valid draws.

Choose [regression or Bartlett scores](https://www.personality-project.org/r/psych/help/factor.scores.html) to see the weights. Regression uses the item correlations and structure loadings. Bartlett weights items by inverse uniqueness and requires positive uniquenesses. Scores use sample-standardized continuous items. For ordinal items they approximate the underlying response by its standard normal mean within the category thresholds. Download individual scores as CSV before switching methods or rerunning the analysis. Row numbers start at 1 after filtering and skip incomplete cases.

### Confirmatory factor analysis (CFA)

Name each factor and assign each item to one factor. A single factor needs at least three items. With several factors, assign at least two items per factor and check identification. Review convergence, variances and factor correlations before interpreting fit indices and standardized loadings.

- For continuous items choose ML or robust ML (MLR, the default), with listwise deletion or full information maximum likelihood (FIML).
- For ordinal items choose WLSMV with 2 to 8 levels per item and listwise deletion. Single-group CFA uses Delta parameterization, fixing each underlying response variance at 1. Compare standardized loadings when another model uses Theta with residual variances fixed at 1.

#### Multigroup measurement invariance

Select a grouping column and a **Reference group**. Leaving it blank uses the first sorted group. For continuous items, test the same factor pattern (configural), then equal loadings (metric), intercepts (scalar) and residual variances (strict). Compare each step with the preceding one. Consider both the [nested test](https://lavaan.ugent.be/tutorial/groups.html) and changes in CFI, RMSEA and SRMR.

Ordinal items must have matching categories across groups. Multigroup CFA uses [Theta parameterization](https://rdrr.io/cran/semTools/man/measEq.syntax.html) with factor variances initially fixed at 1. For items with three or more categories, equate thresholds before loadings. A separate threshold test requires more than two shared thresholds on at least one item. If any item is binary, test thresholds, loadings and intercepts together at the scalar step.

For **partial invariance**, click **Release constraint**. Choose a nonreference group, item and parameter. For example, in HS1939, fit x4, x5 and x6 as one factor by school. Use Pasteur as the reference and free the intercept of x6 in Grant-White. Under ML, the estimated latent mean in Grant-White exceeds that in Pasteur by 0.570 units (SE 0.120), or 0.604 reference SDs.

- Keep at least two anchor items per factor in each group. They share loadings with the reference group and, for ordinal items, at least two thresholds per polytomous item or the single threshold per binary item. At the scalar step they must also share intercepts. For continuous items, the first loading is fixed at 1. Move another anchor to the front before freeing that loading.
- For ordinal items, count thresholds from 1 or leave the number blank for all. To free a loading, retain at least two shared thresholds. To free an intercept, retain at least one. For a binary item you can free its threshold or its intercept. The loading must remain shared. Only the strict step constrains residual variances.

Interpret pairwise latent mean differences only if the full or partial scalar model is defensible. That model supplies the estimates even when you also fit strict invariance. The effect size divides each difference by the same factor’s SD in the reference group. The report gives pointwise 95% intervals and applies Holm adjustment across the unstandardized mean comparisons.

### Path analysis and SEM

For observed scores, define one equation per outcome. For example, predict study habits from motivation, then engagement from both motivation and study habits. Including motivation in the second equation retains the direct path. For latent constructs, define the measurement model first. Continuous models allow ML or MLR with listwise deletion or FIML.

#### Compare paths and indirect effects

By default, selecting a grouping column tests all structural paths for equality across groups. For continuous indicators, the model assumes equal loadings. Check that assumption in CFA first.

- Choose **Add path equality constraint** to equate selected unstandardized coefficients. Select **All groups** for one common slope or specify the groups and paths to equate. Each coefficient can belong to only one set. The main estimates use the constraints. Read the joint comparison against the free model and the Wald test for each set in the free model.
- Choose **Compare specific indirect effects** to subtract route B from route A. Select routes with the same endpoints. Leave both groups blank for a comparison within each group or select both to compare across groups. You can compare the same route in different groups.
- For standardized paths and effects the model uses the implied SDs of the predictor and outcome. Delta-method intervals account for covariance between estimates, including uncertainty in the SDs. With ML, choose 100 to 10,000 bootstrap draws for percentile intervals in original units. Resampling uses whole rows within groups and requires at least 90% usable draws.

#### Ordinal indicators and outcomes

Choose WLSMV for ordinal indicators or outcomes. Select any observed ordinal outcomes under **Ordinal or binary outcomes**. Use 2 to 8 numerically ordered categories, with the same categories in each group. Other observed variables are continuous. WLSMV uses complete rows. If a binary exogenous predictor has equal counts in a group, WLSMV uses its observed variance in that group and still estimates its mean and covariances.

An ordinal outcome has an underlying continuous response with residual variance fixed at 1 and group-specific thresholds. Slopes describe that response, including when it predicts another variable. They do not give changes in category probabilities.

WLSMV uses Delta scaling in single-group models without ordinal outcomes. It uses Theta in multigroup models or with ordinal outcomes. For multigroup SEM with ordinal indicators, check scalar invariance in CFA first. The SEM shares indicator loadings and thresholds across groups. The first loading sets each factor’s scale. The first group fixes indicator residual variances at 1 and latent intercepts at zero. Other groups estimate both.

CFA and SEM use lavaan’s defaults for RMSEA intervals. MLR, including FIML, uses the unscaled χ² and adjusted degrees of freedom. WLSMV uses the scaled and shifted χ² and subtracts the number of groups from the sample size. Models with zero degrees of freedom omit the interval.

### Custom models and diagnostics (SEM)

To start with your own columns, select at least three indicators under **Build an example from columns**. Choose **One factor** or **Compare free and equal loadings**. The latter tests whether the second and third loadings are equal.

Do `jittery` and `nervous` load equally on the anxiety factor? Open **small.msq** under **Public datasets** and paste the following into **Models (JSON array)**. M1 estimates the two loadings separately. M2 gives both the label `a`, constraining their unstandardized values to be equal. This example treats the ratings as continuous.

```json
[
  {
    "name": "M1",
    "estimator": "ML",
    "factors": {
      "F1": ["anxious", "jittery", "nervous"],
      "F2": ["calm", "relaxed", "at.ease"]
    }
  },
  {
    "name": "M2",
    "estimator": "ML",
    "factors": {
      "F1": ["anxious", "jittery", "nervous"],
      "F2": ["calm", "relaxed", "at.ease"]
    },
    "terms": [
      { "lhs": "F1", "op": "=~", "rhs": "jittery", "label": "a" },
      { "lhs": "F1", "op": "=~", "rhs": "nervous", "label": "a" }
    ]
  }
]
```

With 197 complete cases, the constraint adds one degree of freedom and changes χ² by 0.0024 (p = .961). The data give little evidence against equal loadings. To inspect just one model, keep it as the only entry in the array.

#### Specify parameters

- List indicators in `factors`. The first loading of each factor is fixed at 1. Use `"scaling": "variance"` to fix the factor variance at 1 instead (the disturbance variance for a factor with predictors). Set `"orthogonal": true` to suppress automatic covariances between exogenous factors.
- Each entry in `terms` sets or overrides one parameter. Use `=~` for a loading, including a cross-loading, and `~` with the outcome on the left and predictor on the right for a regression. Keep paths acyclic. Use `~~` with two names for a covariance, including a residual covariance between indicators, or repeat a name for a variance. Specify covariances between observed predictors explicitly. In the single-factor example without `kind`, add `{"lhs":"x","op":"~~","rhs":"y"}` to `terms` for correlated residuals. With `"kind":"cfa"`, use `"residuals":[["x","y"]]`.
- A term is free unless you supply `fixed`. Use `start` for an initial estimate or `label` to name a free parameter. For a Wald test of equal loadings in M1, copy the two M2 terms into M1, give them distinct labels `a` and `b`, then add `"wald": ["a-b"]`. Add `"defined": {"gap": "a-b"}` for the difference, its standard error and 95% interval.
- To constrain a direct effect c to equal the indirect effect a × b **during fitting**, add `"constraints": {"c": "a*b"}` with ML or MLR. Use free parameter labels and acyclic arithmetic expressions. Omit `start` on c. To estimate their difference **after fitting**, use `"defined": {"gap": "c-a*b"}` alone. Models with formula constraints omit modification indices and score tests. For a Wald test, fit the model without the restriction you want to test.
- For ML or MLR, set `"meanStructure": true` to estimate observed intercepts. Use `~1` without `rhs` for an intercept or latent mean. To estimate a factor mean, anchor its location, for example by fixing a marker intercept.
- With WLSMV, all observed variables are ordinal indicators. Delta parameterization fixes each underlying response variance at 1. Use `"op": "|"` with the item on the left and `"rhs": "t1"` for its first threshold. Keep thresholds in increasing order. Omit `meanStructure`. Regressions, variances and means apply only to factors. For example, to estimate the F1 mean with `{"lhs":"F1","op":"~1"}`, anchor the first threshold of `anxious` at zero.

For ML with summary data, open a dataset to access **Statistics**. Under **Use a covariance matrix**, enter `variables`, `covariance` and `n` in **Sample moments (optional, JSON)**. Add `means` for a mean structure and `"divisor": "n"` if the covariance uses n in place of n − 1. This field replaces the data rows until you clear it.

#### Read the diagnostics

Check convergence, local identification and the admissibility of the solution first. Inspect nonpositive residual variances (Heywood cases) and factor correlations. Residuals equal sample covariances minus model-implied covariances. ML and MLR use n as the covariance divisor. WLSMV compares correlations between the underlying responses. Standardization divides each residual by the product of the two sample SDs. A positive off-diagonal value means the model underpredicts the covariance.

Two further diagnostics are available for identified, admissible ML fits. Large models may omit them.

- For a fixed parameter, the [modification index (MI)](https://lavaan.ugent.be/tutorial/modindices.html) estimates the drop in χ² if that parameter alone is freed. In M1, the residual covariance of `jittery` and `relaxed` has MI = 6.91. Its expected parameter change (EPC) is −0.081, or −0.236 after scaling by the residual SDs. Check the theoretical rationale for allowing these residuals to covary before refitting.
- For an equality constraint, the [score test](https://search.r-project.org/CRAN/refmans/lavaan/html/lavTestScore.html) examines releasing one parameter while keeping the remaining constraints. In M2 it tests whether `nervous` needs its own loading. For two parameters sharing a label, either release gives the same test, so only the second appears. For three or more, the report lists each identifiable release.

#### Compare models

Use the same observed variables, cases, estimator and mean structure for all models. The analysis uses one group and drops incomplete rows. The report subtracts the model with fewer degrees of freedom from the model with more (M2 − M1 here). For ties, it subtracts the earlier entry from the later one. A negative ΔCFI or positive ΔRMSEA indicates worse fit on that index. Lower AIC or BIC favors a model under that criterion (ML and MLR only).

A [χ² difference test](https://search.r-project.org/CRAN/refmans/lavaan/html/lavTestLRT.html) requires a nested pair. For example, M2 follows from M1 by imposing one equality. ML uses the likelihood ratio, MLR uses the Satorra–Bentler (2001) correction and WLSMV uses the Satorra (2000) scaled and shifted test. Subtracting the two corrected χ² values gives an invalid test. If nesting cannot be established or the correction is invalid, compare fit indices and examine the constraints.

#### Repeated measures and higher-order invariance

Open **Custom models and diagnostics (SEM) → Invariance, MIMIC and latent interactions**. These four analyses require complete individual records. Clear the sample moments field. Select columns and click **Generate model**, then review the single object in **Models (JSON array)**. The analysis uses this JSON.

- **Longitudinal measurement invariance** (`longitudinal`). For two or more waves, keep all measurements of a participant on one row. Give each wave its own columns, reuse factor names and pair at least three items per factor in the same order. A joint model estimates factor correlations and residual covariances between repeated measurements of each item. Choose ML or MLR for continuous items. WLSMV uses Theta with matching categories across waves. The multigroup CFA anchor rules apply. Use `reference` to set the reference wave (default first) and `release` to name a column at another wave.
- **Second-order measurement invariance** (`secondOrderInvariance`). Specify at least three first-order factors with two or more items each. Use ML or MLR for continuous items. For ordinal items, WLSMV uses Theta parameterization. A separate threshold test requires at least three shared thresholds on an item. With any binary item, the first test after the configural model jointly constrains thresholds, first-order loadings and item intercepts. It precedes the test of second-order loadings. Supply `group` and optionally `referenceGroup`. At each level, test item constraints before first-order factor constraints. The last two steps constrain item residual variances and factor disturbance variances. In `release`, use the item or first-order factor name and a nonreference group. Each factor needs at least two anchors at each level. The first indicator with a shared loading in every group sets the scale.

For both designs, check the change in fit at each step. Interpret latent mean contrasts under full or partial scalar invariance. Standardization uses the corresponding factor SD at the reference wave or in the reference group.

In this two-wave example, only the intercept of the third posttest item can differ at the scalar step.

```json
[
  {
    "kind": "longitudinal",
    "waves": { "pre": { "F": ["a1", "a2", "a3"] }, "post": { "F": ["b1", "b2", "b3"] } },
    "reference": "pre",
    "release": [{ "item": "b3", "parameter": "intercept" }]
  }
]
```

#### MIMIC and differential item functioning

Use `"kind": "mimic"` to test whether a covariate predicts an item at the same latent trait level (uniform DIF). All variables in `causes` predict each factor. Assign at least three items per factor and retain at least one anchor without a direct effect for each factor and covariate. Covariates can correlate, as can factor disturbances. ML and MLR use continuous items. WLSMV treats every item as ordinal and estimates direct effects on the underlying Delta response scale. Covariates enter as continuous variables. WLSMV uses the observed variance for a binary covariate with equal counts. The builder connects each selected cause to each selected DIF item. Edit `dif` in the JSON to keep specific pairs.

In HS1939, the model below tests the direct effect of x1 on x5, using x4 and x6 as anchors. For multiple direct effects, check the joint test and Holm-adjusted item tests. Interpretation depends on the anchors.

```json
[
  {
    "kind": "mimic",
    "estimator": "ML",
    "factors": { "text": ["x4", "x5", "x6"] },
    "causes": ["x1"],
    "dif": [{ "item": "x5", "cause": "x1" }]
  }
]
```

#### Latent interactions and moderated mediation

Use `"kind": "interaction"` with one group of continuous observations and MLR (default) or ML. Define latent predictor X and moderator W in `factors`. Each factor needs three or more indicators. Match the interacting factors’ items in order, with the same number in each. The model centers the items, multiplies each pair and centers the products. The first product loading is fixed at 1 and the rest are free.

- For simple slopes, set `predictor`, `moderator` and `outcome`. Select an observed outcome in the form or define a latent outcome in the JSON. Set `values` in centered moderator marker units. The default −1, 0 and 1 correspond to one unit below the mean, the mean and one unit above.
- With `mediator`, `"stage": "first"` (default) moderates X → M. The mediator can be a column or a factor. For `"stage": "second"`, define a latent mediator and pair its indicators with W’s to moderate M → Y.
- Read the conditional indirect effect at each moderator value. The index of moderated mediation gives its change per unit increase in W. Delta-method intervals account for parameter covariance, treating the constructed products as observed indicators.

#### Second-order CFA, bifactor and method factors

Open **Custom models and diagnostics (SEM) → Build a measurement model**. Choose the model and estimator, then assign items to factors. Click **Generate model**, review **Models (JSON array)** and calculate. Generation replaces the JSON. The analysis uses the JSON, so regenerate it after editing the form. Fit one model with a `kind` field at a time.

These models use one group and complete rows. Choose ML or MLR for continuous items, WLSMV for all ordinal items or ML for sample moments. Assign each item to one trait or specific factor. Use distinct names for items, traits, methods and the general factor. The model fixes each factor variance at 1. For first-order factors predicted by a second-order factor, it fixes the disturbance variance at 1. Check local identification, residual variances and fit before interpreting the factors.

| Model                         | What to specify                                                                                                                                                                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| First-order CFA               | Allow traits to correlate. Use at least three items for a single trait or at least two per trait for multiple traits.                                                                                                                                                          |
| Second-order CFA              | Use at least three first-order factors with at least two items each. The second-order factor predicts them. Its effect on an item passes through the first-order factor.                                                                                                       |
| Bifactor                      | Use at least three specific factors with at least three items each. Every item also loads directly on the general factor. All factors are mutually orthogonal.                                                                                                                 |
| Method factors                | Assign at least three items per method, for example items that originally had negative wording. Items can have at most one method. Methods are orthogonal to one another and to the correlated traits.                                                                         |
| Multitrait–multimethod (MTMM) | Use at least three traits and three methods. Assign every item to one method. Include each trait under each method, for example self, parent and teacher ratings of each trait. Traits can correlate with traits and methods with methods. Trait–method correlations are zero. |

For **HS1939**, assign `x1`–`x3`, `x4`–`x6` and `x7`–`x9` to three factors. With ML, both first-order and second-order CFA give χ²(24) = 85.306 on 301 cases. Three higher-order paths can reproduce the three factor correlations here, so fit alone cannot distinguish the models.

With [MTMM](https://pmc.ncbi.nlm.nih.gov/articles/PMC5965564/), check that the design lets the model separate method effects from trait differences. A method covering exactly the same items as a trait can make the two indistinguishable.

#### Which score can I interpret?

First [align item directions](variables.md#scale-scoring). The total counts each item once. A subscale uses only its assigned items. Reliability and validity require a proper, locally identified solution.

- **Composite reliability (CR)** divides the variance attributable to substantive factors by the model-implied variance of an unweighted sum of standardized items. Method effects and residual covariances contribute to the denominator. Raw CR uses original item units. With WLSMV, results describe the continuous responses underlying the categories. They do not estimate reliability for a sum of category codes.
- **Bifactor indices** separate sources of reliable variation. CR counts general and specific factors together. Hierarchical omega (ωH) gives the general factor’s share of total score variance. Subscale ωHS gives the specific factor’s share of that subscale’s variance. ECV and I-ECV give the general factor’s share of common variance across the scale and within each item. PUC is the proportion of item pairs without a shared specific factor. Correlated residuals rule out this PUC interpretation. See [Rodriguez, Reise & Haviland (2016)](https://doi.org/10.1037/met0000045).
- **Construct replicability (H)** summarizes a factor’s own standardized loadings. For the second-order factor, its indicators are the first-order factors. H is omitted with method factors or correlated residuals. **Factor score determinacy (FD)** is the model-implied correlation of a factor with its regression score based on all indicators.
- **Average variance extracted (AVE)** is the mean squared standardized loading. **[HTMT](https://rdrr.io/cran/semTools/man/htmt.html)** uses absolute sample correlations. It divides the mean between-trait correlation by the geometric mean of the two within-trait means. WLSMV uses polychoric correlations. These indices apply to first-order item sets in the CFA and second-order models. Shared residuals can raise item correlations independently of the trait.

For example, use the A, C and E scales in **bfi** as three specific factors with five items each. Reverse A1, C4, C5, E1 and E2 using 7 − x. Treat the six levels as continuous and fit the bifactor model with ML. Across 2,563 complete cases, standardized total CR is .852 and ωH is .601. The specific factors account for about 25.1% of total score variance. Interpreting the entire reliable part as one general trait would overstate its contribution.

With individual records, request 100–10,000 bootstrap draws for 95% percentile intervals for standardized CR and, where applicable, AVE and HTMT. The model is refitted on each resampled set of complete rows. Check for lost categories, unsuccessful fits, improper or unidentified solutions and undefined statistics. All intervals use the same draws and require at least 90% usable draws.

#### ESEM and bifactor-ESEM

In **Custom models and diagnostics (SEM) → Build a measurement model**, select one block of continuous indicators and optionally a separate continuous outcome. ML or MLR fits all loadings and the regression of the outcome on all factors in one model. The outcome contributes to model fit. Only the indicators determine the rotation.

- For [ESEM](https://doi.org/10.1080/10705510903008204), specify at least two factors. Varimax seeks a simple pattern across all factors.
- For [bifactor-ESEM](https://doi.org/10.1007/s11336-011-9218-4), count the general factor in the total of at least three. Bi-quartimin seeks simplicity among specific factors, leaving the general factor out of that criterion. Items may cross-load on several specific factors.

Both rotations use Kaiser normalization and orthogonal unit-variance factors. Interpret slopes in outcome units per factor SD. Delta-method standard errors account for the rotation locally. They do not capture switching between competing rotation optima. Check the loading pattern before naming factors or comparing slopes.

For **HS1939**, use `x1`–`x8` as indicators, `x9` as the outcome and three factors with ML. Both rotations give χ²(12) = 22.897. The slopes change because each rotation defines the factors differently.

### Latent profile analysis (LPA)

Use one row per participant and select 2 to 30 continuous indicators, such as `Speed`, `Attention` and `Memory` in `NeuroCog`. The default standardizes indicators and compares one to four classes. Compare AIC, BIC, class sizes and mean profiles on the same sample and scale. Class numbers follow the means of the first indicator and have no intrinsic ranking.

Inspect posterior probabilities and check whether multiple starts recover the same solution. Each start for a multiclass model allows up to 500 EM iterations, followed by up to 250 more for the best valid solution. Try more starts or another seed if solutions vary.

Choose **Download posterior probabilities** before changing methods or rerunning the analysis. The CSV identifies rows by their position in the filtered data, starting at 1. Match by row number because incomplete cases can leave gaps. To export in the original table order, select a unique, nonempty ID and review the preview. The Excel file includes IDs and leaves excluded rows blank.
