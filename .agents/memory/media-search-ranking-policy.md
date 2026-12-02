---
name: Media search ranking policy
description: Approved relevance-first ranking and popularity boundaries for mixed-media search.
---

Rank mixed-media results by title relevance before popularity, without a blanket preference for books, TV, or another media type. Creator-name searches must remain useful.

**Why:** The user approved a targeted correction after deployed-source replay proved that book-only ordering and stacked creator bonuses placed indirect Trinity Church books above exact-title TV matches. They specifically asked to include popularity without breaking media search.

**How to apply:** Bound provider-specific popularity contributions rather than adding raw, incomparable metrics together. Missing popularity is unknown, not evidence of low quality. Keep recency modest, preserve genuine book-volume ordering without a standalone-book priority, and protect existing series choices, provider routing, content safety, identity, and tracking. Test the real scorer with captured catalog responses and creator/typo/series controls. Local re-scoring is not deployed or signed-in UI verification; release authorization remains separate.

The user subsequently confirmed “that is much better” and asked to protect this behavior and flag changes. The collaborator-visible protection rule is recorded in `replit.md`; follow it before changing the ranking or its test expectations.

**Why:** The user explicitly asked to take note of the approved behavior and prevent unnoticed changes.

**How to apply:** Treat a ranking behavior change as something to explain and seek approval for, not a routine test-snapshot update. Distinguish a failing local check from an automatic build gate or a user notification; do not claim automatic alerts unless that enforcement is actually configured.
