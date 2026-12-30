[User guide](README.md) · [简体中文](zh-CN/cluster-models.md)

# Multilevel models and profiles

For multilevel, longitudinal and profile models, the app estimates memory from the sample and model dimensions. It allows up to 512 MiB of estimated working space per fit. Large mixed models factor the design matrix in blocks. The browser also needs memory for the data and report.

## Multilevel linear model

In the public dataset `MathAchieve`, each student belongs to a school. Use `School` as the higher-level ID and `MathAch` as the outcome. The null model’s ICC estimates the proportion of variance in math scores attributable to differences between schools. Adding `SES` with the default decomposition separates differences between students in the same school from differences between school averages.

## Linear mixed model

Use one row per visit. In `sleepstudy`, choose `Subject` as the participant ID, `Days` as time and `Reaction` as the outcome. A random time slope allows the rate of change to vary across participants. If your data include a grouping factor, the time-by-group term compares slopes across groups. For an AR(1) residual structure, check that times are integers and unique within each person.

## Check a fit

Check convergence, boundary estimates and the number of observations per person. Compare different fixed-effect sets on the same observations using ML. When changing random effects, keep the fixed-effect specification consistent.

## Latent profiles

For large jobs the app automatically tries WebGPU for early iterations across starts. The CPU refits the winning start in double precision and retries ambiguous fits. Small jobs and devices without WebGPU use the CPU.

Use one row per participant and select continuous indicators, such as `Speed`, `Attention` and `Memory` in `NeuroCog`. Compare class sizes, fit statistics and the patterns of indicator means. A class label alone conveys no ranking. Inspect the posterior probabilities for uncertainty and save the individual CSV before leaving the result.

For each model with two or more classes, EM runs for up to 500 iterations per start. PsychPen refines the valid solution with the highest log likelihood for up to 250 more iterations, checking changes in log likelihood, class proportions, means and variances. Multiple starts can still lead to a local optimum.
