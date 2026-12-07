# Google Books cover recovery: evidence and proposed fix

Research date: December 5, 2026 UTC / December 4, 2026 in Denver.

## Scope and limits

This was read-only investigation of Consumed's existing implementation, the Faking Christmas failure, documented provider capabilities, and four selected-title public API spot checks. No application implementation, production writes, deployments, Git network operations, subscriptions, or provider registrations were performed.

The selected books were Faking Christmas by Cindy Steel, Cinder by Marissa Meyer, The Bodyguard by Katherine Center, and Fourth Wing by Rebecca Yarros. They are investigation cases and controls, not a representative sample for comparing overall catalog reliability. Search results, downloadable images, correct identity, permission to display artwork, and long-term URL reliability are different questions.

## Findings in the current app

- Search uses Google's supplied imageLinks, but active tracking, rating, and inline posting can replace a supplied book cover with a constructed Google Books URL.
- The feed's missing-image recovery excludes records whose image URL is nonempty. Browser image errors do not catch Google's successful placeholder images.
- Separate deployed chart inspection exists, but placeholders are classified as unknown and do not trigger the angled-artwork replacement branch. This is not a missing feature everywhere, but it does not solve the member-review case.
- The details lookup already has a Google alternate-edition search and an Open Library fallback in its ISBN branch. It is not a universal repair path, and choosing the first result with artwork does not establish matching identity.
- Some member posts bypass the three saving handlers: the finished-review helper upserts social_posts directly, and media-detail and room composers also contain direct social post inserts. Fixing the three handlers alone would therefore leave an important coverage gap. This is not a recommendation to rewrite the posting architecture: prepare/retain the resolved Google book image before these existing payloads are written.
- Existing publisher artwork preferences are a small source-controlled list matched by ISBN, title, and author, currently applied to chart consumers. Reusing this approach for an exact Google book is smaller than introducing another provider integration, but it requires an explicitly scoped extension rather than assuming the current ISBN-only helper accepts Google volume IDs.

## The exact failing title has a first-party artwork source

Google's current Faking Christmas record 19CIzwEACAAJ identifies Cindy Steel, year 2022, ISBN 9798360236412, and supplies no imageLinks. Open Library identifies the same ISBN/title/author but supplies no cover in the checked record.

Cindy Steel's own [My Books page](https://cindysteel.com/new-page-2) contains the matching synopsis, an Amazon order link identifying Faking Christmas, and a flat cover showing both Cindy Steel and Faking Christmas. The image was downloaded and visually inspected, returning HTTP 200, image/jpeg, 64,991 bytes for the 500-pixel-wide version.

Verified source-page image:

https://images.squarespace-cdn.com/content/v1/5e0bbcdabb3786764e42ffbb/3cd09213-2cd8-4dbc-ae19-b28fb082eebc/1.+Ebook+Cover.jpg?format=500w

This proves artwork exists; it does not prove a scalable retrieval solution. The user explicitly rejected finding author pages book by book as an ongoing strategy. Do not treat this source or a growing manual cover-preference list as the proposed automatic recovery solution. Public accessibility also does not establish a general redistribution license or permanent URL guarantee.

## Actual provider spot checks

### Additional reported case: This Book Made Me Think of You

The exact four-star feed post stores Google Books volume uO2m0QEACAAJ and its constructed cover URL. The URL returns the same confirmed 1,269-byte Google placeholder. Google's saved-edition record identifies Libby Page, Thorndike Press, ISBN 9781420533804, and no imageLinks.

A fresh title-and-author query returned another Google volume, vXNzEQAAQBAJ, with the exact title, Libby Page, publisher Penguin Group, ISBN 9798217186990, matching story metadata about Tilly Nightingale and her late husband's twelve books, and supplied imageLinks. Its supplied thumbnail returned HTTP 200 image/jpeg, 17,324 bytes, and was visually inspected: it is a real cover visibly bearing the correct title and Libby Page.

This is a confirmed existing-provider recovery opportunity, not evidence that Google lacks this book's artwork. The active feed recovery filters for empty image_url only, so its current recovery path excludes the reported row despite the saved image being a placeholder. The record alone does not prove which historical save/search sequence originally ran.

