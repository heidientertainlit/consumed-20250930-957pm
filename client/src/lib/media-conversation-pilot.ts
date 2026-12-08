/**
 * This visual pilot is intentionally limited to one provider-based TV route.
 * Do not broaden it until the user approves the Terminal List conversation UI.
 */
export function isTerminalListConversationPilot(route?: {
  type?: string | null;
  source?: string | null;
  id?: string | null;
} | null): boolean {
  return route?.type === "tv" && route?.source === "tmdb" && route?.id === "120911";
}

/**
 * Single-title pilot for the unified Chatter + Media Detail conversation stream.
 * Scoped strictly to "You Can See Everything" (movie / tmdb / 1765072) until approved.
 */
export function isUniversalConversationPilot(route?: {
  type?: string | null;
  source?: string | null;
  id?: string | null;
} | null): boolean {
  const type = String(route?.type || "").trim().toLowerCase();
  const source = String(route?.source || "").trim().toLowerCase();
  const id = String(route?.id || "").trim();
  return type === "movie" && source === "tmdb" && id === "1765072";
}

export function isUniversalConversationPilotPost(post?: {
  mediaType?: string | null;
  media_type?: string | null;
  externalSource?: string | null;
  mediaExternalSource?: string | null;
  media_external_source?: string | null;
  externalId?: string | null;
  mediaExternalId?: string | null;
  media_external_id?: string | null;
  mediaItems?: Array<{
    mediaType?: string | null;
    media_type?: string | null;
    externalSource?: string | null;
    external_source?: string | null;
    externalId?: string | null;
    external_id?: string | null;
  }> | null;
} | null): boolean {
  if (!post) return false;
  const firstItem = post.mediaItems?.[0];
  return isUniversalConversationPilot({
    type: post.mediaType || post.media_type || firstItem?.mediaType || firstItem?.media_type,
    source:
      post.externalSource ||
      post.mediaExternalSource ||
      post.media_external_source ||
      firstItem?.externalSource ||
      firstItem?.external_source,
    id:
      post.externalId ||
      post.mediaExternalId ||
      post.media_external_id ||
      firstItem?.externalId ||
      firstItem?.external_id,
  });
}
