export const TOP_FIVE_CATEGORIES = [
  { type: "movie", label: "Movies" },
  { type: "tv", label: "TV" },
  { type: "book", label: "Books" },
  { type: "music", label: "Music" },
  { type: "podcast", label: "Podcasts" },
  { type: "game", label: "Games" },
  { type: "youtube", label: "YouTube" },
] as const;

export type TopFiveType = (typeof TOP_FIVE_CATEGORIES)[number]["type"];
export interface TopFivePick {
  title: string;
  creator: string | null;
  media_type: TopFiveType;
  media_subtype: string | null;
  image_url: string | null;
  external_source: string;
  external_id: string;
}
export interface TopFiveRow {
  user_id: string;
  media_type: TopFiveType;
  picks: TopFivePick[];
  revision: number;
}

export function isTopFiveType(value: unknown): value is TopFiveType {
  return TOP_FIVE_CATEGORIES.some(category => category.type === value);
}

export function topFivePickFromSearch(result: any, category: TopFiveType): TopFivePick {
  const type = result.media_type || result.type;
  if (type !== category) throw new Error("Choose a title from this media type.");
  const title = String(result.title || "").trim();
  const source = String(result.external_source || "").trim();
  const id = String(result.external_id || "").trim();
  if (!title || !source || !id) throw new Error("This result is missing its media details. Try another result.");
  const rawImage = result.image || result.image_url || result.poster_url;
  const image = typeof rawImage === "string" && /^https?:\/\//i.test(rawImage) ? rawImage : null;
  return {
    title,
    creator: result.creator ? String(result.creator) : null,
    media_type: category,
    media_subtype: result.media_subtype ? String(result.media_subtype) : null,
    image_url: image,
    external_source: source,
    external_id: id,
  };
}

export function validateTopFive(picks: TopFivePick[], category: TopFiveType) {
  if (picks.length > 5) throw new Error("Each media type can have up to five picks.");
  const seen = new Set<string>();
  for (const pick of picks) {
    if (pick.media_type !== category || !pick.title.trim() || !pick.external_source.trim() || !pick.external_id.trim()) {
      throw new Error("Every pick needs a title and matching media details.");
    }
    const key = JSON.stringify([pick.external_source, pick.external_id]);
    if (seen.has(key)) throw new Error("That title is already in this Top 5.");
    seen.add(key);
  }
}

export function firstPopulatedTopFive(rows: TopFiveRow[]): TopFiveType {
  return TOP_FIVE_CATEGORIES.find(category => rows.some(row => row.media_type === category.type && row.picks.length > 0))?.type || "movie";
}

export function moveTopFivePick(picks: TopFivePick[], from: number, to: number): TopFivePick[] {
  if (from < 0 || to < 0 || from >= picks.length || to >= picks.length) return picks;
  const next = [...picks];
  const [pick] = next.splice(from, 1);
  next.splice(to, 0, pick);
  return next;
}

export function topFiveMediaPath(pick: TopFivePick): string {
  const id = pick.external_id.replace(/^\/+/, "");
  return `/media/${pick.media_type}/${encodeURIComponent(pick.external_source)}/${id.split("/").map(encodeURIComponent).join("/")}`;
}
