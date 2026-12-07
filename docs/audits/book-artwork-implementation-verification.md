# Book artwork consolidation — local implementation

**Date:** December 5, 2026 UTC / December 4 in Denver.
**Release status:** The latest consistency follow-up is prepared and tested locally only. The earlier, separately approved `get-media-details` activation is documented in [the activation record](book-cover-activation.md). This follow-up performed no deployment, migration, Git network operation or historical repair.

**Follow-up:** The missing visible search/feed connections have now been implemented and demonstrated with live provider requests. See [visible replacement proof](book-placeholder-visible-proof.md) for the current outcome and verification; the original audit below remains separate from historical repair approval.

## Consistency follow-up — December 7, 2026

**Top-search correction:** The user's subsequent screenshot exposed a missed renderer: the top navigation still used a plain image/gray icon. It now uses the existing book image component, explicitly opting into the same display-only title cover for book results with no artwork URL. This makes no empty-image catalog request and changes neither selected media nor non-book results. Five new first-paint tests execute the actual top-search poster conditional; 27 focused artwork tests and TypeScript passed. Both isolated browser proofs now also render that exact top-search conditional with an empty cover URL and confirm its generated SVG loads. This is not direct verification of the user's signed-in session.

**Add Media and remaining search guards:** The Add page uses the composer's `MediaRow`, not the reusable search panel. Its empty poster button and non-button variant now render the same title cover for books, including expanded series-child book rows. The same empty-image guards were corrected in the reusable search panel/bar, search modal, Top 5 picker and AI search results/recommendations. Non-book missing-image behavior, callbacks, selected objects and supplied artwork remain unchanged. New tests execute the actual Add row and each changed search image's enclosing condition; **894 unit/regression tests and TypeScript passed**. The isolated browser proof also executes the actual Add result row with an empty artwork URL and verifies that its SVG loads, alongside the earlier top-search and feed proofs. No new catalog request, backend change or production repair is involved. The signed-in Add page was not directly verified.

### Implementation

- Kept the existing resolver, byte validator, edition matcher and client adapter. No new provider, database schema, job or artwork service.
- Search's existing cover-donor step now uses the same edition matcher as recovery. Matching evidence comes from metadata already fetched in parallel; search makes no extra image, metadata or AI request. Queries, ranking, selected provider IDs and returned non-image fields are unchanged.
- Google evidence retains full description, authors, language and edition ISBNs privately for that request. Open Library work-wide ISBN/language arrays are not treated as evidence of the pictured edition. Borrowed artwork cannot become a new donor without original provider-image evidence.
- A small shared transient-image check keeps `data:` and `blob:` book images out of saveable client artwork aliases and the resolver's saving result, even for unknown/legacy book sources. The title-cover renderer is unchanged and remains display-only.
- All book save branches reach the existing resolver, not just books with recognized source labels. Unknown sources do not gain speculative catalog lookups. Custom HTTPS artwork retains its existing preservation/no-arbitrary-fetch behavior.
- An existing list item still returns without another artwork lookup or write. If another insert wins after the duplicate check, an unresolved cover is omitted from the conflict-update payload rather than clearing that item's cover. A read-only schema check confirmed `list_items.image_url` is nullable with no explicit default.
- Normal authorized saves still save the book, rating/review and membership when real artwork is unavailable. The artwork result never substitutes provider IDs or changes other media identity.
- Existing import validation remains one image check within 700ms, with no alternate-edition lookup. Display visibility limits, coalescing, caching, request budgets, unavailable-provider behavior and the separate chart flat/angled-cover feature remain intact.

### Checks run for this follow-up

