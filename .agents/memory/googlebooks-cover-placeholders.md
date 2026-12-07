---
name: Google Books cover placeholders
description: Actual Google default posters, conservative recovery, and user-facing verification boundaries
---

The book-cover objective is Google Books returning an actual poster that says "No image available" when legitimate artwork may exist under another edition or through Open Library. Do not spend additional time investigating empty artwork fields.

**Why:** The user explicitly refocused the work on the confirmed placeholder posters, not blank artwork fields.

**How to apply:** Demonstrate replacement in actual search and existing-book display paths. A resolver test, placeholder suppression, or improved saving architecture alone does not establish that the user-facing problem is solved.

Use a standard Consumed title cover while unverified Google artwork is checked and as the final fallback when recovery cannot provide usable artwork.

**Why:** The user chose a generated title cover and then explicitly asked to prevent the initial "image not available" flash too.

**How to apply:** Keep real-artwork recovery first. Show the title cover until Google artwork is verified; reuse verified cached results immediately. Use the user's deep-purple reference with a lavender inset border, cream serif title and uppercase lavender author, without a happy face. Do not save the template as publisher artwork, change book identity, or prevent a later real-cover lookup.

Verify provider availability with the application's configured authentication, and distinguish anonymous probes, workspace credentialed checks and deployed behavior.

**Why:** An unauthenticated Google metadata probe returned HTTP 429 while the existing resolver, using the configured workspace credential, recovered the same reported book through live provider requests.

**How to apply:** Keep credentials server-side and unlogged. Do not call an anonymous rate limit an application-wide source blocker or imply that a workspace success certifies the deployed configuration.

Keep background display recovery budgets distinct from normal save latency; a deadline is not negative catalog evidence.

**Why:** A concurrent live check exhausted the shorter window on a book that separate live checks demonstrably recovered. Treating that interruption as a settled missing-cover result concealed the performance limit.

**How to apply:** Bound background work without blocking the page, retain request ceilings and concurrency limits, classify interrupted lookups as unavailable, and report tested recoveries separately from unresolved cases. Do not relax same-book matching merely to improve recovery counts.

Await visibility-driven work explicitly in isolated browser proofs; an image load alone does not show that recovery has started.

**Why:** The first poster fixtures loaded images without observing a recovery request; real layout styles, observer diagnostics and request synchronization were needed to verify the actual visible path instead of assuming it ran.

**How to apply:** Use the real components and styles, keep the native visibility observer, await the request and image replacement, and prove offscreen behavior as well as the final artwork.

Google Books can serve a valid 200 PNG saying "image not available" for editions with no cover art. The default has multiple sizes, and small-thumbnail requests can return a generic brown book icon instead. These successful responses do not trigger client-side `onError` fallbacks.

**Why:** The Cinder bug (July 2026): media-search built poster URLs blindly from the volume ID for every Google Books result, so coverless editions (e.g. `...CAAJ` catalog-only entries) shipped gray placeholders into posts/lists.

**How to apply:** Do not manufacture a Google Books cover URL when the volume lacks `volumeInfo.imageLinks`. Even supplied or saved URLs need content verification; inspect the returned body rather than assuming URL presence, HTTP success, or size proves artwork.

**Why size-only detection fails:** Real provider checks returned a 1,269-byte 128x170 text placeholder, a 9,103-byte 575x750 text placeholder, and a 1,782-byte 57x80 generic book icon for the same coverless edition. A “below 3 KB” or “below 50 pixels” rule misses confirmed defaults.

**How to apply:** Recognize confirmed Google default image contents conservatively, preserve real small/grayscale covers, and keep unknown images distinct from confirmed placeholders. Known-image fingerprints are bounded evidence, not a promise to recognize every future provider variation.

Do not propose finding each book's author page, or maintaining a growing manual title-specific cover list, as the ongoing missing-cover solution.

**Why:** The user explicitly said finding books' own pages individually is not a realistic option for the future.

**How to apply:** Separate proof that artwork exists from proof that Consumed can obtain it through a supported programmatic lookup. If existing catalogs cannot recover a title, report the source/access gap rather than calling a hand-picked image a scalable fix.

An additional cover source must pass identity, image-quality, and usage-permission checks before being described as a production-ready fallback.

**Why:** A real Apple catalog lookup found matching artwork where the existing catalogs did not, but its returned image was thumbnail-sized, its metadata lacked explicit language, and the promotional-use conditions did not establish permission for an unbadged feed.

**How to apply:** Verify actual returned image dimensions and authoritative identity fields; distinguish API access from permission for the app's display and storage model. Do not infer language from storefront country, promise paid-provider coverage without a sample, or manufacture undocumented high-resolution URLs.

Scope catalog-coverage conclusions to the format, edition and collection actually queried.

**Why:** An ebook-only Apple search missed a matching audiobook that a later API search returned. OverDrive's documented discovery search is library-collection scoped, not an unrestricted global book-cover lookup.

**How to apply:** Preserve those limits in research summaries and recommendations. A public title page, a negative format-specific query, or a provider's API documentation does not establish comparative reliability or full-catalog access for Consumed.

A coverless saved edition is not evidence that its external catalog lacks same-work artwork or that fallback lookup ran.

