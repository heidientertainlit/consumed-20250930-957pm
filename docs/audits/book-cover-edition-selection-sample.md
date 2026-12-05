# Additional saved-book audit and edition-selection recommendation

## What was actually checked

Read-only investigation sampled the 24 most recently posted distinct Google Books volume IDs in public social_posts, excluding the two already reported examples, Faking Christmas and This Book Made Me Think of You. This is a bounded recency sample, not a random sample or an app-wide failure rate. No user IDs, names, or review text were needed.

For each saved image URL, the investigation fetched the actual image body from its Google image host. All 24 fetches succeeded. Three bodies matched confirmed Google default-image fingerprints. A contact sheet of all 24 saved images was visually inspected: 21 show artwork and the other three show “image not available.” Artwork presence is not proof that all 21 are exact-edition matches.

For those three failures, the saved Google volume was retrieved, alternate-edition queries were tested, and replacement candidates were downloaded and visually inspected. No app code, saved records, ratings, identities, migrations, provider registrations, or deployments were changed.

## Case 1: The Correspondent

- Saved Google volume: yhp90gEACAAJ.
- Saved record: The Correspondent, Virginia Evans, ISBN 9798217399079, no imageLinks, language flagged fr.
- The saved URL returns the confirmed 1,269-byte Google placeholder.
- An ordinary title/author query returned rUoYEQAAQBAJ with the same title and Virginia Evans, ISBN 9780593798447, English metadata, and real artwork.
- That candidate's supplied thumbnail returned HTTP 200 image/jpeg, 9,961 bytes, and was visually inspected: it shows the correct title and author.
- The query also returned a deluxe edition and The Correspondent Stationery Set (Boxed Stationery) by the same author. Author agreement alone would therefore be insufficient; title/format/edition checks matter.
- Exact Open Library JSON lookups for the two ISBNs tested returned 404 during this investigation. Do not treat this as proof that no Open Library work or alternative exists.

Conclusion: Another existing-provider edition has actual artwork, so the placeholder does not prove Google lacks a cover. However, the saved French language flag and English alternative mean a production selector must corroborate language/edition suitability, not silently claim this is the exact saved edition's jacket.

## Case 2: God's Smuggler

- Saved Google volume: xL49zwEACAAJ.
- Saved provider title: God's Smuggler, by Brother Andrew with John and Elizabeth Sherrill.
- Saved provider creator: Brother Andrew; publisher New American Library; no imageLinks; catalog identifier LCCN:67027435.
- Using that entire catalog-style title as an exact intitle query returned the same coverless record.
- A controlled query using the main title God's Smuggler and author Brother Andrew returned real Google editions, including Rwk2CgAAQBAJ, ISBN 9781441229014, with the coauthors John and Elizabeth Sherrill.
- That supplied Google thumbnail returned HTTP 200 image/jpeg, 13,230 bytes, and was visually inspected: the image shows God's Smuggler and Brother Andrew.
- Open Library title/author lookup also returned matching work records with covers. Cover 2394383 from OL4618305W returned HTTP 200 image/jpeg, 11,116 bytes and was visually inspected: it displays the correct title and Brother Andrew.
- An exact Open Library LCCN lookup linked the original catalog identifier to edition OL5548562M with the matching by-statement. Its supplied image is a bare binding scan, not a useful titled dust jacket; it must not be described as attractive jacket artwork simply because it is an HTTP 200 cover image.

Conclusion: Both current external sources have same-book artwork. The query must separate a verified author byline from the main title instead of constraining every catalog word. Retain raw saved titles and identifiers; this is cover-candidate query preparation, not a global title rewrite or media-search ranking change.

## Case 3: Madam Secretary

- Saved Google volume: dcwfzwEACAAJ.
- Saved app title: Madam Secretary, creator Unknown Author.
- Google metadata: title Madam Secretary; subtitle The Final Season; author Madam Secretary (Television program); publisher Paramount; year 2019; no imageLinks.
- The record exposes generic printType BOOK despite those television-season metadata fields.
- The saved URL returns the confirmed Google placeholder.

Conclusion: This record is not a safe basis for automatically choosing a book cover. It describes a television-season item; the intended book or other media cannot be established from the sampled record. Do not silently substitute Madeleine Albright's memoir or alter this item's type/identity. Flag it as unresolved identity evidence, not merely a failed image download.

## Relationship to the two earlier examples

