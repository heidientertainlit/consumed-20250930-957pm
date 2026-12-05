---
name: Community media suggestion scope
description: User requirements for the proposed media-detail contribution experience and its data value.
---

Reuse Top 5 only as a UX reference: empty poster-shaped plus slot, search, selection, and filled poster. This is not a Top 5 save or a change to personal favorites.

**Why:** The user explicitly corrected conflating the UX reference with Top 5 functionality or storage.

**How to apply:** Keep contribution semantics separate from personal Top 5s.

Capturing the source-to-suggested-title relationship on the backend is a core requirement, not a possible later benefit.

**Why:** The user said the captured similarities “would be gold for us.”

**How to apply:** Preserve attributable catalog identities and distinguish a contributed connection from an inferred reason for it.

Do not ask “What makes it a good match?” or add an explanation follow-up.

**Why:** The user said it is too much work for the user.

**How to apply:** The search-and-select contribution must not require or prompt for a reason. Discussion and a requested implementation plan do not authorize implementation or production activation.

Use the exact section heading “More from the Consumed Community.”

**Why:** The user explicitly requested this wording, replacing the earlier “From the Consumed Community.”

**How to apply:** Preserve this heading when implementing or revising the proposed section.

Keep two to three existing automatic “More like this” results and add the community contribution ability alongside them; do not replace the existing recommendations.

**Why:** The user corrected the replacement-only plan: “we don't need to dleet what we already have.”

**How to apply:** Preserve the existing automatic recommendation path and data. No community contributions does not imply an empty recommendation section. Keep the plus interaction independent of automatic loading and never label automatic picks as member submissions.

New community suggestions should appear in the source title's scrollable recommendation row immediately after a confirmed save, without an approval queue.

**Why:** After trying the private pilot, the user changed direction: “let them show immediately on the hunting wives page so i can see it.”

**How to apply:** Keep the existing automatic picks and backend relationship capture. Show shared catalog media rather than contributor records. Preserve the earlier private-submission promise: old private picks require a new explicit selection before appearing. Moderation tools need separate scope; production changes still need exact approval.

Keep the contribution picker simple: “Suggest a similar title,” search, and Add. Do not show public/private categories, publishing language, or an explanatory paragraph.

**Why:** The user said public/private labels complicate the experience: “just it's all public and doesn't need a description you just add it.”

**How to apply:** New selections are community suggestions by default, without a privacy choice. Do not silently publish earlier private records or display them as community picks.

Use a white background with dark text and purple accents for the suggestion picker, not the media page's dark purple surface.

**Why:** The user corrected the purple picker and asked to return to white.

**How to apply:** Preserve the light picker across empty, search-result, saved, loading, and error states.

After a confirmed add, close the picker and show a brief “Added!” with the existing Consumed happy face over the source media detail page.

**Why:** The user requested this instead of remaining on the saved-results screen.

**How to apply:** Keep the user on the title they contributed a suggestion to, not the newly suggested title. Failed saves must leave the picker open without success feedback.

Expand the approved experience to all existing supported catalog media detail pages, not only The Hunting Wives.

**Why:** After approving the white picker and happy-face completion, the user explicitly said “implement for all media detail pages not just hunting wives.”

**How to apply:** Scope each relationship to the actual source catalog identity, not a title string or a shared pilot ID. Keep the approved UX consistent across supported media types. Expansion approval does not bypass exact approval for hosted migrations or function deployment.
