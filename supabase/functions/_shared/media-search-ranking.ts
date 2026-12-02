/** Ordering only: never filters results or changes provider/canonical identities. */
export type RankableMedia = {
  title?: string;
  creator?: string;
  type?: string;
  popularity?: number;
  vote_count?: number;
  ratings_count?: number;
  edition_count?: number;
  release_date?: string | null;
  volume_number?: number | null;
  _series_key?: string;
  _episode_match?: boolean;
  _score: number;
};

function normalized(value: unknown): string {
  return (typeof value === "string" ? value : "").normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/^(the|a|an)\s+/, "");
}

function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
    }
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}

export function titleRelevance(item: RankableMedia, query: string): number {
  const q = normalized(query);
  const t = normalized(item.title);
  if (!q || !t) return 0;
  if (q === t || q.replace(/\s/g, "") === t.replace(/\s/g, "")) return 4;
  if (t.startsWith(`${q} `) || (Math.min(q.length, t.length) >= 4 && similarity(q, t) >= 0.8)) return 3;
  // Preserve the handler's source-backed installment lookup for numbered queries.
  if (item._episode_match) return 3;
  if (normalized(item.creator) === q && q.length > 2) return 3;
  if (t.includes(q) || q.includes(t)) return 2;
  const words = q.split(" ").filter(w => w.length > 2);
  if (words.length && words.every(w => t.split(" ").some(tw => tw.startsWith(w)))) return 2;
  if (normalized(item.creator).includes(q) && q.length > 2) return 1;
  return 0;
}

function evidence(value: unknown, saturation: number, cap = 24): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.min(cap, Math.log1p(value) / Math.log1p(saturation) * cap)
    : 0;
}

/** Comparable bounded contributions, not a claim that provider metrics are equivalent.
 * Use the strongest available signal, not a sum rewarding richer provider metadata.
 * Editions are a weaker availability proxy; absent data contributes zero, never a penalty.
 */
export function mediaPopularityBonus(item: RankableMedia): number {
  return Math.max(
    evidence(item.popularity, 100),
    evidence(item.vote_count, 10000),
    evidence(item.ratings_count, 10000),
    evidence(item.edition_count, 100, 16),
  );
}

export function mediaRecencyBonus(item: RankableMedia, currentYear = new Date().getFullYear()): number {
  const match = /^(\d{4})/.exec(item.release_date || "");
  if (!match) return 0;
  const age = currentYear - Number(match[1]);
  // Far-future catalog dates are not evidence of current interest.
  if (age < -1) return 0;
  return age <= 0 ? 6 : age === 1 ? 4 : age === 2 ? 2 : 0;
}

export function orderMediaSearchResults<T extends RankableMedia>(items: T[], query: string, querySeriesKey: string): T[] {
  const ranks = new Map(items.map(item => [item, titleRelevance(item, query)]));
  const sorted = [...items].sort((a, b) => ranks.get(b)! - ranks.get(a)! || b._score - a._score);

  // Reorder only the slots already earned by actual volumes of the same series.
  // A standalone exact-title book must never promote itself or an entire book type.
  const groups = new Map<string, number[]>();
  sorted.forEach((item, index) => {
    if (item.type !== "book" || !querySeriesKey || item._series_key !== querySeriesKey
      || typeof item.volume_number !== "number" || !Number.isFinite(item.volume_number)) return;
    const key = `${item._series_key}|${normalized(item.creator)}|${ranks.get(item)}`;
    const slots = groups.get(key) || [];
    slots.push(index);
    groups.set(key, slots);
  });
  for (const slots of groups.values()) {
    const volumes = slots.map(index => sorted[index]).sort((a, b) => a.volume_number! - b.volume_number! || b._score - a._score);
    slots.forEach((index, offset) => { sorted[index] = volumes[offset]; });
  }
  return sorted;
}
