---
name: Share link previews and guest viewing
description: Vertical 900x1120 Poppins share cards for posts and media, plus logged-out viewing rules
---

# Share link previews and guest viewing

Both `/post/:id` (Chatter post shares) and `/media/...` (media detail shares) must render as **centered vertical `900×1120` white cards in genuine Poppins** (matching the `ShareRatingCard` vertical aesthetic: centered header, lavender media-type pill top-right, centered poster with soft shadow, centered title/stars/attribution, centered purple `consumed` logo at bottom) — never revert them to a horizontal `1200×630` side-by-side card.

Both routes must also remain **viewable without logging in** (`IdentityAwareRoute`, with read-only controls on media detail opted out of `GuestGate` via `data-guest-allowed` and public reply reads falling back to `SUPABASE_ANON_KEY`).

**Why:** The user explicitly requested that both Chatter post links and media detail links match the vertical download card look, use genuine Poppins (which requires fontconfig registration in `sharp`/librsvg rather than `@font-face` data URIs), and let recipients view shared reviews and media pages without being forced to log in first.

**How to apply:**
- Keep `server/share-card-image.ts` registering `server/assets` via fontconfig and rendering `900×1120` vertical cards for `post` and `media` kinds, and keep `server/open-graph.ts` emitting `og:image:width=900` / `og:image:height=1120` for them.
- Keep `client/src/lib/share-card-preview-protection.test.ts` passing whenever touching share cards, OG metadata, route guards, or `media-detail.tsx`.
- Keep the media detail hero share button using the same `Forward` curved arrow icon as Chatter posts.
