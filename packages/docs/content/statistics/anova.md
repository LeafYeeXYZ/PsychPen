# Analysis of variance (ANOVA)

Each model and its follow-up tests use the same complete observations.

| Design                                                 | Method                      | Columns                                                           |
| ------------------------------------------------------ | --------------------------- | ----------------------------------------------------------------- |
| Compare teaching groups                                | One-way or Welch’s ANOVA    | Score and group                                                   |
| Measure the same students at three visits              | Repeated measures           | One column per visit, one row per student                         |
| Compare grades and teaching groups                     | Two-way                     | Score, grade and group                                            |
| Compare changes from pretest to posttest across groups | Mixed                       | Group and ordered measurement columns                             |
| Test grade, group and teaching method together         | Factorial                   | Score and one column per between-subjects factor                  |
| Measure each student across tasks and visits           | Factorial repeated measures | One column per task and visit combination, optional group columns |
| Adjust for pretest scores                              | ANCOVA                      | Posttest, group and pretest                                       |
| Compare outcomes jointly                               | MANOVA                      | Multiple scores and a group column                                |

Reports include 95% confidence intervals for [effect sizes](../tools.md#effect-size-calculator) of fixed between-subjects effects.

## One-way ANOVA

Use one numeric outcome and a grouping factor with at least two levels. Choose Scheffé, Bonferroni or Tukey comparisons to identify differences between groups. Tukey uses the [Tukey–Kramer adjustment](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/TukeyHSD.html) for unequal group sizes.

[API · `oneWayAnova`](https://psychpen.leaf.place/docs/api/functions/anova.oneWayAnova/)

### Contrasts

Contrasts assume equal variances. Only Dunnett’s method adjusts for multiple comparisons.

- **Planned contrasts** require one coefficient per group in the displayed order. Coefficients must sum to zero and cannot all be zero.
- **Orthogonal contrasts** also check orthogonality using the group sizes.
- **Polynomial trends** default to equally spaced levels and test up to degree k − 1 for k groups. Enter the actual values for unequally spaced levels.
- **[Dunnett’s method](https://doi.org/10.1080/01621459.1955.10501294)** subtracts the selected control mean from each other group mean and reports adjusted p-values and simultaneous confidence intervals.

[API · `oneWayContrasts`](https://psychpen.leaf.place/docs/api/functions/psychpen.oneWayContrasts/)

## Welch’s ANOVA

Choose this method for independent groups with unequal variances. Each group needs at least two observations and some variation. The overall Welch test is followed by Games–Howell comparisons. With two groups the comparison is equivalent to Welch’s t-test. With more groups, a pair with fewer than two degrees of freedom has no adjusted p-value or interval.

[API · `welchAnova`](https://psychpen.leaf.place/docs/api/functions/psychpen.welchAnova/)

## Two-way ANOVA

Select a numeric outcome and two between-subjects factors, such as grade and teaching method. Each combination needs observations and there must be sufficient within-cell variation. The model tests both main effects and their interaction. See [simple effects and multiple comparisons](#interactions-and-multiple-comparisons-in-two-way-and-mixed-designs).

[API · `twoWayAnova`](https://psychpen.leaf.place/docs/api/functions/anova.twoWayAnova/)

## Factorial ANOVA

Choose one numeric outcome and at least two between-subjects factors. Each row represents an independent participant. Cell sizes may differ, but every combination needs data and the residual degrees of freedom must be positive. The full model includes every interaction. For three factors, the three-way interaction tests whether a two-way interaction varies across levels of the third factor. See [follow-up tests and plots](#follow-up-tests-and-plots).

[API · `factorialAnova`](https://psychpen.leaf.place/docs/api/functions/psychpen.factorialAnova/)

## Repeated-measures ANOVA

Use one row per participant and select at least two measurement columns in condition or time order. At least two complete rows are required.

For three or more conditions the uncorrected test is followed by [Mauchly’s test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/mauchly.test.html) and Greenhouse–Geisser (GG) and Huynh–Feldt (HF) corrections. When sphericity fails, use the corrected degrees of freedom and p-value. With a small sample or singular matrix, the report retains estimable corrections even if Mauchly’s test is unavailable.

The final paired comparisons use the differences for each pair and apply Holm correction to testable pairs. Optional Scheffé, Bonferroni and Tukey comparisons use a shared error mean square.

[API · `repeatedMeasuresAnova`](https://psychpen.leaf.place/docs/api/functions/anova.repeatedMeasuresAnova/)

## Factorial repeated-measures ANOVA

Use one row per participant. Assign one column per combination of within-subjects levels, with the last factor varying fastest. For valence (positive, negative) and occasion (pre, post, follow-up), assign six columns with occasion varying fastest. Start with the three positive measurements, then the three negative measurements. Names such as `positive_pre` can be matched automatically.

Add grouping columns for a mixed design. A single within-subjects factor can be combined with multiple grouping factors. Only participants with complete measurements and group labels enter the analysis. Levene’s test compares between-subjects cells separately for each measurement.

Each within-subjects term has its own error and, with more than one contrast, a Mauchly test and GG, HF and lower-bound corrections. Interactions with between-subjects factors share the correction for the same within-subjects term. Corrections change the degrees of freedom and p-value while leaving F unchanged.

### Follow-up tests and plots

Both factorial methods use Type III tests and equal weights over unspecified levels. Under **Marginal means and simple effects**, select A as the term and B and C as conditioning factors to test A in each B × C cell. Select A and B as the term and C as the conditioning factor to test the A × B interaction at each level of C. Pairs compare combinations of the selected levels.

Tests pool residuals from the full model. Where applicable, GG correction precedes adjustment across the selected tests. Pairs are adjusted within each slice. Choose Holm (default), Bonferroni, Benjamini–Hochberg or no adjustment. Confidence intervals are pointwise.

In **Interaction plot**, choose the horizontal axis, lines and optional panels. Hold other factors at specific levels or average over them. Error bars show 95% confidence intervals by default. You can switch to standard errors or hide the bars.

[API · `factorialRepeatedMeasuresAnova`](https://psychpen.leaf.place/docs/api/functions/psychpen.factorialRepeatedMeasuresAnova/)

## Mixed ANOVA

Select a grouping factor and at least two measurement columns in time order. Each group needs at least two participants with complete measurements. The group-by-time interaction tests whether groups change differently. A [grouped line chart](../plots.md#lines) shows the direction and size of the changes.

With three or more occasions, the report includes Mauchly’s test and a Greenhouse–Geisser correction. The overall test uses residuals after accounting for groups. Within-group simple effects use the corresponding group’s correction. Estimable corrections remain available if the sample is too small or the covariance matrix is singular.

### Interactions and multiple comparisons in two-way and mixed designs

Both designs use Type III sums of squares. Main effects weight the levels of the other factor equally. Results include F, degrees of freedom, p and partial η². Fix one factor to test the simple effects of the other.

For both two-way and mixed ANOVA, the report adjusts all simple effects together. It adjusts pairwise comparisons separately within each fixed level. Options include Holm, Bonferroni and Benjamini–Hochberg. Differences are first minus second. Within-group comparisons across occasions use paired observations.

[API · `mixedAnova`](https://psychpen.leaf.place/docs/api/functions/anova.mixedAnova/)

## Analysis of covariance (ANCOVA)

Select the outcome, group and numeric covariates. For example, compare posttest scores after adjusting for pretest scores. The joint test of group-by-covariate interactions assesses slope equality. Adjusted means assume common slopes and evaluate each covariate at its overall mean. With a single covariate, the interaction model also compares groups at the endpoints and midpoint of their shared range. For students clustered within classes, see [multilevel models](mixed.md#multilevel-linear-model-hlm).

[API · `ancova`](https://psychpen.leaf.place/docs/api/functions/anova.ancova/)

## Multivariate ANOVA (MANOVA)

Select at least two numeric outcomes and one grouping factor. Adding covariates fits a MANCOVA with common slopes. Individual outcomes use Holm adjustment. Outcomes cannot be perfectly collinear. Residual degrees of freedom must be at least the number of outcomes.

[Multivariate tests](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/summary.manova.html) include Pillai, Wilks, Hotelling–Lawley and Roy. Their approximate F statistics coincide for one group degree of freedom. With more than two groups, Roy’s approximation gives an upper bound. A test with insufficient denominator degrees of freedom retains its original statistic and shows “—” for unavailable results.

[API · `manova`](https://psychpen.leaf.place/docs/api/functions/anova.manova/)
