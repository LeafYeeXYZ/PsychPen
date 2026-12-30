[User guide](README.md) · [简体中文](zh-CN/regression.md)

# Correlation, regression and indirect effects

Check the direction of the outcome and the sample used in each model before comparing estimates.

## Correlations

Select at least two numeric columns. Pearson assesses linear association. Spearman uses ranks with average ranks for ties. The matrix uses complete records across the selected columns, so adding a variable can change the sample.

For partial correlations, specify the control variables separately. To compare correlations between two independent groups, select the two variables and the grouping column. Use the test of the difference between correlations.

## Regression and prediction

For linear regression, select a numeric outcome and its predictors. To assess what additional predictors explain, enter them in a separate block and inspect the change in R². Review the confidence intervals for the coefficients and check the residual plot for patterns against fitted values.

For binary logistic regression, specify which outcome category counts as the event. Odds ratios describe the odds of that event. The classification table describes predictions on the fitted sample. For an ROC analysis, confirm the event and score direction before comparing thresholds.

## Mediation and moderation

For mediation, specify the predictor X, mediator M and outcome Y. For parallel mediation, enter the mediators as separate paths from X to Y. Inspect each indirect effect and its bootstrap interval.

For moderation, specify the moderator W and examine the interaction between X and W. Simple slopes show how the association between X and Y varies with W. Interpret Johnson–Neyman limits within the observed range of W. For moderated mediation, select which path varies with the moderator and check the interval for the index of moderated mediation.
