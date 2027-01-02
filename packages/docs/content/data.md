# Data

## Import data

Use **Import data** or drop a file onto the home page. Column names must be unique and nonempty after trimming whitespace.

| Format            | Import rules                                                                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Excel (XLS, XLSX) | PsychPen reads the first sheet, using the first row as column names and the saved results of formulas.                                       |
| CSV, TXT          | Use UTF-8 with commas, tabs or semicolons as delimiters.                                                                                     |
| SPSS (SAV)        | Review variable labels, measurement levels and value labels, and apply missing-value rules in **[Variables](variables.md) → Review fields**. |
| Stata (DTA)       | PsychPen replaces labeled numeric codes with their value labels.                                                                             |
| Parquet           | Use Snappy compression or an uncompressed file.                                                                                              |
| JSON              | Supply an array of objects, one per row.                                                                                                     |

Blank cells count as missing. Integer strings with leading zeros and numbers with an absolute value above about 900.7 billion remain text. For example, in **Compute a variable**, `:::timestamp::: / 1000` converts a 13-digit timestamp in milliseconds to a numeric value in seconds.

Select or drop several files to **Append rows**. Columns match by name and keep their first definition. Missing columns stay blank. Checking IDs flags missing and duplicate values without dropping rows. Keep the source filename if it identifies the participant or batch.

With a table open, use **Data actions** to append rows or **Merge by ID**. A merge keeps every current row, leaves unmatched fields blank and renames incoming columns that would overwrite existing ones. IDs must match exactly, including leading zeros. Only the incoming table requires unique, nonempty IDs.

Both operations use the full table before filtering. **Restore original data** will return to the combined table. Computed values, scores, random draws, assignments and saved reports stay fixed. Missing-value rules, imputation, transformations and filters run again.

[API · `readSheet`](https://psychpen.leaf.place/docs/api/functions/sheet.readSheet/) · [API · `prepareRows`](https://psychpen.leaf.place/docs/api/functions/sheet.prepareRows/)

## Public datasets

The home page lists [22 public datasets](benchmarks.md#data-and-models) with row counts before filtering. PsychPen keeps the original variable names and values and omits the extra row index from Rdatasets. In BIG5, `0` indicates a skipped item.

## Preview and export

When a filter is active, the row count shows retained rows / total rows. XLSX, CSV and JSON exports include only rows that pass the filter and reflect missing-value rules, imputation and new variables.

Changing the column order or decimal places in the preview has no effect on exports. SAV value labels are for display only. Analyses and exports use the original codes.

[API · `writeSheet`](https://psychpen.leaf.place/docs/api/functions/sheet.writeSheet/)

## Storage and privacy

Analyses, plots and file conversions run in the browser. The dataset, variable settings and [statistical report](reports.md) persist across refreshes in site storage. Browsers and domains have separate storage. In a temporary session, refreshing or closing the page discards the workspace.

**Clearing or replacing the dataset also clears variable settings and the statistical report.** The original file stays intact.

The [AI assistant](assistant.md) is off by default. When you send a message, your chosen provider receives the conversation, variable summaries, filters and relevant analysis results.
