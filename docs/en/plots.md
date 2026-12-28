[User guide](README.md) · [简体中文](../plots.md)

# Static statistical figures

Open **Statistics practice** in English. In these 240 simulated records, the training group mean rises from 65.00 to 69.91. The control group mean changes from 65.62 to 65.29.

1. In **Plots**, search for **Grouped line chart** and choose **By variable**.
2. Select `Pretest`, `Midtest` and `Posttest` in order. Use `Group` to split the lines and enter “Mean score” as the Y-axis label.
3. Keep **Mean** and **95% CI for the mean**. Select **Plot**, then **View figure data** to check sample sizes and interval limits.
4. Choose SVG, PNG 300 dpi or PNG 600 dpi and select **Save image**. To include the figure alongside statistical tables, choose **Add to report**.

![Three means and 95% confidence intervals for each group of 120 participants](../../readme/en/figures/line.png)

The dashed line with open squares shows the control group. The solid line with filled circles shows the training group. A small horizontal offset separates the error bars. Each interval describes a single mean. To compare changes between groups, test the group-by-time interaction in a mixed ANOVA.

## Choose a figure

The 18 plot types use a white background in both themes. Series differ by symbols, line styles, shading or text. Labels and the table below the plot remain available without hovering over marks.

| Question                                         | Plot                                                  | Example or inputs                                                                                                                                                                        |
| ------------------------------------------------ | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How does a summary change?                       | Line chart                                            | Select the three tests in order. Choose mean, median, count, minimum, maximum or sum.                                                                                                    |
| Do groups follow different trends?               | Grouped line chart                                    | Split the series by Group. Searching for “stacked line” still finds this option.                                                                                                         |
| How does each participant change?                | [Paired plot](../../readme/en/figures/paired.png)     | Use one row per participant and 2–16 ordered measures. Select ID to check for duplicates among complete cases. Thin lines connect observations. The thick line connects means.           |
| How do profiles vary across variables?           | Parallel coordinates                                  | Select Group, Pretest, Posttest and Engagement. Each axis has its own scale. Slopes between axes have no common unit.                                                                    |
| How do means compare?                            | Bar chart                                             | Choose **By group**. Use Group on X and Posttest on Y. Labels can show the mean and SD.                                                                                                  |
| How do several measures compare by group?        | Grouped bar chart                                     | Use Group and the three tests. All selected values must be present for a row to contribute.                                                                                              |
| How are two variables related?                   | [Scatter plot](../../readme/en/figures/point.png)     | Use Motivation on X and Engagement on Y. Fit separate curves for up to four groups.                                                                                                      |
| Which patterns recur across pairs?               | Scatterplot matrix                                    | Select 2–6 numeric columns. Each cell uses the same complete cases. Read X by column and Y by row.                                                                                       |
| How strong are the correlations?                 | Correlation heatmap                                   | Select 2–20 variables, including Motivation, Efficacy and Engagement. Choose Pearson or Spearman and a correction for multiple testing.                                                  |
| How do values vary across two categories?        | Grouped heatmap                                       | Use Grade for columns, Group for rows and the mean of Posttest for each cell. A dash marks a cell without valid observations.                                                            |
| Where do observations concentrate?               | [Histogram](../../readme/en/figures/hist.png)         | Choose Engagement. Use automatic bins or specify a count or width. On the density scale, add a kernel density curve.                                                                     |
| How do medians and spreads differ?               | Box plot                                              | Compare the three tests. Add raw observations with reproducible horizontal offsets.                                                                                                      |
| What shape does each distribution have?          | Violin plot                                           | Compare Engagement by Grade. Choose **Raincloud with individual points** for a half density, box plot and raw observations.                                                              |
| How closely do quantiles agree?                  | Q–Q plot                                              | Compare Pretest with the standard normal or compare two columns. Optionally standardize the samples. The reference line joins the corresponding quartiles.                               |
| How precise are several estimates?               | Forest plot                                           | Supply a separate table of labels, estimates and lower and upper limits. A common reference is 0 for differences or 1 for ratios. The plot draws the supplied intervals without pooling. |
| Where does a conditional slope differ from zero? | [Johnson-Neyman plot](../../readme/en/figures/jn.png) | Choose Motivation as X, Support as continuous W and Engagement as Y. Inside the observed range of W, cutoffs mark where a confidence limit crosses zero.                                 |
| How do response distributions vary?              | [Likert chart](../../readme/en/figures/likert.png)    | Select Motivation1–4 and Efficacy1–4. Enter the lowest score and number of levels. Percentages use valid responses for each item. An odd scale centers the middle option on zero.        |
| What share belongs to each category?             | Pie chart                                             | Choose Grade. Counts and percentages follow legend order clockwise from the top. Use up to eight categories.                                                                             |

For data previously shown in 3D, use a grouped heatmap for two categorical dimensions and a value, or a scatterplot matrix for three continuous variables.

## Samples, uncertainty and fits

**By variable** compares columns in selection order. **By group** uses a category and a numeric column. Line charts summarize available values at each occasion by default. Choose **Use complete cases across occasions** for a fixed sample. Missing means leave gaps. Paired plots require complete measurements.

- **Error bars** can show a multiple of the sample SD, one SE or a 95% t interval for a mean with n − 1 degrees of freedom. A single observation has no sample SD or error bar. Bar charts retain the zero baseline.
- **Trend lines** can be linear, logarithmic, exponential or quadratic. Logarithmic fits require positive X. Exponential fits require positive Y. With at least three pairs per group, a linear fit can show a pointwise 95% confidence band for the mean response. A prediction interval for one new observation is usually wider.
- **Correlation heatmaps** use the same complete cases and unrounded values as the corresponding analysis. Darker cells show greater absolute correlation. Stars mark p < .05 using the selected correction (none, Holm, Bonferroni or BH).
- **Distributions** use boxes spanning the middle 50% and whiskers ending at the most extreme observations within 1.5 interquartile ranges of the box. Violin widths scale to each group's peak density. Histogram bins include their lower boundary. Only the final bin includes its upper boundary.

![Pearson correlations among six variables with Holm-adjusted significance](../../readme/en/figures/corr.png)

Motivation and Engagement have r = .481, Holm-adjusted p < .001. The raincloud plot below shows the 80 Engagement scores in each grade.

![Engagement scores by grade with density, quartiles and individual observations](../../readme/en/figures/rain.png)

## Layout, export and reports

- In **Layout and notes**, set a title, width, decimal places, legend position and note. Width defaults to 150 mm and accepts 80–220 mm. Selected categories come first. Others retain their default order.
- Latin letters and numbers use Maple Mono. Chinese labels use Chill Round Gothic. SVG preserves text and embeds the font subsets used by the figure. Choose PNG for editors that ignore embedded SVG fonts. Check the on-screen warning if the local fonts lack a character. Dense points can overlap or merge on screen. Summary statistics retain all valid observations.
- After changing settings, regenerate or undo before saving or adding a figure to a report. Switching plot types preserves drafts in the current tab. Changes to data, filters, missing values or imputation require a new plot.
- Some results open a plot with the variables already selected. Try a Pearson heatmap or a grouped line chart from mixed ANOVA. Simple, multiple and hierarchical linear regression results can show unstandardized coefficients and 95% confidence intervals, excluding the intercept.
- **Add to report** lets you arrange figures alone or with saved analyses. Export Word or Markdown before changing the data, refreshing or closing the tab. Standalone figures belong to the current page and data version.
