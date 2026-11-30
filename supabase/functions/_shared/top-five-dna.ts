// Explicit favorites, not consumption events. Order never changes taste weight.
export const TOP_FIVE_DNA_WEIGHT = 3;
const TYPES = new Set(["movie", "tv", "book", "music", "podcast", "game", "youtube"]);
export type DnaPick = {
  media_type: string; external_source: string; external_id: string;
  title: string; creator?: string | null;
};
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const tuple = (source: string, id: string) => JSON.stringify([source.toLowerCase(), id]);
const mediaType = (value: string) => {
  const type = text(value).toLowerCase();
  return ({ movies: "movie", books: "book", podcasts: "podcast", games: "game",
    television: "tv", "tv show": "tv", "tv shows": "tv" } as Record<string, string>)[type] || type;
};

export function readTopFiveDnaPicks(rows: any[]): DnaPick[] {
  const picks: DnaPick[] = [];
  const seen = new Set<string>();
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!TYPES.has(row.media_type) || !Array.isArray(row.picks) || row.picks.length > 5) {
      throw new Error("Invalid saved Top 5 category");
    }
    for (const item of row.picks) {
      if (!item || item.media_type !== row.media_type || !text(item.external_source)
        || !text(item.external_id) || !text(item.title)) throw new Error("Invalid saved Top 5 pick");
      const pick = {
        media_type: row.media_type, external_source: text(item.external_source).toLowerCase(),
        external_id: text(item.external_id), title: text(item.title).slice(0, 500),
        creator: text(item.creator).slice(0, 1000) || null,
      };
      const key = `${pick.media_type}:${tuple(pick.external_source, pick.external_id)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const count = (counts.get(pick.media_type) || 0) + 1;
      if (count > 5) throw new Error("Too many saved Top 5 picks");
      counts.set(pick.media_type, count);
      picks.push(pick);
    }
  }
  return picks;
}

/** Read existing server-owned aliases only. Never merge works by title. */
export async function loadTopFiveDnaContext(svc: any, rows: any[]) {
  const rawPicks = readTopFiveDnaPicks(rows);
  const aliases = new Map<string, string>();
  if (rawPicks.length) {
    const { data, error } = await svc.from("media_provider_aliases")
      .select("external_source,external_id,canonical_media_id")
      .in("external_source", [...new Set(rawPicks.map(p => p.external_source))])
      .in("external_id", [...new Set(rawPicks.map(p => p.external_id))])
      .limit(1000);
    if (error) throw error;
    if ((data || []).length >= 1000) throw new Error("Top 5 identity lookup exceeded its safe bound");
    const selectedTuples = new Set(rawPicks.map(p => tuple(p.external_source, p.external_id)));
    const workIds = [...new Set((data || [])
      .filter((a: any) => selectedTuples.has(tuple(a.external_source, a.external_id)))
      .map((a: any) => a.canonical_media_id))];
    if (workIds.length) {
      const { data: related, error: aliasError } = await svc.from("media_provider_aliases")
        .select("external_source,external_id,canonical_media_id")
        .in("canonical_media_id", workIds).limit(1000);
      if (aliasError) throw aliasError;
      if ((related || []).length >= 1000) throw new Error("Top 5 alias lookup exceeded its safe bound");
      for (const a of [...(data || []), ...(related || [])]) {
        aliases.set(tuple(a.external_source, a.external_id), a.canonical_media_id);
      }
    }
  }
  const keyFor = (type: string, source: string, id: string) => {
    const providerKey = tuple(text(source), text(id));
    return `${mediaType(type)}:${aliases.get(providerKey) || providerKey}`;
  };
  const keys = new Set<string>();
  const picks = rawPicks.filter(pick => {
    const key = keyFor(pick.media_type, pick.external_source, pick.external_id);
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  });
  return { picks, contains: (type: string, source: string, id: string) => keys.has(keyFor(type, source, id)) };
}

type FavoriteSignal = { weightedCount: number; sources: { top_five: number } };
export async function addTopFiveDnaSignals(
  picks: DnaPick[],
  touch: (type: string, value: string) => FavoriteSignal | null,
  resolveGenres: (pick: DnaPick) => Promise<string[]>,
) {
  // Bounded to 35 picks and four provider requests at once. Missing genres
  // never become invented evidence; media type and supplied creator still count.
  const add = (type: string, value: string) => {
    const safeValue = value.replace(/[\r\n\t]+/g, " ").replace(/[`#>{}\[\]|]/g, "").trim();
    if (!safeValue) return;
    const signal = touch(type, safeValue);
    if (signal) { signal.weightedCount += TOP_FIVE_DNA_WEIGHT; signal.sources.top_five += 1; }
  };
  for (let offset = 0; offset < picks.length; offset += 4) {
    await Promise.all(picks.slice(offset, offset + 4).map(async pick => {
      add("media_type", pick.media_type);
      if (pick.creator && !/^(?:tv show|unknown|null)$/i.test(pick.creator)) add("creator", pick.creator);
      const genres = [...new Set((await resolveGenres(pick)).map(g => text(g).toLowerCase()).filter(Boolean))].slice(0, 5);
      for (const genre of genres) add("genre", genre);
    }));
  }
}

export function formatTopFiveDnaContext(picks: DnaPick[]) {
  const safe = (value: unknown, max: number) => text(value)
    .replace(/[\r\n\t]+/g, " ").replace(/[`#>{}\[\]|]/g, "").slice(0, max);
  return picks.map(p =>
    `- ${p.media_type}: ${JSON.stringify(safe(p.title, 120))}${p.creator ? ` by ${JSON.stringify(safe(p.creator, 80))}` : ""}`
  ).join("\n") || "No Top 5 picks selected.";
}
