export interface ShowSeasonCandidate {
  showPrefix: string;
  seasonQuery: string;
}

export interface TmdbSeasonLike {
  season_number?: number;
  seasonNumber?: number;
  name?: string | null;
}

export interface MatchedTvSeason {
  seasonNumber: number;
  seasonName: string;
}

const GENERIC_SEASON_NAME_RE = /^(?:season|series)\s*0*\d+$|^(?:miniseries|limited\s+series|specials)$|^\d+$/i;

export function normalizeSeasonText(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:the|a|an)\s+/i, "")
    .trim();
}

export function buildShowSeasonCandidates(query: string): ShowSeasonCandidate[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const candidates: ShowSeasonCandidate[] = [];
  const seen = new Set<string>();
  const add = (showPrefix: string, seasonQuery: string) => {
    const p = showPrefix.trim();
    const s = seasonQuery.trim();
    if (p.length < 3 || s.length < 3) return;
    const key = `${p.toLowerCase()}::${s.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ showPrefix: p, seasonQuery: s });
  };

  // Explicit delimiter split first ("Dimension 20: Neverafter", "American Horror Story - Coven")
  const delimMatch = /^(.+?)\s*[:–—-]\s*(.+)$/.exec(trimmed);
  if (delimMatch) {
    add(delimMatch[1], delimMatch[2]);
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 3) {
    // Prefer 2-word and 3-word show prefixes first (e.g. "Dimension 20", "American Horror Story", "True Detective")
    add(words.slice(0, 2).join(" "), words.slice(2).join(" "));
    if (words.length >= 4) {
      add(words.slice(0, 3).join(" "), words.slice(3).join(" "));
    }
  }
  if (words.length >= 2 && words[0].length >= 4) {
    // Also allow 1-word show prefix when total query has 2+ words (e.g. "Survivor Cagayan")
    add(words[0], words.slice(1).join(" "));
  }

  return candidates.slice(0, 3);
}

export function findMatchingTvSeason(
  seasons: TmdbSeasonLike[] | undefined | null,
  seasonQuery: string
): MatchedTvSeason | null {
  if (!Array.isArray(seasons) || seasons.length === 0) return null;
  const normalizedQuery = normalizeSeasonText(seasonQuery);
  if (normalizedQuery.length < 3) return null;

  let bestPartial: MatchedTvSeason | null = null;

  for (const season of seasons) {
    const seasonNumber = season.season_number ?? season.seasonNumber;
    if (typeof seasonNumber !== "number" || seasonNumber <= 0) continue;
    const rawName = typeof season.name === "string" ? season.name.trim() : "";
    if (!rawName || GENERIC_SEASON_NAME_RE.test(rawName)) continue;

    const normalizedName = normalizeSeasonText(rawName);
    if (!normalizedName) continue;

    if (normalizedName === normalizedQuery) {
      return { seasonNumber, seasonName: rawName };
    }

    if (
      !bestPartial &&
      ((normalizedQuery.length >= 4 && normalizedName.includes(normalizedQuery)) ||
        (normalizedName.length >= 4 && normalizedQuery.includes(normalizedName)))
    ) {
      bestPartial = { seasonNumber, seasonName: rawName };
    }
  }

  return bestPartial;
}
