import type { SupabaseClient } from "@supabase/supabase-js";

/** Heidi's lines. These ship with the app; the save_moment_lines table can replace them. */
export const SAVE_MOMENT_LINES = {
  love: ["Consider this a personality trait.", "Your taste is showing.",
    "Suddenly, this explains a lot.", "Part of your lore now.", "A little more of your Entertainment DNA™."],
  notLove: ["Character development.", "An experience was had.", "You've established a boundary.",
    "Your standards remain intact.", "We all have our limits."],
  finished: ["Added to the cultural résumé.", "Another chapter in your lore.",
    "A little more context for your personality.", "The plot thickens."],
  want: ["Future personality trait pending.", "Ambitious. We like it.", "The intentions are there.",
    "Making plans with yourself."],
  current: ["Personality update in progress.", "Occupying valuable brain space.", "Your current cultural commitment."],
  favorites: ["This explains a lot.", "A core personality trait.", "Your cultural hall of fame.", "Personality, curated."],
  dnf: ["Protecting your peace.", "A conscious uncoupling.", "Life's too short.", "A person with boundaries."],
  posted: ["You have thoughts.", "A person with opinions.", "Your two cents. Officially spent.",
    "The people needed to know.", "Opinions, organized.", "Bold of you to put that in writing."],
  saved: ["Saved to your library"],
} as const;

/** Heidi's genre lines, used only when the title itself says it is that genre. */
export const SAVE_MOMENT_GENRE_LINES = {
  "science fiction": ["A little sci-fi energy.", "Sci-fi looks good on you.", "Very sci-fi of you.",
    "In your sci-fi element.", "A little sci-fi in your DNA.", "Speaking fluent sci-fi.", "Sci-fi suits you.",
    "A taste for sci-fi."],
  "historical drama": ["Born in the wrong century."],
  "romantic comedy": ["A little hopeless romantic energy."],
  "psychological thriller": ["A little suspicious of everyone now."],
  fantasy: ["Reality is overrated anyway."],
  horror: ["Braver than most."],
  mystery: ["Detective mode activated."],
  "true crime": ["Trust issues loading."],
  "period romance": ["A sucker for a good slow burn."],
  action: ["A little adrenaline never hurt."],
  documentary: ["Curiosity looks good on you."],
  dystopian: ["A healthy distrust of authority."],
  musical: ["Main character energy."],
  "dark comedy": ["A wonderfully questionable sense of humor."],
} as const;

export type SaveMomentKind = keyof typeof SAVE_MOMENT_LINES;
export type SaveMomentGenre = keyof typeof SAVE_MOMENT_GENRE_LINES;

/** The destination sets the tone; a clear rating (4.5+ or 2 and under) overrides finished saves. */
export function saveMomentKind(listName?: string, rating?: number): SaveMomentKind {
  if (listName === "Did Not Finish") return "dnf";
  if (listName === "Favorites") return "favorites";
  if (rating && rating >= 4.5) return "love";
  if (rating && rating <= 2) return "notLove";
  if (listName === "Posted") return "posted";
  if (listName === "Want To") return "want";
  if (listName === "Currently") return "current";
  if (listName === "Finished") return "finished";
  return "saved";
}

/**
 * Genres a title can honestly claim. Movies, books and podcasts only for now.
 * "History" alone never counts; finer genres need the source to say them.
 */
