[User guide](README.md) · [中文开发文档](../development.md) · [Repository](../../README.md)

# Development

Use Node.js 24.22.0 or newer and pnpm 12.29.0. Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm exec vp config --hooks --no-agent
pnpm run dev
```

## Workspace and releases

- Write commit subjects and bodies in English. Follow Conventional Commits, for example `feat(stats): add a public correlation API`.
- Keep numerical code and [public entry points](api.md) in `packages/psychpen`. The app imports the same TypeScript source through the `psychpen-source` condition. Interface state, Workers, reports and exports stay in the app.
- Run `pnpm run test:package` to build ES modules and declarations, pack the library and install it offline in a clean directory. The check compiles a consumer without DOM or Node types and exercises all methods. `node scripts/package-size.mjs` measures minified imports.
- Keep both package versions and the Git tag in sync. Update the versioned links in the package README, the English citation and the bilingual documentation. Before publishing, run `pnpm run ci`, inspect `npm pack` in `packages/psychpen` and publish that tarball. Verify `npm install psychpen` from outside the workspace.

## Verification

| Task                                                  | Command                               |
| ----------------------------------------------------- | ------------------------------------- |
| Run unit and integration tests                        | `pnpm test`                           |
| Check types, formatting and lint, run tests and build | `pnpm run ci`                         |
| Measure the production build                          | `node scripts/size.ts` after building |
| Rebuild both example indexes                          | `pnpm run methods`                    |
| Check deployment locally                              | `pnpm run deploy:check`               |

Open `/tests/browser.html` on the development server. Run the ten-round check in a separate browser profile. It tests imports, cancellation, chart disposal and both languages for 48 analyses, including Markdown and Word exports.

[Package benchmarks](benchmarks.md) · [Statistical validation](../verification.md) · [Analysis timings](../native-benchmarks.csv) · [Language and startup timings](../language-benchmarks.csv)

## Localization

- Keep method IDs and saved analysis settings stable. Use `menuName` for display, `useText()` in React and `tx` in report builders. Supply the Chinese and English text together. Use numbered placeholders for values.
- Keep imported names, values, expressions and historical reports intact. Only built-in examples use the column and value dictionary in `src/lib/sheet/exampleText.ts`.
- For new methods, add a title, summary, input requirements, instructions and sample settings to the catalog and method registry. Run `pnpm run methods` and `pnpm test`. The bilingual examples share the same inputs and numeric checks.
- Update the English software citation in both READMEs and [CITATION.cff](../../CITATION.cff) for each release.
- Workers inherit the language selected when the task starts. End each task on completion, cancellation or failure.

## Writing

- Write clearly and concisely in Chinese and English documentation, interfaces and reports. Cut repetition, filler and boilerplate disclaimers.
- Include what readers need at this point. Omit work logs and details that only demonstrate effort.
- Keep the README introduction to core capabilities. Put operating instructions and interface details in the user guide.
- Open comparisons with the overall finding and a few representative figures. Put individual cases and test conditions in the detailed results. Give exceptions space in proportion to their effect on the conclusion.
- Use only public datasets for README performance and agreement charts. Reserve constructed data for edge cases and describe them separately in the [benchmark guide](benchmarks.md).
- Use the names PsychPen, R and webR. Check results against R and use webR only for timing. Keep each program’s defaults for the chosen model and estimator. Name the statistics in the chart.
- In statistical reports, tool output and exports, give results and their meaning first. Omit implementation details.
- Mention anomalies or limitations only when they affect interpretation. Explain how.

## Plots

Keep estimates, density, bins and intervals in the library. The app uses the same coordinates and labels in `src/lib/plots` for previews, SVG, PNG and reports. The landing page uses the small PsychPen Round subset. The workspace loads Chill Round Gothic subsets on demand.

Run `node tests/plotReference.ts` with local R to compare the unrounded values behind the plots. The browser check covers font embedding, both PNG resolutions, stale figures and report exports.

## Documentation

Register handbook chapters in `packages/docs/guides.mjs`. Edit the Markdown in `docs/` and `docs/en/`, then run `pnpm run docs:build` to update the [English](https://psychpen.leaf.place/docs/en/) and [Chinese](https://psychpen.leaf.place/docs/) guides. TypeDoc generates the [API reference](https://psychpen.leaf.place/docs/en/api/) from public entry points and JSDoc in `packages/psychpen`. Keep [library examples](api.md) in sync with the API.

Development and release checks stay in the repository. `pnpm run build` generates the site and checks internal links. Leave `public/docs/` out of version control. The dev server generates missing pages on the first visit to `/docs/`. After edits, run `pnpm run docs:build` and refresh the page.

## Deployment

[psychpen.leaf.place](https://psychpen.leaf.place) uses Cloudflare Workers Builds. Pushes to `main` deploy after CI passes. The previous domain remains attached to the same Worker.

The Cloudflare Vite plugin produces `.cloudflare/output/v1`. The Worker serves static assets and returns 404 for unknown paths. Headers come from `public/_headers` and the build plugin.

To deploy your own instance, configure the Worker name in `cloudflare.config.ts`, run `pnpm exec cf auth login`, check the target account and run `pnpm run deploy`.

[GPL-3.0](../../LICENSE) · [Third-party notices](../../public/licenses)
