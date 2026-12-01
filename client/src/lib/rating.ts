export { formatRating, isValidRating, starFillPercent } from "../../../supabase/functions/_shared/rating";

// Fail closed: the live numeric(3,1) column rounds quarters until migration.
// Enable only in a frontend release AFTER the separately approved backend rollout.
export const QUARTER_STAR_ENTRY_ENABLED = import.meta.env?.VITE_QUARTER_STAR_RATINGS === "true";
export const RATING_ENTRY_STEP = QUARTER_STAR_ENTRY_ENABLED ? 0.25 : 0.5;
export const RATING_ENTRY_MIN = RATING_ENTRY_STEP;

export interface StarBounds { left: number; right: number; width: number }

/** Use actual star bounds, never a row containing labels, controls or gaps. */
export function ratingFromPosition(x: number, bounds: StarBounds[], step = RATING_ENTRY_STEP): number {
  if (!bounds.length || !Number.isFinite(x)) return 0;
  for (let i = 0; i < bounds.length; i++) {
    const rect = bounds[i];
    if (x <= rect.right) {
      const fraction = Math.max(0, Math.min(1, (x - rect.left) / rect.width));
      return Math.max(step, Math.min(5, i + Math.max(step, Math.ceil(fraction / step) * step)));
    }
    const next = bounds[i + 1];
    if (next && x < (rect.right + next.left) / 2) return i + 1;
  }
  return 5;
}
