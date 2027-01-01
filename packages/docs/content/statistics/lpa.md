# Latent profile analysis (LPA)

Identify latent classes from the joint distribution of continuous indicators. For example, `Speed`, `Attention` and `Memory` in `NeuroCog` can reveal distinct patterns of cognitive performance.

Use one row per person and 2 to 30 nonconstant indicators. Rows missing any indicator are excluded. The number of complete cases must be at least 10 and at least three times the maximum class count.

## Model specification

PsychPen fits Gaussian mixtures with zero within-class covariances. Each indicator has equal variance across classes by default. Allowing variances to vary by class switches from model 1 to model 2 in [tidyLPA](https://data-edu.github.io/tidyLPA/reference/estimate_profiles.html).

- **Class count.** Models range from one class to a maximum of four by default, with up to eight allowed. The report shows the solution with the lowest BIC unless you specify a class count.
- **Scale.** By default, likelihood, information criteria and the profile plot use sample-standardized indicators. The table gives means and standard deviations in original units alongside standardized means.
- **Random starts.** Each multiclass model allows 2 to 100 starts. The app defaults to 20 and the library to 10.

## Model comparison and classification

Compare AIC, BIC, adjusted BIC and class sizes on the same sample and scale. Relative entropy and mean posterior probabilities describe classification certainty. Each person is assigned to the class with the highest posterior probability. The mean for each class includes only people assigned to it. Classes are numbered by increasing estimated mean of the first indicator, with no inherent ranking.

**Replications** gives the number of valid starts within 0.0001 of the best log-likelihood for each model. If only one start reaches the best observed likelihood, more starts or a different seed can help assess stability.

EM runs for up to 500 iterations per start. A valid solution must converge with an expected count of at least 2 in every class and all standardized within-class variances above 10⁻⁶. After counting replications, PsychPen refines the best valid multiclass solution for up to 250 more iterations, checking changes in likelihood, class proportions, means and variances.

## Exporting posterior probabilities

- **CSV** includes row numbers, most likely classes and posterior probabilities for every class. Row numbers start at 1 after filtering and can have gaps where incomplete cases were excluded. Match on row number using the same filter and row order.
- **Excel** matches on an original ID that must be unique and complete across the entire table. Once you confirm the preview, the file includes IDs in the current table’s prefilter order and leaves results blank for excluded rows.

Individual probabilities are available only with the current result. Download them before switching methods, replacing the data or rerunning the analysis. Neither chat history nor the statistical report retains this file.

[API · `latentProfiles`](https://psychpen.leaf.place/docs/api/functions/profiles.latentProfiles/)