- `npm test`: **881 passed, 0 failed**, including protected search ranking, existing geometry correction, observed placeholder bodies, edition contradictions, import bounds and unavailable-provider/backoff cases.
- New tests execute the complete tracking, rating, list-add and inline-post handlers with isolated auth/database/network dependencies. They compare non-image write payloads between supplied-real-art and generated-cover inputs. Poll/prediction branches, unknown book sources, rejected authentication, duplicate list items and the concurrent-insert conflict payload are covered.
- New complete search-handler tests exercise original/alternate Google responses, title collisions with unknown authors, conflicting authors/languages/volumes/guides, insufficient story evidence and authoritative ISBN matches. They assert the existing request count/queries and unchanged non-image results.
- Client tests cover every saveable image alias, misleading resolution markers, unsupported identities, unavailable endpoints, temporary-image responses and unchanged non-book inputs.
- `npm run check` and `npm run build:app`: passed. No build gates were weakened or added. Existing Browserslist/chunk-size warnings remain.
- Restarted the development application once and confirmed the mobile guest feed rendered. Its console also showed a handled `PGRST116`/406 from the separate optional awards-event lookup; read-only observation identified that endpoint. No awards code was changed.
- Eight affected Edge Function entrypoints bundled locally, with only their HTTPS imports externalized. This checks local dependency resolution, not the Supabase deployment service or deployed runtime.
- Replayed captured real public provider metadata and image bytes through the actual metadata handler, search components and extracted feed poster element in an isolated browser. *This Book Made Me Think of You* recovered the real alternate cover; *Faking Christmas* retained the purple title cover when no verified replacement was available. Both proofs showed no initial Google default-image request/flash, one coalesced metadata request, unchanged selection identity, generated artwork absent from the selected media, no browser errors and zero app-database calls.
- Replay outputs: `generated-artifacts/book-recovery-regression-demo/verification.json` and `generated-artifacts/book-title-fallback-demo/verification.json` (ignored evidence). This is **not** a new live-provider check or proof that all 27 previously identified references have real replacement covers.

**Limits:** Write-path tests use isolated database behavior, not a production transaction. The conflict test verifies the actual omitted-column payload; it does not certify a live concurrent transaction. Signed-in production saving/native behavior were not exercised. No historical empty-field audit or repair was resumed.

### Separate release handoff — not executed

The current frontend and eight backend targets at the end of this document are the coordinated scope. Five entrypoints changed in this follow-up: `media-search`, `track-media`, `rate-media`, `inline-post`, `add-media-to-list`. `get-media-details` and `import-media` consume the changed missing-artwork resolver. `social-feed` needs its already-local exclusion of books from the older fetch-and-write-back path.

`get-trending-content` also imports the shared module indirectly, but its geometry/flat-cover mode did not change. No chart release, retired endpoint deletion or unrelated function deployment is included.

Any backend release requires separate approval for each exact target/action. Its command form is `npx supabase functions deploy <approved-target> --project-ref mahpgcogwpawvviapqza --use-api`. Before approval/execution, recheck active versions/hashes and retain the previous approved source/dependency graph for only those targets. The user controls Git/Sync and the frontend release; no startup/build/test command was changed to deploy.

After an approved release, verify target versions/hashes, authentication and read-only artwork/search behavior. Do not treat a successful deploy message or these local tests as live write-path verification. Any production write test needs its own authorized account/data scope.

Rollback scope is the previous frontend and affected function bundles only, without database repair or identity rewrites; any rollback deployment likewise requires explicit approval. If source extraction refuses an outside-directory dependency, preserve that protection and obtain the complete trusted release source before claiming a rollback bundle is ready.

---

## Original consolidation report — December 5, 2026

The original findings and checks below are retained as history. The current follow-up's test results and release limits are listed above.

## What changed

The existing `resolveBookCover` remains the owner of artwork decisions. Its existing chart/angled-cover behavior is retained; a book-only missing-artwork mode now handles confirmed defaults and missing images without invoking AI.

- The tracking, rating, and all three inline-post branches use that shared decision instead of replacing supplied artwork with a manufactured Google Books URL.
- The existing list-only saving endpoint also uses it. The existing import worker validates the image it already selected, without additional catalog searches or changes to import identity, deduplication, or its overall background budget.
- Direct-client review/composer, selected-media, highlight, and Top 5 paths prepare or preserve the same artwork result through the existing metadata endpoint.
- The metadata endpoint has an additive artwork-only response mode. It returns image/status fields, not replacement identity metadata, and performs no database action in that mode.
- Feed and detail renderers no longer reconstruct rejected Google images from saved IDs. The existing Open Library exact-edition/ISBN cover fallback is retained centrally, with a real image-body check and `default=false`; work IDs are not guessed to be edition IDs.
- The feed excludes books, legacy book list types, and book-provider aliases from its historical missing-image database enrichment. Book checks are response-only.

No new provider, database table, persistent cache schema, queue, worker, image proxy, or second resolver was introduced.

## Selection and validation

1. Preserve suitable supplied artwork after checking supported-provider responses. Preserve unrelated/custom-host images without fetching arbitrary URLs.
2. Try artwork belonging to the original provider edition and its verified ISBN.
3. Consider another edition only after the shared matcher corroborates the work. Within otherwise equivalent candidates, Google precedes Open Library.

