---
name: DNA Taste Signatures
description: Entertainment DNA uses 100 editorial Taste Signatures scored from 14 approved tones ("what makes your taste yours", not personality types)
---

Entertainment DNA user-facing titles use the approved library of **100 Taste Signatures** (e.g., *Off Script*, *Hidden Layers*, *Cerebral Escapism*, *Cozy Chaos*, *Dark & Dreamy*, *Heart & Grit*), mapped via 2–3 tone tags from 14 approved tones (`warm, funny, dark, mysterious, smart, emotional, romantic, messy, escapist, nostalgic, weird, intense, hopeful, curious`).

**Why:** "This is what makes your taste yours. Not this is who you are." Cool before cute. Taste Signatures describe multi-genre taste blends without making unverified claims about viewing habits or rigid personality labels, and spread naturally across real users.

**How to apply:** Keep `core_archetype` quietly populated under the hood (one of the 18 keys) so friend matching, Tribes, and legacy queries stay intact; store the canonical Taste Signature `name`, `tagline`, and `tastePills` in `dna_profiles.label`, `tagline`, and `flavor_notes`. Enforce 2-tone vs 3-tone evidence thresholds, routine-refresh stickiness, and never let AI invent names outside the 100.
