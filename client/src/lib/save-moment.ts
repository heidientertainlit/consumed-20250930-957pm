import type { SupabaseClient } from "@supabase/supabase-js";

/** Heidi's lines. These ship with the app; the save_moment_lines table can replace them. */
export const SAVE_MOMENT_LINES = {
  "rated:loved": [
    "This explains a lot.",
    "A core personality trait.",
    "Your cultural hall of fame.",
    "A defining piece of your Entertainment DNA™.",
    "If someone asks what you're like, start here.",
  ],
  "rated:mixed": [
    "The makings of a very specific taste.",
    "Your Entertainment DNA™ is getting interesting.",
    "You know what you like. And what you don't.",
  ],
  "rated:low": [
    "Your standards remain intact.",
    "We all have our limits.",
    "Your dislikes are just as revealing.",
    "Taste is knowing when to say no.",
  ],
  "action:current": [
    "A peek into your current state of mind.",
    "Your current era, documented.",
    "So this is where your head's at.",
  ],
  "action:want": [
    "Making plans with yourself.",
    "Your future self has good taste.",
    "A potential new obsession.",
    "Your curiosity is showing.",
  ],
  "action:dnf": [
    "Life's too short.",
    "A person with boundaries.",
    "Selective with your time. Respect.",
  ],
  "action:saved": [
    "Saved to your library",
  ],
} as const;

/** Heidi's genre lines, used only when the title itself says it is that genre. */
export const SAVE_MOMENT_GENRE_LINES = {
  "science fiction": [
    "You're in your sci-fi era.",
    "Sci-fi looks good on you.",
    "A little sci-fi in your DNA.",
    "A taste for the otherworldly.",
  ],
  fantasy: [
    "A little magic in your DNA.",
    "You're in your fantasy era.",
    "Reality is overrated anyway.",
    "A little escapism suits you.",
  ],
  "historical drama": [
    "Born in the wrong century.",
    "A little old soul energy.",
    "You have a thing for the past.",
    "History looks good on you.",
  ],
  "period romance": [
    "A sucker for a good slow burn.",
    "You do love a little longing.",
    "A romantic of another era.",
    "You have a type, Mr. Darcy.",
  ],
  romance: [
    "A romantic at heart.",
    "A little hopeless romantic energy.",
    "You do love a love story.",
    "Romance looks good on you.",
  ],
  "romantic comedy": [
    "A soft spot for a happy ending.",
    "A little romance, a little chaos.",
    "You do love good banter.",
    "In your rom-com era.",
  ],
  thriller: [
    "You do love a little tension.",
    "A taste for suspense.",
    "A little edge to your taste.",
    "You like to be kept guessing.",
  ],
  "psychological thriller": [
    "A taste for mind games.",
    "You do love a good twist.",
    "A little suspicious of everyone now.",
    "You like things complicated.",
  ],
  mystery: [
    "A little detective in you.",
    "You have an eye for clues.",
    "A taste for the unsolved.",
    "Naturally inquisitive, aren't we?",
  ],
  "true crime": [
    "A little investigative streak.",
    "You're in your true crime era.",
    "A healthy dose of suspicion.",
    "You do love an unsolved case.",
  ],
  horror: [
    "Braver than most.",
    "A little darkness in your DNA.",
    "You have a dark side.",
    "Fear looks good on you.",
  ],
  action: [
    "A little adrenaline in your DNA.",
    "A taste for high stakes.",
    "You like a little excitement.",
    "In your action era.",
  ],
  adventure: [
    "An adventurous streak.",
    "A little wanderlust in your DNA.",
    "Adventure suits you.",
    "A taste for the unknown.",
  ],
  drama: [
    "You do love a little drama.",
    "A taste for complicated people.",
    "A little emotional depth.",
    "You like to feel things.",
  ],
  comedy: [
    "A good sense of humor goes a long way.",
    "A little comic relief.",
    "You appreciate the ridiculous.",
    "A playful side to your taste.",
  ],
  "dark comedy": [
    "A wonderfully questionable sense of humor.",
    "A little dark humor in your DNA.",
    "You like your humor with an edge.",
  ],
  documentary: [
    "Your curiosity is showing.",
    "A naturally curious mind.",
    "You do love a good deep dive.",
    "Curiosity looks good on you.",
  ],
  dystopian: [
    "A healthy distrust of authority.",
    "A little rebellion in your DNA.",
    "A taste for alternate realities.",
    "Questioning everything, apparently.",
  ],
  musical: [
    "A flair for the dramatic.",
    "A little theatrical energy.",
    "You do love a big number.",
    "In your musical era.",
  ],
  "reality tv": [
    "A little chaos in your DNA.",
    "You do love other people's drama.",
    "A taste for the unscripted.",
    "Here for the drama.",
  ],
  superhero: [
    "A little hero in your DNA.",
    "A taste for the extraordinary.",
    "You do love an origin story.",
  ],
  western: [
    "A little wild west in you.",
    "An independent streak.",
    "A taste for the untamed.",
  ],
  nostalgia: [
    "A sentimental streak.",
    "A little nostalgia looks good on you.",
    "You do love a throwback.",
    "Some things never change.",
  ],
  "coming of age": [
    "A little sentimental, aren't we?",
    "A soft spot for growing pains.",
    "A little coming-of-age nostalgia.",
  ],
  biography: [
    "A curiosity about other people's lives.",
    "You do love a good backstory.",
    "A taste for real stories.",
  ],
  "self-improvement": [
    "In your growth era.",
    "A little ambition in your DNA.",
    "Investing in your future self.",
  ],
  business: [
    "A little entrepreneurial spirit.",
    "Your ambition is showing.",
    "In your building era.",
  ],
  sports: [
    "A competitive streak.",
    "A little competition in your DNA.",
    "You do love an underdog.",
  ],
  "cozy mystery": [
    "A little comfort, a little crime.",
    "A taste for cozy chaos.",
    "You like your mysteries with a little charm.",
  ],
  pop: [
    "A little pop in your DNA.",
    "You do love a good hook.",
    "In your pop era.",
  ],
  country: [
    "A little country in you.",
    "A soft spot for storytelling.",
    "Country looks good on you.",
  ],
  rock: [
    "A little rock and roll in your DNA.",
    "A rebellious streak.",
    "Rock suits you.",
  ],
  indie: [
    "A little off the beaten path.",
    "A taste for the undiscovered.",
    "Very indie of you.",
  ],
  "hip-hop": [
    "A taste for clever wordplay.",
    "A little rhythm in your DNA.",
    "In your hip-hop era.",
  ],
  classical: [
    "A little sophistication.",
    "An old soul, perhaps.",
    "A taste for the timeless.",
  ],
  jazz: [
    "A little soul, a little spontaneity.",
    "Jazz suits you.",
    "A taste for improvisation.",
  ],
  "r&b": [
    "A little soul in your DNA.",
    "You do love a smooth sound.",
  ],
  alternative: [
    "A little against the grain.",
    "An independent streak.",
    "Alternative looks good on you.",
  ],
  soundtracks: [
    "Main character tendencies.",
    "You like your life cinematic.",
  ],
  strategy: [
    "A strategic mind.",
    "Always thinking a few moves ahead.",
  ],
  simulation: [
    "A little world-building in your DNA.",
    "You do like being in charge.",
  ],
  rpg: [
    "A taste for alternate lives.",
    "One identity isn't enough.",
  ],
  "open world": [
    "An independent streak.",
    "You like to explore your options.",
  ],
  puzzle: [
    "A problem solver at heart.",
    "You do love a challenge.",
  ],
  "cozy games": [
    "A little peace and quiet suits you.",
    "In your cozy era.",
  ],
  competitive: [
    "Your competitive side is showing.",
    "A little friendly rivalry.",
  ],
} as const;