Use this as the main regression for automatic same-work, alternate-edition recovery without changing the saved Thorndike ID/ISBN. Do not generalize the unresolved Faking Christmas lookup into a claim that every missing-cover title requires a new provider. A known-correct Google alternative is obtainable through ordinary programmatic lookup for this example.

Queries used title plus author, with up to five Google results, three Open Library works, and three Apple ebook results in the US storefront. Candidate-image probes required a case-insensitive exact title and matching author string; these are research selection rules, not a complete same-work identity resolver.

| Book | Google Books | Open Library | Apple Books US |
|---|---|---|---|
| Faking Christmas | Matching record, no supplied thumbnail | Matching work, no cover identifier | No results for tested title/author query |
| Cinder | Matched supplied thumbnail downloaded, HTTP 200 | Matched cover-ID image downloaded, HTTP 200 | Matched ebook artwork downloaded, HTTP 200 |
| The Bodyguard | Matched supplied thumbnail downloaded, HTTP 200 | Matched cover-ID image downloaded, HTTP 200 | Matched ebook artwork downloaded, HTTP 200 |
| Fourth Wing | Matched supplied thumbnail downloaded, HTTP 200 | Matched cover-ID image downloaded, HTTP 200 | Matched ebook artwork downloaded, HTTP 200 |

Additional Faking Christmas checks: Open Library's exact ISBN image with default=false returned 404; Apple's exact ISBN lookup returned HTTP 200 and resultCount 0. These results do not prove the book is absent from every storefront or every possible query. The artwork downloaded for comparison titles was not subjected to a comprehensive visual or licensing audit; HTTP success is reported as such, not as proof of artwork quality.

The Google Cinder author-filtered search also returned an edition whose author field was Perfection Learning Corporation. The response can contain publisher/edition metadata that does not satisfy a simple author-string rule. Do not assume the first search result establishes identity, and do not silently classify ambiguous editions as a different work.

## Placeholder detection must not be a byte-size shortcut

Direct image requests for the same coverless Google Faking Christmas volume returned:

| Variant | Response | Size | Visually inspected |
|---|---|---|---|
| Stored zoom=1 URL | PNG, HTTP 200 | 128x170, 1,269 bytes | Gray “image not available” |
| zoom=1 plus source=gbs_api | PNG, HTTP 200 | 128x170, 1,269 bytes | Identical SHA-256 to stored image |
| zoom=2 | PNG, HTTP 200 | 575x750, 9,103 bytes | Large “image not available” |
| zoom=5 | PNG, HTTP 200 | 57x80, 1,782 bytes | Generic brown book icon, not the actual cover |

The latter two variants were downloaded and visually inspected. A rule such as “less than 3 KB means missing” would miss the 9,103-byte placeholder. A rule such as “less than 50 pixels means missing” would miss all of these examples.

The smallest appropriate detector starts with exact fingerprints of these confirmed Google defaults, restricted to Google Books imagery, with tests for valid small/grayscale artwork. It must not claim to recognize every future Google placeholder or every visual text variation. Unknown images remain distinct from confirmed placeholders. No AI inspection is needed to recognize these observed exact defaults.

## Provider options and documented constraints

### Keep Google Books and use Open Library as a bounded fallback

Consumed already uses both. Google's [volume reference](https://developers.google.com/books/docs/v1/reference/volumes) documents imageLinks but is not evidence that every downloaded body is usable art.

