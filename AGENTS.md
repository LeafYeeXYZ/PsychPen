# PsychPen

- Write commit subjects and bodies in English. Use Conventional Commits with an optional scope, e.g. `feat(stats): add a public correlation API`.
- Keep statistical algorithms in `packages/psychpen`. The web app handles interface state, Workers, reports and exports.
- Keep the web interface and user documentation bilingual. Use English for citations.
- [Write clearly and concisely](docs/en/development.md#writing) in both languages. Cut repetition, filler and boilerplate disclaimers.
- Lead reports, tool output and exports with results and their meaning. Omit implementation details. Explain only issues that affect interpretation.
- Run `vp run ci` before release. See [Development](docs/en/development.md) for package checks.
