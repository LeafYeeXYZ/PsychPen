# Plots

## Overview

For repeated measurements, choose **By variable** and arrange columns in horizontal axis order, with one row per participant. To compare a measure across categories, choose **By group** with a grouping column and a numeric column.

- **Group order** follows ascending numeric order or Chinese natural sort order for text. Custom ordering puts selected groups first, leaving the others in their original order.
- **Error bars** show a multiple of the sample SD, one SE or a 95% confidence interval for the mean based on the t distribution with n − 1 degrees of freedom. A single observation has no error bar.
- **View figure data** lists sample sizes, statistics and interval limits. Overlapping points still count toward the summaries.

Figure width defaults to 150 mm and ranges from 80 to 220 mm. Export as SVG with live text and embedded fonts, PNG at 300 or 600 dpi, or as part of a [statistical report](reports.md).

Switching plot types preserves drafts. After editing settings, regenerate the plot or undo the changes before saving or adding it to a report. Changes to data, filters or missing value handling require a new plot.

[API · `meanSummary`](https://psychpen.leaf.place/docs/api/functions/psychpen.meanSummary/) · [API · `meanError`](https://psychpen.leaf.place/docs/api/functions/psychpen.meanError/)

## Lines

![Grouped line chart](../../../readme/en/figures/line.png)

### Line chart

Plot the mean, count, median, minimum, maximum or sum across occasions or conditions. By default each occasion uses its available observations. A missing mean leaves a gap in the line. **Complete cases across occasions** keeps the same participants throughout.

### Grouped line chart

A grouping column defines up to 12 lines, one per group. Each confidence interval describes one group mean at one occasion. The group-by-time interaction in [mixed ANOVA](statistics/anova.md#mixed-anova) tests whether groups change differently. Its results can also generate this plot.

### Paired plot

Use one row per participant and 2–16 measurement columns in chronological order. Only complete cases contribute. An optional ID column enables a duplicate ID check. Thin lines connect individual scores and the thick line connects the means.

### Parallel coordinates

Each line connects the values of at least two variables for a complete record. The axes have independent scales, so slopes across axes cannot measure differences in the original units.

## Scatter

![Scatter plot](../../../readme/en/figures/point.png)

### Scatter plot

Fit linear, logarithmic, exponential or quadratic curves to two numeric variables, separately for up to four groups. Logarithmic fits require positive X values and exponential fits require positive Y values.

With at least three pairs per group, a linear fit can show a pointwise 95% confidence band for the mean of Y at each X. A prediction interval for a new observation is usually wider.

[API · `fitTrend`](https://psychpen.leaf.place/docs/api/functions/psychpen.fitTrend/)

### Scatterplot matrix

Compare 2–6 numeric variables in pairs. Each panel takes X from its column and Y from its row. All panels use the same complete cases, so adding a variable can reduce the sample size.

## Bars

![Grouped bar chart](../../../readme/en/figures/bar.png)

### Bar chart

Compare means across columns or across groups for one numeric column. Bars start at zero and can display the mean and SD. Comparisons across columns use complete cases.

### Grouped bar chart

A grouping column and 1–8 numeric columns give side-by-side means within each group. Only rows with a valid group and all selected measurements contribute.

## Distribution

![Violin plot](../../../readme/en/figures/rain.png)

### Box plot

Compare distributions by column or group. The box spans the first and third quartiles, with a line at the median. Each whisker ends at the most extreme observation within 1.5 interquartile ranges of the corresponding edge. Optional raw points keep the same horizontal offsets across redraws.

[API · `boxSummary`](https://psychpen.leaf.place/docs/api/functions/psychpen.boxSummary/)

### Q–Q plot

Compare sample quantiles with standard normal quantiles or with those of a second numeric column. Optional standardization uses each sample’s own mean and SD. The dashed reference line joins the corresponding first and third quartiles. Systematic departures at the ends indicate differences in the tails.

[API · `quantilePairs`](https://psychpen.leaf.place/docs/api/functions/psychpen.quantilePairs/)

### Histogram

Automatic bins follow the Freedman–Diaconis rule, switching to Sturges’ rule for zero interquartile range. Constant data form one bin. Set either the bin count or width for up to 200 bins. Each bin includes its lower endpoint and only the last includes its upper endpoint. The density scale supports a Gaussian kernel density curve.

[API · `histogram`](https://psychpen.leaf.place/docs/api/functions/psychpen.histogram/) · [API · `densityCurve`](https://psychpen.leaf.place/docs/api/functions/psychpen.densityCurve/)

### Violin plot

Gaussian kernel densities are estimated by column or group, each requiring at least two distinct values. Each violin scales to its own peak density, so maximum widths do not indicate group sizes. **Raincloud with individual points** combines a half violin, a box plot and raw observations.

[API · `densityCurve`](https://psychpen.leaf.place/docs/api/functions/psychpen.densityCurve/)

## Composition

![Likert chart](../../../readme/en/figures/likert.png)

### Pie chart

Show counts, percentages or both for up to eight categories of one variable. Slices follow the legend order clockwise from the top.

### Likert chart

Compare up to 32 items with the same 2–9 consecutive integer levels, defaulting to 1–5. Percentages use each item’s valid response count. With an odd number of levels, the middle category straddles zero symmetrically.

[API · `likertSummary`](https://psychpen.leaf.place/docs/api/functions/psychpen.likertSummary/)

## Heatmaps

![Correlation heatmap](../../../readme/en/figures/corr.png)

### Correlation heatmap

Display Pearson or Spearman correlations for 2–20 numeric variables, directly or from the corresponding correlation test. Choose [listwise deletion](statistics/regression.md#correlation) (default) or pairwise deletion. A heatmap opened from a test uses that test’s missing-data setting. Darker cells indicate larger absolute correlations.

Stars mark p < .05, using adjusted p-values when Holm, Bonferroni or BH correction is selected. Plotting and adjustment use unrounded results.

[API · `pearson`](https://psychpen.leaf.place/docs/api/functions/correlation.pearson/) · [API · `spearman`](https://psychpen.leaf.place/docs/api/functions/correlation.spearman/) · [API · `correlationPairs`](https://psychpen.leaf.place/docs/api/functions/correlation.correlationPairs/) · [API · `adjustPValues`](https://psychpen.leaf.place/docs/api/functions/distributions.adjustPValues/)

### Grouped heatmap

Each cell summarizes a numeric variable for a combination of two categories. For example, put grades in rows and classes in columns to compare mean test scores across classes within each grade. A dash marks a combination with no valid observations.

## Effects

![Johnson-Neyman plot](../../../readme/en/figures/jn.png)

### Forest plot

Supply one row per item with a label, estimate, lower limit and upper limit, up to 40 items. Common reference values are 0 for differences and 1 for ratios. The plot shows the supplied estimates and intervals without pooling effects.

Simple, multiple and hierarchical linear regression results can generate a coefficient plot showing unstandardized coefficients and 95% confidence intervals, excluding the intercept.

### Johnson-Neyman plot

The horizontal axis shows the continuous moderator W and the vertical axis shows the conditional slope of Y on X, with optional covariates. Shading marks pointwise 95% confidence intervals. Johnson–Neyman cutoffs occur where an interval boundary crosses zero. Within the observed range of W, the slope differs significantly from zero wherever the interval excludes zero.

[API · `moderation`](https://psychpen.leaf.place/docs/api/functions/regression.moderation/) · [API · `regionsOfSignificance`](https://psychpen.leaf.place/docs/api/functions/regression.regionsOfSignificance/)
