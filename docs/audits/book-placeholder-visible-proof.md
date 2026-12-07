# Google placeholder replacement — visible proof

**Verified:** December 7, 2026 UTC / December 6 in Denver.
**Scope:** Confirmed Google “No image available” posters only. No further empty-field investigation, historical data repair, migration, or deployment.

## Demonstrated outcome

For **This Book Made Me Think of You by Libby Page**, the real local shared search component and the actual rated-feed poster element both changed from Google's default image to real book artwork.

This was not just a mocked successful resolver response:

- The browser called the actual local metadata handler with its real artwork-only request format.
- The handler used the existing shared resolver, actual provider responses and the configured server-side Google credential.
- Live Google metadata requests returned HTTP 200. The exact Open Library ISBN lookup returned 404; the subsequent verified Google alternate succeeded.
- The browser loaded the real Google images.
- The originally saved Google ID remained `uO2m0QEACAAJ`. The live selected artwork belonged to edition `syMMEgAAQBAJ`; it did not replace the saved identity.
- Search and feed copies shared **one** artwork request. Selecting the search result and revealing another offscreen copy reused the result.
- An offscreen poster retained its original source until it became visible.
- The handler made **zero** app database calls. No stored record, review, rating, list, conversation or DNA value was edited.

The screens were isolated from app accounts/database services, with actual application components and actual live external-provider recovery. This is **not** a signed-in production screenshot or proof of deployed code.

## Current display behavior

The shared image component recognizes nonempty Google book poster references, waits for visibility and delegates to the existing server-owned artwork operation. It does not implement another matcher or provider search in the browser.

Search results, feed posters, list/collection views, profile/Top 5 posters, recommendation/consumption carousels and the detail poster use that component. Non-Google images retain ordinary image behavior. The main search/feed response does not wait for artwork lookup.

Feed assembly preserves book poster references for this asynchronous recovery rather than clearing them and stopping. The exclusion of books and book-provider aliases from historical database enrichment remains in place.

Visible work is capped at two concurrent tasks. Repeated references coalesce, successful choices use the existing bounded client cache for one hour, unresolved checks expire sooner, and failed/older-endpoint checks receive a short backoff. Existing server request budgets, provider backoff and identity validation still apply.

Background display recovery has a five-second server window and the same eight-request ceiling; normal save recovery retains its 2.4-second window. A shorter background attempt timed out on the already recoverable reported book during a concurrent live check. Interrupted lookups now receive the unavailable classification and shorter failure cache rather than being treated as evidence that no replacement exists.

The original media object is not modified by the image component. Selected-media saving continues to use the existing adapter, which reuses the recovered image and updates image aliases only.

## Existing confirmed cases

All **27 previously confirmed placeholder references**, representing **11 Google editions**, fit the new automatic display eligibility rule. This establishes that they can enter recovery when displayed; it does **not** claim that every one has a safe obtainable replacement.

The browser proof visually verifies one reported edition end to end. A separate bounded live check of all 11 confirmed-default editions, using the actual background-display window, found replacements for:

- *This Book Made Me Think of You* — five references.
- *God's Smuggler* — one reference.
- *It's Not Her* — two references.

**Three editions / eight references recovered; eight editions / nineteen references remain unresolved.** The other editions are *All's Fair in Love and Blackmail*, *Ella Enchanted*, *Faking Christmas*, *The Correspondent*, *Madam Secretary*, *Daja's Book*, *In the Plex*, and the sampled *Sapiens* study guide.

Unresolved does not establish that artwork does not exist elsewhere; it means this bounded resolver run did not establish a usable replacement. No matching rules were relaxed to improve the count. No new artwork for Faking Christmas or resolution of conflicting metadata is claimed.

Earlier **unauthenticated** Google metadata probes returned HTTP 429. That was not proof that the configured credentialed lookup was unavailable: both a direct live resolver check and the live browser-handler check subsequently recovered this book successfully with the workspace credential. Deployed credential/configuration behavior was not tested.

## Verification

- **840 unit/regression tests passed**, including source-level checks that actual poster elements use recovery, shared-adapter deduplication, concurrency/backoff, interrupted lookup classification, real handler/writer contracts and protected search ranking.
- Application TypeScript check passed.
- Full production build passed, including Vite/esbuild and progress-dialog checks.
- Modal-foundation checks passed: 30 real-flow layouts plus save/cancel, focus, nesting, StrictMode and restoration checks.
- Profile safety-menu checks passed at three viewport sizes.
- The browser proof reported no page errors, unchanged saved identity and no app database access.

Opt-in reproduction:

`npx tsx scripts/check-book-placeholder-posters.ts --live-provider`

This investigation fixture requires the existing ignored public-provider evidence and built app CSS; the normal unit tests/build do not depend on those ignored files. The live option reads the existing credential server-side, never embeds it in the browser, and makes bounded provider requests. The default option explicitly replays captured real provider metadata instead.

Before/after screenshots, the self-contained comparison report and request receipts are in ignored `generated-artifacts/book-placeholder-demo/`. The comparison report is also delivered separately for review.

## Release and data boundary

No Git network action, production deployment, historical repair, trigger change or user-action replay was performed. The new server artwork contract is still required for the full behavior; an older deployed endpoint is deliberately treated as unavailable rather than guessed to support it.

Historical image cleanup remains a separately approved action. This implementation replaces the displayed poster without rewriting historical records.

## Standard title-cover fallback

The user subsequently approved a locally generated Consumed title cover, then requested removing the initial Google-placeholder flash. Unverified Google posters now display this safe title cover while the existing Google Books/Open Library recovery runs; real artwork replaces it after verification. Completed no-artwork results and unavailable checks retain the safe title cover. Existing verified cache decisions render immediately without another loading-cover flash. This reuses the same bounded cache, requests, visibility deferral and concurrency limits. Non-Google images and ordinary empty fields retain their existing behavior. The title comes from the actual image host, with the author supplied in the primary feed, shared search and detail-page hosts. The generated URI never enters resolver inputs, selected media or stored publisher artwork.

The template follows the user's second reference screenshot: one deep-purple background, thin inset lavender border, centered BOOK label/divider, large cream serif title using the project's existing serif family, and uppercase lavender sans-serif author. No happy face or footer branding is included.

`npx tsx scripts/check-book-placeholder-posters.ts --title-fallback` replays the actual captured Faking Christmas provider responses through the real resolver, handler, search component and extracted feed image. It verifies a visible title-and-author cover during checking and after recovery, no browser request for the rejected Google image at any stage, unchanged book ID, no generated URI in selected media, one coalesced metadata request and zero database calls. This is an isolated browser demonstration, not a signed-in production screenshot.

`npx tsx scripts/check-book-placeholder-posters.ts --regression` separately verifies that the real-cover recovery for This Book Made Me Think of You still displays the recovered provider image. Both cases preserve offscreen deferral and reuse recovery on selection.

`npx tsx scripts/check-book-placeholder-posters.ts --unavailable-check` separately simulates metadata HTTP 503. The display keeps the safe title cover rather than revealing the unchecked Google URL, while the selected media retains its original underlying artwork and identity. Existing short failure backoff prevents duplicate requests.

Final verification: 848 unit tests passed, TypeScript passed, and the full build (including existing browser safety checks) passed. The development workflow was restarted. The signed-in page was not captured. No production deployment, historical data repair, database write or Git network operation was performed for this frontend addition.

Ignored screenshots and verification receipts are in `generated-artifacts/book-title-fallback-demo/` and `generated-artifacts/book-recovery-regression-demo/`. These opt-in proofs require the earlier ignored provider evidence; ordinary tests and builds do not.
