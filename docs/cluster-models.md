[User guide](README.md) · [简体中文](zh-CN/cluster-models.md)

# Multilevel models and profiles

Use **Multilevel and longitudinal data** to examine repeated observations and **Latent profiles** to group people by patterns across indicators.

For multilevel, longitudinal and profile models, the app estimates memory from the sample and model dimensions. It allows up to 512 MiB of estimated working space per fit. Large mixed models factor the design matrix in blocks. The browser also needs memory for the data and report.

## Multilevel linear model

Select Subject as the higher-level ID and Performance as the outcome. The null model has 169 observations from 36 people and an ICC of .573. Add Engagement and distinguish the within-person association from the difference between participants with different mean engagement.

## Linear mixed model

Use one row per visit and specify Subject, Time and Group. Select Control as the reference. The time-by-group term estimates the difference in slopes. For an AR(1) residual structure, check that times are integers and unique within each person.

## Check a fit

Check convergence, boundary estimates and the number of observations per person. Compare different fixed-effect sets on the same observations using ML. When changing random effects, keep the fixed-effect specification consistent.

## Latent profiles

For large jobs the app automatically tries WebGPU for early iterations across starts. The CPU refits the winning start in double precision and retries ambiguous fits. Small jobs and devices without WebGPU use the CPU.

Open **Latent profiles** and select Motivation and Efficacy. Compare class sizes, fit statistics and the patterns of indicator means. A class label alone conveys no ranking. Inspect the posterior probabilities for uncertainty and save the individual CSV before leaving the result.

For each model with two or more classes, EM runs for up to 500 iterations per start. PsychPen refines the valid solution with the highest log likelihood for up to 250 more iterations, checking changes in log likelihood, class proportions, means and variances. Multiple starts can still lead to a local optimum.
