# Existing book artwork — read-only audit

**Inventory date:** December 5, 2026 UTC / December 4 in Denver.
**Target:** Hosted Supabase project `mahpgcogwpawvviapqza`.
**Permission used:** Read-only inventory and investigation. No historical image updates, migrations, function deployments, or replayed user actions.

## Coverage and counts

The audit examined image columns and structured JSON in **57 tables**. It found **3,157 candidate artwork references across 18 stores**, deduplicated into **752 nonempty image URLs** before provider checks. These are references, not distinct books, users, or broken-cover counts.

Coverage includes list items, posts, highlights, ranks, Top 5 picks, recommendation/similarity/trending payloads, provider/canonical metadata, Play/editorial stores, and protected historical references. Schema checks found no image/JSON-bearing base table without a primary key that would prevent mapping.

`public_feed` is a view, not another stored copy. `media_ratings` has no artwork field, and `canonical_media` has no dedicated canonical artwork column. Artwork is denormalized, which explains why an image repair in one place cannot be assumed to repair every surface.

| Classification | References | Meaning |
| --- | ---: | --- |
| Recognizable image response | 1,120 | Image bytes, not proof of correct edition or attractive jacket artwork |
| Empty image field | 1,748 | Frequently unenriched/imported records; not automatically the Google-default bug |
| Check unavailable | 200 | Failure/timeout/rate-limit; not proof that artwork does not exist |
| Confirmed known placeholder | 27 | Actual response matched an observed Google default |
| Other-host artwork, unverified | 54 | Preserved; arbitrary hosts were not fetched |
| Missing provider image | 8 | Observed missing response, distinct from an empty stored field |

**42 references were marked protected or ambiguous.** Historical conversations, DNA/notification payloads, immutable receipts/research snapshots, and conflicting identities are not ordinary repair destinations.

### Confirmed placeholders

The **27 references represent 11 distinct Google Books image URLs/edition IDs**:

| Store | Confirmed placeholder references |
| --- | ---: |
| `social_posts.image_url` | 14 |
| `list_items.image_url` | 11 |
| Structured `user_recommendations` artwork | 2 |

No confirmed default was found in the inspected Top 5, highlight, or rank references. That does not certify every existing image as semantically correct.

## Candidate evidence — not an executable repair

The new shared matcher was exercised against previously captured real Google metadata. Alternate image responses were checked live:

- *This Book Made Me Think of You*: same-title/author/language/story evidence passed; alternate artwork returned image bytes. **Five** matching stored references were mapped: two list items and three posts.
- *God's Smuggler*: the catalog byline and independently corroborated coauthors passed; alternate artwork returned image bytes. **One** matching post was mapped.
- *The Correspondent*: the saved provider record's French language conflicts with the English alternate. It was not automatically approved.
- *Madam Secretary*: the inspected provider record describes a television season. It was not assigned an unrelated memoir cover.
- *Faking Christmas*: earlier supported lookups did not establish a usable automatic artwork source. It remains unresolved rather than receiving a manual exception.

This produces **six provisional image-only edits**, all in `list_items` and `social_posts`. **Zero are approved or marked ready to apply.** Fresh metadata recovery requests returned Google HTTP 429, so the captured metadata must be revalidated when the provider can answer.

The bounded fresh-candidate pass examined at most twelve confirmed-bad identities. Empty/imported records were inventoried, not subjected to thousands of catalog searches. This is not a claim that every missing image has a confirmed replacement.

## Side effects and safety findings

- Actual completion-trigger bodies were tested in a disposable PostgreSQL instance using synthetic Finished and Currently fixtures. Image updates preserved every non-image list field and did not add completion events.
- Column-specific identity, rating, and eligibility triggers were inventoried. An image-only `SET image_url = ...` must not name their protected columns. The isolated fixture also used rejecting guards to verify PostgreSQL's column-specific trigger behavior.
- The post-engagement trigger is INSERT-only, not an image-update trigger.
- `list_items` also has a generic network analytics trigger. Read-only inspection found an `OLD.status` reference despite the current table lacking that column, with error handling that returns the row. **That full analytics path has not been certified in the isolated fixture.** It was not changed or disabled, and this report does not call a production repair side-effect-free.
- Top 5 has no confirmed placeholder in this inventory. Its save/revision/refresh path must not be replayed for image cleanup; no Top 5 repair is proposed.
- Protected conversations, DNA, notification/history payloads and recommendation membership/order are excluded from the six provisional edits.

No claim is made that local tests certify production RLS, permissions, deployed/native code, or a production transaction.

## Independently approvable historical repair boundary

There is no runnable production repair or apply mode in the audit script. Before requesting execution approval:

1. Confirm that the relevant code fix is ready in the intended environment.
2. Revalidate original and alternate provider metadata and the candidate image responses after the rate limit clears.
3. Complete the remaining analytics/trigger fixture validation for the exact allowlisted update.
4. Present the final exact manifest and transaction for separate approval.

The currently mapped first-pass target, **if it survives those checks**, is:

- **Two** `public.list_items.image_url` fields.
- **Four** `public.social_posts.image_url` fields.
- **No** IDs, aliases, metadata, lists/order/progress/completion, reviews, ratings, conversations, DNA, JSON recommendation membership/order, or other fields.

The later action must use narrow compare-and-set updates against the exact row key, provider tuple and old image value, inside a reviewed transaction. Concurrently changed records must be skipped, not overwritten. Verify affected counts and protected-field snapshots before committing.

The provisional manifest retains exact old and new image URLs. Reversal must likewise replace the new image with the recorded old image only if the row still matches the expected identity and new image; it must not overwrite a later member change. Repeated application must be a no-op.

Any unavoidable timestamp/revision or analytics effect needs disclosure and separate approval, or the affected record remains excluded. Do not disable triggers, replay tracking/rating/Top 5 actions, delete/reinsert rows, replace whole JSON payloads, or broadly flush caches to make cleanup easier.

## Evidence and reproducibility

- Read-only tool: `scripts/audit-book-artwork.ts`.
- Isolated completion test: `scripts/check-book-artwork-data-safety.ts`.
- Aggregate implementation verification: [local implementation report](book-artwork-implementation-verification.md).
- Private row-level evidence and original/reversal values: ignored `generated-artifacts/book-artwork-audit/`, including `results.json`, `safety-metadata.json`, and `provisional-image-edits.json`.

The inventory is a paginated live read, not a locked historical snapshot. Recheck counts and values before any approved repair. Provider fingerprints are a finite known set; unknown defaults, image quality, and uncertain identity remain explicit limitations rather than being labeled healthy.
