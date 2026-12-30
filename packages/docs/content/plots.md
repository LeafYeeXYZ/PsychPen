[User guide](README.md) · [简体中文](zh-CN/plots.md) · [Reports](reports.md)

# Plots

## Overview

1. Open the menu at the top left of **Plots** and choose a category or search by name. When **Variable layout** appears, choose **By variable** for repeated measurements and add columns in horizontal axis order. Choose **By group** to compare a numeric variable across categories in a grouping column.
2. In **Layout and notes**, set the title, width, decimal places, legend position and note. The default width is 150 mm, adjustable from 80 to 220 mm. Numeric groups appear in ascending order and text labels follow Chinese natural sort order. To customize the order, select the groups you want first. The rest keep their default order.
3. Select **Plot**. Symbols, line styles and shading distinguish groups. Open **View figure data** below the plot to check sample sizes, statistics and interval limits. Dense points can overlap, but summaries use all valid observations.

For means, error bars can show a multiple of the sample SD, one SE or a 95% confidence interval based on the t distribution with n − 1 degrees of freedom. A group with one observation has no sample SD or error bar.

**Save image** offers SVG, PNG 300 dpi and PNG 600 dpi. SVG preserves text and embeds the fonts used in the figure. Numbers and Latin letters use Maple Mono. Chinese labels use Chill Round Gothic. Check labels if the preview warns of missing characters. Choose PNG for editors that ignore embedded SVG fonts.

Select **Add to report** to [arrange figures](reports.md) on their own or with saved analyses. Export Word or Markdown before refreshing, closing the tab or changing the data. Standalone figures belong to the current page and data version.

Switching plot types preserves drafts in the current tab. After editing settings, regenerate the plot or select **Undo changes** before saving or adding it to a report. Changes to data, filters, missing values or imputation require a new plot.

## Lines

![Grouped line chart](../../../readme/en/figures/line.png)

### Line chart

Select measurement columns in time or condition order to track the mean, count, median, maximum, minimum or sum. Each occasion uses its available observations by default. Choose **Use complete cases across occasions** to keep the same participants throughout. A missing mean leaves a gap in the line.

### Grouped line chart

To compare trends over time, use one row per participant and one column per occasion. Choose **By variable**, select the measures in chronological order and specify a grouping column. Each line represents one group. Searching for “stacked line” also finds this chart.

Each confidence interval describes one group mean at one occasion. To test whether changes differ across groups, use the group-by-time interaction in mixed ANOVA under [Statistics](statistics.md). You can also open a grouped line chart from the mixed ANOVA results.

### Paired plot

Use one row per participant and select 2–16 measurement columns in chronological order. The plot includes only participants with complete measurements. Choose an ID column to check for duplicate IDs among those participants. Thin lines connect each participant’s scores. The thick line connects the means.

### Parallel coordinates

Select at least two columns in axis order. Each line connects the values from one row. Each axis has its own scale, so slopes between axes cannot measure differences in the original units.

## Scatter

![Scatter plot](../../../readme/en/figures/point.png)

### Scatter plot

Choose a numeric column for each axis. You can fit separate curves for up to four groups. Choose a linear, logarithmic, exponential or quadratic fit. Logarithmic fits require positive X values and exponential fits require positive Y values.

With at least three pairs per group, a linear fit can show a pointwise 95% confidence band for the mean of Y at each X. A prediction interval for one new observation is usually wider.

### Scatterplot matrix

Select 2–6 numeric columns to inspect pairwise relationships. Each panel takes X from its column and Y from its row. All panels use the same complete cases, so adding a variable can reduce the sample size.

## Bars

![Grouped bar chart](../../../readme/en/figures/bar.png)

### Bar chart

To compare group means, choose **By group**. Select a categorical variable for X and a numeric variable for Y. Labels can show the mean and SD. Bar charts keep a zero baseline.

### Grouped bar chart

Select a grouping column and 1–8 numeric columns. The bars show the means side by side within each group. Each row must have a valid group and all selected measurements to contribute.

## Distribution

![Violin plot](../../../readme/en/figures/rain.png)

### Box plot

Compare several numeric columns or one numeric column across groups. The line in the box marks the median. The box spans the first and third quartiles. Each whisker ends at the most extreme observation within 1.5 interquartile ranges of the corresponding edge. You can overlay individual observations with small horizontal offsets that stay the same when you redraw the plot.

### Q–Q plot

Compare the quantiles of one numeric column with the standard normal distribution or compare two numeric columns. You can select **Standardize samples**. The dashed reference line joins the corresponding first and third quartiles. Systematic departures at the ends indicate differences in the tails.

### Histogram

Select one continuous variable. Leave both bin settings blank for automatic bins or specify either a count or a width. The limit is 200 bins. Each bin includes its lower boundary. Only the final bin includes its upper boundary. Select **Use a density scale** to add a kernel density curve.

### Violin plot

Choose **By group** and select a grouping column and a numeric column. Each violin scales to its own peak density, so the maximum width cannot tell you the group size. Choose **Raincloud with individual points** to see a half violin, a box plot and the individual observations together.

## Composition

![Likert chart](../../../readme/en/figures/likert.png)

### Pie chart

Select a categorical variable with up to eight categories. Show counts, percentages or both. Slices follow the legend order clockwise from the top.

### Likert chart

Select items scored with consecutive integers. Enter the first score and the number of levels. For a 1–5 scale, enter 1 and 5. Percentages use the valid responses to each item. With an odd number of levels, the middle response straddles zero symmetrically.

## Heatmaps

![Correlation heatmap](../../../readme/en/figures/corr.png)

### Correlation heatmap

Select 2–20 numeric columns and choose Pearson or Spearman. You can also open a heatmap from Pearson or Spearman correlation results. All variables share the same complete cases. The plot uses the unrounded coefficients and p-values from the corresponding analysis.

The sign indicates direction. Darker cells show larger absolute correlations. Stars mark p < .05. If you select Holm, Bonferroni or BH, the stars use adjusted p-values.

### Grouped heatmap

Select one categorical variable for the rows, another for the columns and a numeric variable to summarize. For example, put grades in rows and classes in columns to compare mean test scores across classes within each grade. A dash marks a combination with no valid observations.

## Effects

![Johnson-Neyman plot](../../../readme/en/figures/jn.png)

### Forest plot

Supply four columns for item labels, estimates, lower limits and upper limits, with one estimate per row. A common reference value is 0 for differences or 1 for ratios. The plot shows the supplied estimates and intervals without pooling effects.

Simple, multiple and hierarchical linear regression results can also generate a coefficient plot. It shows unstandardized coefficients and their 95% confidence intervals and omits the intercept.

### Johnson-Neyman plot

Select a predictor X, a continuous moderator W and an outcome Y. Add covariates if needed. The horizontal axis shows W. Shading shows the pointwise 95% confidence interval for the slope of Y on X. Johnson–Neyman cutoffs mark where a confidence limit crosses zero. Within the observed range of W, the slope differs significantly from zero wherever the interval excludes zero.
