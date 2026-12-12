---
name: DNA archetype naming
description: Stick to the original 18 canonical Entertainment DNA archetypes (no genre-specific or extra display variants)
---

Entertainment DNA must use only the original 18 canonical archetype names from `DNA_ARCHETYPES` — no genre-specific labels (like "The Fantasy Worldbuilder" or "The Sitcom Regular") and no expanded variant names for now.

**Why:** Real onboarding testing showed that genre-specific and extra display variants felt too specific or over-engineered compared to the original 18 personality archetypes, which stay safely broad and accurate for multi-genre users.

**How to apply:** Keep `label` equal to `getArchetype(core_archetype).displayName` from the original 18, while keeping rebalanced scoring (so all 18 get used), routine-refresh stickiness (preventing random jumping), onboarding signal wait, and the onboarding reveal "Not quite you?" adjustment.
