# Mediation and moderation

X denotes the predictor, Y the outcome, M a mediator and W the moderator. Mediation models use ordinary least squares for each equation and report unstandardized effects. The web app defaults to 5,000 bootstrap draws, adjustable from 100 to 100,000. It resamples complete rows with replacement and reports 95% percentile intervals.

| Model               | Meaning of the draw count                                                 |
| ------------------- | ------------------------------------------------------------------------- |
| Simple mediation    | Target valid draws, with up to three times as many attempts               |
| Multiple mediation  | Target valid draws per group, with up to twice as many attempts per group |
| Moderated mediation | Total draws, of which at least 90% must be valid for intervals            |

Multiple and moderated mediation follow [R 4.6 random number generation and sampling](https://stat.ethz.ch/R-manual/R-devel/library/base/html/Random.html). Reproduction requires the same seed, order of complete rows, groups and model settings. The library defaults to no resampling for simple mediation and 1,000 draws for the other two models.

## Simple mediation

X, M and Y must be distinct numeric columns with at least four complete observations. Let a be the X → M coefficient and b the M → Y coefficient controlling for X. The indirect effect is ab. The total is the sum of the direct effect and ab. The report omits the proportion mediated (ab / total effect) when the direct and indirect effects have opposite signs or the interval for the total effect includes zero.

[API · `mediation`](https://psychpen.leaf.place/docs/api/functions/mediation.mediation/)

## Multiple mediation

Use one or more mediators. Even a single mediator allows covariates and group comparisons. Numeric covariates enter every equation. Categorical covariates require [dummy coding](../variables.md#compute-a-variable).

- **Parallel mediation** is the default. X predicts each mediator separately, and the mediators jointly predict Y. Their residuals may correlate.
- **Serial mediation** fits all forward paths in the specified order for up to eight mediators. With M₁ followed by M₂, the three indirect paths run through M₁ alone, M₂ alone and M₁ → M₂.
- **Group comparisons** resample independently within groups and estimate the effect difference A − B and its interval directly. Intervals have no adjustment for multiple comparisons.

The report gives path coefficients, individual and total indirect effects, direct and total effects, bootstrap standard errors and intervals.

[API · `multipleMediation`](https://psychpen.leaf.place/docs/api/functions/mediation.multipleMediation/)

## Moderation

X is mean-centered. A joint F test of the interaction terms assesses whether the slope of Y on X varies with W. A significant simple slope in only one group is insufficient evidence of a difference between groups.

- **Continuous W** is mean-centered. Default probes are the mean and one standard deviation above and below it. Specify up to ten values in original units, such as `1, 3, 5`. Values outside the observed range are flagged as extrapolations.
- **Categorical W** uses the first valid group as the default reference. Dummy variables and their interactions with X yield a simple slope for each group.

The interaction plot holds numeric controls at their means. For continuous W, the Johnson–Neyman table identifies regions of significant slopes within the observed range and lists the boundaries separately. Pointwise tests use two-sided α = .05 without adjustment for multiple comparisons.

[API · `moderation`](https://psychpen.leaf.place/docs/api/functions/regression.moderation/)

## Moderated mediation

Consider the indirect effect of stress (X) on study engagement (Y) through sleep quality (M). Social support (W) can moderate either path.

| Stage                       | Predictors in each equation                  | Index of moderated mediation                  |
| --------------------------- | -------------------------------------------- | --------------------------------------------- |
| First stage X → M (default) | X, W and X × W predict M. X and M predict Y. | X × W coefficient times the M → Y coefficient |
| Second stage M → Y          | X predicts M. X, M, W and M × W predict Y.   | X → M coefficient times the M × W coefficient |

Numeric controls enter both equations. For continuous W, the index is the change in the indirect effect per original unit of W. For binary W, it is the indirect effect in the nonreference group minus that in the reference group.

Bootstrap draws retain the original sample’s probe values. An interval for the index that excludes zero supports a change in the indirect effect with W. Missing groups or collinearity in a resample can reduce the valid draw count. See [Hayes, PROCESS FAQ](https://www.processmacro.org/faq.html).

[API · `moderatedMediation`](https://psychpen.leaf.place/docs/api/functions/mediation.moderatedMediation/)
