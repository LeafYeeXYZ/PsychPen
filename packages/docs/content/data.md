# Data

Use **Import data** or drop a file onto the opening screen.

## Public datasets

Select **Public datasets** and click a row to load one of the [22 datasets](benchmarks.md#data-and-models). The list shows row counts before filtering. PsychPen preserves the original variable names and values and omits the extra row index in Rdatasets files. In BIG5, 0 indicates a skipped item.

## Prepare a file

- Put column names in the first row of a spreadsheet. PsychPen uses the first sheet of XLS and XLSX workbooks. Formulas use their saved results and are not recalculated.
- Use UTF-8 for CSV and TXT files and separate fields with commas, tabs or semicolons. For JSON, supply an array of objects with one object per row.
- You can also open SAV, DTA and Parquet files. For Parquet, use uncompressed files or Snappy compression. For SAV files, review variable labels, measurement levels and missing codes in **Variables → Review fields**.

## Check the import

Drag a column header to move the column. Drag its edge to adjust the width. Exported files keep the original column order.

Check row and column counts before analysis. Look for numbers imported as text and codes such as −99 that might be counted as scores. Define [missing values](variables.md) before calculating scores or fitting models.

## Save or replace a dataset

**Export data** saves the processed rows that pass the current filter. Choose XLSX, CSV or JSON. Keep the original file separately.

Clearing or replacing a dataset removes its settings and [statistical report](reports.md). Export the results you need first.

## Storage and privacy

The workspace is stored in the current browser for the current site. A different domain has separate storage. If you see a temporary session notice, export before refreshing or closing the tab.

The [AI assistant](assistant.md) is optional. Review the information that would go to your chosen service before sending a request.