export function saveMomentGenres(mediaType: string, canonical: string[] = [], raw: string[] = []): SaveMomentGenre[] {
  const type = mediaType.toLowerCase();
  if (!/^(movie|book|podcast)/.test(type)) return [];
  const has = (genre: string) => canonical.includes(genre);
  const says = (pattern: RegExp) => raw.some(tag => pattern.test(tag));
  const found: Record<SaveMomentGenre, boolean> = {
    "science fiction": has("science fiction"),
    "historical drama": says(/\b(regency|victorian)\b|historical drama/),
    "romantic comedy": says(/romantic comedy/) || (type.startsWith("movie") && has("romance") && has("comedy")),
    "psychological thriller": says(/thrillers? \/ psychological|psychological thriller/),
    fantasy: has("fantasy"),
    horror: has("horror"),
    mystery: has("mystery"),
    "true crime": has("true crime"),
    "period romance": says(/romance\b.*\b(historical|regency|victorian)\b|period romance/),
    action: has("action"),
    documentary: has("documentary"),
    dystopian: says(/dystopia/),
    musical: says(/^musicals?$/),
    "dark comedy": says(/dark (comedy|humou?r)|black (comedy|humou?r)/),
  };
  return (Object.keys(found) as SaveMomentGenre[]).filter(genre => found[genre]);
}

/** A clear positive: 4 stars or more, or a Favorite. */
export function isPositiveSave(listName?: string, rating?: number): boolean {
  if (listName === "Did Not Finish") return false;
  if (rating) return rating >= 4;
  return listName === "Favorites";
}

/**
 * For positive saves: genre 50%, friend 30%, general 20%. Without a friend
 * comparison genre takes that share. Otherwise a clear friend clash still shows.
 */
export function chooseMomentSource(
  positive: boolean, hasFriend: boolean, hasGenre: boolean, roll: number = Math.random(),
): "friend" | "genre" | "general" {
  if (!positive) return hasFriend ? "friend" : "general";
  if (hasFriend && roll < 0.3) return "friend";
  return hasGenre && roll < 0.8 ? "genre" : "general";
}

/** category is a moment kind, or "genre:" and a genre name. */
export interface SaveMomentLineRow { category: string; line: string; active: boolean }

export function saveMomentLinesFor(category: string, rows: SaveMomentLineRow[] | null): readonly string[] {
  const genre = category.startsWith("genre:");
  const builtIn: readonly string[] = (genre
    ? SAVE_MOMENT_GENRE_LINES[category.slice(6) as SaveMomentGenre]
    : SAVE_MOMENT_LINES[category as SaveMomentKind]) || [];
  const mine = rows?.filter(row => row.category === category) ?? [];
  if (!mine.length) return builtIn;
  const active = mine.filter(row => row.active).map(row => row.line);
  // Switching off a whole genre silences it; a basic moment always needs a line.
  return active.length || genre ? active : builtIn;
}

const LIBRARY_KEY = "consumed-save-lines";

export function cachedSaveMomentRows(): SaveMomentLineRow[] | null {
  try {
    const rows = JSON.parse(localStorage.getItem(LIBRARY_KEY) || "null");
    return Array.isArray(rows) ? rows : null;
  } catch { return null; }
}

let libraryRequested = false;
/** Once per app session, in the background. The card never waits for this. */
export async function refreshSaveMomentLibrary(db: Pick<SupabaseClient, "from">): Promise<void> {
  if (libraryRequested) return;
  libraryRequested = true;
  try {
    const { data, error } = await db.from("save_moment_lines").select("category,line,active").limit(1000);
    if (!error && data?.length) localStorage.setItem(LIBRARY_KEY, JSON.stringify(data));
  } catch { /* Offline: keep the saved copy or the built-in lines. */ }
}

export async function loadSaveGenres(
  db: Pick<SupabaseClient, "from" | "functions">,
  media: { type: string; externalId: string; externalSource: string },
): Promise<SaveMomentGenre[]> {
  if (!/^(movie|book|podcast)/i.test(media.type)) return [];
  const { data, error } = await db.from("media_genres").select("canonical_genres,raw_genres")
    .eq("external_source", media.externalSource).eq("external_id", media.externalId).maybeSingle();
  if (error) return [];
  let found: any = data;
  if (!found) {
    // A title nobody has looked up yet.
    const result = await db.functions.invoke("resolve-genres", {
      body: { external_source: media.externalSource, external_id: media.externalId, media_type: media.type.toLowerCase() },
    });
    found = result.data;
  }
  return saveMomentGenres(media.type, found?.canonical_genres || [], found?.raw_genres || []);
}

