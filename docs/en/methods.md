[User guide](README.md) · [中文](../methods.md)

# Statistical methods and examples

In Data, use the arrow beside **Open example** to select the dataset named below. Use English when opening the example so the column names match. Each entry lists the method ID and the settings used to reproduce the analysis.

**Statistics practice** has 240 simulated records across three grades, two groups and three waves. A pass is 1 and a fail is 0. Motivation and Efficacy each average four items scored from 1 to 5.

## Descriptives

### Descriptive statistics

Choose numeric columns or a value and a group column. Select the statistics to report.

Statistics practice · `DESCRIPTION` · `{"variables":["Motivation","Efficacy","Engagement"],"statistic":["count","mean","std","min","max"]}`

### Frequencies and χ² goodness of fit

Choose a category column. Supply counts for aggregated data. For goodness of fit, select equal proportions or enter expected weights.

Statistics practice · `FREQUENCY` · `{"variable":"Grade","kind":"uniform"}`

### Crosstabs and χ² test of independence

Choose row and column categories. Add counts for aggregated data. A 2 × 2 table includes a two-sided Fisher exact test.

Statistics practice · `CROSS_TAB` · `{"row":"Group","column":"PassedAgain"}`

### McNemar’s test

Select two binary measurements of the same people, both coded the same way.

Statistics practice · `MCNEMAR` · `{"variables":["PassedFirst","PassedAgain"]}`

## t-tests

### One-sample t-test

Choose a numeric column with at least two observations. Enter the hypothesized mean, alternative and alpha.

Statistics practice · `ONE_SAMPLE_T_TEST` · `{"alpha":0.05,"alternative":"two.sided","expect":65,"variable":"Pretest"}`

### Independent-samples t-test

Choose a numeric outcome and two groups with at least two values each. Check the subtraction order, hypothesized difference, alternative and alpha.

Statistics practice · `TWO_SAMPLE_T_TEST` · `{"alpha":0.05,"alternative":"two.sided","expect":0,"dataVar":"Posttest","groupVar":"Group"}`

### Paired-samples t-test

Select A and B for the same people. Specify the hypothesized difference A − B, alternative and alpha. Use at least two complete pairs.

Statistics practice · `PEER_SAMPLE_T_TEST` · `{"alpha":0.05,"alternative":"two.sided","expect":0,"variable1":"Posttest","variable2":"Pretest"}`

### Welch’s t-test

Choose a numeric outcome and two groups with at least two values each. Check the order of subtraction, hypothesized difference, alternative and alpha. Welch allows unequal variances.

Statistics practice · `WELCH_T_TEST` · `{"alpha":0.05,"alternative":"two.sided","expect":0,"dataVar":"Posttest","groupVar":"Group"}`

## ANOVA

### One-way ANOVA

Select a numeric outcome and a factor with two or more groups. Choose any post hoc tests. Unequal group sizes use Tukey–Kramer for Tukey comparisons.

Statistics practice · `ONE_WAY_ANOVA` · `{"value":"Posttest","group":"Grade","method":["Tukey"]}`

### Welch’s ANOVA

Choose a numeric outcome and group column for Welch’s omnibus test and Games–Howell comparisons.

Statistics practice · `WELCH_ANOVA` · `{"value":"Posttest","group":"Grade"}`

### Repeated-measures ANOVA

Select at least two measurements in order. Use at least two complete rows. Choose optional post hoc tests.

Statistics practice · `PEER_ANOVA` · `{"value":["Pretest","Midtest","Posttest"]}`

### Two-way ANOVA

Choose an outcome and two between-subjects factors. Include observations for each combination to estimate main, interaction and simple effects.

Statistics practice · `TWO_WAY_ANOVA` · `{"value":"Posttest","factorA":"Grade","factorB":"Group"}`

### Mixed ANOVA

Use one row per person. Select a group column and at least two measurements in time order.

Statistics practice · `MIXED_ANOVA` · `{"variables":["Pretest","Midtest","Posttest"],"group":"Group"}`

## ANCOVA / MANOVA

### Analysis of covariance (ANCOVA)

Choose an outcome, group and numeric covariates. Check the group-by-covariate interaction before interpreting adjusted means.

Statistics practice · `ANCOVA` · `{"value":"Posttest","group":"Group","controls":["Pretest"]}`

### Multivariate ANOVA (MANOVA)

Choose multiple outcomes and a group. Add covariates for MANCOVA.

Statistics practice · `MANOVA` · `{"variables":["Posttest","Engagement"],"group":"Group"}`

## Rank tests

### Mann–Whitney U test

