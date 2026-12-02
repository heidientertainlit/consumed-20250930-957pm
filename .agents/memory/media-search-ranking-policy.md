---
name: Media search ranking policy
description: Approved relevance-first ranking and popularity boundaries for mixed-media search.
---

Rank mixed-media results by title relevance before popularity, without a blanket preference for books, TV, or another media type. Creator-name searches must remain useful.

**Why:** The user approved a targeted correction after deployed-source replay proved that book-only ordering and stacked creator bonuses placed indirect Trinity Church books above exact-title TV matches. They specifically asked to include popularity without breaking media search.

**How to apply:** Bound provider-specific popularity contributions rather than adding raw, incomparable metrics together. Missing popularity is unknown, not evidence of low quality. Keep recency modest, preserve genuine book-volume ordering without a standalone-book priority, and protect existing series choices, provider routing, content safety, identity, and tracking. Test the real scorer with captured catalog responses and creator/typo/series controls. Local re-scoring is not deployed or signed-in UI verification; release authorization remains separate.
