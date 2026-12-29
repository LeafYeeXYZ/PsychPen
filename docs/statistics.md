[User guide](README.md) · [简体中文](zh-CN/statistics.md)

# Choose a statistical method

Start with the research question and how the observations are related. In **Statistics**, search by a familiar term such as Welch, ANOVA or CFA. Use ↑ and ↓ to browse, Enter to select and Esc to close.

## Match the design

| Research question                                     | Start with                                                                                                            |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Do proportions differ between two independent groups? | [Crosstabs and χ²](basic-statistics.md). For paired binary responses try McNemar.                                     |
| Do two means differ?                                  | [Independent or paired t tests](basic-statistics.md), depending on who contributed each observation.                  |
| Do groups follow different trends?                    | [Mixed ANOVA](anova.md) with time as the repeated factor, or a [linear mixed model](cluster-models.md) for long data. |
| How strongly are variables related?                   | [Correlation or regression](regression.md). Choose the model according to the outcome and covariates.                 |
| Do items reflect the proposed scale structure?        | [Reliability and factor analysis](factors.md).                                                                        |
| Are there distinct profiles of responses?             | [Latent profile analysis](cluster-models.md#latent-profiles).                                                         |

## Before interpreting results

Check the effective sample, the order of the variables, event coding and reference groups. Compare the estimate and its interval with a meaningful difference for your study. If you make several comparisons, identify the correction used in the report.

To reproduce a worked example, open the named dataset in [Statistical methods and examples](methods.md).