Choose a numeric outcome, two groups and a test direction.

Statistics practice · `MANN_WHITNEY` · `{"value":"Posttest","group":"Group"}`

### Wilcoxon signed-rank test

Select two paired columns in subtraction order and specify the alternative.

Statistics practice · `WILCOXON` · `{"variables":["Pretest","Posttest"]}`

### Kruskal–Wallis H test

Choose a numeric outcome and a factor with at least three groups. Select a correction for pairwise tests.

Statistics practice · `KRUSKAL_WALLIS` · `{"value":"Posttest","group":"Grade"}`

### Friedman test

Select at least three measurements of the same people in order. Choose a correction for pairwise tests.

Statistics practice · `FRIEDMAN` · `{"variables":["Pretest","Midtest","Posttest"]}`

## Assumptions

### Shapiro–Wilk test

Select one or more numeric columns, or one with a group column. Use 3–5,000 valid values per test.

Statistics practice · `SHAPIRO` · `{"variables":["Pretest","Posttest"]}`

### Kolmogorov–Smirnov test

Select numeric columns or one grouped column. Each test needs at least five observations with variation. The test uses the Lilliefors correction.

Statistics practice · `KOLMOGOROV_SMIRNOV_TEST` · `{"variables":["Pretest","Posttest"]}`

### Kurtosis and skewness tests

Select numeric columns or one grouped column. Each test needs at least four observations with variation to estimate skewness, excess kurtosis, z and p.

Statistics practice · `KURTOSIS_SKEWNESS` · `{"variables":["Pretest","Posttest"]}`

### Levene’s test

Choose at least two numeric columns or one outcome by group. Use at least two values per sample. Center on the mean or median.

Statistics practice · `LEVENE_TEST` · `{"dataVar":"Posttest","groupVar":"Group","center":"median"}`

## Correlation

### Pearson correlation

Choose at least two numeric columns and set alpha. The matrix uses complete rows across columns. Tests need three rows and intervals need four.

Statistics practice · `PEARSON_CORRELATION_TEST` · `{"variables":["Motivation","Efficacy","Engagement"],"alpha":0.05,"correction":"holm"}`

### Spearman rank correlation

Select at least two columns with numeric ranks or ordered scores for a correlation matrix and two-sided tests.

Statistics practice · `SPEARMAN` · `{"variables":["Motivation","Efficacy","Engagement"],"correction":"holm"}`

### Partial correlations

Choose at least two variables to correlate, then separate numeric control variables.

Statistics practice · `PARTIAL_CORRELATION` · `{"variables":["Motivation","Efficacy","Engagement"],"controls":["Pretest"]}`

### Compare correlations

Select two numeric variables and a group column with two independent groups.

Statistics practice · `CORRELATION_DIFFERENCE` · `{"x":"Motivation","y":"Engagement","group":"Group"}`

## Regression

### Logistic regression

Choose a categorical outcome and predictors. Specify the event for binary outcomes. Ordered categories follow numeric order. Multinomial models use the first observed group as reference.

Statistics practice · `LOGISTIC` · `{"y":"PassedAgain","x":["Pretest","Motivation"],"event":"1"}`

### ROC curve

Select a binary outcome and numeric score. Specify the event, direction of positive predictions and an optional threshold.

Statistics practice · `ROC` · `{"y":"PassedAgain","score":"Midtest","event":"1"}`

### Simple linear regression

Select distinct numeric X and Y columns with variation in both. Use at least three complete rows.

Statistics practice · `ONE_LINEAR_REGRESSION` · `{"independent_var":"Pretest","dependent_var":"Posttest"}`

### Multiple linear regression

Select predictors and an outcome. Enter all predictors together, add them in selection order or select a forward, backward or bidirectional search.

Statistics practice · `MULTI_LINEAR_REGRESSION` · `{"x":["Pretest","Motivation","Efficacy"],"y":"Posttest","method":"standard"}`

### Hierarchical regression

Choose an outcome. Add a block for each set of new predictors and reorder the blocks with the arrows.

Statistics practice · `BLOCK_REGRESSION` · `{"blocks":[["Pretest"],["Motivation","Efficacy"]],"y":"Posttest"}`

## Mediation

### Simple mediation

Choose distinct columns for X, mediator M and outcome Y. Use at least four complete rows and 100–100,000 bootstrap draws (default 5,000).

Statistics practice · `SIMPLE_MEDIATOR_TEST` · `{"x":"Support","m":"Motivation","y":"Engagement","B":1000,"seed":2026}`

### Multiple mediation

