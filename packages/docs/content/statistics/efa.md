# Exploratory factor analysis (EFA)

Explore the number of factors and the pattern of item loadings using item correlations. EFA requires at least three nonconstant items and more complete cases than items.

## Item types and correlations

| Item pair                           | Correlation |
| ----------------------------------- | ----------- |
| Two continuous items (default)      | Pearson     |
| Two ordinal items                   | Polychoric  |
| One continuous and one ordinal item | Polyserial  |

Code ordinal items in increasing numeric order with 2 to 8 levels each. For mixed scales, mark the ordinal items. The remaining items are continuous. Polychoric correlations use thresholds estimated from the observed marginal frequencies without adding counts to empty cells. Duplicate items or sparse categories can produce a matrix that is not positive definite.

## Factor retention and parallel analysis

Leaving **Factors to extract** blank selects the parallel analysis recommendation or the nearest count with nonnegative model degrees of freedom. The scree plot compares each common-factor eigenvalue with its simulated 95th percentile. The recommendation counts consecutive values above their thresholds, starting with the first.

The default uses 100 independent normal samples, with 10 to 1,000 allowed. For ordinal or mixed scales, permutation independently shuffles each column to preserve item category frequencies and re-estimates the correlations. Permutation thresholds require at least 10 valid draws.

These additional criteria leave the automatic factor count unchanged.

- [Velicer’s MAP](https://doi.org/10.1007/BF02293557) minimizes the mean squared off-diagonal partial correlation after removing successive principal components, starting at zero. Steps that split tied eigenvalues or leave zero residual variance are skipped.
- The [empirical Kaiser criterion (EKC)](https://doi.org/10.1037/met0000074) counts consecutive eigenvalues of the original correlation matrix above rank-specific thresholds, starting with the first. Results are approximate for ordinal or mixed data.
- [Very simple structure (VSS)](https://doi.org/10.1207/s15327906mbr1404_2) uses the selected extraction method and Varimax rotation. It retains the largest one or two absolute loadings per item and compares the reproduced matrix with the original matrix, including the diagonal. The peak at each complexity gives the suggested count. The default checks up to eight factors, subject to model degrees of freedom.

## Extraction and rotation

Extraction defaults to minimum residuals, with principal axis and maximum likelihood also available. **The app defaults to oblique Geomin rotation and the library to Oblimin.** For reproducible results across environments, specify the same rotation and random seed.

Oblique target rotation requires an explicit count of at least two factors. Enter one row per item in selection order and one column per factor, separated by spaces or commas. Numbers specify targets and `*` leaves a loading untargeted. Each column needs at least k − 1 independent targets for k factors.

For example, select `x1` through `x6` in `HS1939` in order and extract two factors. Enter `* 0` on the first three lines and `0 *` on the last three. The rotation brings cross-loadings toward zero but leaves their estimates free to differ from zero.

## Comparing model fit

**Compare other factor counts** gives χ², df, p-values, RMSEA, CFI, TLI and RMSR for each candidate. For ordinal data, fit statistics and Bartlett’s test use estimated correlations without WLSMV correction. To test a prespecified structure with WLSMV, use [confirmatory factor analysis](cfa.md).

For p items, RMSR divides the sum of squared residual correlations over distinct pairs by p(p − 1) and takes the square root. This matches `psych::fa` with a correlation matrix as input. Multiply the reported value by √2 for the root mean square over p(p − 1)/2 distinct pairs.

## Loadings and item diagnostics

KMO, item-level measures of sampling adequacy (MSA) and Bartlett’s test of sphericity assess the suitability of item correlations for factor analysis. Results include communalities, uniquenesses and explained variance. With oblique rotation, pattern loadings account for the other factors, while structure loadings give item–factor correlations.

Primary and secondary loadings are ranked by absolute pattern loading. A secondary magnitude of at least .30 flags a cross-loading by default. For example, loadings of .48 and −.41 have an absolute-magnitude gap of .07. Complexity is near 1 when one loading dominates and near 2 when two dominate equally.

## Factor stability

An independent reference pattern must contain numeric loadings with the same item order and factor count. PsychPen matches factors to maximize the sum of absolute [Tucker congruence coefficients](https://doi.org/10.1027/1614-2241.2.2.57), then aligns signs. Values near 1 indicate similar loading patterns.

The bootstrap resamples participants 10 to 10,000 times at a fixed factor count, re-estimating correlations and loadings for each draw. Each unrotated solution undergoes orthogonal Procrustes alignment before rotation and matching by factor order and sign. Results include valid draws, failure reasons, mean congruence per factor and the proportion of draws retaining each item’s primary factor. Percentile intervals for loadings default to 95% confidence and require an admissible original solution and at least 90% valid draws.

## Factor scores

[Regression scoring](https://www.personality-project.org/r/psych/help/factor.scores.html) uses item correlations and structure loadings. Bartlett scoring weights by inverse uniqueness and requires positive uniquenesses. Continuous items use sample z scores. For ordinal items, the conditional mean of a standard normal variable between the category thresholds approximates the underlying response.

The individual score CSV uses row numbers starting at 1 after filtering, leaving gaps for incomplete cases. Download it before switching methods or rerunning the analysis.

[API · `efa`](https://psychpen.leaf.place/docs/api/functions/factors.efa/) · [API · `tuckerCongruence`](https://psychpen.leaf.place/docs/api/functions/psychpen.tuckerCongruence/)
