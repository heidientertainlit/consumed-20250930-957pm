# Additional cover-source check

Read-only investigation, December 7, 2026. No application code, production configuration, book records, account registrations or subscriptions were changed.

## Proven technical result: Apple Books

Apple's documented Search API returned HTTP 200 for both requests:

- US ebook search for `Faking Christmas Cindy Steel`: zero results.
- US audiobook search for the same text: two results. One is **Faking Christmas**, **Cindy Steel**, collection ID **1682536908**, with the same Miles Taylor/Vermont lodge synopsis as the saved Google book. The other result is a different book and must not be used.

The matching result contains a provider-returned artwork URL. Fetching that URL returned HTTP 200, JPEG, **100 × 100 pixels**, 6,649 bytes. Image bytes were inspected in memory, not stored as application artwork. Apple's public title page visually displays the correct cover.

This establishes automated discovery of matching audiobook artwork, not a production-ready integration or blanket permission to reuse it.

The audiobook ISBN **9781666643800**, separately associated with the same audiobook in the Fable listing, did not close the existing-catalog gap: Open Library returned 404 for that ISBN, and Google's ISBN query returned zero results.

## Actual constraints

- The tested API image is only 100 × 100 pixels. The larger public-page cover is not proof of a documented high-resolution API response. Do not silently invent a larger image URL and call that a supported contract.
- The audiobook Search API result supplies no explicit language field. A storefront country is not authoritative language evidence. An adapter cannot simply invent English and claim the existing strict same-book matcher passed.
- This is audiobook artwork. Borrowing same-work artwork must not replace the original book ID, ISBN, media type, lists or user activity.
- Apple's published terms restrict promotional assets to promotional uses with proximate approved store badge/direct store links. Existing unbadged feed use must not be represented as already authorized. Caching search metadata is documented; that is not blanket permission to archive image files permanently.
- Apple documents approximately 20 Search API calls per minute, subject to change. A possible integration would need bounded fallback-only use and shared caching, not per-view calls for every poster.

## Other providers

- **OverDrive:** its public page lists Cindy Steel's book with a cover. Official API access requires a developer/vendor application and approval; it is not an anonymous general cover API. Its documented Search API searches a library/school digital collection using a collection token, not an unrestricted global cover catalog. Its identifier search supports digital ISBNs, not print ISBNs. Its Metadata API supports provider-returned cover URLs, including a 300-wide field, and explicit language metadata; these are documented capabilities, not a verified authenticated response for this book. Its agreement includes attribution, direct links, refresh and other conditions. No authenticated API coverage or permission for Consumed was established. Before selecting it, confirm access suitable for Consumed's intended catalog rather than assuming a particular library collection will cover all users' titles.
- **ISBNdb:** its terms permit subscriber applications, including commercial products, to display and cache licensed API data during an active subscription. Its FAQ explicitly does not guarantee cover availability. Third-party image-host terms still apply. No subscription or API access exists in this investigation, so coverage for this title is unverified. Do not buy or recommend it as a proven fix without a targeted sample/trial.
- **LibraryThing:** current API terms are non-commercial unless permission is granted. It is not a verified unrestricted alternative for this app.

## Recommendation

Keep the existing Google/Open Library resolver. For genuine coverage gaps, evaluate one additional source as a bounded fallback inside that resolver, not a parallel artwork system.

Before implementing, require a demonstrated usable-resolution image, authoritative same-work/language/format evidence, and terms compatible with the actual feed/detail placement and intended storage. Apple's matching API result is a concrete lead, but its quality and usage requirements are unresolved gates. If the feed must remain free of retailer badges, do not silently treat Apple as a compliant drop-in source; obtain compatible permission or test a suitably licensed alternative first.

## Whether this is a recent regression

The local repository includes a July 22, 2026 search change replacing constructed Google image URLs with actual provider thumbnail/small-thumbnail URLs. This establishes that book-cover handling was being corrected before the recent reports; it does not establish when that local code was deployed or what providers returned at that time.

The December 2 search change inspected here changes ranking; it does not itself establish a recent loss of cover availability. No historical provider-response baseline or measured before/after artwork-success rate was recovered in this investigation. Do not claim a recent Google outage, a specific ranking regression, or that all formerly good covers are intact from these observations.

The blank-box behavior after rejecting a recognized default is a known effect of the newly activated recovery path. That new presentation must be distinguished from the unknown date at which the original saved Google URL began returning a placeholder.

## Sources

- https://books.apple.com/us/audiobook/faking-christmas/id1682536908
- https://performance-partners.apple.com/search-api
- https://developer.overdrive.com/getting-started/application-process
- https://developer.overdrive.com/terms-and-conditions
- https://developer.overdrive.com/api-docs/discovery-apis/search
- https://developer.overdrive.com/api-docs/discovery-apis/metadata
- https://www.overdrive.com/media/12564159/faking-christmas
- https://isbndb.com/terms-and-conditions
- https://isbndb.com/faq
- https://www.librarything.com/developer/terms
- https://fable.co/book/faking-christmas-by-cindy-steel-9781666643800

Public API evidence is retained under `generated-artifacts/faking-christmas-investigation/`: `apple-api-checks.json`, `apple-artwork-response.json`, and `audiobook-isbn-existing-catalog-checks.json`.
