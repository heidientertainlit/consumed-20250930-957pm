---
name: Supabase function deploy verification
description: How to verify that a reported Edge Function deployment actually replaced the active bundle.
---

Treat bulk or parallel Supabase Edge Function deployment output as provisional until each critical function's active version or bundle hash changes.

**Why:** A bulk deployment reported success while one intended function remained on its previous active bundle, leaving old behavior live.

**How to apply:** For regression-critical deployments, compare `supabase functions list` version, update time, and bundle hash before and after. Explicitly redeploy any unchanged target and verify it again. For compatibility repairs, also compare the active entrypoint with the tested local code and verify that unrelated function bundle hashes, authentication settings, and database security definitions/grants remain unchanged; local tests alone do not establish what is running.

Project secret updates can increment unrelated function versions without changing their deployed code.

**Why:** A single approved project-secret update incremented function versions across the project while unrelated bundle hashes, entrypoints, update timestamps, and gateway settings stayed unchanged.

**How to apply:** Use `ezbr_sha256` and configuration comparisons to establish code-deployment scope. Do not interpret a version-only increment as proof that unrelated source was deployed.

Keep production deploy workflows manual and separate from the main Project/startup workflow.

**Why:** Putting one-shot Supabase deploy commands in the Project workflow caused every function to deploy automatically when the development workspace started; one function expected a migration that production did not yet have and returned HTTP 500.

**How to apply:** The Project workflow should start only development services. Before deploying an Edge Function that references a new column, verify the production migration has already been applied or deploy the previous schema-compatible function.

The Management API function-body response can be an ESZIP archive, not a plain TypeScript file.

**Why:** Feeding the downloaded body directly into a source transformer fails on the archive header and cannot verify the deployed entrypoint.

**How to apply:** Extract the relevant module before source comparison; account for TypeScript transpilation when comparing it with workspace code. Archive entrypoints may use file URLs or relative module names, with or without a `functions/` prefix. Confirm that the entrypoint was actually found before treating missing feature markers as evidence; resolve relative imports in that archive's namespace, not the workspace layout.

Older active bundles may be retrievable as raw ESZIP even when the API-backed
CLI download cannot extract their source.

**Why:** The endpoint returned an octet-stream archive for legacy functions
instead of the multipart source response expected by the CLI.

**How to apply:** Distinguish a retrieved binary snapshot from a verified,
redeployable rollback bundle. Confirm recovery for each affected function before
changing it; a successful GET is not proof that the restore procedure works.
If the CLI cannot extract a legacy bundle, recover the archived module graph,
not just the entrypoint. Relative CDN URLs can contain literal carets that
Node normalizes differently. Serve the rebuilt bundle in local Deno on
loopback with mocked dependencies and no workspace secrets before treating
it as an offline-verified recovery option.

CLI function downloads can refuse valid workspace-level shared dependencies with `UnsafeFunctionDownloadPathError`, after partially extracting the entrypoint.

**Why:** The extractor insists all downloaded files stay inside the functions directory, while this project's shared runtime contracts also live outside that directory. This refusal occurred with an active function whose downloaded entrypoint matched and whose hosted authentication checks passed.

**How to apply:** Do not weaken archive path protection or interpret partial extraction as a deployment failure. Distinguish verified entrypoint/version/runtime behavior from an unverified full dependency comparison. Use a safe ESZIP-aware extractor for full bundle checks; raw archive substring matching is not a source comparison.

Verify production function-log access before pausing cron or replacing functions when log inspection is a release requirement.

**Why:** Management API log inspection returned HTTP 410 during a release preflight even though function metadata and rollback downloads worked. Deployment access does not establish access to production logs.

**How to apply:** Establish a working read-only log-inspection path first. If the approval requires log verification and access fails, stop before production changes rather than deploying without the required verification.

Supabase's supported Management API log endpoint is `/analytics/endpoints/logs`, with ClickHouse queries against the unified `logs` table. This project's working source filter is `source`; nested attributes use `log_attributes` map keys.

