# Development

Use Node.js 24.22.0 or newer and pnpm 12.29.0. Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm exec vp config --hooks --no-agent
pnpm run dev
```

## Workspace and releases

- Write commit subjects and bodies in English. Follow Conventional Commits, for example `feat(stats): add a public correlation API`.
- Write [CHANGELOG.md](../../../CHANGELOG.md) entries by hand in English, newest first. Link each version to its GitHub comparison and append the release date (`YYYY-MM-DD`). Reuse the entry for the GitHub Release.
- List any **Breaking changes** first, with migration steps. Group other user-facing changes under **Added**, **Changed**, **Fixed** or **Removed** as needed. Explain when rerunning an analysis can change results. Omit commit lists, internal refactors and repeated navigation links.
- Keep numerical code and [public entry points](https://psychpen.leaf.place/docs/api/) in `packages/psychpen`. The app imports the same TypeScript source through the `psychpen-source` condition. Interface state, browser Workers, reports and exports stay in the app.
- Run `pnpm run test:package` to build ES modules and declarations, pack the library and install it offline in a clean directory. The check compiles a consumer without DOM or Node types and verifies public exports and runtime dependencies. `node scripts/package-size.mjs` measures minified imports.
- Update both package versions, the versioned license links in the package README, the English citation and the bilingual documentation. Tag the release commit with an annotated `vX.Y.Z` tag matching both versions. Before publishing, run `pnpm run ci`, inspect `npm pack` in `packages/psychpen` and publish that tarball. Verify `npm install psychpen` from outside the workspace.

### Wasm parallelism

- Give each Worker its own Wasm instance and linear memory. Keep the web app usable without cross-origin isolation.
- Choose up to 8 compute threads per analysis based on workload, available cores and memory. Count the coordinator when it generates bootstrap indices or advances the random stream for EFA. When it waits for WLSMV panels or latent profile fits, count only the compute Workers.
- The web app schedules work from the analysis Worker. Keep the package API synchronous. Use built-in `worker_threads` where supported and run direct browser calls on one thread. Fall back to one thread if parallel execution fails.
- Preserve the random sequence and combine results in the original draw, start or panel order. For a fixed seed, verify that parallel and single-threaded calls give identical results in the same runtime.

The package includes precompiled Wasm SIMD kernels. After editing the C sources or headers in `packages/psychpen/wasm`, run `node packages/psychpen/wasm/build.mjs` with Zig 0.14.1 on the path and commit the regenerated `src/core/kernels.ts` in the package. Keep the TypeScript fallback and check that results agree with and without WebAssembly.

## Verification

| Task                                                                   | Command                     |
| ---------------------------------------------------------------------- | --------------------------- |
| Test the library in isolation                                          | `pnpm run test:lib`         |
| Test the app and Worker                                                | `pnpm run test:web`         |
| Check integration and distribution                                     | `pnpm run test:integration` |
| Check published tables and charts                                      | `pnpm run test:docs`        |
| Run unit and integration tests                                         | `pnpm test`                 |
| Check types, formatting and lint, run tests and build                  | `pnpm run ci`               |
| Compare app, Worker and package sizes after building                   | `pnpm run ci:size`          |
| Run ten rounds in Chromium and WebKit                                  | `pnpm run ci:browser`       |
| Verify R outputs and rebuild independent references in temporary files | `pnpm run ci:accuracy`      |
| Compare performance with the previous release                          | `pnpm run ci:bench`         |
| Check release metadata, run all four checks and dry-run deployment     | `pnpm run ci:release`       |
| Check deployment locally                                               | `pnpm run deploy:check`     |

Statistical benchmarks, pinned public data and reference results live in `packages/psychpen/benchmarks`. The app and library tests read the same public CSVs from `packages/psychpen/benchmarks/datasets`. Run `pnpm test` in `packages/psychpen` to test the library independently. App tests use the public package exports. Integration tests live in `tests/*.integration.test.ts`.

After installation, `pnpm run ci` runs offline. It recomputes the public benchmark results against saved independent references. Install browsers once with `pnpm exec playwright install chromium webkit`. GitHub Actions runs the same CI and browser checks on pull requests and pushes to main. Browser checks cover import, cancellation, chart disposal and bilingual Word and Markdown exports.

`ci:size` reports changes from `scripts/size-baseline.json`. To refresh reviewed sizes, run `node scripts/size.ts --update` and `node scripts/package-size.mjs --update` after building both packages. `ci:release` does not publish. After tagging, `node scripts/check-release.mjs --tag` verifies the tag at HEAD.

[Performance](benchmarks.md) · [Numerical accuracy](accuracy.md) · [Statistical validation](zh-CN/verification.md) · [Analysis timings](native-benchmarks.csv) · [Language and startup timings](language-benchmarks.csv)

## New statistical methods

- Export the function and types, test the installed package, and cover normal and invalid inputs.
- Connect the form, defaults, validation, report and assistant tool. Check saved settings, replay and exports with the same example in both languages.
- Update both guides and the [JSDoc](#writing) for new or changed public APIs. [Build and check the documentation](#documentation).
- Add sample settings in `tests/fixtures/methods.ts`. Map the stable ID to its public functions and benchmark in `tests/fixtures/methodCoverage.ts`. If a public benchmark does not apply, record the reason there.
- Check independent reference values and R results, then update the public benchmarks and summaries as applicable.

## Benchmark updates

Only public datasets count toward README results. Document constructed cases separately in the [additional checks](accuracy.md#additional-checks). Version comparisons do not update public timings.

- Run the relevant tests during development. For optimization, use a command such as `pnpm run ci:bench Factorial` to compare runtimes with the previous release over seven alternating batches. This requires Git and tar. Set `BENCH_BASE` to select another trusted Git revision. Review increases above the median absolute deviation against the runtime criteria below. BIG5 runs only when you specify `WLSMVBig5`, `LPABig5` or `BIG5`.
- [Refresh public timings](benchmarks.md#updating-timings) for PsychPen alone by default. Include all cases affected by shared code changes. For new cases or changes to comparison conditions, use `--full` for the affected cases. Rerun all engines and cases before a major release.
- Rebuild independent references when numerical results change. Install the [benchmark dependencies](accuracy.md#reproduction), including mpmath and the R packages carData, car, afex, emmeans, psych and GPArotation. Run `pnpm run ci:accuracy` to check non-BIG5 reference files, factorial edge cases and [scale development models](accuracy.md#scale-development-checks). [Verify BIG5 separately](accuracy.md#verifying-big5). Update the tables, charts and README summaries in both languages and run `pnpm run test:docs`.

## Numerical accuracy and performance

Use one error limit per result on well-conditioned, ordinary inputs. For an estimate x and an independent reference r, check `|x − r| / max(1, |r|)` before rounding. The [public benchmarks](accuracy.md#numerical-accuracy-and-comparison-with-r) check PsychPen and R at their defaults against the same references and limits. Report absolute differences between the two programs separately.

| Statistic or method                                                                 | Error limit |
| ----------------------------------------------------------------------------------- | ----------: |
| Counts, sample sizes, integer degrees of freedom and deterministic discrete choices |           0 |
| All continuous statistics                                                           |       10⁻¹² |

### Checking accuracy

- Match the inputs, sample and estimator. Prefer direct calculations using formulas or finite enumeration. Otherwise use independent high-precision numerical solutions. Compute both types of reference at 100 decimal digits and repeat at 150. Require a relative difference of at most 10⁻³⁰ for nonzero results and an exact match for zeros. For iterative methods, check convergence, feasibility and the nature of the solution. Inspect absolute residuals near zero. Mark results without a reliable reference as unverified.
- Divide log likelihood, AIC and BIC by sample size first. For tiny probabilities, check relative errors or log tails to distinguish premature underflow from values outside the floating-point range. Align factor signs, class labels and scales. Fix resampling indices. Report ill-conditioned problems, boundary solutions, approximations and simulation errors separately.
- Record each result above its limit and check definitions, conditioning and implementation. Once a method meets its limit, prioritize speed and stability.

### Weighing runtime costs

Warm up on the same machine and alternate the old and new implementations. Batch short calls and distinguish complete calls from individual steps. Report absolute times, median paired percentage changes and variability for each dataset. Apply the following criteria when the slowdown exceeds timing noise.

| Increase in runtime | Decision                                                              |
| ------------------- | --------------------------------------------------------------------- |
| Up to 2%            | Require a clear benefit.                                              |
| Over 2% to 5%       | Require a substantial gain in accuracy or stability.                  |
| Over 5% to 10%      | Consider only methods that still exceed their error limit.            |
| Over 10%            | Prefer a different algorithm or refine only the results that need it. |

## Localization

- Keep method IDs and saved analysis settings stable. Use `menuName` for display, `useText()` in React and `tx` in report builders. Supply the Chinese and English text together. Use numbered placeholders for values.
- Keep imported names, values, expressions and historical reports intact.
- For new methods, add a title, summary, input requirements, instructions and sample settings to the catalog and method registry. Run `pnpm test` to check both languages against the same inputs and expected values.
- Update the English software citation in both READMEs and [CITATION.cff](../../../CITATION.cff) for each release.
- Workers inherit the language selected when the task starts. End each task on completion, cancellation or failure.

## Writing

- Write clearly and concisely in Chinese and English documentation, interfaces and reports. Cut repetition, filler and boilerplate disclaimers.
- List public exports explicitly at each library entry point. Keep internal helpers out of the public API.
- Document each public API, member and overload in JSDoc. For each description, write English first, then a blank line and equivalent Simplified Chinese.
- Explain every parameter and type parameter, including those of callbacks and returned functions. Cover relevant defaults, constraints, units, edge cases, return values and exceptions. Avoid restating the signature.
- Use English for all other comments. Keep a comment only when it explains a constraint, decision or risk that the code alone leaves unclear.
- Include what readers need at this point. Omit work logs and details that only demonstrate effort.
- Keep the README introduction to core capabilities. Put operating instructions and interface details in the user guide.
- Open comparisons with the overall finding and a few representative figures. Put individual cases and test conditions in the detailed results. Give exceptions space in proportion to their effect on the conclusion.
- Use only public datasets for README benchmarks. Reserve constructed data for edge cases and describe them separately in the [additional checks](accuracy.md#additional-checks).
- Use the names PsychPen, R and webR. Check results against R and use webR only for timing. Keep each program’s defaults for the chosen model and estimator. Name the statistics in the chart.
- In statistical reports, tool output and exports, give results and their meaning first. Omit implementation details.
- Mention anomalies or limitations only when they affect interpretation. Explain how.

## Plots

Keep estimates, density, bins and intervals in the library. The app uses the same coordinates and labels in `src/lib/plots` for previews, SVG, PNG and reports. The landing page uses the small PsychPen Round subset. The workspace loads Chill Round Gothic subsets on demand.

Run `node packages/psychpen/tests/plotReference.ts` with local R to compare the unrounded values behind the plots. The browser check covers font embedding, both PNG resolutions, stale figures and report exports.

## Documentation

Register chapters in `packages/docs/guides.mjs`. Keep Quick start separate, then group chapters under Statistics library and Web app. Give performance and numerical accuracy separate chapters.

Link READMEs to the [English](https://psychpen.leaf.place/docs/) and [Chinese](https://psychpen.leaf.place/docs/zh-CN/) guides. Edit guide Markdown in `packages/docs/content/` and its `zh-CN/` subdirectory. Keep links in context. The site supplies chapter menus, page outlines, language switching and home links.

TypeDoc generates the entire [API reference](https://psychpen.leaf.place/docs/api/) from public exports and bilingual JSDoc in `packages/psychpen`. Limit the index to module links and short summaries. Put usage notes and examples in JSDoc. Do not maintain a parallel Markdown reference, function list or parameter table.

Run `pnpm run docs:build` after edits to check bilingual JSDoc, generated pages and internal links. For navigation or layout changes, inspect both languages on desktop and mobile.

Development and release checks stay in the repository. `pnpm run build` includes the docs build. Leave `public/docs/` out of version control. The dev server generates missing pages on the first visit to `/docs/`.

## Deployment

[psychpen.leaf.place](https://psychpen.leaf.place) uses Cloudflare Workers Builds. Pushes to `main` deploy after CI passes. The previous domain remains attached to the same Worker.

The Cloudflare Vite plugin produces `.cloudflare/output/v1`. The Worker serves static assets and returns 404 for unknown paths. Headers come from `public/_headers` and the build plugin.

To deploy your own instance, configure the Worker name in `cloudflare.config.ts`, run `pnpm exec cf auth login`, check the target account and run `pnpm run deploy`.

[GPL-3.0](../../../LICENSE) · [Third-party notices](../../../public/licenses)