- This Book Made Me Think of You already has a verified same-title/author/story cover on a different Google edition. It is a concrete existing-provider recovery regression.
- Faking Christmas still did not obtain art through the supported public catalog lookups tested earlier. An author-site image proves existence, not a scalable retrieval mechanism; do not hide that separate unresolved source gap behind a manual override.
- The current social-feed recovery filters for empty image URLs, so these nonempty placeholder URLs do not enter that recovery path. This proves current eligibility behavior, not the exact historical sequence of buttons or requests used to create each post.

## What established projects actually document

### Calibre

The [official Calibre metadata manual](https://manual.calibre-ebook.com/metadata.html#downloading-metadata) documents preferring ISBN over title/author for metadata matching, and allows cover-only downloads separately from other metadata changes. Its workflow can show candidates for a person to choose; it is not proof that Calibre has a perfect unattended edition matcher or a drop-in fix for Consumed.

Useful pattern: authoritative identity first; obtain artwork separately; do not needlessly replace the rest of the book metadata.

### Open Library

The [official Search API](https://openlibrary.org/dev/docs/api/search#getting-edition-information) explicitly separates a work from its editions. Its edition-selection relevance boosts language match, readability, and the existence of a cover. It can return edition fields alongside work fields. Documentation notes that currently only one matching edition is exposed in the editions sub-object, so do not assume this alone enumerates every possible edition.

Useful pattern: establish the same work before selecting among its editions, then consider language and usable artwork. A work-level representative image is not a claim that every physical edition has the identical jacket.

### Lyra

[Lyra's official cover troubleshooting documentation](https://lyralibrary.com/docs/troubleshooting/covers-and-images) describes an ISBN-based ISBNdb lookup on import and explains that wrong/missing editions can cause wrong/missing images. Its documented implementation does not silently replace a manually set cover on subsequent automatic lookups.

Useful pattern: associate artwork with verified bibliographic identity and avoid clobbering a chosen cover. This documentation is not evidence that ISBNdb has the reported missing titles; no ISBNdb access or coverage test was performed.

No public project was verified as supplying a ready-to-copy patch that solves every Google placeholder and every ambiguous edition. The recommendation combines documented bibliographic patterns with the actual failures above.

## Proposed selection policy for Consumed

1. Preserve an existing verified usable cover. Never overwrite it just because a Google volume ID exists.
2. Prefer usable artwork for the exact provider edition or exact ISBN, whether obtained from Google Books or Open Library.
3. If that edition has no usable art, seek another edition of the same work. Existing verified canonical aliases, ISBN relationships, catalog identifiers, and Open Library work/edition links are stronger evidence than title similarity.
4. When authoritative cross-edition links are unavailable, require conservative corroboration of title, author identity, series and volume, language, format, and story metadata before accepting a representative same-work cover. Unknown or contradictory metadata is not permission to guess.
5. Normalize only search noise that is demonstrated to be a catalog artifact, such as an author by-statement matching verified author metadata. Do not strip meaningful series/volume/subtitle text or blindly broaden to title-only matching.
6. Exclude television seasons, stationery, summaries, study guides, chapter samples, bundles, and another series volume unless that is the actual saved item. Provider printType BOOK is not sufficient validation.
7. Only after establishing identity choose among usable covers, preferring language/edition suitability before cosmetic resolution. Keep source edition IDs, ISBNs, ratings, and reviews unchanged when borrowing same-work artwork.
8. Check actual candidate images: reject confirmed provider defaults, use Open Library default=false for reliable missing-cover responses, and distinguish throttling/timeouts from absence. Do not equate any nonempty URL or HTTP 200 with artwork.
9. Apply the same book-only policy at affected lookup, selected-media, saving, and direct-review payload boundaries; retain its result through feed/library/detail rendering. Use existing fields and query/request reuse rather than a new catalog, cache schema, queue, or provider integration.
10. Existing bad records need a separately approved, image-only repair preview after verification. Ambiguous identities remain unresolved; this task does not authorize silently changing a book into another title or media type.

## What can and cannot be concluded

This sample confirms additional examples where existing providers have artwork but saved records point to placeholders, and one example where selecting any book cover would risk hiding an identity problem. It supports fixing selection and retention before adding providers.

It does not establish an app-wide failure percentage, guarantee exact-edition art for every book, prove every metadata field accurate, or solve Faking Christmas's automatic-source gap. A dependable selector needs an explicit unresolved outcome instead of an unsafe cover guess.

Raw, credential-free catalog results and image probes remain in the ignored generated-artifacts/book-cover-investigation directory. The contact sheet is available as additional-book-contact-sheet.jpg. Portable implementation tests must use minimal fixtures without depending on these ignored files or including personal data.
