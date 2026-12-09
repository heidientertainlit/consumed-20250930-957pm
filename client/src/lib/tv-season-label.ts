const GENERIC_SEASON_NAME_RE = /^(?:season|series)\s*0*\d+$|^(?:miniseries|limited\s+series|specials)$|^\d+$/i;

export function hasCustomSeasonName(seasonName?: string | null): boolean {
  const trimmed = typeof seasonName === "string" ? seasonName.trim() : "";
  if (!trimmed) return false;
  return !GENERIC_SEASON_NAME_RE.test(trimmed);
}

export function formatSeasonLabel(seasonNumber: number, seasonName?: string | null): string {
  const trimmed = typeof seasonName === "string" ? seasonName.trim() : "";
  if (!hasCustomSeasonName(trimmed)) {
    return `Season ${seasonNumber}`;
  }
  return `S${seasonNumber} · ${trimmed}`;
}