The [Open Library Covers API](https://openlibrary.org/dev/docs/api/covers) explicitly documents blank fallback images and the default=false option, which changes missing-cover responses to HTTP 404. Use cover ID or edition/work relationships supported by metadata, not invented IDs. ISBN-based cover requests are documented as rate-limited to 100 per IP per five minutes, with HTTP 403 when limited. A 403 or timeout is not evidence that no cover exists. Do not bulk crawl or bypass rate limits.

### Do not switch to OverDrive-first on current evidence

OverDrive supplied a working public Faking Christmas cover candidate, but no approved API integration was tested. Its [application process](https://developer.overdrive.com/getting-started/application-process) requires requesting access for the intended implementation. Its [Search API](https://developer.overdrive.com/apis/search) is collection-scoped and cannot search by a print ISBN through its identifier parameter. Its [agreement](https://developer.overdrive.com/terms-and-conditions) includes usage, attribution/linking, and refresh obligations. No claim about OverDrive's overall reliability or approval for Consumed is established.

### Apple Books ebook-only checks did not establish recovery

The [Apple Search API documentation](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/Searching.html) documents ebook search, ISBN lookup, approximately 20 requests per minute, and promotional/store-linking conditions for API assets. The original tested US ebook queries did not return Faking Christmas.

**Subsequent evidence:** a December 7 audiobook query did return the matching Cindy Steel title, synopsis and artwork. The returned API image was 100 × 100 pixels, and language/usage requirements remain unresolved for a production fallback. See [the later source check](book-cover-fallback-source-check.md). Do not generalize the original ebook-only negative result into absence from Apple's entire catalog, or present the later audiobook result as a ready, unrestricted integration.

### ISBNdb is a possible licensed metadata option, not a tested recommendation

Its [official documentation](https://isbndb.com/isbndb-api-documentation-v2) lists image fields and requires a key with an active subscription. No ISBNdb key, subscription, or live coverage test was used. Therefore its coverage for this title and comparative reliability remain unknown. Buying a new service is not justified by the current spot checks alone.

## Recommended implementation scope

1. Preserve usable supplied Google book artwork in every affected writer, including direct social post payloads; keep non-Google providers and non-book behavior unchanged.
2. Add one narrow shared Google-default-image check with the observed fingerprints and explicit unavailable/uncertain outcomes. Do not use image byte count as a conclusive test.
3. At existing selected-title lookup/save boundaries, use exact verified preferences first, then bounded existing Google/Open Library alternative lookup with identity and candidate-image checks. Do not fetch/inspect all search results or block feed assembly on serial external searches.
4. Establish a supported programmatic source for Faking Christmas and other missing-cover cases before promising complete automatic recovery; the tested existing provider lookups did not supply this title. Treat a licensed provider or OverDrive access as a separate evidence-and-approval decision, not an assumed capability, and do not substitute a title-specific author-artwork preference for this requirement.
5. Stop Google-specific browser fallbacks from reconstructing rejected URLs. Keep existing query/in-process reuse; no new persistent cache, queue, migration, or chart-inspection rewrite.
6. Prepare a read-only, capped, deduplicated audit of existing Google book image URLs; never label every record as broken. Repair only confirmed cases after presenting exact image changes and obtaining separate production approval, beginning with the reported title.

Current exact-filter scope: 347 Google book social_posts rows with 245 distinct nonempty image URLs and 196 list_items rows with 165 distinct nonempty image URLs. These are not broken-image counts, and the URL sets overlap. This demonstrates why verification should deduplicate and cap requests rather than blindly repair all book records.

## Completion evidence and remaining limits

Before implementation is called ready, exercise actual saving logic and direct-review payloads plus add/rate/feed/library/details fixtures. Include thumbnail-present-but-placeholder, all observed defaults, author/edition ambiguity, valid tiny/grayscale artwork, provider errors, and unchanged non-book/provider behavior. Tests must prove preservation of identity, content, privacy, and ratings.

No guarantee of real artwork for every book is supported. A human-verified preference is not an acceptable ongoing recovery strategy for this request. Automatic replacement coverage for the reported title remains unresolved pending a supported source lookup; preserving good artwork and rejecting known placeholders are independently demonstrated engineering fixes, not proof of that source coverage. Fixing new saves will not magically update existing rows; existing-record repair is a separate reviewed action. Local success does not prove deployed functions or an installed native build changed.

## Evidence retained

Ignored investigation artifacts hold raw provider results, image responses, extracted deployed code, and controlled writer reproductions in generated-artifacts/book-cover-investigation. Portable regression tests must use minimal source-controlled fixtures without user identifiers, secrets, or a dependency on ignored artifacts.
