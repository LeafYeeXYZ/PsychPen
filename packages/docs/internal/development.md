# Development

Use Node.js 24.22.0 or newer and pnpm 12.29.0. Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm exec vp config --hooks --no-agent
pnpm run dev
```

Use `vp check` for read-only formatting, lint and type checks. `pnpm run check` generates Worker types, formats files and runs lint. The pre-commit hook runs `vp staged`.

## Workspace and releases

- Write commit subjects and bodies in English. Follow Conventional Commits, for example `feat(stats): add a public correlation API`.
- Write [CHANGELOG.md](../../../CHANGELOG.md) entries by hand in English, newest first. Link each version to its GitHub comparison and append the release date (`YYYY-MM-DD`). Reuse the entry for the GitHub Release.
- List any **Breaking changes** first, with migration steps. Group other user-facing changes under **Added**, **Changed**, **Fixed** or **Removed** as needed. Explain when rerunning an analysis can change results. Omit commit lists, internal refactors and repeated navigation links.
- Update both package versions, the package README’s license links, [CITATION.cff](../../../CITATION.cff), both README citations and the bilingual guides. Create a matching annotated `vX.Y.Z` tag on the release commit. Verify it with `node scripts/check-release.mjs --tag`.
- Before publishing, run `pnpm run ci`, inspect the tarball from `npm pack` in `packages/psychpen` and publish that tarball. Verify `npm install psychpen` outside the workspace.

## Architecture

- Keep numerical code and [public entry points](https://psychpen.leaf.place/docs/api/) in `packages/psychpen`. The app uses the same source through the `psychpen-source` condition.
- Keep UI and navigation in `src/components` and `src/hooks`, data preparation and replay in `src/lib/study` and `src/lib/records`, and file handling in `src/lib/sheet`. The assistant and its tools live in `src/agent` and `src/tools`.
- Forms and assistant tools share report functions in `src/lib/calculates`. Return unrounded table values, Markdown and plot parameters. Keep individual profile probabilities only in the current result. Use `src/lib/publication` for report editing and exports.
- Run small calculations directly. Use `runWorker` in `src/lib/calculates/task.ts` for expensive tasks. Release listeners, Workers and temporary plots on success, failure, cancellation or page exit.
- For latent models, preserve row order within groups when transferring buffers. Check dimensions before allocating missing-pattern or ordinal weight matrices. Bootstrap whole rows within groups. For FIML, share sufficient statistics by missingness pattern. Solve recursive paths equation by equation only for complete data without correlated residuals.

### Dependencies and licenses

- The repository includes the code from [PsychLib 1.24.3](https://github.com/LeafYeeXYZ/PsychLib/tree/4f2cc44327f6c6dbfb7eea3608bb0266838112db) and [PsychSheet 1.0.8](https://github.com/LeafYeeXYZ/PsychSheet/tree/1b003c5aeebd321ed638985b8027f74f8ce4fc2b) under [GPL-3.0](../../../LICENSE). Neither archived package needs installation.
- Preserve the signed-value fix in SheetJS DTA 0.0.2 and the browser adaptation of savvy for SAV files. When upgrading SheetJS, retest the Numbers negative-value patch in `pnpm-workspace.yaml`.
- Tukey and Games–Howell share the studentized range distribution in `core/distribution/range.ts`, based on jstat-esm 2.0.2. Recheck distribution changes against R and the public benchmarks.
- Ship the [third-party notices](../../../public/licenses) and font licenses in `public/fonts`. Vite generates `/licenses/dependencies.md`.

### Wasm parallelism

- Give each Worker its own Wasm instance and linear memory. Keep the web app usable without cross-origin isolation.
- Choose up to 8 compute threads per analysis based on workload, available cores and memory. Count the coordinator when it generates bootstrap indices or advances the random stream for EFA. When it waits for WLSMV panels or latent profile fits, count only the compute Workers.
- The web app schedules work from the analysis Worker. Keep the package API synchronous. Use built-in `worker_threads` where supported and run direct browser calls on one thread. Fall back to one thread if parallel execution fails.
- Preserve the random sequence and combine results in the original draw, start or panel order. For a fixed seed, verify that parallel and single-threaded calls give identical results in the same runtime.

The package includes precompiled Wasm SIMD kernels. After editing the C sources or headers in `packages/psychpen/wasm`, run `node packages/psychpen/wasm/build.mjs` with Zig 0.14.1 on the path and commit the regenerated `src/core/kernels.ts` in the package. Keep the TypeScript fallback and check that results agree with and without WebAssembly.

## Verification

| Task                                                                   | Command                     |
| ---------------------------------------------------------------------- | --------------------------- |
| Test the packaged library                                              | `pnpm run test:package`     |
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

See [Verification](verification.md) for test cases and independent checks. The app and library share public fixtures in `packages/psychpen/benchmarks/datasets`. App tests use public exports. Cross-module tests live in `tests/*.integration.test.ts`.

- `test:package` packs the ES modules and declarations, installs them offline and checks exports, runtime dependencies and compilation without DOM or Node types.
- After installation, CI runs offline against saved references. Install browsers once with `pnpm exec playwright install chromium webkit`. GitHub Actions runs CI and browser checks on pull requests and pushes to main.
- To refresh reviewed size baselines, run `node scripts/size.ts --update` and `node scripts/package-size.mjs --update` after building both packages.

## New statistical methods

- Export the function and types, test the installed package, and cover normal and invalid inputs.
- Register a stable ID, menu order, search aliases and input requirements in `src/lib/methods.ts`. Connect the lazy-loaded form, defaults, validation, report and assistant tool. Check saved settings, replay and exports with the same example in both languages.
- Update both guides and the [JSDoc](#writing) for new or changed public APIs. [Build and check the documentation](#documentation).
- Add sample settings in `tests/fixtures/methods.ts`. Map the stable ID to its public functions and benchmark in `tests/fixtures/methodCoverage.ts`. If a public benchmark does not apply, record the reason there.
- Check independent reference values and R results, then update the public benchmarks and summaries as applicable.

## Benchmark updates

Only public datasets count toward README results. Document constructed cases separately in the [additional checks](../content/accuracy.md#additional-checks). Version comparisons do not update public timings.

- Run the relevant tests during development. For optimization, use a command such as `pnpm run ci:bench Factorial` to compare runtimes with the previous release over seven alternating batches. This requires Git and tar. Set `BENCH_BASE` to select another trusted Git revision. Review increases above the median absolute deviation against the runtime criteria below. BIG5 runs only when you specify `WLSMVBig5`, `LPABig5` or `BIG5`.
- [Refresh public timings](../content/benchmarks.md#updating-timings) for PsychPen alone by default. Include all cases affected by shared code changes. For new cases or changes to comparison conditions, use `--full` for the affected cases. Rerun all engines and cases before a major release.
- Rebuild independent references when numerical results change. Install the [benchmark dependencies](../content/accuracy.md#reproduction), including mpmath and the R packages carData, car, afex, emmeans, psych and GPArotation. Run `pnpm run ci:accuracy` to check non-BIG5 reference files, factorial edge cases and [scale development models](../content/accuracy.md#scale-development-checks). [Verify BIG5 separately](../content/accuracy.md#verifying-big5). Update the tables, charts and README summaries in both languages and run `pnpm run test:docs`.

## Numerical accuracy and performance

Apply the [published error limits](../content/accuracy.md#error-limits) to well-conditioned inputs. Check PsychPen and R at their defaults against the same references. Report differences between the two programs separately.

### Checking accuracy

- Match the inputs, sample and estimator. Prefer direct calculations using formulas or finite enumeration. Otherwise use independent high-precision numerical solutions. Compute both types of reference at 100 decimal digits and repeat at 150. Require a relative difference of at most 10⁻³⁰ for nonzero results and an exact match for zeros. For iterative methods, check convergence, feasibility and the nature of the solution. Inspect absolute residuals near zero. Mark results without a reliable reference as unverified.
- For tiny probabilities, check relative errors or log tails to distinguish premature underflow from values outside the floating-point range. Align factor signs, class labels and scales. Fix resampling indices. Report ill-conditioned problems, boundary solutions, approximations and simulation errors separately.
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

- Preserve existing method IDs and saved analysis settings. Use `menuName` for display, `useText()` in React and `tx` in report builders. Supply the Chinese and English text together. Use numbered placeholders for values.
- Keep imported names, values, expressions and historical reports intact.
- For new methods, add a title, summary, input requirements, instructions and sample settings to the catalog and method registry. Run `pnpm test` to check both languages against the same inputs and expected values.
- Name each Worker `psychpen-` followed by the language selected when the task starts.

## Writing

- Write clearly and concisely in Chinese and English documentation, interfaces and reports. Cut repetition, filler and boilerplate disclaimers.
- List public exports explicitly at each library entry point. Keep internal helpers out of the public API.
- Document each public API, member and overload in JSDoc. For each description, write English first, then a blank line and equivalent Simplified Chinese.
- Explain every parameter and type parameter, including those of callbacks and returned functions. Cover relevant defaults, constraints, units, edge cases, return values and exceptions. Avoid restating the signature.
- Use English for all other comments. Keep a comment only when it explains a constraint, decision or risk that the code alone leaves unclear.
- Include what readers need at this point. Omit work logs and details that only demonstrate effort.
- Keep the README introduction to core capabilities. Put operating instructions and interface details in the user guide.
- Open comparisons with the overall finding and a few representative figures. Put individual cases and test conditions in the detailed results. Give exceptions space in proportion to their effect on the conclusion.
- Use the names PsychPen, R and webR. Check results against R and use webR only for timing. Keep each program’s defaults for the chosen model and estimator. Name the statistics in the chart.
- In statistical reports, tool output and exports, give results and their meaning first. Omit implementation details.
- Mention anomalies or limitations only when they affect interpretation. Explain how.

## Plots

Keep estimates, density, bins and intervals in the library. The app uses the same coordinates and labels in `src/lib/plots` for previews, SVG, PNG and reports. The landing page uses the small PsychPen Round subset. The workspace loads Chill Round Gothic subsets on demand.

See the [R comparisons](verification.md#distributions-and-linear-models) and [export checks](verification.md#browser-and-export-checks).

## Documentation

Register chapters in `packages/docs/guides.mjs`. Keep Quick start separate, then group chapters under Statistics library and Web app. Give performance and numerical accuracy separate chapters.

Link READMEs to the [English](https://psychpen.leaf.place/docs/) and [Chinese](https://psychpen.leaf.place/docs/zh-CN/) guides. Edit guide Markdown in `packages/docs/content/` and its `zh-CN/` subdirectory. Keep links in context. The site supplies chapter menus, page outlines, language switching and home links.

TypeDoc generates the entire [API reference](https://psychpen.leaf.place/docs/api/) from public exports and bilingual JSDoc in `packages/psychpen`. Limit the index to module links and short summaries. Put usage notes and examples in JSDoc. Do not maintain a parallel Markdown reference, function list or parameter table.

Run `pnpm run docs:build` after edits to check bilingual JSDoc, generated pages and internal links. For navigation or layout changes, inspect both languages on desktop and mobile.

Keep English-only maintenance notes in `packages/docs/internal/`. Exclude them from the public site and its links. `pnpm run build` includes the docs build. Leave `public/docs/` out of version control. The dev server generates missing pages on the first visit to `/docs/`.

## Deployment

[psychpen.leaf.place](https://psychpen.leaf.place) uses Cloudflare Workers Builds. Deploy only `main` from the repository root. Set `SKIP_DEPENDENCY_INSTALL=true` and `NODE_VERSION=24.22.1`. Build with `pnpm install --frozen-lockfile && pnpm run ci`, then deploy with `pnpm exec cf deploy --prebuilt --mode production`. Configure the [user API token](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#api-token) in Workers Builds.

The Vite plugin writes `.cloudflare/output/v1`. The `psychpen` Worker serves static assets first on its custom domains. Keep `workers.dev` and preview URLs disabled. See `public/_headers`, `worker/index.ts` and the [production checks](verification.md#production-preview).

To deploy your own instance, configure the Worker name in `cloudflare.config.ts`, run `pnpm exec cf auth login`, check the target account and run `pnpm run deploy`.
