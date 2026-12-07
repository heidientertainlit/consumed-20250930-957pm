# Faking Christmas: read-only cover diagnosis

Checked December 7, 2026 UTC. No application code, production infrastructure, or stored records were changed.

## Actual resolver trace

Used the existing resolver, configured Google credential, normal background-display window and the already identified saved Google edition `19CIzwEACAAJ`.

- Original Google record: **Faking Christmas**, **Cindy Steel**, English, ISBN **9798360236412**. Its image-link list was empty.
- Exact-ISBN Google lookup returned the same edition without image links.
- Title/author Google lookup returned that same edition. The matching function accepted it; it simply had no candidate image.
- Open Library exact-ISBN lookup returned edition **OL44310807M**, linked to work **OL32514211W**, without cover IDs.
- Open Library title/author search found the correct work but provided no cover-edition key, so the existing alternate-edition path had no image-bearing edition to inspect.
- The resolver completed six HTTP requests, all HTTP 200, and returned `unresolved` with an empty replacement image. This trace did not exhaust its request limit or encounter a provider timeout/rate limit.

## Additional bounded coverage checks

- That Open Library work's editions endpoint reported one edition: the same ISBN, with no cover IDs.
- Its direct ISBN cover endpoint returned HTTP 404 with `default=false`.
- A broader Google title-and-author text query returned five results: the same coverless Cindy Steel book plus four different books/authors. Those other titles are not valid replacement artwork.

## Conclusion and limits

For the responses actually checked, there is no matching image for the resolver to choose. This is not evidence that matching rules rejected a valid pictured alternate edition, nor evidence of a timeout. It also does **not** prove that artwork is absent everywhere in either catalog or unavailable through another provider.

The displayed blank is the consequence of rejecting the known Google default without finding replacement artwork. This diagnosis does not claim that the original user-facing problem for this book has been solved.

The current recovery path does not query Libby/Audible. Availability there does not itself supply an image through the current Google Books/Open Library lookups.

Ignored public-provider evidence:

- `generated-artifacts/faking-christmas-investigation/actual-resolver-trace.json`
- `generated-artifacts/faking-christmas-investigation/coverage-checks.json`
