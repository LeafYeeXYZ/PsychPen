[User guide](README.md) · [简体中文](zh-CN/data.md)

# Import and export data

Use **Import data** or drop a file onto the opening screen.

## Example data

Select **Example data**, choose a category and search by name or description. Select a row to load the dataset.

- **Simulated data** contains four datasets. Open **Reading and learning** for 300 students in three groups. Column names and labels use the language selected at import.
- **Public datasets** contains the [22 benchmark datasets](benchmarks.md#data-and-models) with their original variable names and values. PsychPen omits the extra row index in Rdatasets files. The picker shows all rows before any exclusions. In BIG5, 0 indicates a skipped item.

## Prepare a file

- Put column names in the first row of a spreadsheet. PsychPen uses the first sheet of XLS, XLSX and Numbers workbooks.
- CSV and TXT files should have one record per row. For JSON, supply an array of objects with one object per row.
- You can also open SAV, DTA and Parquet files. For SAV files, review variable labels, measurement levels and missing codes in **Variables → Review fields**.

## Check the import

Check row and column counts before analysis. Look for numbers imported as text and codes such as −99 that might be counted as scores. Define [missing values](variables.md) before calculating scores or fitting models.

![Data grid and variable columns](../readme/en/data.png)

## Save or replace a dataset

**Export data** saves the processed rows that pass the current filter. Choose XLSX, CSV, Numbers or JSON. Keep the original file for [rerunning analyses](records.md).

Clearing or replacing a dataset removes its settings and analysis history. Export the results you need first.

## Storage and privacy

The workspace is stored in the current browser for the current site. A different domain has separate storage. If you see a temporary session notice, export before refreshing or closing the tab.

The [AI assistant](assistant.md) is optional. Review the information that would go to your chosen service before sending a request.
