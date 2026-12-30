[User guide](README.md) · [简体中文](zh-CN/factors.md)

# Reliability and factor analysis

Use the [statistics practice data](methods.md) for these examples. Check the scoring direction and response range before interpreting an item correlation or reliability coefficient.

## Items and agreement

For item analysis select Motivation1 through Motivation4 and specify the scale range of 1 to 5. Review the corrected item–total correlations. If the items have already been [scored](study.md), avoid reversing them a second time.

Use RaterA and RaterB for ICC. Specify the model, whether you need agreement or consistency and whether inference concerns one rating or an average. For categorical labels use ClassA and ClassB with kappa.

## Reliability

Use Pretest and Posttest to assess stability across occasions. To split the motivation scale, place items 1 and 3 in one half and items 2 and 4 in the other. For internal consistency select all four items and inspect the individual item results alongside the scale coefficient.

## Exploratory factor analysis

Select the four Motivation and four Efficacy items. Examine the proposed number of factors, then fit a two-factor solution. Compare loadings and cross-loadings across the items. Record the extraction and rotation methods.

## Confirmatory factor analysis

Assign the Motivation items to F1 and the Efficacy items to F2. Check the estimator, missing-data treatment, effective sample, loadings, factor correlation and fit indices. For comparisons across groups, examine successive measurement restrictions before interpreting latent mean differences.

For WLSMV in CFA and SEM, the app processes cases in blocks. Large jobs automatically try WebGPU and fall back to the CPU if the device is unavailable or fails a check. The number of indicators, response levels and groups still limits the size of the weight matrix.

Single-group WLSMV uses Delta, the lavaan default. Each underlying item response has a total variance of 1. When comparing with a Theta model that fixes residual variances at 1, use standardized loadings. Unstandardized loadings and their standard errors depend on the scale. Multigroup ordinal CFA uses Theta with unit factor variances for identification.

RMSEA intervals for CFA and SEM follow lavaan’s defaults. MLR, including FIML, uses the unscaled χ² and adjusted degrees of freedom. WLSMV uses the scaled and shifted χ² and subtracts the number of groups from the sample size. Models with zero degrees of freedom omit the interval.

## Path analysis and structural equations

Predict Motivation from Support, then predict Engagement from Motivation and Support. The second equation retains the direct path. For a latent-variable model define the measurement part first and check its estimates before interpreting structural paths.
