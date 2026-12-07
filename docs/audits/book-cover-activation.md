# Book-cover lookup activation

Activated December 7, 2026 UTC, following explicit approval of the single-function update.

## Production change

- Project: `mahpgcogwpawvviapqza`.
- Function: `get-media-details` only.
- Command: `npx supabase functions deploy get-media-details --project-ref mahpgcogwpawvviapqza --use-api`.
- Active version advanced from 88 to 89, with a changed bundle hash.
- Gateway JWT verification remained enabled.
- All 186 unrelated functions' metadata remained unchanged.
- No database migration, historical artwork repair, Git network action, frontend release or other function deployment was performed.

The updated Preview frontend can now call the hosted artwork-only operation. Existing posts can recover their displayed image without rewriting the stored post. This does not claim that the eight previously unresolved editions now have verified replacements.

## Live verification

- The reported *This Book Made Me Think of You* default returned a verified replacement through the deployed operation.
- Supplying that real cover again returned `usable` with the exact same image URL.
- A request without credentials returned HTTP 401, preserving the existing gateway boundary.
- The active function's version/hash and configuration were verified after deployment.
- The downloaded active entrypoint and artwork resolver matched the local code after TypeScript/format normalization.

The API-backed source download refused extraction of the workspace-level shared preference dependency as an unsafe outside-directory path. That protection was not bypassed. Full dependency extraction/comparison is therefore incomplete; active entrypoint/resolver, version/hash, authentication and live runtime behavior were independently verified.

## Rollback and evidence

The previous function source was downloaded before deployment and its local dependency graph bundled successfully.

Ignored evidence is retained under `generated-artifacts/book-cover-activation/`, including the rollback source, before/after function metadata, live verification and source comparison results.

Other saving/import functions from the broader local artwork work remain outside this release. No claim is made that all pending artwork changes or the live frontend have been released.