export type SaveMomentKind = keyof typeof SAVE_MOMENT_LINES;
export type SaveMomentGenre = keyof typeof SAVE_MOMENT_GENRE_LINES;

/** A star rating counts first. Did Not Finish and Favorites are explicit choices. */
export function saveMomentKind(listName?: string, rating?: number): SaveMomentKind {
  if (listName === "Did Not Finish") return "action:dnf";
  if (listName === "Favorites") return "rated:loved";
  if (rating) return rating >= 4.5 ? "rated:loved" : rating <= 2 ? "rated:low" : "rated:mixed";
  if (listName === "Want To") return "action:want";
  if (listName === "Currently" || listName === "Posted") return "action:current";
  if (listName === "Finished") return "rated:mixed";
  return "action:saved";
}

export type SaveMediaType = "movie" | "tv" | "book" | "podcast" | "music" | "game";
export function saveMediaType(value?: string | null): SaveMediaType | null {
  const type = String(value || "").toLowerCase();
  if (/^(tv|series)/.test(type)) return "tv";
  if (/^(movie|film)/.test(type)) return "movie";
  if (type.startsWith("book")) return "book";
  if (type.startsWith("podcast")) return "podcast";
  if (/^(music|album|track|song)/.test(type)) return "music";
  if (/game/.test(type)) return "game";
  return null;
}

/**
 * Genres a title can honestly claim. "History" alone never counts, and TV's
 * combined "Sci-Fi & Fantasy" tag only counts when a keyword says which one.
 */
