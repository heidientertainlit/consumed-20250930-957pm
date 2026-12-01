# Quarter-star ratings: backend applied, preview enabled

## Approved product contract
- Saved individual ratings are 0.25–5, in exact 0.25 steps.
- Tap or drag the stars, use −/+ to adjust, and see the exact value.
- Zero remains only an unrated/clear instruction. Optional ratings remain nullable.
- Existing whole/half ratings and historical social rating values are not rescaled.
- Averages, provider scores, points, DNA/recommendation formulas, imports, and permissions keep their existing meaning.

## Current release state
The user explicitly approved live activation after the risks were explained. On 2026-12-01 (UTC), the standalone migration was applied to the existing hosted Supabase project and the four quarter-related function updates were deployed. No existing rating values were rewritten.

`VITE_QUARTER_STAR_RATINGS=true` is enabled **only in Replit's development environment**, and the preview was restarted. The running Vite module was checked to confirm the enabled flag. Source defaults remain off; production frontend/native flags were not changed. No Git network operation, website release, or native release was performed.

Verified active functions, all retaining `verify_jwt=true`: `rate-media` 59, `track-media` 118, `share-update` 86, and `social-feed` 846. Their downloaded deployed code was compared against the approved bundles using normalized parsed structure, not CLI success output alone. Unrelated function metadata/hashes and existing database security attributes remained unchanged.

The local `track-media` and `social-feed` sources contained additional unreleased changes. Those were deliberately excluded: their approved quarter-only changes were applied to the downloaded active sources, retaining the archived dependency graphs. Deployment and verification evidence is retained under the ignored `generated-artifacts/quarter-star-rollout/` directory.

This enables testing in the signed-in preview, whose saves affect live data. Signed-in hosted writes and installed-iOS rendering remain unverified; enabling the preview does not certify old native bundles.

## Read-only production findings before activation
- `media_ratings.rating` is `numeric(3,1)`; its 1,351 inspected values were valid half steps.
- `finished_tv_scopes.rating` is unrestricted numeric but its CHECK and six-argument save function reject quarters. The seven-argument spoiler overload delegates to it.
- `social_posts.rating` is `real`, sufficient for exact quarters. Nine older values are off-step (including 3.8 and 4.3). The draft preserves them and allows unrelated edits, validating inserts and actual rating changes only.
- `room_takes.rating` and `user_media_items.rating` already have sufficient numeric precision.
- Admin persona drafts and scheduled posts use `real`, also sufficient for exact quarters; their editor precision was updated without changing generation distributions.
- No dependent view was found on `media_ratings.rating`. Recheck immediately before any approved migration, as this can change.
- The empty legacy `ratings`, `reviews`, and `activity_logs` tables were not changed.
- Existing Goodreads/Letterboxd import conversion was inspected and left unchanged. In particular, the current Letterboxd converter rounds imported ratings to whole stars; this feature does not silently change that behavior.

## Implementation files
- `supabase/migrations/20261201050000_quarter_star_ratings.sql` — standalone transaction, **applied after explicit approval** through the Management API. Its original approval-warning comment was retained; no whole-history push or migration-history repair was performed.
- `_shared/rating.ts` — finite numeric range/step validation shared with the frontend.
- `rate-media`, `track-media`, `share-update` — matching request guards; rating=0 keeps existing delete/omit semantics. `social-feed` also preserves exact numeric ratings in conversation activity summaries.
- Shared entry and proportional display components; composers, sheets, review flows, library move/review, media pages, room reviews, feed variants, recommendations, Seen It, and share-image labels use the contract.
- Onboarding's existing automatic five-star writes remain five stars. No new onboarding step.

## Release safeguards — additional releases require separate approval
1. **Resolve installed-client compatibility.** Old native bundles may render a quarter as a half/whole rating even after the database supports quarters. Verify the supported installed iOS bundle and the minimum-version/update-gate policy. Do not assume a new web release updates native assets or enable a new forced-update policy as part of this task.
2. **Reader-compatible frontend first, where feasible.** The user controls source pushes and frontend release. Keep the quarter flag off. This step alone does not make quarters safe to save.
3. **Approve one exact database change.** Recheck the schema, rating counts/steps, function definitions, grants/policies, and dependent views using read-only inspection. Review the exact migration file and obtain specific production approval. Because local and remote migration histories diverge, do **not** run a whole-history `supabase db push`. An explicitly reviewed, isolated application of only this migration is required.
   - The transaction uses a five-second lock timeout and 30-second statement timeout. Widening the column can require an exclusive table lock; it may fail harmlessly if the table is busy. Do not remove the timeout or retry indefinitely.
   - A TV guard source mismatch aborts the entire transaction rather than overwriting a newer security fix.
   - No RLS, owner checks, existing function grants/security attributes, or legacy values are intentionally changed.
