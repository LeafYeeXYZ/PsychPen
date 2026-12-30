[User guide](README.md) · [简体中文](zh-CN/anova.md)

# Analysis of variance

The examples use the [statistics practice data](methods.md). Determine which factors vary across participants and which vary within a participant.

## One factor

For a between-group comparison, choose Posttest as the outcome and Grade as the factor. Inspect the group means, overall test and adjusted pairwise comparisons. Choose Welch ANOVA to allow unequal variances.

For repeated measures, place Pretest, Midtest and Posttest in chronological order. Check the complete sample and the sphericity correction reported for the time effect.

## Two factors

To compare Posttest by Grade and Group, fit a two-way ANOVA. Inspect the interaction first. If the group contrast differs across grades, examine simple effects and the corresponding means.

## Mixed design

Use Group as the between-participant factor and Pretest, Midtest and Posttest as repeated measurements. The time-by-group interaction tests whether mean changes differ between groups. The [grouped line chart](plots.md) shows the direction and size of these changes.

## Covariates and multiple outcomes

To compare adjusted Posttest means, add Pretest as a covariate in ANCOVA. For a joint comparison of Posttest and Engagement use MANOVA. Distinguish the multivariate result from follow-up tests on individual outcomes.
