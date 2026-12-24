import type { SupabaseClient } from "@supabase/supabase-js";

/** Heidi's lines. The app only says what is listed here. */
export const SAVE_MOMENT_LINES = {
  love: ["This feels very you.", "Consider this a personality trait.", "Your taste is showing.",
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
} as const;

export type SaveMomentKind = keyof typeof SAVE_MOMENT_LINES;

/** The destination sets the tone; a clear rating (4.5+ or 2 and under) overrides finished saves. */
export function saveMomentKind(listName?: string, rating?: number): SaveMomentKind {
  if (listName === "Did Not Finish") return "dnf";
  if (listName === "Favorites") return "favorites";
  if (rating && rating >= 4.5) return "love";
  if (rating && rating <= 2) return "notLove";
  if (listName === "Posted") return "posted";
  if (listName === "Want To") return "want";
  if (listName === "Currently") return "current";
  return "finished";
}

const RECENT_KEY = "consumed-recent-save-lines";
const RECENT_LIMIT = 16;

export function pickSaveMomentLine(
  kind: SaveMomentKind,
  storage: Pick<Storage, "getItem" | "setItem"> | null = typeof localStorage === "undefined" ? null : localStorage,
  random: () => number = Math.random,
): string {
  const lines: readonly string[] = SAVE_MOMENT_LINES[kind];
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
