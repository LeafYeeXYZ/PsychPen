[User guide](README.md) · [简体中文](zh-CN/basic-statistics.md)

# Counts, differences and assumptions

## Counts and proportions

Select one categorical variable for a frequency table. To compare proportions across groups, put the grouping variable in rows and the outcome in columns. Compare row percentages and check the expected counts against the table margins. A 2 × 2 table also provides a two-sided Fisher exact test.

For two binary measurements of the same people, use McNemar’s test. Select one column per occasion with the same coding in both. The test compares the counts of participants who changed in each direction.

## Compare means

- **One-sample t test.** Select a numeric variable and enter the reference mean.
- **Independent t test.** Select a numeric outcome and a grouping variable with two independent groups. Choose Welch to allow unequal variances.
- **Paired t test.** Select two measurements in the order you want to subtract them. For change over time, select the later measurement first so a positive difference indicates an increase.

Read the estimated difference, the interval and the number of observations together. In paired analyses the number of complete pairs matters.

## Compare ranks

Use Mann–Whitney for two independent groups or Kruskal–Wallis for several. For repeated measurements use Wilcoxon signed ranks for two occasions or Friedman for several. With different distribution shapes a rank difference need not reflect only a shift in the median.

## Inspect assumptions

Use Shapiro–Wilk or the corrected Kolmogorov–Smirnov test alongside a histogram or Q–Q plot. For Levene’s test specify a grouping variable and the measure of center.
