# PsychPen user guide

[Open PsychPen](https://psychpen.leaf.place) · [中文手册](zh-CN/README.md) · [Parameters and results](api.md) · [API reference](https://psychpen.leaf.place/docs/api/) · [Benchmarks](benchmarks.md)

## Start an analysis

1. Select **Import data** or drag a file onto the home page. To use one of the [22 public datasets](benchmarks.md#data-and-models), select **Public datasets** and click a row.
2. In **Variables**, check column names, missing values and group codes. Apply any scoring rules or filters here.
3. In **Statistics**, choose a method, select the variables and set the options. Click **Calculate**. Check the sample size and variable order in the report.
4. In **Analysis history**, select the results and choose **Build report** to export Word or Markdown.

Switching languages preserves the data, formulas and saved reports. New analyses and reruns use the selected language.

## Find a task

- [Import or export a dataset](data.md) and [prepare variables](variables.md).
- [Score questionnaire items and check visits](study.md).
- [Choose a statistical method](statistics.md) or [make a plot](plots.md).
- [Rerun an analysis](records.md) or [build a report](publication.md).
- [Plan sample size and explore distributions](tools.md) or [use the assistant](assistant.md).

## Data and privacy

The previous address still works. Each domain has its own data, settings and analysis history. To continue at the new address, export your data and reports from the original site, then import the data on the new site.

Drag a file onto Data or choose **Import data**. Supported formats are XLS, XLSX, CSV, TXT, JSON, Numbers, DTA, SAV and Parquet. Workbooks use the first sheet. Use column names in the first row, or an array of records for JSON. For SAV files, review value labels and user-defined missing codes in **Variables → Review fields**.

Data, settings and analysis history are stored in this browser for this site. If browser storage is unavailable, export before refreshing. Clearing the dataset removes its settings and analysis history. **Export data** saves the processed, filtered rows as XLSX, CSV, Numbers or JSON.

## Prepare variables

In **Variables**, define missing codes before imputation. Use **Transform variables** to create z scores, centered scores or bins. Preview a [filter or computed column](variables.md) before applying it. Filters affect analyses, plots and exports.

## Score a questionnaire

In **Variables → Scale scoring**, select the items, set the response range and mark reverse-scored items. Specify the minimum valid item count and choose the sum or mean. Preview the scores and flags before selecting **Create score columns**. Use the aligned items directly for reliability analysis.

For [repeated visits](study.md), open **Reshape longitudinal data**. Choose an ID and wave, check duplicates and group changes, then review the output before switching between wide and long formats.

## Analyze and plot

In **Statistics** or **Plots**, open the method selector. Search by method name or abbreviation. Use the arrow keys to browse, Enter to choose and Esc to close.

Choose the variables and options for the selected method. Select **Calculate** for a statistical report or **Plot** for a figure. Save plots as SVG or PNG at 300 or 600 dpi.

## Save and rerun analyses

Open **Analysis history** from Statistics. Search by method or column name. Choose an entry to restore its settings or select two to compare.

- **Rerun now** uses the current data settings and filter. **Rerun original steps** reapplies the recorded steps to the source data. Each run creates a new entry.
- **Export steps** saves the recipe. To use it elsewhere, import the same source file with the same column names, row order and values, then choose **Import steps**.
- **Build report** assembles saved results. In Plots, choose **Add to report** to include a standalone figure for the current data version. Export before refreshing or changing the data. Select tables and figures, reorder them, add notes and export Word or Markdown. Word tables are editable. For structured tables, use **Copy full precision** to transfer numeric values to a spreadsheet.

History holds up to 60 records or 8 MiB per dataset. The oldest entries leave first. Download reports you want to keep before clearing data.

## Tools

Use **Power and sample size** to plan recruitment before importing data. **Statistics and p-values** converts test statistics and probabilities in either direction. The normal and t demos let you draw samples or pause a simulation to inspect its distribution. Select **View figure data** for the intervals, counts and percentages.

## AI assistant

To use a local Ollama server from the [web app](https://psychpen.leaf.place), add `https://psychpen.leaf.place` to [`OLLAMA_ORIGINS`](https://ollama.com/faq#how-can-i-allow-additional-web-origins-to-access-ollama).

Open the AI icon to configure a provider and model. Review the request preview before sending. The browser sends the selected service your messages, shared variable summaries, settings and tool results. Limiting shared context disables tools for that turn. Data changes and downloads require confirmation.

Ask the assistant to run an analysis, explain the current report or draw a figure. After changing a plot, regenerate it or undo changes before asking the assistant to download it. A reference such as `R1.2.3` links to the third data row of the second table in the first report of the turn.

[Software citation](../README.md#citation)