**Why:** A reported feed book had a placeholder-producing saved Google edition, while an ordinary title/author query returned another Google edition with verified real artwork. The nonempty placeholder URL excluded the post from the active recovery path.

**How to apply:** Trace recovery eligibility and check alternate editions with identity evidence before declaring a provider-coverage gap or recommending another provider. Preserve the saved edition's identity when borrowing same-work artwork.

Google Books' `printType: BOOK` and author-filtered search results are not sufficient proof that a candidate is the intended book.

**Why:** Provider checks returned a television-season catalog record marked BOOK, and a same-author book search also returned a stationery set. Catalog titles can embed author by-statements that make literal alternate-edition queries too restrictive.

**How to apply:** Keep work/edition identity separate from cover availability. Corroborate author, meaningful title/subtitle, series volume, language, format, and authoritative identifiers; normalize only verified catalog noise. Do not hide ambiguous or non-book records by assigning an attractive cover.

Repair and consolidate the existing artwork functionality rather than introduce another competing artwork system. Keep implementation and existing-data repair plans independently approvable.

**Why:** The user explicitly agreed to repair and consolidation and requested the smallest reliable architectural fix, with separate approval for existing-data changes.

**How to apply:** Reuse the existing resolver, lookups and caching where appropriate; do not turn code approval into historical repair-on-read. Artwork recovery must not change media identity, lists, reviews, ratings, conversations or Entertainment DNA. Verify trigger and refresh side effects and do not replay user-action endpoints to repair images.

Do not reconstruct Google cover URLs from saved IDs, including as a missing-image fallback. Prefer actual provider-returned image links after validation.

**Why:** Independent saving and rendering paths rebuilt a Google URL even when search had found no artwork or supplied a better image. Fixing only the stored image or only search left the defect active.

**How to apply:** Check selected-media handling, every writer and every renderer against the same image-only decision. Retain working exact Open Library edition/ISBN behavior centrally instead of losing it when removing client-side construction.

Recovery fixtures must use the actual URL formats and metadata returned by providers, not a familiar hand-reconstructed success URL.

**Why:** A synthetic success URL did not exercise the official image URL format used by a real alternate edition. Only a real-provider evidence check exposed the gap.

**How to apply:** Test captured real metadata through the matcher and inspect the actual candidate image body. Distinguish capture replay, fresh provider checks and deployed end-to-end verification.

Provider rate-limit and availability failures are not evidence of catalog absence.

**Why:** Known same-work artwork remained accessible as an image while fresh metadata requests returned HTTP 429.

**How to apply:** Report unavailable lookups explicitly, use bounded failure backoff, and require fresh evidence before a historical repair. Do not add a manual title exception or another provider system merely to conceal a failed lookup.

Treat a saved cover URL as **unverified**, not automatically good artwork. Existing saved links can already return Google's placeholder.

**Why:** The user challenged the proposal to trust saved covers, and a read-only check confirmed a placeholder-returning URL was already persisted in both the library and feed.

**How to apply:** Any approved fix must distinguish actual artwork from known placeholder image content, address existing bad links as well as missing covers, and prevent new bad links. Neither URL presence nor HTTP 200 proves that a cover is usable.

Cover prevention must be verified across search, every saving endpoint, persisted records, and feed rendering—not just search results or the browser.

**Why:** Read-only investigation of Faking Christmas confirmed that deployed search correctly returned no artwork while deployed saving logic still replaced supplied artwork with a constructed Google Books URL. The saved placeholder then bypassed missing-image recovery.

**How to apply:** Test real writer logic with both a supplied verified cover and a coverless catalog record. A passing search test or a client rule preserving saved URLs does not prove end-to-end image protection. Trace each user-facing search entry point to its actual renderer, including Add and the top bar. Test both a placeholder URL and an empty URL: a shared image-component fix cannot help if its parent never renders it for empty artwork. Keep artwork correction separate from provider identity and never silently substitute a different book.

Isolated display proofs must retain real parent/type guards and provide unrelated display state explicitly. Check non-book preservation on mixed-media hosts, not by forcing movies into book-only series slots.

**Why:** Testing only an extracted image misses hidden parent guards, while an incorrectly scoped fixture can report failures that actual callers cannot produce.

An exact ISBN match verifies the edition, not whether its image is a flat cover. Multiple catalogs can reuse the same angled physical-book mockup while the publisher has straight-on ebook artwork.

**Why:** Catalog-only checks incorrectly suggested that no better cover was available; inspecting the publisher's artwork established otherwise. The user approved same-work publisher ebook artwork for a charted physical edition and requested automatic improvement of angled book images.

**How to apply:** Inspect candidate images before declaring a cover unavailable or changing poster layout. If using verified same-work artwork from another edition, keep that image choice separate from the original ISBN, ranking, provider identity, and tracking behavior.

Generated title covers are display-only, never saved as real book artwork.

**Why:** The user explicitly said that if real artwork is unavailable, they do not want the generated Faking Christmas cover saved.

**How to apply:** Keep generated SVG/data URLs out of saved artwork fields and replacement-cover uploads. A new book may be saved without artwork while its display uses the template; preserve existing good artwork when later lookups fail. This is an artwork-storage rule, not a reason to reject the book, rating or review.
