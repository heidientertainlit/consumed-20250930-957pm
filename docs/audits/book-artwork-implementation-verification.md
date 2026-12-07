# Book artwork consolidation — local implementation

**Date:** December 5, 2026 UTC / December 4 in Denver.
**Release status:** Prepared and tested locally. No Edge Function deployments, migrations, Git network operations, or historical artwork repairs were performed.

**Follow-up:** The missing visible search/feed connections have now been implemented and demonstrated with live provider requests. See [visible replacement proof](book-placeholder-visible-proof.md) for the current outcome and verification; the original audit below remains separate from historical repair approval.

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

- `track-media`
- `rate-media`
- `inline-post`
- `add-media-to-list`
- `get-media-details`
- `social-feed`
- `import-media`

The frontend and backend changes need a coordinated release. This document does not authorize or execute it; an older deployed writer can still reconstruct a bad URL until that writer is updated.
