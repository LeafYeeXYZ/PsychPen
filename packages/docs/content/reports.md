[User guide](README.md) · [简体中文](zh-CN/reports.md)

# Reports

To export the latest result, select **Build report** in Statistics. To combine analyses, open **Analysis history**, select the results and choose **Build report**. You can also include standalone figures from Plots. Building a report leaves the saved results unchanged.

## Analysis history

Open **Analysis history** in Statistics. Select a result to read it, copy it or download Markdown. **Expand report** hides the list. Analyses run by the assistant remain available after you close the conversation.

Search by method or variable name. Separate terms with spaces to require all of them. Actions such as **Select all**, rerunning, exporting steps and deleting apply only to matching records. Clear the search to see earlier selections.

On a narrow screen, open a record and choose **Settings and actions** to restore settings, rerun or export that result. **Back to list** returns to the other records. Use **More actions** for step files, batch reruns and deletion.

## Compare and rerun

Select two entries and choose **Compare two** to check the results, processing steps and row counts. Review [scoring rules and longitudinal data](variables.md#scale-scoring) when comparing visits. A change to the data, missing values, imputation, derived variables or filter can mark an earlier result as historical.

Open **Data and settings** to check the software version, variable order, group coding, formulas, random seeds and model settings.

- **Restore settings** reopens the method. For a current record it also restores the report and figure. For a historical record, check the variables before calculating again.
- **Rerun now** uses the current settings and filter. **Rerun original steps** applies the saved processing steps to the source data without changing the workspace.
- Check the rows left after filtering and the complete cases for the selected columns. Pairwise deletion, grouping and full information maximum likelihood can lead to different sample sizes. Use the sample size reported for each estimate.

If you supplied a covariance matrix, search by its variable names. Both rerun options use the saved matrix and sample size. Changing the worksheet filter or preprocessing settings leaves these results current.

## Batch reruns and transfer

Selected analyses run one at a time, oldest first. You can retry a failed analysis separately. Closing the window stops the remaining jobs. Canceling keeps completed results.

Choose **Export steps** and review the preview before downloading the JSON file. It contains column names, a summary of the source data, preprocessing rules and analysis settings, including any covariance matrix and means you supplied. Formulas, group labels and filter constants can reveal sensitive information. The file omits individual rows, reports, factor scores, posterior probabilities, conversations and API keys.

On the other device, import the **same original file**, then choose **Statistics → Analysis history → Import steps**. Column names, column order, row order, types and values must match. Review the plan before running it. Imported steps leave the current workspace settings in place.

Reruns use the current language. Existing reports keep their original text. Check the [release notes](../../../CHANGELOG.md) for changes to estimators between versions. To reproduce a random sample drawn with `Math.random()`, keep the same seed, steps and row order. Older records without a seed can only restore the saved sample.

## Build a report

On a narrow screen, **Contents** lets you select and preview items. Use **Edit** to change precision, significance stars, source details, titles, notes and order. Use **Preview** to copy tables. Export before leaving the builder to keep your changes.

## Include a standalone figure

In [Plots](plots.md), generate the figure, check its data and select **Add to report**. Choose **Build report** to export figures alone or combine them with statistical results. Select **Remove figure from report** to drop an item.

Standalone figures last only for the current page and data version. Export before refreshing, closing the tab or changing the dataset, filter or missing-value settings.

A correlation analysis can supply the settings for a heatmap, and mixed ANOVA can supply those for a grouped line chart. For linear regression, select the coefficient plot to show unrounded model estimates and intervals. Rerun an older result if the intervals are missing.

## Arrange and annotate results

Select the tables and figures to include. Click an item to rename it, move it or add a note. The preview numbers tables, figures and reports separately. Keep each figure near its table and check that both use the same variables and observations. State the sample, filters and confidence level when these differ across analyses.

## Preserve numeric precision

You can change the displayed precision for descriptive statistics, Pearson, Spearman and partial correlations, simple, multiple and hierarchical linear regression, moderation, simple and multiple mediation, and moderated mediation. Reports default to three decimal places. The builder offers two to six. Very small nonzero regression coefficients use scientific notation. P-values keep at least three decimal places. Stars use unrounded p-values. Check the column headings and notes for corrections.

- **Copy table** includes all rows, even those outside the preview. Tabs separate the columns.
- **Copy full precision** omits significance stars and separates interval bounds and combined coefficients into columns. Text that a spreadsheet might interpret as a formula gets a leading apostrophe. The spreadsheet may apply its own number format.
- Older records and other methods keep the precision of the original report. For a supported method, rerun the original steps to adjust precision in the new result.

## Export and share

Before combining results, compare their versions, filters, missing-value rules, scoring, reshaping and sample sizes. Put shared information in **End note**. Export before leaving the builder to save the titles, order and notes.

Word keeps tables editable, repeats headers across pages and splits wide tables while retaining identifying columns. It embeds figures as PNG files. Markdown embeds figures as data URLs. If the destination hides them, save the images separately. Check labels, filters and individual observations for identifying information before sharing.

The builder excludes the assistant’s commentary. Follow the [assistant’s references](assistant.md#check-the-sources) to review the calculations.

## Save and delete records

History holds up to 60 records per dataset and 8 MiB in total in this browser. The oldest records leave first. Download oversized reports directly. To remove records, select them and confirm **Delete**. Clearing or replacing the dataset removes its history.

Download individual factor scores or posterior probabilities before leaving the current result. In a temporary session or when browser storage is low, export your results and steps promptly. Keep the original data with the steps file.
