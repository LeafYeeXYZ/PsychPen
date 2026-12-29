[User guide](README.md) · [简体中文](zh-CN/records.md)

# Analysis history and reruns

Open **Analysis history** in Statistics. Search for a method or column name and open a result to inspect the original report. Select two entries to compare their settings, samples and results.

## Choose what to rerun

- **Rerun now** applies the current variable settings and filter.
- **Rerun original steps** reapplies the recorded processing to the source data. The current workspace settings stay in place.

Each run adds an entry. Compare the number of rows after filtering with the sample size reported by the model. Missing-data rules can change the effective sample.

## Transfer an analysis

Choose **Export steps** and review the preview. The JSON includes column names, processing rules and analysis settings. Formulas and constants can reveal information. The file omits the individual data rows and saved reports.

On the other device, import the same original file. Choose **Import steps** and inspect the plan before running it. Column names, order, row order, types and values must match.

## Keep a copy

History holds up to 60 entries per dataset and 8 MiB in total. Older entries may be evicted. Clearing or replacing the dataset removes its history. Save [reports](publication.md) before doing so. Download posterior probabilities directly after fitting a profile model.
