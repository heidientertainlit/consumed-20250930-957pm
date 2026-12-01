/** Saved individual ratings only; averages and provider scores have other scales. */
export const MIN_RATING = 0.25;
export const MAX_RATING = 5;
export const RATING_STEP = 0.25;

export function isValidRating(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) &&
    value >= MIN_RATING && value <= MAX_RATING && Number.isInteger(value * 4);
}

export function formatRating(value: number): string {
  return Number.isFinite(value) ? String(Number(value.toFixed(2))) : "";
}

export function starFillPercent(value: number, star: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(100, (value - star + 1) * 100)) : 0;
}
