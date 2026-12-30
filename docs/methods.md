[User guide](README.md) · [中文](zh-CN/methods.md)

# Statistical methods and examples

For **Multilevel and longitudinal data** and **Latent profiles**, choose **Example data → Simulated data** in English. For **Statistics practice**, run `node scripts/practice.ts --en > classroom.csv` from the [project root](https://github.com/LeafYeeXYZ/PsychPen) with Node.js 24.22 or later, then import `classroom.csv`.

**Statistics practice** has 240 simulated records across three grades, two groups and three waves. A pass is 1 and a fail is 0. Motivation and Efficacy each average four items scored from 1 to 5.

## Descriptives

### Descriptive statistics

Choose numeric columns or a value and a group column. Select the statistics to report.

**Statistics practice.** Compare the counts, means, SDs and ranges of Motivation, Efficacy and Engagement.

### Frequencies and χ² goodness of fit

Choose a category column. Supply counts for aggregated data. For goodness of fit, select equal proportions or enter expected weights.

**Statistics practice.** Test whether the three Grade categories are equally frequent.

### Crosstabs and χ² test of independence

Choose row and column categories. Add counts for aggregated data. A 2 × 2 table includes a two-sided Fisher exact test.

**Statistics practice.** Put Group in rows and PassedAgain in columns to compare pass rates.

### McNemar’s test

Select two binary measurements of the same people, both coded the same way.

**Statistics practice.** Select PassedFirst and PassedAgain to compare pass rates for the same students.

## t-tests

### One-sample t-test

Choose a numeric column with at least two observations. Enter the hypothesized mean, alternative and alpha.

**Statistics practice.** Test the Pretest mean against 65 using a two-sided test.

### Independent-samples t-test

Choose a numeric outcome and two groups with at least two values each. Check the subtraction order, hypothesized difference, alternative and alpha.

**Statistics practice.** Compare mean Posttest by Group assuming equal variances.

### Paired-samples t-test

Select A and B for the same people. Specify the hypothesized difference A − B, alternative and alpha. Use at least two complete pairs.

**Statistics practice.** Select Posttest followed by Pretest to test the mean change against zero.

### Welch’s t-test

Choose a numeric outcome and two groups with at least two values each. Check the order of subtraction, hypothesized difference, alternative and alpha. Welch allows unequal variances.

**Statistics practice.** Compare mean Posttest by Group allowing unequal variances.

## ANOVA

### One-way ANOVA

Select a numeric outcome and a factor with two or more groups. Choose any post hoc tests. Unequal group sizes use Tukey–Kramer for Tukey comparisons.

**Statistics practice.** Compare Posttest across Grade and select Tukey for pairwise comparisons.

### Welch’s ANOVA

Choose a numeric outcome and group column for Welch’s omnibus test and Games–Howell comparisons.

**Statistics practice.** Compare mean Posttest across Grade allowing unequal variances.

### Repeated-measures ANOVA

Select at least two measurements in order. Use at least two complete rows. Choose optional post hoc tests.

**Statistics practice.** Compare the means of Pretest, Midtest and Posttest in that order.

### Two-way ANOVA

Choose an outcome and two between-subjects factors. Include observations for each combination to estimate main, interaction and simple effects.

**Statistics practice.** Use Posttest as the outcome and Grade and Group as factors.

### Mixed ANOVA

Use one row per person. Select a group column and at least two measurements in time order.

**Statistics practice.** Compare Pretest, Midtest and Posttest by Group and inspect the time-by-group interaction.

## ANCOVA / MANOVA

### Analysis of covariance (ANCOVA)

Choose an outcome, group and numeric covariates. Check the group-by-covariate interaction before interpreting adjusted means.

**Statistics practice.** Compare adjusted Posttest means by Group with Pretest as the covariate.

### Multivariate ANOVA (MANOVA)

Choose multiple outcomes and a group. Add covariates for MANCOVA.

**Statistics practice.** Compare Posttest and Engagement jointly across Group.

## Rank tests

### Mann–Whitney U test

Choose a numeric outcome, two groups and a test direction.

**Statistics practice.** Compare Posttest ranks by Group.

### Wilcoxon signed-rank test

Select two paired columns in subtraction order and specify the alternative.

**Statistics practice.** Pair Pretest and Posttest and examine the signed ranks of the differences.

### Kruskal–Wallis H test

Choose a numeric outcome and a factor with at least three groups. Select a correction for pairwise tests.

**Statistics practice.** Compare Posttest ranks across the three Grade categories.

### Friedman test

Select at least three measurements of the same people in order. Choose a correction for pairwise tests.

**Statistics practice.** Compare the within-student ranks of Pretest, Midtest and Posttest.

## Assumptions

### Shapiro–Wilk test

Select one or more numeric columns, or one with a group column. Use 3–5,000 valid values per test.

**Statistics practice.** Check Pretest and Posttest separately for departures from normality.

### Kolmogorov–Smirnov test

Select numeric columns or one grouped column. Each test needs at least five observations with variation. The test uses the Lilliefors correction.

**Statistics practice.** Inspect the Lilliefors results for Pretest and Posttest.

### Kurtosis and skewness tests

Select numeric columns or one grouped column. Each test needs at least four observations with variation to estimate skewness, excess kurtosis, z and p.

**Statistics practice.** Compare skewness and kurtosis for Pretest and Posttest.

### Levene’s test

Choose at least two numeric columns or one outcome by group. Use at least two values per sample. Center on the mean or median.

**Statistics practice.** Test equal Posttest variances across Group using group medians.

## Correlation

### Pearson correlation

Choose at least two numeric columns and set alpha. The matrix uses complete rows across columns. Tests need three rows and intervals need four.

**Statistics practice.** Correlate Motivation, Efficacy and Engagement and apply the Holm correction.

### Spearman rank correlation

Select at least two columns with numeric ranks or ordered scores for a correlation matrix and two-sided tests.

**Statistics practice.** Compute rank correlations for Motivation, Efficacy and Engagement with Holm correction.

### Partial correlations

Choose at least two variables to correlate, then separate numeric control variables.

**Statistics practice.** Control for Pretest and inspect partial correlations of Motivation, Efficacy and Engagement.

### Compare correlations

Select two numeric variables and a group column with two independent groups.

**Statistics practice.** Compare the Motivation–Engagement correlation across Group.

## Regression

### Logistic regression

Choose a categorical outcome and predictors. Specify the event for binary outcomes. Ordered categories follow numeric order. Multinomial models use the first observed group as reference.

**Statistics practice.** Predict PassedAgain from Pretest and Motivation with 1 as the event.

### ROC curve

Select a binary outcome and numeric score. Specify the event, direction of positive predictions and an optional threshold.

**Statistics practice.** Use Midtest to distinguish PassedAgain cases, with 1 as the event.

### Simple linear regression

Select distinct numeric X and Y columns with variation in both. Use at least three complete rows.

**Statistics practice.** Predict Posttest from Pretest.

### Multiple linear regression

Select predictors and an outcome. Enter all predictors together, add them in selection order or select a forward, backward or bidirectional search.

**Statistics practice.** Enter Pretest, Motivation and Efficacy together to predict Posttest.

### Hierarchical regression

Choose an outcome. Add a block for each set of new predictors and reorder the blocks with the arrows.

**Statistics practice.** Predict Posttest from Pretest, then add Motivation and Efficacy and inspect the change in R².

## Mediation

### Simple mediation

Choose distinct columns for X, mediator M and outcome Y. Use at least four complete rows and 100–100,000 bootstrap draws (default 5,000).

**Statistics practice.** Test the indirect effect of Support on Engagement through Motivation with 1,000 resamples and seed 2026.

### Multiple mediation

Choose X, Y and mediators. For a serial model, select mediators in path order. Add controls or a grouping variable as needed.

**Statistics practice.** Use Motivation and Efficacy as parallel mediators between Support and Engagement, with 1,000 resamples and seed 2026.

### Moderation

Select X, Y and moderator W. Choose a reference for categorical W or specify original-scale probes for continuous W. Inspect the interaction and Johnson–Neyman intervals.

**Statistics practice.** Predict Engagement from Motivation and compare slopes at different levels of Support.

### Moderated mediation

Choose X, M, Y and continuous or binary W. Select the moderated stage, probes, bootstrap draws and seed. Review the index of moderated mediation and its interval.

**Statistics practice.** Let Efficacy moderate the Support–Motivation path in the mediation model for Engagement. Use 1,000 resamples and seed 2026.

## Mixed models

### Multilevel linear model (HLM)

Choose a cluster ID and continuous outcome for the null model. Add within- and between-cluster predictors, cluster factors, random slopes or cross-level interactions.

**Multilevel and longitudinal data.** Group observations by Subject and predict Performance from within-person Engagement.

### Linear mixed model (LMM)

Use one row per observation. Select subject ID, numeric time and a continuous outcome. Options include a time-by-group interaction, random slopes and AR(1) errors.

**Multilevel and longitudinal data.** Model Performance by Subject, Time and Group with Control as the reference group.

## Agreement

### Intraclass correlation (ICC)

Use one row per subject and select at least two numeric rating columns.

**Statistics practice.** Compare the ratings of RaterA and RaterB.

### Cohen’s kappa

Select two categorical ratings. Weighted kappa needs ordered numeric codes.

**Statistics practice.** Assess agreement between ClassA and ClassB.

## Reliability

### Item analysis

Choose items from one subscale. Set score bounds and mark items that still need reversing.

**Statistics practice.** Use Motivation1 through Motivation4 with scores ranging from 1 to 5.

### Test–retest or parallel forms

Select scores from two occasions or parallel forms. Each group needs at least two complete pairs.

**Statistics practice.** Select Pretest and Posttest to estimate the correlation between occasions.

### Split-half reliability

Select equal numbers of distinct items for each half. Choose a group column for separate estimates.

**Statistics practice.** Put Motivation1 and Motivation3 in one half and Motivation2 and Motivation4 in the other.

### Internal consistency

Select at least two items. Alpha runs by default. Enable omega and specify a factor count if needed. Use one factor for a unidimensional scale.

**Statistics practice.** Check internal consistency for Motivation1 through Motivation4.

## Latent models

### Exploratory factor analysis (EFA)

Select item columns, item type, extraction and rotation. Leave the factor count blank for parallel analysis or compare candidate models.

**Statistics practice.** Extract two factors from the four Motivation and four Efficacy items with seed 2026.

### Confirmatory factor analysis (CFA)

Name factors and assign indicators. Choose an estimator and missing-data method. Review CR, AVE and HTMT or test measurement invariance. Scalar invariance permits latent mean comparisons.

**Statistics practice.** Assign Motivation1–Motivation4 to F1 and Efficacy1–Efficacy4 to F2.

### Path analysis and SEM

Specify each outcome and its predictors. Add latent variables and indicators as needed. Options include residual correlations, indirect effects, group differences and ML bootstrapping.

**Statistics practice.** Predict Motivation from Support, then Engagement from Motivation and Support.

### Latent profile analysis (LPA)

Select at least two continuous indicators. Compare class counts using Gaussian mixtures. Inspect class sizes, posterior probabilities, replicated likelihoods and profiles.

**Latent profiles.** Use Motivation and Efficacy as profile indicators.
