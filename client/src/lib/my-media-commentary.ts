export interface MyMediaCommentaryPost {
  id?: string;
  content?: string | null;
  post_type?: string | null;
  media_title?: string | null;
  media_type?: string | null;
  media_external_id?: string | null;
  media_external_source?: string | null;
  canonical_media_id?: string | null;
  created_at?: string | null;
}

export interface MyMediaCommentaryTarget {
  title?: string | null;
  media_type?: string | null;
  external_id?: string | null;
  external_source?: string | null;
  canonical_media_id?: string | null;
  notes?: string | null;
}

const EXCLUDED_POST_TYPES = new Set([
  "added_to_list",
  "game_moment",
  "rank_share",
  "dna_compare",
  "poll",
  "prediction",
  "trivia",
]);

const AUTO_ADDED_PATTERN =
  /^Added\s+.+\s+to\s+(Currently|Want To|Finished|Did Not Finish|Favorites|Want to Watch|Completed)\.?$/i;

const AUTO_STATUS_PATTERN =
  /^(Started|Finished|Completed|Watching|Reading|Listening to|Playing)\s+.+\.?$/i;

function normalizeSource(source?: string | null): string {
  const s = (source || "").trim().toLowerCase();
  if (s === "google_books") return "googlebooks";
  if (s === "open_library") return "openlibrary";
  return s;
}

function normalizeTitle(title?: string | null): string {
  return (title || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeType(type?: string | null): string {
  const t = (type || "").trim().toLowerCase();
  if (t === "tv show" || t === "tv_show" || t === "series") return "tv";
  if (t === "book_series") return "book";
  return t;
}

export function extractGenuineCommentary(post: MyMediaCommentaryPost): string | null {
  const postType = (post.post_type || "").trim().toLowerCase();
  if (EXCLUDED_POST_TYPES.has(postType)) return null;

  const trimmed = (post.content || "").trim();
  if (!trimmed) return null;

  if (AUTO_ADDED_PATTERN.test(trimmed)) return null;
  if (postType === "add-to-list" && AUTO_STATUS_PATTERN.test(trimmed)) return null;

  return trimmed;
}

export interface MyMediaCommentaryIndex {
  byCanonical: Map<string, string>;
  byExternal: Map<string, string>;
  byTitleType: Map<string, string>;
}

/**
 * Build a lookup index from newest-first social_posts rows so each My Media
 * card can find its most recent genuine commentary in O(1).
 */
export function buildMyMediaCommentaryIndex(
  posts: MyMediaCommentaryPost[]
): MyMediaCommentaryIndex {
  const byCanonical = new Map<string, string>();
  const byExternal = new Map<string, string>();
  const byTitleType = new Map<string, string>();

  const sorted = [...posts].sort(
    (a, b) =>
      new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
  );

  for (const post of sorted) {
    const text = extractGenuineCommentary(post);
    if (!text) continue;

    if (post.canonical_media_id && !byCanonical.has(post.canonical_media_id)) {
      byCanonical.set(post.canonical_media_id, text);
    }

    const src = normalizeSource(post.media_external_source);
    const extId = (post.media_external_id || "").trim();
    if (src && extId) {
      const extKey = `${src}:${extId}`;
      if (!byExternal.has(extKey)) {
        byExternal.set(extKey, text);
      }
    }

    const normTitle = normalizeTitle(post.media_title);
    const normType = normalizeType(post.media_type);
    if (normTitle) {
      const ttKey = `${normType}:${normTitle}`;
      if (!byTitleType.has(ttKey)) {
        byTitleType.set(ttKey, text);
      }
    }
  }

  return { byCanonical, byExternal, byTitleType };
}

export function getMyMediaCommentary(
  item: MyMediaCommentaryTarget,
  index: MyMediaCommentaryIndex
): string | null {
  if (item.canonical_media_id) {
    const match = index.byCanonical.get(item.canonical_media_id);
    if (match) return match;
  }

  const src = normalizeSource(item.external_source);
  const extId = (item.external_id || "").trim();
  if (src && extId) {
    const match = index.byExternal.get(`${src}:${extId}`);
    if (match) return match;
  }

  const normTitle = normalizeTitle(item.title);
  const normType = normalizeType(item.media_type);
  if (normTitle) {
    const match = index.byTitleType.get(`${normType}:${normTitle}`);
    if (match) return match;
  }

  const note = (item.notes || "").trim();
  return note || null;
}

export function shouldShowReadMore(text: string): boolean {
  return text.length > 115 || text.includes("\n");
}
