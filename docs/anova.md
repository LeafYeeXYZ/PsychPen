[User guide](README.md) · [简体中文](zh-CN/anova.md)

# Analysis of variance

Determine which factors vary across participants and which vary within a participant.

## One factor

For a between-group comparison, select a numeric outcome and a categorical grouping factor. Inspect the group means, overall test and adjusted pairwise comparisons. Choose Welch ANOVA to allow unequal variances.

For repeated measures, use one row per participant and select the measurement columns in time or condition order. Check how many participants have complete records and which sphericity correction the report uses.

## Two factors

Select a numeric outcome and two categorical factors. Inspect the interaction first. If the effect of one factor varies across levels of the other, examine simple effects and the corresponding means.

## Mixed design

Select a grouping factor and one measurement column per occasion. The time-by-group interaction tests whether mean changes differ between groups. The [grouped line chart](plots.md) shows the direction and size of these changes.

## Covariates and multiple outcomes

Use ANCOVA to compare group means adjusted for covariates such as baseline scores. For a joint comparison of several numeric outcomes, use MANOVA. Distinguish the multivariate result from follow-up tests on individual outcomes.
