[User guide](README.md) · [简体中文](zh-CN/assistant.md)

# AI assistant

Use the assistant to run an analysis, explain a result or prepare a plot. Open the AI panel to choose a provider and model.

## Review what you share

Check the request preview for messages, variable summaries, settings and tool results before sending them to your chosen provider. Limiting the shared context disables tools for that turn. Review any proposed change to data or file download before confirming.

For local Ollama, include `https://psychpen.leaf.place` in [OLLAMA_ORIGINS](https://ollama.com/faq#how-can-i-allow-additional-web-origins-to-access-ollama) when using the main site.

## Try an analysis

With the [statistics practice data](methods.md) open, ask the assistant to compare Posttest between groups while controlling for Pretest. Review the outcome, factor, covariate and included sample before interpreting the group difference.

To compare changes, ask for a mixed ANOVA of Pretest, Midtest and Posttest by Group. Inspect the interaction and the corresponding group means.

## Check the sources

A reference such as `R1.2.3` links to the third data row of the second table in the first report of that turn. Follow the reference to check the estimate and its uncertainty. After changing a plot, regenerate it or undo the change before downloading.
