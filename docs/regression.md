[User guide](README.md) · [简体中文](zh-CN/regression.md)

# Correlation, regression and indirect effects

The examples use the [statistics practice data](methods.md). Check the direction of the outcome and the sample used in each model before comparing estimates.

## Correlations

Choose Motivation, Efficacy and Engagement. Pearson assesses linear association. Spearman uses ranks with average ranks for ties. The matrix uses complete records across the selected columns, so adding a variable can change the sample.

For partial correlations select Pretest as a control. For correlations across independent groups, choose Motivation and Engagement and specify Group. Test the difference directly.

## Regression and prediction

Predict Posttest from Pretest, then add Motivation and Efficacy in a second block. Review the change in R² and the confidence intervals for the coefficients. Check the residual plot for patterns against fitted values.

For binary logistic regression, select PassedAgain as the outcome and set the event to 1. Interpret odds ratios with that coding in mind. The classification table describes predictions on the fitted sample. For an ROC analysis, confirm the event and score direction before comparing thresholds.

## Mediation and moderation

Use Support as X, Motivation as M and Engagement as Y. Inspect the indirect effect and its bootstrap interval. For parallel mediation, add Efficacy as a second mediator.

To examine whether the Motivation–Engagement slope varies with Support, fit the interaction and inspect simple slopes. Interpret Johnson–Neyman limits within the observed range. For moderated mediation, select which path varies with the moderator and check the interval for the index of moderated mediation.
