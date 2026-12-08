export type TrendingChatterItem = {
  id: string;
  title: string;
  excerpt: string;
  imageUrl?: string;
  replies: number;
  mediaType?: string;
  externalSource?: string;
  externalId?: string;
};

export type ChatterPost = {
  id: string;
  type: string;
  content: string;
  timestamp: string;
  comments: number;
  containsSpoilers?: boolean;
  user?: { id: string };
  mediaItems?: Array<{
    title: string;
    imageUrl?: string;
    mediaType?: string;
    media_type?: string;
    externalSource?: string;
    external_source?: string;
    externalId?: string;
    external_id?: string;
  }>;
};

export type ChatterReply = {
  content: string;
  created_at: string;
  user_id: string;
  replies?: ChatterReply[];
};

const CONVERSATION_TYPES = new Set([
  "rating", "review", "rate-review", "rate_review", "thought",
  "hot_take", "question", "take", "theory", "discussion", "add-to-list",
  "added_to_list", "update", "finished", "consuming",
]);
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Preserve the author's words; this is emphasis, not a generated headline. */
export function splitChatterOpening(text: string): { opening: string; remainder: string } {
  const normalized = text.replace(/\s+/g, " ").trim();
  const boundary = /[.!?]+["'”’)\]]*(?=\s|$)/.exec(normalized);
  const end = boundary ? boundary.index + boundary[0].length : normalized.length;
  return { opening: normalized.slice(0, end), remainder: normalized.slice(end).trim() };
}

type ChatterOptions = {
  now: number;
  visibilityReady: boolean;
  blockedUserIds?: readonly string[];
  dismissedPostIds?: ReadonlySet<string>;
};

export function trendingChatterCandidates(posts: readonly ChatterPost[], options: ChatterOptions) {
  if (!options.visibilityReady) return [];
  const blocked = new Set(options.blockedUserIds || []);
  const seen = new Set<string>();
  return posts.slice(0, 200).filter(post => {
    if (!post.id || seen.has(post.id)) return false;
    seen.add(post.id);
    return CONVERSATION_TYPES.has(post.type) && !post.containsSpoilers
      && !!post.user?.id && !blocked.has(post.user.id) && !options.dismissedPostIds?.has(post.id)
      && Number.isSafeInteger(post.comments) && post.comments > 0
      && !!post.mediaItems?.[0]?.title?.trim()
      && Number.isFinite(Date.parse(post.timestamp)) && Date.parse(post.timestamp) <= options.now;
  }).sort((a, b) => b.comments - a.comments || Date.parse(b.timestamp) - Date.parse(a.timestamp)).slice(0, 12);
}

/**
 * Recheck visibility even for cached thread results. Only verified visible
 * replies count, and freshness is actual reply activity, not the root's date.
 */
export function selectTrendingChatter(
  posts: readonly ChatterPost[],
  options: ChatterOptions & { threads: Record<string, ChatterReply[]>; limit?: number },
): TrendingChatterItem[] {
  const blocked = new Set(options.blockedUserIds || []);
  const limit = options.limit ?? 2;
  const candidates: Array<TrendingChatterItem & { score: number; timestamp: number }> = [];
  for (const post of trendingChatterCandidates(posts, options)) {
    const visible: ChatterReply[] = [];
    const visit = (replies: ChatterReply[], depth = 0) => {
      if (depth > 30 || visible.length >= 1000) return;
      for (const reply of replies) {
        if (visible.length >= 1000) break;
        // Never promote children of a blocked or invalid parent.
        if (!reply.user_id || blocked.has(reply.user_id)) continue;
        const time = Date.parse(reply.created_at);
        if (Number.isFinite(time) && time <= options.now) visible.push(reply);
        if (Array.isArray(reply.replies)) visit(reply.replies, depth + 1);
      }
    };
    visit(options.threads[post.id] || []);
    const recent = visible.filter(reply => options.now - Date.parse(reply.created_at) <= WEEK_MS)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    const excerpt = post.content?.replace(/\s+/g, " ").trim();
    // Replies establish activity, but never replace the conversation starter.
    if (!recent.length || !excerpt) continue;
    const timestamp = Date.parse(recent[0].created_at);
    const age = options.now - timestamp;
    const primaryMedia = post.mediaItems![0];
    const mediaType = primaryMedia.mediaType || primaryMedia.media_type;
    const externalSource = primaryMedia.externalSource || primaryMedia.external_source;
    const externalId = primaryMedia.externalId || primaryMedia.external_id;
    candidates.push({
      id: post.id,
      title: primaryMedia.title.trim(),
      excerpt,
      imageUrl: primaryMedia.imageUrl,
      replies: visible.length,
      ...(mediaType ? { mediaType } : {}),
      ...(externalSource ? { externalSource } : {}),
      ...(externalId ? { externalId } : {}),
      timestamp,
      score: recent.length / Math.pow(12 + age / 3_600_000, 0.7),
    });
  }
  return candidates.sort((a, b) => b.score - a.score || b.timestamp - a.timestamp || a.id.localeCompare(b.id))
    .slice(0, limit).map(({ score, timestamp, ...item }) => item);
}

export function trendingChatterPath(id: string) {
  return `/activity?post=${encodeURIComponent(id)}&source=chatter`;
}

export function trendingChatterDestination(item: TrendingChatterItem) {
  if (item.mediaType && item.externalSource && item.externalId) {
    const normalizedType = item.mediaType.toLowerCase() === "book_series" ? "book" : item.mediaType.toLowerCase();
    const normalizedSource = item.externalSource === "openai" ? "openlibrary" : item.externalSource;
    return `/media/${encodeURIComponent(normalizedType)}/${encodeURIComponent(normalizedSource)}/${encodeURIComponent(item.externalId)}?post=${encodeURIComponent(item.id)}`;
  }
  return trendingChatterPath(item.id);
}
