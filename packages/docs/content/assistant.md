# AI assistant

The assistant prepares data, runs analyses and creates plots using PsychPen. It can cite calculation reports when interpreting results. Without a dataset, it can use [Tools](tools.md) to plan sample sizes, convert p-values or simulate sampling.

## Set up the assistant

The assistant is off by default. In **AI**, choose a provider or enter a custom API URL, enter your API key, turn on **Enable AI assistant** and save.

Custom endpoints must allow cross-origin browser requests and support the Responses API, streaming and [function calling](https://developers.openai.com/api/docs/guides/function-calling). Use HTTPS for remote endpoints. Enter the base URL, such as `https://api.openai.com/v1`.

**The key stays in memory for the current session by default.** Selecting **Remember key on this device** stores it locally as plain text. Switching to a different origin clears the key field. Changing the endpoint, key or model resets the conversation. Changing only the reasoning effort preserves it.

## Example requests

Use [mixed ANOVA](statistics/anova.md#mixed-anova) to compare changes in weight across treatment groups.

```markdown
Run a mixed ANOVA on anorexia, grouping by Treat.
Use Prewt for pretreatment weight and Postwt for posttreatment weight.
Plot each group’s mean weight over time and interpret the time-by-group interaction.
```

Use [exploratory factor analysis](statistics/efa.md) to examine a scale’s structure and identify items with similar loadings on two factors.

```markdown
Treat anxious, jittery, nervous, calm, relaxed and at.ease in small.msq as ordinal items.
Run parallel analysis with 100 permutations per item and calculate MAP.
Extract two factors with Geomin rotation.
Which item has the smallest gap between its primary and secondary loadings?
```

Compare latent means across two schools under [partial measurement invariance](statistics/cfa.md#partial-invariance).

```markdown
Fit a single factor to x4, x5 and x6 in HS1939, grouping by school.
Use ML and test through scalar invariance with Pasteur as the reference group.
Free the x6 intercept in Grant-White.
How far apart are the latent means in units of the Pasteur group’s factor standard deviation?
```

## Data changes and confirmation

Opening a public dataset, modifying data and downloading files each require confirmation. **Decline and stop** skips the pending action and all remaining steps. Stopping a conversation or editing a request leaves completed changes in place.

- Import personal files or clear the entire dataset manually in **[Data](data.md)**. Clearing the dataset resets the conversation.
- Preview and confirm field reviews, scale scoring and reshaping in **[Variables](variables.md)**. The assistant can then analyze the resulting columns.
- Custom exports run in an isolated environment without network access. The code and file name are available for review before confirmation.

## Results and references

Reports start at `R1` for each question. `【R1】` refers to the first report. `【R1.2.3】` points to the third data row of its second table, excluding the header. A citation opens the original report and highlights the referenced row. Changes to the data or filters mark earlier results as historical. Rerun the analysis for the new sample.

Use **View in Statistics** or **Show plot again** to adjust settings and add results to the [statistical report](reports.md). After changing a plot, regenerate it or undo the changes before downloading. If you switch pages or run a calculation manually while the assistant is working, any late result stays in the conversation and subsequent actions stop.

Replies support LaTeX formulas and Mermaid diagrams. Copying a reply preserves the Markdown source.

## Shared data and context

The browser sends your provider the conversation, current page, variable names, summary statistics, missing-value and imputation settings, filters and relevant tool results. Results may include group names, reports and plot settings. When reading a plot, the assistant receives the selected variables and some settings, without the image.

Variable summaries cover the data before filtering, up to 40 columns at a time. The assistant can search by column name or request more pages. For summaries of the filtered sample, ask for descriptive statistics.

When the estimated input reaches 400,000 tokens, the assistant tries to summarize earlier messages using the model. The summary may omit details. The original messages and reports remain available during the current session.
