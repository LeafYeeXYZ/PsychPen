# Multivariate analysis

Use one row per case. Only [filtered rows](../variables.md#filter-rows) complete on all selected variables contribute. Saving scores, classes or probabilities creates columns aligned with the original rows, leaving excluded cases blank. Duplicate names receive a suffix. Saved values stay fixed when data or filters change.

## Principal component analysis (PCA)

Retain as much total variation as possible with fewer components. To explore common factors underlying item responses, use [exploratory factor analysis](efa.md).

- The **correlation matrix** (default) uses standardized variables. Loadings are variable–component correlations.
- Choose the **covariance matrix** when variables share a scale and differences in variance matter. Loadings are covariances between original variables and standardized component scores.

PCA retains all components with nonzero eigenvalues by default. Use the scree plot and cumulative variance explained to choose how many to keep. With at least two components, the biplot shows standardized scores on the first two components as points and uniformly scaled loadings as arrows. Each saved component score has variance equal to its eigenvalue.

[API · `principalComponents`](https://psychpen.leaf.place/docs/api/functions/ordination.principalComponents/)

## Cluster analysis

Group similar cases using at least two numeric variables. To estimate probabilities of latent class membership, use [latent profile analysis](lpa.md).

Clustering uses all selected variables, standardized by their sample SDs by default. Centers and the scatter plot use original units. The plot shows only the first two variables. For overlapping points, enter the row number, starting at 1 after filtering, to locate a case. Cluster numbers follow the order of first appearance and imply no ranking.

For the same sample, scaling and distance measure, a higher [mean silhouette width](https://stat.ethz.ch/R-manual/R-devel/library/cluster/html/silhouette.html) generally indicates better separation. A case alone in a cluster has a silhouette width of zero.

### K-means clustering

K-means keeps the smallest within-cluster sum of squares across 10 random starts by default. The app normally compares up to eight clusters, limited by sample size and distinct rows, always including the requested count. Look for a bend in the elbow plot where adding clusters yields smaller reductions, then check cluster sizes.

[API · `kMeans`](https://psychpen.leaf.place/docs/api/functions/clustering.kMeans/)

### Hierarchical clustering

[Ward’s method](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/hclust.html) (`ward.D2`, default) requires Euclidean distance. Average, single and complete linkage also allow Manhattan distance. The limit is 5,000 complete cases. Adjust the cluster count on the dendrogram to compare cuts of the same tree.

[API · `hierarchicalClustering`](https://psychpen.leaf.place/docs/api/functions/clustering.hierarchicalClustering/)

## Discriminant analysis

Assess classification using known groups and continuous predictors. Disable [whole-column imputation](../variables.md#impute-missing-values) for these variables first to keep validation data out of training.

### Linear (LDA) and quadratic (QDA) discriminant analysis

LDA (default) pools within-group covariances. QDA estimates a separate matrix per group, so each training set needs more cases per group than predictors. Within-group collinearity can make a covariance matrix singular.

Priors default to group proportions in the training set. Equal priors are also available. The library accepts custom probabilities in order of first group appearance. Each case is assigned to the group with the highest posterior probability.

### Cross-validation

Use the cross-validation confusion matrix to assess performance on new cases. Training accuracy may be optimistic because it reuses the fitting sample.

Random splits are stratified by group, with five folds by default, capped at the smallest group size. Each split uses only training data to estimate means, covariances and empirical priors. Saved classes and probabilities are out-of-fold predictions. Each case is predicted by a model trained on the other folds.

[API · `discriminantAnalysis`](https://psychpen.leaf.place/docs/api/functions/discriminant.discriminantAnalysis/)

## Canonical correlation analysis (CCA)

Relate linear combinations of two nonoverlapping sets of variables. Complete cases must outnumber variables. The combined set must be free of perfect collinearity.

- **Canonical correlations** appear in descending order. For each pair, [Bartlett’s χ² approximation](https://doi.org/10.1093/biomet/32.1.29) to Wilks’ Λ tests whether all population canonical correlations from that pair onward are zero.
- **Weights** combine standardized variables within each set. Structure coefficients correlate the original variables with their own canonical variate. Cross-loadings correlate them with the opposite variate.
- **[Redundancy](https://doi.org/10.1037/h0026143)** is given separately for each pair and direction. For set X, it is the average proportion of variance in the original X variables explained by the paired Y variate, and vice versa for set Y.

[API · `canonicalCorrelation`](https://psychpen.leaf.place/docs/api/functions/ordination.canonicalCorrelation/)
