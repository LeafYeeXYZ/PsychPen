[User guide](README.md) · [简体中文](zh-CN/basic-statistics.md)

# Counts, differences and assumptions

Import the [statistics practice data](methods.md). It contains two groups, three grades and three measurements per participant.

## Counts and proportions

Choose **Grade** for a one-way frequency table. To compare pass rates across groups, use Group for rows and PassedAgain for columns. Include the table margins when checking the expected counts. A 2 × 2 table also provides a two-sided Fisher exact test.

For two observations of the same people, select PassedFirst and PassedAgain in McNemar’s test. The discordant pairs determine the comparison.

## Compare means

- Use the one-sample t test to compare Pretest with a reference value such as 65.
- Use an independent t test to compare Posttest between groups. Choose Welch when allowing unequal variances.
- For a paired test, select Posttest first and Pretest second. A positive mean difference then indicates an increase.

Read the estimated difference, the interval and the number of observations together. In paired analyses the number of complete pairs matters.

## Compare ranks

Use Mann–Whitney for two independent groups or Kruskal–Wallis for several. For repeated measurements use Wilcoxon signed ranks for two occasions or Friedman for several. With different distribution shapes a rank difference need not reflect only a shift in the median.

## Inspect assumptions

Use Shapiro–Wilk or the corrected Kolmogorov–Smirnov test alongside a histogram or Q–Q plot. For Levene’s test specify a grouping variable and the measure of center.
