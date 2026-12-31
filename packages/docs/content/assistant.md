# AI assistant

Use the assistant to run an analysis, explain a result or prepare a plot. Open the AI panel to choose a provider and model.

Review any proposed change to data or file download before confirming.

For local Ollama, include `https://psychpen.leaf.place` in [OLLAMA_ORIGINS](https://ollama.com/faq#how-can-i-allow-additional-web-origins-to-access-ollama) when using the main site.

## Request an analysis

If you have no data loaded, ask the assistant to open a public dataset by name. Check the dataset in **Open public dataset** before confirming.

Describe the comparison and name the columns in your data. For a group comparison adjusted for baseline scores, identify the outcome, grouping factor and baseline covariate. Check which participants the analysis includes before interpreting the adjusted difference.

To compare changes across groups with a mixed ANOVA, specify the grouping column and list the measurement columns in chronological order. Inspect the time-by-group interaction and the corresponding means.

For [EFA](statistics.md#exploratory-factor-analysis-efa), specify item types and what to check. For example, “Treat anxious, jittery, nervous, calm, relaxed and at.ease in small.msq as ordinal. Run parallel analysis with 100 item permutations and also calculate MAP. Extract two factors with Geomin rotation. Which item has the smallest gap between its primary and secondary loadings?”

For [partial invariance](statistics.md#multigroup-measurement-invariance), name the reference group and the constraints to release. For example, “In HS1939, fit x4, x5 and x6 as one factor by school using ML. Test through scalar invariance with Pasteur as the reference. Free the x6 intercept in Grant-White. Report the mean difference in Pasteur factor SDs.”

For a [custom SEM comparison](statistics.md#custom-models-and-diagnostics-sem), specify which parameters to constrain. For example, “Use ML on small.msq. Fit two correlated factors with anxious, jittery and nervous on the first and calm, relaxed and at.ease on the second. Compare this model with one that constrains the jittery and nervous loadings to be equal.”

For [measurement models and reliability](statistics.md#second-order-cfa-bifactor-and-method-factors), specify the item sets and resampling plan. For example, “Use HS1939 for first-order CFA and validity. Assign x1 to x3, x4 to x6 and x7 to x9 to three first-order factors. Fit by ML with 500 bootstrap draws and seed 2026. Explain composite reliability and the interval for each subscale.”

To include a result in the [statistical report](reports.md), choose **View in Statistics** or **Show plot again**, then select **Add to report**.

## Check the sources

A reference such as `R1.2.3` links to the third data row of the second table in the first report of that turn. Follow the reference to check the estimate and its uncertainty. After changing a plot, regenerate it or undo the change before downloading.
