# Development

## Architecture

- Use the library’s public exports through `psychpen-source`. Forms and assistant tools share report functions. Preserve unrounded table values and reuse plot coordinates and labels across previews, reports and exports.
- Use `menuName`, `useText()` and `tx` with numbered placeholders. Preserve imported names, values, expressions and historical reports. Keep individual profile probabilities out of statistical reports.
- Run expensive tasks with `runWorker`. Name Workers `psychpen-` plus the language at launch. Release Workers, listeners and temporary plots on completion, failure, cancellation or navigation.
- For latent models, check matrix sizes before allocation. Preserve row order within groups and bootstrap whole rows within each group. Solve recursive paths equation by equation only for complete data without correlated residuals.
- When changing spreadsheet readers or writers, retest signed DTA values and check Excel files with an independent reader or writer. Preserve [third-party notices](../../../public/licenses) and font licenses.

## Wasm parallelism

- Give each Worker its own Wasm instance and linear memory. Keep the app usable without cross-origin isolation.
- Choose up to eight compute threads per analysis based on workload, cores and memory. Count the coordinator when generating bootstrap indices or advancing EFA’s random stream. Exclude it while it waits for WLSMV panels or profile fits.
- Schedule browser tasks from the analysis Worker. Keep library APIs synchronous, use `worker_threads` where available and run direct browser calls on one thread. Fall back to one thread on failure.
- Combine results in draw, start or panel order. With a fixed seed, verify identical serial and parallel results in the same runtime.
- After C or header changes, run `node packages/psychpen/wasm/build.mjs` with Zig 0.14.1. Commit the regenerated `src/core/kernels.ts` in the package and verify the TypeScript fallback.

## New statistical methods

1. Export the function and types explicitly. Test valid and invalid inputs and the installed package. Verify estimates against independent references and R.
2. Register a stable ID, bilingual names, aliases, summary, input requirements and instructions. Preserve saved settings. Connect the lazy-loaded form, validation, report and assistant tool.
3. Add an example in `tests/fixtures/methods.ts`. Map the ID to public functions and benchmarks in `tests/fixtures/methodCoverage.ts` or explain why no public benchmark applies.
4. Update both guides and JSDoc. Use the same example in both languages to check adding results to a report and exporting it.

## Numerical accuracy and performance

- Apply the [published limits](../content/accuracy.md#error-limits) before rounding. Match samples, estimators, scales, factor signs, class labels and resampling indices. Separate differences in statistical definitions from numerical errors.
- Prefer formulas or finite enumeration. Otherwise use [independent high-precision solutions](../content/accuracy.md#independent-references). Check convergence, feasibility, residuals near zero and log tails for tiny probabilities. Report boundary cases and simulation error separately. Mark results without reliable references as unverified.
- Investigate every limit violation. For the NeuroCog Mann–Whitney test, reverse groups to check the small tail directly and retain the original order in published comparisons.
- Warm up on one machine and alternate implementations. Batch short calls. Report absolute times, median paired changes and variability by dataset. Apply these criteria to slowdowns above timing noise.

| Slowdown       | Required benefit or action                        |
| -------------- | ------------------------------------------------- |
| Up to 2%       | Clear benefit                                     |
| Over 2% to 5%  | Substantial accuracy or stability gain            |
| Over 5% to 10% | Only for methods still outside their error limit  |
| Over 10%       | Change algorithms or refine only affected results |

## Benchmark updates

- During optimization, run `pnpm run ci:bench <IDs>` for affected cases against the previous release. Override with a trusted local `BENCH_BASE` if needed. Request BIG5 explicitly. Version comparisons never update published timings.
- [Refresh public timings](../content/benchmarks.md#updating-timings) for affected PsychPen cases, including callers of shared code. Reuse R and webR timings. Use `run.mjs --full` for new cases or changed conditions and all cases before major releases.
- When results change, rebuild [independent references](../content/accuracy.md#reproduction) with `pnpm run ci:accuracy`. [Verify BIG5 separately](../content/accuracy.md#verifying-big5). Use method-specific reference scripts in `packages/psychpen/tests` for targeted checks.
- Count only public datasets in README totals. Keep [constructed cases](../content/accuracy.md#additional-checks) separate. Compare default results with R and use webR only for timing. Label charts with the statistics and engine names PsychPen, R and webR.
- Refresh both languages and run `node packages/psychpen/benchmarks/report.mjs --check --docs` and `pnpm run test:docs`.

## Documentation

- Keep public guides in `packages/docs/content/` and internal notes in `packages/docs/internal/`. Exclude internal notes from site navigation, search and links. Link READMEs to the online guides.
- Maintain navigation in `packages/docs/guides.mjs` only. Keep Quick start separate, group chapters under Statistics library and Web app, and separate performance from numerical accuracy.
- Generate the API reference solely from public exports and JSDoc. Limit the index to modules and brief summaries. Put usage notes and examples on the relevant declarations.
- Document every public member, overload, parameter and type parameter, including callback and returned-function parameters. Separate equivalent translations with a blank line. Explain relevant defaults, units, constraints, edge cases, returns and exceptions without repeating signatures.
- Run `pnpm run docs:build`. Check navigation and layout changes in both languages on desktop and mobile. Leave `public/docs/` untracked.

## Releases and deployment

- Write [CHANGELOG.md](../../../CHANGELOG.md) by hand, newest first. Link each version to its GitHub comparison, append `YYYY-MM-DD` and reuse the entry for the GitHub Release.
- Put **Breaking changes** and migration steps first. Use **Added**, **Changed**, **Fixed** and **Removed** as needed. Explain effects on reruns. Omit commit lists, internal refactors and repeated navigation.
- Sync both package versions, package README license links, [CITATION.cff](../../../CITATION.cff), both README citations and guides. Verify the annotated `vX.Y.Z` tag with `node scripts/check-release.mjs --tag`.
- Run `pnpm run ci:release` for full checks and a deployment dry run. Inspect the tarball from `npm pack` in `packages/psychpen`, publish that tarball and verify installation outside the workspace.
- Cloudflare Workers Builds deploys `main` from the repository root. Set `SKIP_DEPENDENCY_INSTALL=true` and `NODE_VERSION=24.22.1`. Build with `pnpm install --frozen-lockfile && pnpm run ci` and deploy with `pnpm exec cf deploy --prebuilt --mode production`.
- Use a [user API token](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#api-token). Keep preview URLs and `workers.dev` disabled. Verify the production revision, public datasets, export sandbox, CSP and a non-cacheable 404 for `/build/missing.js`.
