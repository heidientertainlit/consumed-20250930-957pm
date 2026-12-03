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

For the initial version, collect suggestions privately in Supabase only; do not automatically display them or create an approval workflow.

**Why:** The user proposed submitting them to the backend and pulling them from Supabase periodically to see how it is going.

**How to apply:** Keep existing automatic picks in the public row, confirm submission without implying publication or pending approval, and preserve readable relationship records for authorized administrative inspection. Public community results and moderation tools require separate scope.

Pilot this on The Hunting Wives only before considering other titles.

**Why:** The user said to try it on Hunting Wives first and expand only if it works.

**How to apply:** Gate the experience by exact TV/TMDB identity `244447`, not by fuzzy title matching. Keep every other media page unchanged; neither local pilot approval nor a hosted-save approval authorizes broader rollout.