4. **Approve the exact Edge Function updates.** The four changed functions are `rate-media`, `track-media`, `share-update`, and `social-feed`. Each deployment needs specific approval. Apply them only after storage supports quarters, and verify the active versions. Do not bulk-deploy unrelated functions.
5. **Verify hosted storage/handlers under separately authorized test scope.** Confirm 0.25, 1.25, 3.25, 3.5, 3.75, 5, save/edit/reload/clear, review publication, TV parts/spoilers, room takes, rejected invalid input, owner/guest/stranger restrictions, and unchanged legacy values. No hosted write or rollback-insert tests were authorized for this implementation.
6. **Approve quarter entry activation.** Only after backend and supported-client checks pass, the user may enable the build flag for the intended frontend/native release. Changing the flag requires a new frontend build; it is not a live runtime toggle.

## Rollback boundary
Disable quarter entry and return to a reader-compatible frontend if needed. **Never shrink `numeric(3,2)` back to one decimal or restore half-step checks after quarters have been saved.** That would round data or reject legitimate records. Keep widened storage and quarter-compatible readers during investigation.

## Repeatable local verification
These commands do not deploy or touch hosted data:

```sh
npm run check
npm test
npm run build:app
node scripts/check-quarter-star-database.mjs
node scripts/check-quarter-star-controls.mjs
```

The database script requires local `initdb`, `pg_ctl`, and `psql`. It starts a **new temporary cluster**, disables TCP listening, uses its own Unix socket, ignores inherited PG connection configuration, and stops/deletes the cluster afterward. It never uses `DATABASE_URL` or the unrelated Replit database. It loads the actual TV migrations and the draft quarter migration into a minimal synthetic schema. It proves migration execution and invariants there, **not** that the complete hosted schema has been rehearsed.

Endpoint tests execute the real handler code with transport/identity doubles. Browser tests render real controls, review content, sheets, and the share-image canvas with production CSS and quarter-on/off fixture builds. All external browser requests are blocked. Fixture save/reload tests use only fixture local storage; backend persistence is tested independently in PostgreSQL and handler tests.

Local browser evidence is not installed-iOS evidence, and isolated authorization fixtures do not certify all live RLS policies. The signed-in consumer app against deployed Supabase was not write-tested.

## Verification outcome
- TypeScript passed.
- All 780 unit/handler regression tests passed.
- Full production build passed, including 72 progress-dialog layouts, 30 modal-flow layouts, and profile safety-menu checks.
- Disposable PostgreSQL rehearsal passed for all 20 values, preservation, edit/reload/delete, TV overloads/spoilers, invalid input, owner/stranger/guest access, and unchanged fixture security attributes.
- Offline browser control and share-canvas checks passed in quarter-on and default-off builds.
- The running guest preview rendered successfully. Its console included a 406 response; this task did not investigate or change that unrelated request.
- No signed-in hosted save or installed-native verification was performed.

## Activation verification
- The hosted column is now `numeric(3,2)`, the main/TV quarter checks are present, and all three direct-write guards exist.
- Before/after hashes and counts agreed for all 1,351 main ratings, 1,792 social posts, and two TV-scope records. The nine historical off-step social ratings remained unchanged.
- Existing database policies, table security/ACLs, and TV function security attributes were unchanged; the seven-argument TV spoiler wrapper was byte-identical.
- The exact staged rating handlers passed the existing endpoint tests with transport/identity doubles, including all quarter values, invalid input, edits, clear, and unauthenticated rejection.
- All four hosted functions successfully booted and answered CORS preflight requests. This is not a signed-in save test.
- The restarted mobile-width guest preview rendered, and its feed request succeeded. The pre-existing unrelated 406 remains outside this change.
