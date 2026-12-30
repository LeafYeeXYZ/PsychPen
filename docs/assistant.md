[User guide](README.md) · [简体中文](zh-CN/assistant.md)

# AI assistant

Use the assistant to run an analysis, explain a result or prepare a plot. Open the AI panel to choose a provider and model.

## Review what you share

Check the request preview for messages, variable summaries, settings and tool results before sending them to your chosen provider. Limiting the shared context disables tools for that turn. Review any proposed change to data or file download before confirming.

For local Ollama, include `https://psychpen.leaf.place` in [OLLAMA_ORIGINS](https://ollama.com/faq#how-can-i-allow-additional-web-origins-to-access-ollama) when using the main site.

## Request an analysis

If you have no data loaded, ask the assistant to open a public dataset by name. Check the dataset in **Open public dataset** before confirming.

Describe the comparison and name the columns in your data. For a group comparison adjusted for baseline scores, identify the outcome, grouping factor and baseline covariate. Check which participants the analysis includes before interpreting the adjusted difference.

To compare changes across groups with a mixed ANOVA, specify the grouping column and list the measurement columns in chronological order. Inspect the time-by-group interaction and the corresponding means.

## Check the sources

A reference such as `R1.2.3` links to the third data row of the second table in the first report of that turn. Follow the reference to check the estimate and its uncertainty. After changing a plot, regenerate it or undo the change before downloading.