const RECENT_KEY = "consumed-recent-save-lines";
const RECENT_LIMIT = 40;

export function pickSaveMomentLine(
  lines: readonly string[],
  storage: Pick<Storage, "getItem" | "setItem"> | null = typeof localStorage === "undefined" ? null : localStorage,
  random: () => number = Math.random,
): string {
  let recent: string[] = [];
  try { recent = JSON.parse(storage?.getItem(RECENT_KEY) || "[]"); } catch { recent = []; }
  if (!Array.isArray(recent)) recent = [];
  const unused = lines.filter(line => !recent.includes(line));
  // Once every line in this group is recent, reuse the one seen longest ago.
  const pool = unused.length ? unused
    : [[...lines].sort((a, b) => recent.lastIndexOf(a) - recent.lastIndexOf(b))[0]];
  const line = pool[Math.floor(random() * pool.length)];
  try {
    storage?.setItem(RECENT_KEY, JSON.stringify([...recent.filter(item => item !== line), line].slice(-RECENT_LIMIT)));
  } catch { /* Private browsing: repeats are acceptable. */ }
  return line;
}

export interface FriendRating { name: string; rating: number; postId: string }
export interface FriendMoment { line: string; friend: FriendRating }

/** Only clear agreements or disagreements are worth interrupting for. */
export function compareWithFriends(mine: number, friends: FriendRating[]): FriendMoment | null {
  if (!mine || !friends.length) return null;
  const widest = [...friends].sort((a, b) => Math.abs(b.rating - mine) - Math.abs(a.rating - mine))[0];
  const loved = friends.filter(friend => friend.rating >= 4);
  if (mine <= 2 && loved.length >= 2 && loved.length === friends.length) {
    return { line: "A bold stance. Your friends loved it. You didn't.", friend: widest };
  }
  if (Math.abs(widest.rating - mine) >= 3) return { line: "Well, this is awkward.", friend: widest };
  const twin = friends.find(friend => mine === 5 && friend.rating === 5);
  if (twin) return { line: "Impeccable taste, you two.", friend: twin };
  const also = friends.find(friend => mine <= 1 && friend.rating <= 1);
  if (also) return { line: "United in disappointment.", friend: also };
  return null;
}

/**
 * Accepted friends' PUBLIC rated posts only, read with the signed-in user's own
 * access. Unshared ratings are never used. Blocking removes the friendship.
 */
export async function loadFriendRatings(
  db: Pick<SupabaseClient, "from">,
  userId: string,
  media: { externalId: string; externalSource: string },
): Promise<FriendRating[]> {
  const { data: links, error } = await db.from("friendships").select("user_id,friend_id")
    .eq("status", "accepted").or(`user_id.eq.${userId},friend_id.eq.${userId}`);
  if (error || !links?.length) return [];
  const ids = Array.from(new Set(links.map((l: any) => l.user_id === userId ? l.friend_id : l.user_id)))
    .filter(id => id !== userId);
  if (!ids.length) return [];
  const { data: posts, error: postError } = await db.from("social_posts").select("id,user_id,rating")
    .in("user_id", ids).eq("media_external_id", media.externalId).eq("media_external_source", media.externalSource)
    .eq("visibility", "public").gt("rating", 0).order("created_at", { ascending: false });
  if (postError || !posts?.length) return [];
  const latest = new Map<string, any>();
  for (const post of posts) if (!latest.has(post.user_id)) latest.set(post.user_id, post);
  const { data: people, error: peopleError } = await db.from("users")
    .select("id,first_name,display_name,user_name").in("id", Array.from(latest.keys()));
  if (peopleError || !people) return [];
  return people.map((person: any) => ({
    name: String(person.first_name || person.display_name?.split(" ")[0] || person.user_name || "A friend").trim(),
    rating: Number(latest.get(person.id).rating),
    postId: latest.get(person.id).id,
  }));
}