Alternate matching requires meaningful title and author agreement plus an authoritative shared ISBN/work link or independent story/coauthor evidence. Known language contradictions, volume conflicts, incompatible subtitles, non-book formats, stationery, bundles, guides, and adaptations veto unsuitable matches. Paperback/ebook artwork can represent the same work without changing the saved edition.

Open Library search-level `cover_i`, language arrays, and ISBN arrays do not identify the pictured edition. Broad recovery must resolve an edition and its work linkage instead of assuming that a work-level cover belongs to a particular language/ISBN.

Validation checks actual bytes against three observed Google defaults, including the larger default and the generic book icon. HTTP 200, an image URL, a thumbnail field, grayscale, or a small file size alone do not decide whether artwork exists. Both ordinary and publisher image URL formats returned by Google are supported.

The observed defaults were checked against real captured bodies. The fingerprint set is deliberately bounded: it does not promise recognition of every future provider default. A recognizable image container alone also does not certify that an existing image depicts the right book; alternate-edition identity is checked separately.

## User-data boundary

The artwork result contains image/status fields only. It does not create or change provider IDs, ISBNs, canonical IDs/aliases, titles, authors, list membership/order/progress/completion, ratings, review text, conversations, or DNA.

The user's ordinary tracking/rating/profile actions retain their existing behavior. Artwork recovery itself does not invoke those actions, canonicalization, or DNA extraction/regeneration to repair an image.

## Performance and cost boundaries

- No catalog request for a supplied image that passes validation.
- No AI/vision request in missing-cover recovery or ordinary saving.
- Recovery has a default 2.4-second artwork budget, an 800-millisecond per-request timeout, and an eight-request ceiling. These are artwork bounds, not a claim that the entire existing save/auth/canonicalization flow finishes within that time.
- Feed assembly no longer performs server-side batch image checks that only suppress defaults. Visible poster components asynchronously call the existing artwork operation, with at most two concurrent display tasks and coalescing/cache reuse. Valid artwork needs no catalog lookup; confirmed defaults can invoke the bounded alternate-edition recovery.
- Positive decisions are cached; negative and unavailable decisions expire sooner. Catalog HTTP 429 responses cause a short backoff rather than a new metadata request for every different title.
- Import validation performs at most one image check, capped at 700 milliseconds, inside the existing bounded enrichment operation.

Cold feed validation can add bounded waiting time; it is not free. Warm decisions avoid repeated image reads. No claim of a deployed performance benchmark is made.

## Verification completed

- Full unit/regression suite passed, including actual writer branches, the actual metadata request handler, direct-client artwork payload preservation, import validation, feed write-eligibility predicates, non-book behavior, protected search ranking, and the existing chart quality tests.
- Application TypeScript check passed.
- The complete production build passed, including progress-dialog, shared-modal, and profile-safety-menu checks. Existing safety gates were not removed or weakened.
- All seven affected Edge Functions bundled locally.
- Real completion-trigger bodies were retrieved read-only and exercised in a disposable Unix-socket PostgreSQL instance, not the Replit database or the hosted app database. Finished/Currently image updates preserved all non-image fields, created no additional completion event, and repeated compare-and-set application changed zero rows.
- The development application was restarted and its signed-out login page rendered successfully.

Tests use isolated fixtures; source-controlled tests do not depend on ignored investigation assets or credentials. Real captured provider metadata for *This Book Made Me Think of You* and *God's Smuggler* passed the shared matcher, and their alternate image responses were checked live.

**Limits:** Signed-in production saving was not exercised because it would write real user data. Newly prepared Edge Functions have not been deployed, so local verification does not certify deployed/native behavior.

## Remaining source and release limits

Google Books returned HTTP 429 during earlier metadata checks. The later live credentialed browser proof recovered the reported book successfully; it does not independently approve the older historical repair manifest. The code backs off on unavailable requests and does not infer that the catalog lacks artwork.

*Faking Christmas* remains unresolved by the supported programmatic lookups tested. No author-site crawler or title-specific exception was added.

Historical rows remain unchanged. Their separate audit and provisional repair boundaries are in [the read-only audit](book-artwork-read-only-audit.md).

For a later separately authorized release, the affected backend functions are:

- `media-search`
- `track-media`
- `rate-media`
- `inline-post`
- `add-media-to-list`
- `get-media-details`
- `social-feed`
- `import-media`

The frontend and backend changes need a coordinated release. This document does not authorize or execute it; an older deployed writer can still reconstruct a bad URL until that writer is updated.
