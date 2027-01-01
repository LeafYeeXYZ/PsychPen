# Multilevel and longitudinal models

Use a multilevel model for observations nested within groups, such as students in schools, and a linear mixed model for repeated observations within participants. Both fit a continuous outcome with one grouping level. By default, restricted maximum likelihood (REML) estimates a random-intercept model. One optional random slope can correlate with the intercept.

- **Sample.** Each model excludes rows with missing values in its variables. Participants with missed visits contribute their other complete observations. Both models require at least three IDs and replication within groups. A grouping factor may have up to ten levels. Standard imputation does not group rows by ID.
- **Fixed effects.** The report gives coefficients, standard errors, approximate degrees of freedom, two-sided t tests and 95% confidence intervals. Terms with several coefficients use a [Wald F test](https://stat.ethz.ch/R-manual/R-devel/library/nlme/html/anova.lme.html). In an interaction, each main effect applies at zero or the reference level of the other variable.
- **Model comparisons.** Use the same sample throughout. Compare fixed effects using maximum likelihood (ML) with the same random effects and residual structure. Hold fixed effects constant when comparing random effects. Few IDs, a near-zero variance or a correlation near ±1 may indicate an overly complex random-effects structure.

The numerical reference is [nlme::lme](https://stat.ethz.ch/R-manual/R-devel/library/nlme/html/lme.html). The web app limits estimated working memory to 512 MiB per fit.

## Multilevel linear model (HLM)

Each row represents a level-1 observation. Rows with the same level-2 ID share a random intercept and must have identical values for all level-2 predictors. To enter predictors in blocks, use [hierarchical regression](regression.md#hierarchical-regression).

In `MathAchieve`, each row represents a student. The school ID is `School` and the outcome is math achievement (`MathAch`).

- **Null model.** Each analysis refits the intercept-only model on the current sample. ICC = between-school variance / (between-school variance + within-school variance). With a random slope, the within-school correlation can vary with the predictor. The reported ICC still describes the null model.
- **Within- and between-school effects.** By default, a level-1 predictor such as `SES` splits into each student's deviation from the school mean and the school mean itself. School means and numeric level-2 predictors are centered at their grand means, weighted by the number of complete rows per school. Other options for level-1 predictors are grand-mean centering and raw values.
- **Cross-level interaction.** An interaction tests whether the within-school slope varies with a school characteristic. A random slope for `SES` estimates the remaining variation in slopes across schools.

[API · `linearMixedModel`](https://psychpen.leaf.place/docs/api/functions/mixed.linearMixedModel/)

## Linear mixed model (LMM)

Use [long data](../variables.md#reshape-longitudinal-data) with one row per participant per visit. Wide data can go directly into [repeated-measures or mixed ANOVA](anova.md). Time must be numeric, with the earliest observed time serving as zero.

In `sleepstudy`, the participant ID is `Subject`, time is `Days` and the outcome is reaction time (`Reaction`).

- **Linear trend** is the default. The slope measures mean change in reaction time per day. A random time slope allows individual rates of change to vary. A time-by-group interaction tests for differences in slopes across groups.
- **Separate occasions.** For up to 12 occasions, the report gives a joint test and differences from baseline. A random time slope remains continuous even with categorical fixed effects for time.
- **Within-participant residuals** are independent by default. [AR(1)](https://stat.ethz.ch/R-manual/R-devel/library/nlme/html/corAR1.html) requires distinct integer times within each participant. The residual correlation across d time units is ρ raised to the power d. Missed visits preserve the elapsed time.

Predicted trajectories set random effects to zero and covariates to their means across complete rows. The table gives predicted means and standard errors on a common grid of up to 40 observed times. A group may have predictions at times with no observations in that group.

[API · `linearMixedModel`](https://psychpen.leaf.place/docs/api/functions/mixed.linearMixedModel/)
