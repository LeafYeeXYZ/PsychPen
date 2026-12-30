[User guide](README.md) · [简体中文](zh-CN/plots.md)

# Plots

In **Plots**, search for a plot by name, select the variables and choose **Plot**. Select **View figure data** below the plot to check sample sizes, statistics and interval limits.

Use a **Grouped line chart** to compare trends over time. With one row per participant and one column per occasion, choose **By variable**, select the measures in chronological order and specify the grouping column. If you show confidence intervals, each interval describes a single group mean at one occasion. To compare changes between groups, test the group-by-time interaction in a mixed ANOVA.

## Choose a figure

Symbols, line styles and shading distinguish groups.

| Question                                         | Plot                 | Variables and settings                                                                                                                                                                     |
| ------------------------------------------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| How does a summary change?                       | Line chart           | Select the measures in chronological order. Choose mean, median, count, minimum, maximum or sum.                                                                                           |
| Do groups follow different trends?               | Grouped line chart   | Select the measures and a grouping column. Searching for “stacked line” still finds this option.                                                                                           |
| How does each participant change?                | Paired plot          | Use one row per participant and 2–16 ordered measures. Select ID to check for duplicates among complete cases. Thin lines connect observations. The thick line connects means.             |
| How do profiles vary across variables?           | Parallel coordinates | Select at least two columns in axis order. Each axis has its own scale. Slopes between axes have no common unit.                                                                           |
| How do means compare?                            | Bar chart            | Choose **By group**. Use a categorical variable on X and a numeric variable on Y. Labels can show the mean and SD.                                                                         |
| How do several measures compare by group?        | Grouped bar chart    | Select a grouping column and several numeric columns. All selected values must be present for a row to contribute.                                                                         |
| How are two variables related?                   | Scatter plot         | Select one numeric column for each axis. Fit separate curves for up to four groups.                                                                                                        |
| Which patterns recur across pairs?               | Scatterplot matrix   | Select 2–6 numeric columns. Each cell uses the same complete cases. Read X by column and Y by row.                                                                                         |
| How strong are the correlations?                 | Correlation heatmap  | Select 2–20 numeric columns. Choose Pearson or Spearman and a correction for multiple testing.                                                                                             |
| How do values vary across two categories?        | Grouped heatmap      | Use categorical variables for rows and columns. Each cell shows a summary such as the mean of a numeric variable. A dash marks a cell without valid observations.                          |
| Where do observations concentrate?               | Histogram            | Select one numeric column. Use automatic bins or specify a count or width. On the density scale, add a kernel density curve.                                                               |
| How do medians and spreads differ?               | Box plot             | Compare several numeric columns or one numeric column across groups. Add raw observations with reproducible horizontal offsets.                                                            |
| What shape does each distribution have?          | Violin plot          | Choose **By group** and select a grouping column and a numeric column. Choose **Raincloud with individual points** for a half density, box plot and raw observations.                      |
| How closely do quantiles agree?                  | Q–Q plot             | Compare one numeric column with the standard normal or compare two columns. Optionally standardize the samples. The reference line joins the corresponding quartiles.                      |
| How precise are several estimates?               | Forest plot          | Supply a separate table of labels, estimates and lower and upper limits. A common reference is 0 for differences or 1 for ratios. The plot draws the supplied intervals without pooling.   |
| Where does a conditional slope differ from zero? | Johnson-Neyman plot  | Select predictor X, continuous moderator W and outcome Y. Inside the observed range of W, cutoffs mark where a confidence limit crosses zero.                                              |
| How do response distributions vary?              | Likert chart         | Select items scored with consecutive integers. Enter the lowest score and number of levels. Percentages use valid responses for each item. An odd scale centers the middle option on zero. |
| What share belongs to each category?             | Pie chart            | Select a categorical variable. Counts and percentages follow legend order clockwise from the top. Use up to eight categories.                                                              |

For data previously shown in 3D, use a grouped heatmap for two categorical dimensions and a value, or a scatterplot matrix for three continuous variables.

## Samples, uncertainty and fits

**By variable** compares columns in selection order. **By group** uses a category and a numeric column. Line charts summarize available values at each occasion by default. Choose **Use complete cases across occasions** for a fixed sample. Missing means leave gaps. Paired plots require complete measurements.

- **Error bars** can show a multiple of the sample SD, one SE or a 95% t interval for a mean with n − 1 degrees of freedom. A single observation has no sample SD or error bar. Bar charts retain the zero baseline.
- **Trend lines** can be linear, logarithmic, exponential or quadratic. Logarithmic fits require positive X. Exponential fits require positive Y. With at least three pairs per group, a linear fit can show a pointwise 95% confidence band for the mean response. A prediction interval for one new observation is usually wider.
- **Correlation heatmaps** use the same complete cases and unrounded values as the corresponding analysis. Darker cells show greater absolute correlation. Stars mark p < .05 using the selected correction (none, Holm, Bonferroni or BH).
- **Distributions** use boxes spanning the middle 50% and whiskers ending at the most extreme observations within 1.5 interquartile ranges of the box. Violin widths scale to each group's peak density. Histogram bins include their lower boundary. Only the final bin includes its upper boundary.

## Layout, export and reports

- In **Layout and notes**, set a title, width, decimal places, legend position and note. Width defaults to 150 mm and accepts 80–220 mm. Selected categories come first. Others retain their default order.
- Choose SVG, PNG 300 dpi or PNG 600 dpi and select **Save image**. Latin letters and numbers use Maple Mono. Chinese labels use Chill Round Gothic. SVG preserves text and embeds the font subsets used by the figure. Choose PNG for editors that ignore embedded SVG fonts. Check the on-screen warning if the local fonts lack a character. Dense points can overlap or merge on screen. Summary statistics retain all valid observations.
- After changing settings, regenerate or undo before saving or adding a figure to a report. Switching plot types preserves drafts in the current tab. Changes to data, filters, missing values or imputation require a new plot.
- Some results open a plot with the variables already selected. Pearson correlations open a heatmap and mixed ANOVA opens a grouped line chart. Simple, multiple and hierarchical linear regression results can show unstandardized coefficients and 95% confidence intervals, excluding the intercept.
- **Add to report** lets you arrange figures alone or with saved analyses. Export Word or Markdown before changing the data, refreshing or closing the tab. Standalone figures belong to the current page and data version.
