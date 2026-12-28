# PsychPen user guide

[Open PsychPen](https://psychpen.leaf.place) · [中文手册](../README.md) · [48 statistical methods and examples](methods.md) · [Library examples](api.md) · [API reference](https://psychpen.leaf.place/docs/en/api/) · [Benchmarks](benchmarks.md)

## Start with an example

Choose the language icon beside the theme button. On your first visit PsychPen follows your browser language, using English for languages other than Chinese. It remembers your choice. On narrow screens the active tab keeps its label. The five workspaces are Data, Variables, Plots, Statistics and Tools.

Select **Open example** for the reading dataset. Use the arrow beside it for the other examples. All five datasets are simulated.

| Example                          | Rows | Try                                                                  |
| -------------------------------- | ---: | -------------------------------------------------------------------- |
| Reading and learning             |  300 | Spearman correlation between `ReadingInterest` and `AutonomySupport` |
| Statistics practice              |  240 | Compare `Posttest` across grades or fit a two-factor model           |
| Scoring and follow-up            |   12 | Reverse an item, check missing codes and resolve duplicate visits    |
| Multilevel and longitudinal data |  169 | Fit a random-intercept model for 36 participants                     |
| Latent profiles                  |  180 | Compare profiles using `Motivation` and `Efficacy`                   |

Choose English before opening an example to get English column names. Switching languages later preserves the data, formulas and saved reports. New analyses and reruns use the selected language.

[Home](../../readme/en/home.png) · [Mobile](../../readme/en/mobile.png) · [Dark theme](../../readme/en/dark.png)

## Find a task

- [Import or export a dataset](data.md) and [prepare variables](variables.md).
- [Score questionnaire items and check visits](study.md).
- [Choose a statistical method](statistics.md), [follow a worked example](methods.md) or [make a plot](plots.md).
- [Rerun an analysis](records.md) or [build a report](publication.md).
- [Plan sample size and explore distributions](tools.md) or [use the assistant](assistant.md).

## Data and privacy

The previous address still works. Each domain has its own data, settings and analysis history. To continue at the new address, export your data and reports from the original site, then import the data on the new site.

Drag a file onto Data or choose **Import data**. Supported formats are XLS, XLSX, CSV, TXT, JSON, Numbers, DTA, SAV and Parquet. Workbooks use the first sheet. Use column names in the first row, or an array of records for JSON. For SAV files, review value labels and user-defined missing codes in **Variables → Review fields**.

Data, settings and analysis history are stored in this browser for this site. If browser storage is unavailable, export before refreshing. Clearing the dataset removes its settings and analysis history. **Export data** saves the processed, filtered rows as XLSX, CSV, Numbers or JSON.

[View the data grid](../../readme/en/data.png)

## Prepare variables

In **Variables**, define missing codes before imputation. To create z scores, centered scores or bins, select **Transform variables** and choose the source columns.

- In **Filter rows**, try `:::ReadingInterest::: >= mean(:::ReadingInterest:::)`. Check the preview. Applying the filter affects analyses, plots and exports. [Filter example](../../readme/en/filter.png)
- In **Compute a variable**, name the column `Change` and enter `:::Posttest::: - :::Pretest:::`. The new column records values for all rows at that point in time. [Computed column](../../readme/en/compute.png)

## Score a questionnaire

Open **Scoring and follow-up**. Go to **Variables → Scale scoring** and select **Try the Q1–Q4 rule**. The rule reverses Q2 on a 1–5 scale, treats blanks and −99 as missing, and requires three valid items.

Check the first two rows. Their means are 4 and 4.5. Changing **Scoring method** to the sum gives 16 and 18. **Create score columns** keeps source items and adds the score, aligned items and review flags. Use the aligned items directly for reliability analysis.

For repeated visits, open **Reshape longitudinal data**. Choose an ID and wave, check duplicates and group changes, then review the output before switching between wide and long formats.

## Analyze and plot

In **Statistics** or **Plots**, open the method selector. Type a name or abbreviation, for example `ANOVA`, `CFA` or `HLM`. Use the arrow keys to browse, Enter to choose and Esc to close.

- **Correlation.** With the reading example, select `ReadingInterest` and `AutonomySupport` for Spearman rank correlation. **Calculate** gives ρ = .436, two-tailed p < .001. Ties use average ranks. Untied samples of nine or fewer use exact permutations. Other samples use a t approximation.
- **Repeated measurements.** Use the multilevel example. Select `Subject` as the level-2 ID and `Performance` as the outcome for a multilevel linear model. The null model gives ICC = .573. To model change over time, switch to a linear mixed model and add `Time`.
- **Factor analysis.** In Statistics practice, assign Motivation1–4 and Efficacy1–4 to separate factors. Choose an estimator and check the loadings, fit and factor correlations. With standardized loadings λ, CR = (Σλ)² / [(Σλ)² + Σ(1 − λ²)] and AVE is the mean of λ². HTMT compares the mean absolute cross-factor item correlation with the geometric mean of the two within-factor means.
- **Plots.** Choose from [18 plot types](plots.md). In the reading example, use `AutonomySupport` for X and `ReadingInterest` for Y. Choose a linear fit and its confidence band. Select **Plot**, then save SVG or PNG at 300 or 600 dpi.

![Scatter plot of reading interest against autonomy support](../../readme/en/scatter.png)

## Save and rerun analyses

Open **Analysis history** from Statistics. Search by method or column name. Choose an entry to restore its settings or select two to compare.

- **Rerun now** uses the current data settings and filter. **Rerun original steps** reapplies the recorded steps to the source data. Each run creates a new entry.
- **Export steps** saves the recipe. To use it elsewhere, import the same source file with the same column names, row order and values, then choose **Import steps**.
- **Build report** assembles saved results. In Plots, choose **Add to report** to include a standalone figure for the current data version. Export before refreshing or changing the data. Select tables and figures, reorder them, add notes and export Word or Markdown. Word tables are editable. For structured tables, use **Copy full precision** to transfer numeric values to a spreadsheet.

History holds up to 60 records or 8 MiB per dataset. The oldest entries leave first. Download reports you want to keep before clearing data.

## Tools

Use **Power and sample size** before importing data. For a two-tailed Pearson test with |ρ| = .30, α = .05 and target power .80, plan for 85 complete pairs. With 10% attrition, recruit 95 participants.

**Statistics and p-values** converts test statistics and probabilities in either direction. For a two-tailed t test with 30 degrees of freedom, p = .05 gives critical values ±2.042272. The normal and t demos let you draw samples or pause a simulation to inspect its distribution. Select **View figure data** for the intervals, counts and percentages.

## AI assistant

To use a local Ollama server from the [web app](https://psychpen.leaf.place), add `https://psychpen.leaf.place` to [`OLLAMA_ORIGINS`](https://ollama.com/faq#how-can-i-allow-additional-web-origins-to-access-ollama).

Open the AI icon to configure a provider and model. Review the request preview before sending. The browser sends the selected service your messages, shared variable summaries, settings and tool results. Limiting shared context disables tools for that turn. Data changes and downloads require confirmation.

Ask the assistant to run an analysis, explain the current report or draw a figure. After changing a plot, regenerate it or undo changes before asking the assistant to download it. A reference such as `R1.2.3` links to the third data row of the second table in the first report of the turn.

[Software citation](../../README.md#citation)
