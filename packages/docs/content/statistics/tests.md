# Hypothesis tests

## Assumptions

Test normality separately for each numeric column or by group for a single column. Each sample must have nonzero variance. A [histogram or Q–Q plot](../plots.md#distribution) shows the pattern of departures from normality.

### Shapiro–Wilk test

Each sample requires 3 to 5,000 observations. The p-value for W is exact for three observations and [approximate](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/shapiro.test.html) for larger samples.

[API · `shapiroWilk`](https://psychpen.leaf.place/docs/api/functions/tests.shapiroWilk/)

### Kolmogorov–Smirnov test

The Lilliefors correction accounts for estimating both normal distribution parameters from the sample. Each sample requires at least five observations. The p-value approximation follows [nortest::lillie.test](https://rdrr.io/cran/nortest/man/lillie.test.html).

[API · `kolmogorovSmirnov`](https://psychpen.leaf.place/docs/api/functions/tests.kolmogorovSmirnov/)

### Kurtosis and skewness tests

Separate two-sided z tests assess whether excess kurtosis and skewness differ from zero. Each sample requires at least four observations.

[API · `skewnessTest`](https://psychpen.leaf.place/docs/api/functions/tests.skewnessTest/) · [API · `kurtosisTest`](https://psychpen.leaf.place/docs/api/functions/tests.kurtosisTest/)

### Levene’s test

Compare variances across two or more independent samples using absolute deviations from each group’s mean or median. Supply one column per sample or a numeric column and a grouping variable. Each group needs at least two observations.

[API · `levene`](https://psychpen.leaf.place/docs/api/functions/tests.levene/)

## Z and variance tests

### One-sample Z test

Test a population mean against a specified value using the known population SD. For an SD estimated from the sample, use the [one-sample t-test](#one-sample-t-test).

[API · `oneSampleZTest`](https://psychpen.leaf.place/docs/api/functions/psychpen.oneSampleZTest/)

### Independent-samples Z test

Compare two independent means using known population SDs in the displayed group order. The difference is the first mean minus the second, with a null difference of zero by default.

[API · `independentZTest`](https://psychpen.leaf.place/docs/api/functions/psychpen.independentZTest/)

### One-sample variance test

Use independent observations from a normal population. For a target SD of 5, enter a null variance of 25. The χ² interval also refers to the variance.

[API · `varianceTest`](https://psychpen.leaf.place/docs/api/functions/psychpen.varianceTest/)

### Variance ratio F test

Use two independent normal samples. The first variance is the numerator and the second is the denominator. A null ratio of 1 tests equality. The [F test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/var.test.html) is sensitive to departures from normality. A median-centered [Levene test](#levenes-test) is an alternative.

[API · `varianceRatioTest`](https://psychpen.leaf.place/docs/api/functions/psychpen.varianceRatioTest/)

## t-tests

Tests are two-sided by default. For a one-sided test, the left and right tails correspond to values below and above the null value, respectively. The p-value and the [interval for the mean or difference](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/t.test.html) follow the same direction.

The [standardized difference](../tools.md#effect-size-calculator) subtracts the null value before dividing by the SD. Its interval is always two-sided. Welch’s test gives only a point estimate of d using the pooled SD.

### Permutation tests

Choose a permutation test in the independent or paired t-test or [Pearson correlation](regression.md#pearson-correlation). After accounting for the null difference, independent samples require exchangeable group labels and paired samples require exchangeability within each pair. Two-sided tests compare absolute departures from the null.

Automatic mode enumerates up to 1,000,000 arrangements. Above that it draws 9,999 random permutations by default. The [random permutation p-value](https://doi.org/10.1007/s11749-017-0571-1) includes the observed arrangement, so the smallest possible value at the default is .0001.

### One-sample t-test

Test a population mean against a specified value. The numeric column must contain at least two observations with positive sample variance. The confidence interval estimates the population mean.

[API · `oneSampleTTest`](https://psychpen.leaf.place/docs/api/functions/tests.oneSampleTTest/)

### Independent-samples t-test

Assuming equal population variances, the test pools the sample variances to estimate the standard error of the mean difference. Supply a numeric outcome and a grouping column with at least two observations per group. The difference is the first mean minus the second.

[API · `independentTTest`](https://psychpen.leaf.place/docs/api/functions/tests.independentTTest/) · [API · `independentPermutationTest`](https://psychpen.leaf.place/docs/api/functions/psychpen.independentPermutationTest/)

### Paired-samples t-test

Test the mean paired difference against a specified value. Use one row per person and one column per measurement. The test requires at least two complete pairs whose differences vary.

Differences are the first column minus the second. With posttest first and pretest second, a positive difference indicates an increase.

[API · `pairedTTest`](https://psychpen.leaf.place/docs/api/functions/tests.pairedTTest/) · [API · `pairedPermutationTest`](https://psychpen.leaf.place/docs/api/functions/psychpen.pairedPermutationTest/)

### Welch’s t-test

Welch’s test estimates the two group variances separately and uses the Welch–Satterthwaite approximation for degrees of freedom. The data layout, sample size requirements and difference direction match the [independent-samples t-test](#independent-samples-t-test).

[API · `welchTTest`](https://psychpen.leaf.place/docs/api/functions/tests.welchTTest/)

## Rank tests

Mann–Whitney and Wilcoxon tests support one- and two-sided alternatives. Ties receive average ranks, which the exact tests retain. A positive rank-biserial correlation means that values in A tend to be higher than in B.

Kruskal–Wallis and Friedman pairwise comparisons support Holm, Bonferroni or Benjamini–Hochberg adjustment. Untestable pairs appear as “—” and still count toward the planned comparisons.

### Mood’s median test

Compare the proportions above the pooled median in two or more independent groups using Pearson’s χ² without continuity correction. Values equal to the median count toward the lower category by default. They can also count toward the upper category or be excluded.

[API · `medianTest`](https://psychpen.leaf.place/docs/api/functions/psychpen.medianTest/)

### Two-sample Kolmogorov–Smirnov test

Compare two independent distributions. Two-sided D is the largest absolute difference between the empirical cumulative distribution functions. The one-sided alternative `greater` means a larger cumulative proportion in the first group, corresponding to lower scores.

The test uses [exact probabilities](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/ks.test.html) when the product of group sizes is below 10,000 and an asymptotic approximation otherwise. Many ties can affect the approximation.

[API · `twoSampleKS`](https://psychpen.leaf.place/docs/api/functions/psychpen.twoSampleKS/)

### Mann–Whitney U test

Compare two independent groups. U refers to the first group, A. If both groups have fewer than 50 observations, the exact p-value uses the distribution of rank sums for fixed group sizes. Larger samples use a normal approximation with continuity correction.

[API · `mannWhitney`](https://psychpen.leaf.place/docs/api/functions/ranks.mannWhitney/)

### Sign test

Compare one column with a fixed value or two paired columns with each other. Only complete records contribute, with zero differences counted separately. The test and interval refer to the positive fraction among nonzero differences, with a null proportion of 0.5. No test is possible if all differences are zero.

[API · `signTest`](https://psychpen.leaf.place/docs/api/functions/psychpen.signTest/)

### Wilcoxon signed-rank test

Paired differences A − B are rounded to 12 significant digits. After dropping zeros, the test ranks absolute differences. V is the sum of positive ranks.

With fewer than 50 nonzero differences, the exact p-value uses all sign combinations. Larger samples use a normal approximation with continuity correction. When comparing with [R’s wilcox.test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/wilcox.test.html), rounding can affect zeros and ties.

[API · `wilcoxon`](https://psychpen.leaf.place/docs/api/functions/ranks.wilcoxon/)

### Kruskal–Wallis H test

The [Kruskal–Wallis test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/kruskal.test.html) ranks observations across three or more independent groups. It reports rank ε² and uses Mann–Whitney U tests for pairwise comparisons.

[API · `kruskalWallis`](https://psychpen.leaf.place/docs/api/functions/ranks.kruskalWallis/)

### Friedman test

Compare three or more measurements on the same participants, with one column per occasion. The [Friedman test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/friedman.test.html) ranks conditions within each participant using complete rows. It reports Kendall’s W and uses Wilcoxon signed-rank tests for pairwise comparisons.

If columns represent raters and rows represent targets, [Kendall’s W](reliability.md#kendalls-w) ranks targets within each rater.

[API · `friedman`](https://psychpen.leaf.place/docs/api/functions/ranks.friedman/)
