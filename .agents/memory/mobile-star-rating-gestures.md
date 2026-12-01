---
name: Mobile star rating gestures
description: Reliable star-rating tap/drag interaction and the approved quarter-star controls.
---

Use touch-move tracking on the star hit areas plus step-sized button sectors for mouse and keyboard. A completed touch must commit only once; suppress its generated mouse click and stop propagation into parent carousel gestures.

**Why:** A pointer-capture implementation did not behave consistently inside the portaled Add Media sheet on mobile, leaving the control effectively tap-only.

**How to apply:** Avoid rebuilding mobile sheet controls with pointer capture. Calculate a drag rating from the actual star bounds, not a whole row that also includes labels, gaps, or a score. Test touch release, cancellation, and keyboard separately.

The approved quarter-star interaction has a 0.25 minimum, both tap AND drag, an exact value, and −/+ controls. Do not replace it with tap-only stars or require decimal text entry.

**Why:** The user explicitly confirmed the minimum and controls, then emphasized that tap and drag must both remain.

**How to apply:** Preserve this interaction when changing or consolidating any rating surface; release approval is separate from implementing the controls.

Keep rating feedback from changing the geometry of the hit areas.

**Why:** A conditional score label can shrink flex items underneath a stationary cursor, causing the selected half to change repeatedly and making the stars flicker.

**How to apply:** Reserve score space before interaction and keep the rendered stars aligned with their hit areas at narrow widths; verify bounds remain unchanged across hover values.