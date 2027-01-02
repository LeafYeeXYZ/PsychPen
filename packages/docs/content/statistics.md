# Statistics

Choose a category in **Statistics** or press `/` to search by method, abbreviation or design, such as paired samples, hierarchical regression or `CFA`. Find [summary data analysis](tools.md#summary-data-analysis), the [effect size calculator](tools.md#effect-size-calculator) and [power and sample size](tools.md#power-and-sample-size) in **Tools**.

## Choosing a method

| Research objective                                                                                        | Methods                                                              |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Summarize distributions, compare proportions, analyze contingency tables or assess signal detection       | [Descriptive statistics and frequencies](statistics/descriptives.md) |
| Screen responses, examine missing data and outliers, tabulate correlations or compare demographic groups  | [Questionnaire research](statistics/questionnaires.md)               |
| Check normality or equal variances, compare means, variances or distributions                             | [Hypothesis tests](statistics/tests.md)                              |
| Compare groups or occasions, test interactions, adjust for covariates or analyze several outcomes jointly | [Analysis of variance](statistics/anova.md)                          |
| Estimate associations, predict continuous or categorical outcomes or assess discrimination                | [Correlation and regression](statistics/regression.md)               |
| Reduce dimensions, cluster cases, predict group membership or relate two sets of variables                | [Multivariate analysis](statistics/multivariate.md)                  |
| Analyze students within classes or repeated observations within participants                              | [Multilevel and longitudinal models](statistics/mixed.md)            |
| Estimate indirect effects or test whether effects vary across conditions                                  | [Mediation and moderation](statistics/mediation.md)                  |
| Assess item quality, scale reliability or agreement between raters                                        | [Reliability and agreement](statistics/reliability.md)               |
| Determine the number of factors and explore item loadings                                                 | [Exploratory factor analysis (EFA)](statistics/efa.md)               |
| Test a proposed factor structure or measurement invariance across groups                                  | [Confirmatory factor analysis (CFA)](statistics/cfa.md)              |
| Estimate path effects, compare latent variable models or constrain parameters                             | [Structural equation modeling (SEM)](statistics/sem.md)              |
| Identify latent classes from continuous indicators                                                        | [Latent profile analysis (LPA)](statistics/lpa.md)                   |

## Data and samples

Analyses use rows retained by the [filter](variables.md#filter-rows). Sample sizes can differ across analyses of the same dataset because each method handles missing observations in the selected columns separately.

Paired tests and repeated-measures ANOVA use wide data with one row per participant and one column per occasion. Longitudinal linear mixed models use long data with one row per visit and a shared participant ID across visits. In **Variables**, [reshape longitudinal data](variables.md#reshape-longitudinal-data) or [summarize trials](variables.md#experiment-data).

## Results and reproducibility

- **Significance markers** `*`, `**` and `***` indicate p < .05, p < .01 and p < .001, respectively.
- In **Statistics**, the **random seed** defaults to the local date (YYYYMMDD). To reproduce results across environments, specify the same seed and keep the row order and analysis settings unchanged.
- **Saved results** remain available when switching pages. Switching methods, changing data or filters, or refreshing clears the current result. Items added to a [statistical report](reports.md) are stored separately and can be exported together as Word or Markdown.
