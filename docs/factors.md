[User guide](README.md) · [简体中文](zh-CN/factors.md)

# Reliability and factor analysis

Check the scoring direction and response range before interpreting an item correlation or reliability coefficient.

## Items and agreement

For item analysis, select the items from one subscale and specify the minimum and maximum possible item scores. Review the corrected item–total correlations. If the items have already been [scored](study.md), avoid reversing them a second time.

For an intraclass correlation (ICC), use one row per participant and one column per rater. Specify the model, whether you need agreement or consistency and whether inference concerns one rating or an average. For two raters assigning categorical labels, use Cohen’s kappa with the same category codes in both columns.

## Reliability

For test–retest reliability, select scores from the same participants on two occasions. For split-half reliability, assign equal numbers of items to the two halves. For internal consistency, select all items in the subscale and inspect the individual item results alongside the scale coefficient.

## Exploratory factor analysis

Select the item columns and review the suggested number of factors before choosing how many to retain. Compare loadings and cross-loadings across the items. Record the extraction and rotation methods.

## Confirmatory factor analysis

Assign each item to its hypothesized factor. Check the estimator, missing-data treatment, effective sample, loadings, factor correlations and fit indices. For comparisons across groups, examine successive measurement restrictions before interpreting latent mean differences.

For WLSMV in CFA and SEM, the app processes cases in blocks. Large jobs automatically try WebGPU and fall back to the CPU if the device is unavailable or fails a check. The number of indicators, response levels and groups still limits the size of the weight matrix.

Single-group WLSMV uses Delta, the lavaan default. Each underlying item response has a total variance of 1. When comparing with a Theta model that fixes residual variances at 1, use standardized loadings. Unstandardized loadings and their standard errors depend on the scale. Multigroup ordinal CFA uses Theta with unit factor variances for identification.

RMSEA intervals for CFA and SEM follow lavaan’s defaults. MLR, including FIML, uses the unscaled χ² and adjusted degrees of freedom. WLSMV uses the scaled and shifted χ² and subtracts the number of groups from the sample size. Models with zero degrees of freedom omit the interval.

## Path analysis and structural equations

Define one equation per outcome and select its predictors. In a mediation model, including both the predictor and the mediator in the outcome equation retains the direct path. For a latent-variable model, define the measurement part first and check its estimates before interpreting structural paths.
