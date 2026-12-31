# PsychPen

- Write commit subjects and bodies in English. Use Conventional Commits with an optional scope, e.g. `feat(stats): add a public correlation API`.
- Keep statistical algorithms in `packages/psychpen`. The web app handles interface state, browser Workers, reports and exports.
- Follow the [Wasm parallelism rules](packages/docs/internal/development.md#wasm-parallelism). Give each Worker its own Wasm instance and linear memory. Choose up to 8 compute threads per analysis based on workload, available cores and memory. Preserve synchronous APIs, seeded results and single-threaded fallbacks.
- Keep the web interface and user documentation bilingual. Use English for internal docs, citations and [release notes](packages/docs/internal/development.md#workspace-and-releases).
- [Write for the reader](packages/docs/internal/development.md#writing). Cut repetition, filler, boilerplate disclaimers and work logs. Introduce core capabilities in READMEs. Put operating instructions in the guide.
- Link READMEs to the online guides. Maintain [documentation navigation](packages/docs/internal/development.md#documentation) only on the site.
- Generate the API reference solely from public exports and JSDoc. Keep the index concise. Document every public API, member, overload, parameter and type parameter, including callback parameters.
- Write documentation comments in English, then Simplified Chinese. Use English for other comments and keep only those explaining a non-obvious constraint, decision or risk.
- Lead comparisons with the overall finding and a few representative figures. Give exceptions space in proportion to their impact. Put individual cases and test conditions in the detailed results.
- Before completing a [new statistical method](packages/docs/internal/development.md#new-statistical-methods), check the public API, web app, assistant, bilingual guides, examples, saved records, exports, package tests and independent references. Link its public benchmark in `tests/fixtures/methodCoverage.ts` or explain why none applies.
- Follow the [benchmark update procedure](packages/docs/internal/development.md#benchmark-updates). Include only public datasets in README totals. Keep constructed checks and version comparisons separate. During optimization, compare only affected PsychPen cases with `pnpm run ci:bench <IDs>`. Reuse unchanged R and webR timings. Use `run.mjs --full` for new cases, changed comparison conditions and major releases. Refresh both languages when updating public results.
- Label the engines PsychPen, R and webR. Compare results with R and use webR only for timing. Name the statistics in each chart and keep the software defaults for the chosen model and estimator.
- Lead reports, tool output and exports with results and their meaning. Omit implementation details. Explain only issues that affect interpretation.
- Apply the [numerical accuracy and performance limits](packages/docs/internal/development.md#numerical-accuracy-and-performance) to statistical changes. Verify accuracy against independent references and benchmark performance with alternating runs.
- Run `vp run ci` before release. See [package checks](packages/docs/internal/development.md#verification) and [release verification](packages/docs/internal/verification.md).