Choose X, Y and mediators. For a serial model, select mediators in path order. Add controls or a grouping variable as needed.

Statistics practice · `MULTIPLE_MEDIATION` · `{"x":"Support","mediators":["Motivation","Efficacy"],"model":"parallel","y":"Engagement","B":1000,"seed":2026}`

### Moderation

Select X, Y and moderator W. Choose a reference for categorical W or specify original-scale probes for continuous W. Inspect the interaction and Johnson–Neyman intervals.

Statistics practice · `MODERATION` · `{"x":"Motivation","w":"Support","y":"Engagement","kind":"continuous"}`

### Moderated mediation

Choose X, M, Y and continuous or binary W. Select the moderated stage, probes, bootstrap draws and seed. Review the index of moderated mediation and its interval.

Statistics practice · `MODERATED_MEDIATION` · `{"x":"Support","m":"Motivation","y":"Engagement","w":"Efficacy","stage":"first","B":1000,"seed":2026}`

## Mixed models

### Multilevel linear model (HLM)

Choose a cluster ID and continuous outcome for the null model. Add within- and between-cluster predictors, cluster factors, random slopes or cross-level interactions.

Multilevel and longitudinal data · `MULTILEVEL_MODEL` · `{"cluster":"Subject","within":["Engagement"],"y":"Performance"}`

### Linear mixed model (LMM)

Use one row per observation. Select subject ID, numeric time and a continuous outcome. Options include a time-by-group interaction, random slopes and AR(1) errors.

Multilevel and longitudinal data · `LINEAR_MIXED_MODEL` · `{"subject":"Subject","time":"Time","group":"Group","reference":"Control","y":"Performance"}`

## Agreement

### Intraclass correlation (ICC)

Use one row per subject and select at least two numeric rating columns.

Statistics practice · `ICC` · `{"variables":["RaterA","RaterB"]}`

### Cohen’s kappa

Select two categorical ratings. Weighted kappa needs ordered numeric codes.

Statistics practice · `KAPPA` · `{"variables":["ClassA","ClassB"]}`

## Reliability

### Item analysis

Choose items from one subscale. Set score bounds and mark items that still need reversing.

Statistics practice · `ITEM_ANALYSIS` · `{"variables":["Motivation1","Motivation2","Motivation3","Motivation4"],"lower":1,"upper":5}`

### Test–retest or parallel forms

Select scores from two occasions or parallel forms. Each group needs at least two complete pairs.

Statistics practice · `CORR_RELIABILITY` · `{"variables":["Pretest","Posttest"]}`

### Split-half reliability

Select equal numbers of distinct items for each half. Choose a group column for separate estimates.

Statistics practice · `HALF_RELIABILITY` · `{"variablesA":["Motivation1","Motivation3"],"variablesB":["Motivation2","Motivation4"]}`

### Internal consistency

Select at least two items. Alpha runs by default. Enable omega and specify a factor count if needed. Use one factor for a unidimensional scale.

Statistics practice · `HOMO_RELIABILITY` · `{"variables":["Motivation1","Motivation2","Motivation3","Motivation4"]}`

## Latent models

### Exploratory factor analysis (EFA)

Select item columns, item type, extraction and rotation. Leave the factor count blank for parallel analysis or compare candidate models.

Statistics practice · `EFA` · `{"variables":["Motivation1","Motivation2","Motivation3","Motivation4","Efficacy1","Efficacy2","Efficacy3","Efficacy4"],"factors":2,"seed":2026}`

### Confirmatory factor analysis (CFA)

Name factors and assign indicators. Choose an estimator and missing-data method. Review CR, AVE and HTMT or test measurement invariance. Scalar invariance permits latent mean comparisons.

Statistics practice · `CFA` · `{"factors":[{"name":"F1","items":["Motivation1","Motivation2","Motivation3","Motivation4"]},{"name":"F2","items":["Efficacy1","Efficacy2","Efficacy3","Efficacy4"]}]}`

### Path analysis and SEM

Specify each outcome and its predictors. Add latent variables and indicators as needed. Options include residual correlations, indirect effects, group differences and ML bootstrapping.

Statistics practice · `STRUCTURAL_EQUATION_MODEL` · `{"equations":[{"outcome":"Motivation","predictors":["Support"]},{"outcome":"Engagement","predictors":["Motivation","Support"]}]}`

### Latent profile analysis (LPA)

Select at least two continuous indicators. Compare class counts using Gaussian mixtures. Inspect class sizes, posterior probabilities, replicated likelihoods and profiles.

Latent profiles · `LATENT_PROFILE` · `{"variables":["Motivation","Efficacy"]}`