**Why:** Supabase retired `logs.all` in September 2026; its HTTP 410 does not mean project logs are unavailable. The replacement exposes both function request/status records and runtime/error events.

**How to apply:** Correlate `function_edge_logs` and `function_logs` by function/execution IDs and deployed version, using bounded time windows. Check HTTP status and query errors before interpreting empty results.

Use explicit `iso_timestamp_start` and `iso_timestamp_end` parameters and narrow column selections for log queries. The API can return HTTP 200 with an `error` object instead of a `result` array.

**Why:** Failed diagnostic queries returned a generic backend error despite successful HTTP transport; treating that response as an empty result would incorrectly imply no requests or failures occurred.

**How to apply:** Validate the response body before drawing conclusions, and start from a small working query before adding filters or aggregates.

Verify downloaded deployment dependencies from normalized runtime imports, not raw TypeScript imports.

**Why:** Downloaded bundles correctly omit type-only dependencies. Traversing every source-level import produced a false missing-dependency failure even though the active runtime implementation matched.

**How to apply:** Erase TypeScript types before traversing and comparing dependencies. A missing type-only file is not a deployment defect; missing or mismatched runtime source is.

Some active entrypoints inline their shared dependency graph rather than retaining separate module imports.

**Why:** A downloaded entrypoint contained thousands of lines of shared code before the actual handler; comparing that entire bundle to the standalone workspace entrypoint reported a mismatch despite the relevant feature logic being present.

**How to apply:** Do not interpret whole-file or AST inequality between a flattened bundle and a standalone module as proof of deployment drift. Compare equivalent bundled graphs, or narrowly inspect and execute the exact deployed logic while clearly limiting the verification claim.

Bundle isolated downloaded sources before executing local baseline tests.

**Why:** Direct Node/tsx imports of extracted TypeScript outside the project's package boundary exposed CommonJS export behavior, causing a false missing-export failure. Bundling restored the module's real exports.

**How to apply:** For executable comparisons against downloaded baseline code, use an ESM bundle and mocked dependencies; do not interpret a direct-import packaging error as a deployed-code defect.

Create and validate every isolated download directory before deploying.

**Why:** The Supabase CLI resolves `--workdir` before downloading and fails if that directory does not already exist. An absent verification directory interrupted an otherwise completed deployment.

**How to apply:** Pre-create both rollback and post-deployment verification directories during preflight, so source verification cannot fail on a local filesystem prerequisite after production changes.

Source verification may require a parsed comparison even after formatting normalization.

**Why:** Deno's deployment emitter removed redundant parentheses around an arrow expression in an otherwise identical archived dependency graph. Plain normalized-string hashes falsely reported a code change.

**How to apply:** Normalize syntax without identifier renaming, then compare parsed node structure, operators, identifiers, and literal values while ignoring redundant grouping. Do not include the TypeScript SourceFile's `.text`, which contains the entire unnormalized source. Resolve relative archive namespaces with path normalization, not filesystem-absolute resolution; preserve `node:` built-ins as external imports when reconstructing immutable bundles.

The deployment emitter can also reassociate homogeneous short-circuit chains inside bundled dependencies.

**Why:** A downloaded deployed bundle represented `a && (b && c)` as `(a && b) && c`; a strict tree comparison reported a mismatch even though operand order and short-circuit behavior were unchanged.

**How to apply:** Normalize only chains of the same `&&`, `||`, or `??` operator, preserving operand order and every operand's full structure. Keep identifier, literal, declaration-kind, and unary-operator checks. Never apply this equivalence to mixed operators or arithmetic, or use broad text stripping to declare different runtime code identical.

Verify deployed caller-role compatibility after private-column permission changes; successful administrator reads do not prove authenticated-client reads work.

**Why:** A deployed identity lookup still requested private email through the caller's database role, while the local implementation had already changed. The denied lookup was swallowed and surfaced as HTTP 200 with only a virtual list, making a real data-access failure appear to be an empty picker.

**How to apply:** Correlate the affected request's runtime and database logs, check actual role/column grants, and inspect deployed source before changing the UI or weakening privacy. Treat lookup errors as errors, not missing accounts or successful empty results.