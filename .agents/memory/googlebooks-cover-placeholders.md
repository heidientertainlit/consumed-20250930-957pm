---
name: Google Books cover placeholders
description: Why some book posters show "image not available" and how cover URLs must be built
---

Google Books can serve a valid 200 PNG saying "image not available" for editions with no cover art. The default has multiple sizes, and small-thumbnail requests can return a generic brown book icon instead. These successful responses do not trigger client-side `onError` fallbacks.

**Why:** The Cinder bug (July 2026): media-search built poster URLs blindly from the volume ID for every Google Books result, so coverless editions (e.g. `...CAAJ` catalog-only entries) shipped gray placeholders into posts/lists.

**How to apply:** Do not manufacture a Google Books cover URL when the volume lacks `volumeInfo.imageLinks`. Even supplied or saved URLs need content verification; inspect the returned body rather than assuming URL presence, HTTP success, or size proves artwork.

**Why size-only detection fails:** Real provider checks returned a 1,269-byte 128x170 text placeholder, a 9,103-byte 575x750 text placeholder, and a 1,782-byte 57x80 generic book icon for the same coverless edition. A “below 3 KB” or “below 50 pixels” rule misses confirmed defaults.

**How to apply:** Recognize confirmed Google default image contents conservatively, preserve real small/grayscale covers, and keep unknown images distinct from confirmed placeholders. Known-image fingerprints are bounded evidence, not a promise to recognize every future provider variation.

Do not propose finding each book's author page, or maintaining a growing manual title-specific cover list, as the ongoing missing-cover solution.

**Why:** The user explicitly said finding books' own pages individually is not a realistic option for the future.

**How to apply:** Separate proof that artwork exists from proof that Consumed can obtain it through a supported programmatic lookup. If existing catalogs cannot recover a title, report the source/access gap rather than calling a hand-picked image a scalable fix.

A coverless saved edition is not evidence that its external catalog lacks same-work artwork or that fallback lookup ran.

**Why:** A reported feed book had a placeholder-producing saved Google edition, while an ordinary title/author query returned another Google edition with verified real artwork. The nonempty placeholder URL excluded the post from the active recovery path.

**How to apply:** Trace recovery eligibility and check alternate editions with identity evidence before declaring a provider-coverage gap or recommending another provider. Preserve the saved edition's identity when borrowing same-work artwork.

Google Books' `printType: BOOK` and author-filtered search results are not sufficient proof that a candidate is the intended book.

**Why:** Provider checks returned a television-season catalog record marked BOOK, and a same-author book search also returned a stationery set. Catalog titles can embed author by-statements that make literal alternate-edition queries too restrictive.

**How to apply:** Keep work/edition identity separate from cover availability. Corroborate author, meaningful title/subtitle, series volume, language, format, and authoritative identifiers; normalize only verified catalog noise. Do not hide ambiguous or non-book records by assigning an attractive cover.

Repair and consolidate the existing artwork functionality rather than introduce another competing artwork system. Keep implementation and existing-data repair plans independently approvable.

**Why:** The user explicitly agreed to repair and consolidation and requested the smallest reliable architectural fix, with separate approval for existing-data changes.

**How to apply:** Reuse the existing resolver, lookups and caching where appropriate; do not turn code approval into historical repair-on-read. Artwork recovery must not change media identity, lists, reviews, ratings, conversations or Entertainment DNA. Verify trigger and refresh side effects and do not replay user-action endpoints to repair images.

**Second trap (same bug, July 2026):** fixing the DB image_url is not enough — feed.tsx had multiple client-side spots that *unconditionally rebuilt* a bare `books/content?id=...` URL from external_id for googlebooks posts, clobbering the good stored URL. Any book-cover fix must check the client pipelines too; constructed URLs may only be used as a fallback when no stored image exists. Prefer the API's `imageLinks.thumbnail` (signed `imgtk` URLs) — those render real covers in browsers.

Treat a saved cover URL as **unverified**, not automatically good artwork. Existing saved links can already return Google's placeholder.

**Why:** The user challenged the proposal to trust saved covers, and a read-only check confirmed a placeholder-returning URL was already persisted in both the library and feed.

**How to apply:** Any approved fix must distinguish actual artwork from known placeholder image content, address existing bad links as well as missing covers, and prevent new bad links. Neither URL presence nor HTTP 200 proves that a cover is usable.

Cover prevention must be verified across search, every saving endpoint, persisted records, and feed rendering—not just search results or the browser.

**Why:** Read-only investigation of Faking Christmas confirmed that deployed search correctly returned no artwork while deployed saving logic still replaced supplied artwork with a constructed Google Books URL. The saved placeholder then bypassed missing-image recovery.

**How to apply:** Test real writer logic with both a supplied verified cover and a coverless catalog record. A passing search test or a client rule preserving saved URLs does not prove end-to-end image protection. Keep artwork correction separate from provider identity and never silently substitute a different book.

An exact ISBN match verifies the edition, not whether its image is a flat cover. Multiple catalogs can reuse the same angled physical-book mockup while the publisher has straight-on ebook artwork.

**Why:** Catalog-only checks incorrectly suggested that no better cover was available; inspecting the publisher's artwork established otherwise. The user approved same-work publisher ebook artwork for a charted physical edition and requested automatic improvement of angled book images.

**How to apply:** Inspect candidate images before declaring a cover unavailable or changing poster layout. If using verified same-work artwork from another edition, keep that image choice separate from the original ISBN, ranking, provider identity, and tracking behavior.
