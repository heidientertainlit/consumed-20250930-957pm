import { formatFeedName } from "./feed-name";
import type { FeedConversationEntry } from "../components/feed-conversation-section";

export interface RelatedFeedRating {
  userId: string;
  userName: string;
  displayName: string;
  avatar?: string;
  rating: number;
  content?: string;
  containsSpoilers?: boolean;
  postId?: string;
  likes?: number;
  isLiked?: boolean;
  downVoteCount?: number;
  currentUserVote?: "up" | "down" | null;
}

/** Put the viewer's rating on their comment; preserve distinct text and threads. */
export function buildFeedConversation({
  ratings, comments, viewerId, ownRating, ownAvatar, primaryAuthorId, blockedUserIds = [], reviewThreads = {},
}: {
  ratings: RelatedFeedRating[];
  comments: any[];
  viewerId?: string;
  ownRating?: number;
  ownAvatar?: string;
  primaryAuthorId?: string;
  blockedUserIds?: string[];
  reviewThreads?: Record<string, any[]>;
}): FeedConversationEntry[] {
  const blocked = new Set(blockedUserIds);
  const commentEntry = (comment: any, threadPostId?: string): FeedConversationEntry => ({
    id: `comment:${comment.id}`,
    userId: comment.user?.id || comment.userId || comment.user_id || "",
    name: formatFeedName(comment.user?.displayName, comment.user?.username || comment.username),
    avatar: comment.user?.avatar,
    kind: "comment",
    threadPostId,
    content: comment.content,
    containsSpoilers: Boolean(comment.containsSpoilers || comment.contains_spoilers),
    likes: comment.likesCount ?? comment.likes_count ?? 0,
    isLiked: comment.isLiked ?? comment.likedByCurrentUser ?? false,
    upVoteCount: comment.upVoteCount ?? 0,
    downVoteCount: comment.downVoteCount ?? 0,
    currentUserVote: comment.currentUserVote ?? null,
    children: (comment.replies || []).filter((child: any) =>
      !blocked.has(child.user?.id || child.userId || child.user_id)
    ).map((child: any) => commentEntry(child, threadPostId)),
  });
  const rows = comments.filter(c => !blocked.has(c.user?.id || c.userId || c.user_id))
    .map(comment => commentEntry(comment));
  const normalize = (text?: string) => (text || "").trim().replace(/\s+/g, " ");
  const viewerReview = ratings.find(rating => rating.userId === viewerId)?.content;
  const ownComment = viewerId && ownRating && ownRating > 0
    ? (viewerReview?.trim()
        ? rows.find(row => row.userId === viewerId && normalize(row.content) === normalize(viewerReview))
        : undefined)
      || rows.find(row => row.userId === viewerId && row.content?.trim())
      || rows.find(row => row.userId === viewerId)
    : undefined;
  if (ownComment) {
    ownComment.rating = ownRating;
    ownComment.isOwnRating = true;
    ownComment.name = "You";
  }
  const seenRatings = new Set<string>();
  for (const rating of ratings) {
    // The primary author's review already appears above this conversation.
    // Do not turn their saved rating into a second, comment-like review row.
    if (primaryAuthorId && rating.userId === primaryAuthorId) continue;
    if (blocked.has(rating.userId) || seenRatings.has(rating.userId)) continue;
    seenRatings.add(rating.userId);
    // The current rating read/save, not an older related-ratings response, wins.
    const value = rating.userId === viewerId ? ownRating : rating.rating;
    const hasRatingValue = Boolean(value && value > 0);
    const hasWrittenTake = Boolean(rating.content?.trim());
    const identicalComment = hasWrittenTake
      ? rows.find(row => row.userId === rating.userId && normalize(row.content) === normalize(rating.content))
      : undefined;
    if (identicalComment && rating.containsSpoilers) identicalComment.containsSpoilers = true;
    // Never resurrect a removed/absent viewer rating; for other people, keep
    // public unrated takes from the media conversation as well as rated reviews.
    if (!hasRatingValue && (rating.userId === viewerId || !hasWrittenTake)) continue;
    if (identicalComment) {
      if (hasRatingValue) {
        identicalComment.rating = value;
        identicalComment.isOwnRating = rating.userId === viewerId;
        if (identicalComment.isOwnRating) identicalComment.name = "You";
      }
    } else {
      const attachedToOwnComment = rating.userId === viewerId && Boolean(ownComment);
      if (attachedToOwnComment && !hasWrittenTake) continue;
      rows.push({
        id: `rating:${rating.userId}`, userId: rating.userId,
        name: rating.userId === viewerId && !attachedToOwnComment ? "You" : rating.displayName,
        avatar: rating.avatar, rating: attachedToOwnComment || !hasRatingValue ? undefined : value, content: rating.content,
        containsSpoilers: rating.containsSpoilers,
        kind: "rating", postId: rating.postId,
        likes: rating.likes || 0, isLiked: rating.isLiked || false,
        upVoteCount: rating.likes || 0,
        downVoteCount: rating.downVoteCount || 0,
        currentUserVote: rating.currentUserVote ?? (rating.isLiked ? "up" : null),
        children: rating.postId ? (reviewThreads[rating.postId] || [])
          .filter(comment => !blocked.has(comment.user?.id || comment.userId || comment.user_id))
          .map(comment => commentEntry(comment, rating.postId)) : [],
        isOwnRating: rating.userId === viewerId && !attachedToOwnComment,
      });
    }
  }
  if (viewerId && viewerId !== primaryAuthorId && ownRating && ownRating > 0 && !rows.some(row => row.isOwnRating)) {
    rows.unshift({
      id: `rating:${viewerId}`, userId: viewerId, name: "You", avatar: ownAvatar,
      rating: ownRating, kind: "rating", likes: 0, isLiked: false, isOwnRating: true,
    });
  }
  return [...rows.filter(row => row.isOwnRating), ...rows.filter(row => !row.isOwnRating)];
}

/**
 * Collects distinct people participating in the conversation for this specific
 * media title so the "N people talking about this" footer matches the people
 * shown on the media detail page. Only returns a non-empty list when at least
 * one person besides the primary card author is participating (so "More Chatter"
 * never appears on a solo post with no other activity).
 */
export function collectMoreChatterPeople({
  entries,
  primaryAuthorId,
  primaryAuthor,
}: {
  entries: FeedConversationEntry[];
  primaryAuthorId?: string | null;
  primaryAuthor?: { name: string; avatar?: string };
}): Array<{ name: string; avatar?: string }> {
  const seen = new Map<string, { name: string; avatar?: string }>();
  const primaryId = primaryAuthorId ? String(primaryAuthorId) : "";
  let hasOtherPerson = false;
  const visit = (items: FeedConversationEntry[]) => {
    for (const entry of items) {
      const uid = entry.userId ? String(entry.userId) : "";
      if (uid && !seen.has(uid)) {
        seen.set(uid, { name: entry.name, avatar: entry.avatar });
        if (uid !== primaryId) hasOtherPerson = true;
      }
      if (entry.children?.length) visit(entry.children);
    }
  };
  visit(entries);
  if (!hasOtherPerson) return [];
  if (primaryId && primaryAuthor && !seen.has(primaryId)) {
    seen.set(primaryId, { name: primaryAuthor.name, avatar: primaryAuthor.avatar });
  }
  return Array.from(seen.values());
}

