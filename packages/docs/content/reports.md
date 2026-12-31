# Statistical report

Open **Statistical report** in **Statistics** or **Plots** at any time. The number on the button counts each analysis, including its tables and figures, as one item. Each figure added from [Plots](plots.md) counts separately.

## Build a report

1. After running an analysis or generating a plot, select **Add to report**. The button changes to **Added**. Add [AI assistant](assistant.md) results the same way. The assistant’s commentary stays in the conversation.
2. Open **Statistical report**. Select an item in the list to jump to it in the preview. Use the arrows to reorder items. You can also remove an item or clear the report.
3. Export to Word or Markdown. Word keeps tables editable and embeds figures as PNG files. Markdown embeds figures as data URLs, which some platforms hide.

Changing filters or variable settings leaves existing items unchanged. To keep both versions, run the analysis or generate the plot again and select **Add to report**.

## Decimal places and copying tables

Set **Decimal places** to a value from 2 to 6 for supported tables, including descriptive statistics, Pearson correlations and linear regression. The default is 3. Other tables keep their original precision. P-values keep at least 3 decimal places. Significance stars use unrounded p-values.

In **Statistics**, copy a supported table as displayed or copy unrounded values. When pasted into a spreadsheet, the unrounded values omit significance stars and put interval bounds in separate columns.

## Local storage

The report stays with the data in this browser across page refreshes. Clearing or replacing the data also clears the report. PsychPen warns you if you have unexported changes. In a temporary session, export before refreshing or closing the tab.

Download individual factor scores and posterior probabilities separately from the current analysis result.