export function saveMomentGenres(
  mediaType: string, canonical: string[] = [], raw: string[] = [], keywords: string[] = [],
): SaveMomentGenre[] {
  const type = saveMediaType(mediaType);
  if (!type) return [];
  const combined = raw.some(tag => /sci-fi & fantasy/i.test(tag));
  const tags = [...raw, ...keywords, ...(combined ? [] : canonical)].map(tag => tag.toLowerCase());
  const has = (genre: string) => canonical.includes(genre);
  const says = (pattern: RegExp) => tags.some(tag => pattern.test(tag));
  const match = (rules: Partial<Record<SaveMomentGenre, boolean>>) =>
    (Object.keys(rules) as SaveMomentGenre[]).filter(genre => rules[genre]);

  if (type === "music") {
    return match({
      pop: says(/\bpop\b/), country: says(/\bcountry\b/), rock: says(/\brock\b/), indie: says(/\bindie\b/),
      "hip-hop": says(/hip.?hop|\brap\b/), classical: says(/\bclassical\b/), jazz: says(/\bjazz\b/),
      "r&b": says(/r&b|\bsoul\b/), alternative: says(/\balternative\b/), soundtracks: says(/soundtrack/),
    });
  }
  if (type === "game") {
    return match({
      strategy: says(/strategy/), simulation: says(/simulat/), rpg: says(/\brpg\b|role.?playing/),
      "open world": says(/open.world/), puzzle: says(/puzzle/), "cozy games": says(/\bcozy\b/),
      competitive: says(/competitive|esports|\bpvp\b/),
    });
  }
  const screen = type === "movie" || type === "tv";
  const period = says(/\b(regency|victorian|edwardian)\b|period (drama|piece|romance)|historical (drama|fiction|romance)/);
  const romance = has("romance") || says(/\bromance\b/);
  return match({
    "science fiction": combined
      ? says(/^science fiction|\b(space|alien|time travel|robot|artificial intelligence|dystopia)/)
      : has("science fiction"),
    fantasy: combined ? says(/\b(magic|wizard|witch|witchcraft|dragon|fairy tale|mythology)\b|^fantasy/) : has("fantasy"),
    "historical drama": period,
    "period romance": period && romance,
    romance,
    "romantic comedy": says(/romantic comedy|rom-?com/) || (screen && has("romance") && has("comedy")),
    thriller: has("thriller") || says(/\bthriller/),
    "psychological thriller": says(/thrillers? \/ psychological|psychological thriller/),
    mystery: has("mystery"),
    "true crime": says(/true.crime/),
    horror: has("horror"),
    action: has("action"),
    adventure: has("adventure"),
    drama: has("drama"),
    comedy: has("comedy") || says(/\bhumorous\b/),
    "dark comedy": says(/(dark|black) (comedy|humou?r)/),
    documentary: has("documentary"),
    dystopian: says(/dystopi/),
    musical: says(/\bmusicals?\b/),
    "reality tv": type === "tv" && has("reality"),
    superhero: says(/superhero/),
    western: has("western") || says(/^westerns?$/),
    nostalgia: says(/\bnostalgi/),
    "coming of age": says(/coming.of.age/),
    biography: has("biography") || says(/biograph|memoir/),
    "self-improvement": !screen && says(/self.?(help|improvement)|personal (growth|development)/),
    business: !screen && says(/\bbusiness\b|entrepreneur/),
    sports: has("sports") || says(/^sports?\b/),
    "cozy mystery": says(/\bcozy\b/) && has("mystery"),
  });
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

/** category is a moment kind, or "title:" and a genre name. */
export interface SaveMomentLineRow { category: string; line: string; active: boolean }

export function saveMomentLinesFor(category: string, rows: SaveMomentLineRow[] | null): readonly string[] {
  const genre = category.startsWith("title:");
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
  const type = saveMediaType(media.type);
  if (!type) return [];
  const { data, error } = await db.from("media_genres").select("canonical_genres,raw_genres,media_type")
    .eq("external_source", media.externalSource).eq("external_id", media.externalId).maybeSingle();
  if (error) return [];
  // A movie and a show can share a TMDB number; never borrow the other one's genres.
  const row: any = data && (!(data as any).media_type || saveMediaType((data as any).media_type) === type) ? data : null;
  let found: any = row;
  // TMDB titles need their keywords; other titles only need a lookup the first time.
  if (!row || (media.externalSource === "tmdb" && (type === "movie" || type === "tv"))) {
    const result: any = await db.functions.invoke("resolve-genres", {
      body: { external_source: media.externalSource, external_id: media.externalId, media_type: type },
    });
    if (result.data?.raw_genres?.length || result.data?.keywords?.length) found = result.data;
  }
  return saveMomentGenres(type, found?.canonical_genres || [], found?.raw_genres || [], found?.keywords || []);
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
