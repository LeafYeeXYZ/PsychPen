# PsychPen

- Write commits in English using Conventional Commits with an optional scope.
- Keep statistical algorithms in `packages/psychpen`. Follow the [app and library boundaries](packages/docs/internal/development.md#architecture) and [Wasm parallelism rules](packages/docs/internal/development.md#wasm-parallelism).
- For [new methods](packages/docs/internal/development.md#new-statistical-methods), cover the library, app, assistant, guides and exports. Check statistical changes against [accuracy and performance limits](packages/docs/internal/development.md#numerical-accuracy-and-performance) and follow the [benchmark procedure](packages/docs/internal/development.md#benchmark-updates).
- Keep the interface and user guides bilingual. Use English for internal docs, citations and release notes.
- Get the user’s explicit approval before editing either documentation landing page, `AGENTS.md` or [the development guide](packages/docs/internal/development.md).
- Get the user’s explicit approval before editing the repository root’s `README.md` or `README.zh-CN.md` unless the changes only update numbers.
- Write JSDoc in English, then Simplified Chinese. Use English for other comments and explain only non-obvious constraints, decisions or risks.
- Write for the reader. Cut repetition, filler, boilerplate disclaimers and work logs. Introduce core capabilities in READMEs. Put instructions in the [online guides](packages/docs/internal/development.md#documentation).
- Lead comparisons with the overall finding and representative figures. Keep exceptions proportionate and put test conditions and individual cases in the details.
- Lead reports, tool output and exports with results and their meaning. Omit implementation details. Explain only issues that affect interpretation.
- Run `vp run ci` before release. Follow the [release and deployment checklist](packages/docs/internal/development.md#releases-and-deployment).
