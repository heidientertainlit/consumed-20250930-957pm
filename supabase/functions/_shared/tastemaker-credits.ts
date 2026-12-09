const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const TASTEMAKER_SOURCE_TYPES = new Set([
  "chatter_post",
  "review",
  "tribe_post",
  "profile",
  "list",
  "rank",
  "share_link",
]);

export type TastemakerAttribution = {
  ownerUserId: string;
  sourceType: string;
  sourceId: string | null;
};

export function normalizeTastemakerMediaType(raw: unknown): string {
  const value = String(raw || "").trim().toLowerCase();
  if (!value) return "other";
  if (value === "tv_show" || value === "tv show" || value === "show" || value === "shows" || value === "series") return "tv";
  if (value === "film" || value === "movies") return "movie";
  if (value === "books" || value === "book_series") return "book";
  if (value === "podcasts") return "podcast";
  if (value === "song" || value === "album" || value === "track") return "music";
  if (value === "games") return "game";
  return value;
}

export function buildTastemakerMediaKey(
  canonicalMediaId: string | null | undefined,
  externalSource: string | null | undefined,
  externalId: string | null | undefined,
): string | null {
  if (canonicalMediaId && String(canonicalMediaId).trim()) {
    return `canonical:${String(canonicalMediaId).trim().toLowerCase()}`;
  }
  const source = String(externalSource || "").trim().toLowerCase();
  const id = String(externalId || "").trim();
  if (!source || !id) return null;
  return `${source}:${id}`;
}

export function parseTastemakerAttribution(raw: unknown): TastemakerAttribution | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const ownerUserId = String(obj.ownerUserId ?? obj.owner_user_id ?? "").trim();
  const sourceType = String(obj.sourceType ?? obj.source_type ?? "").trim().toLowerCase();
  const rawSourceId = obj.sourceId ?? obj.source_id;
  const sourceId = rawSourceId != null && String(rawSourceId).trim() ? String(rawSourceId).trim().slice(0, 128) : null;
  if (!UUID_RE.test(ownerUserId)) return null;
  if (!TASTEMAKER_SOURCE_TYPES.has(sourceType)) return null;
  return { ownerUserId, sourceType, sourceId };
}

export async function hasUserAlreadyTrackedMedia(
  adminClient: any,
  actorUserId: string,
  canonicalMediaId: string | null | undefined,
  externalSource: string | null | undefined,
  externalId: string | null | undefined,
): Promise<boolean> {
  if (!actorUserId) return true;
  if (canonicalMediaId) {
    const { data, error } = await adminClient
      .from("list_items")
      .select("id")
      .eq("user_id", actorUserId)
      .eq("canonical_media_id", canonicalMediaId)
      .limit(1);
    if (!error && Array.isArray(data) && data.length > 0) return true;
  }
  if (externalId) {
    const { data, error } = await adminClient
      .from("list_items")
      .select("id")
      .eq("user_id", actorUserId)
      .eq("external_id", externalId)
      .eq("external_source", externalSource || "tmdb")
      .limit(1);
    if (!error && Array.isArray(data) && data.length > 0) return true;
  }
  return false;
}

export async function recordTastemakerCredit(
  adminClient: any,
  params: {
    actorUserId: string;
    attribution: TastemakerAttribution | null;
    alreadyTrackedBeforeInsert: boolean;
    canonicalMediaId?: string | null;
    externalSource?: string | null;
    externalId?: string | null;
    mediaType?: string | null;
  },
): Promise<{ credited: boolean; reason?: string }> {
  try {
    const { actorUserId, attribution, alreadyTrackedBeforeInsert } = params;
    if (!attribution) return { credited: false, reason: "no_attribution" };
    if (!actorUserId || !UUID_RE.test(actorUserId)) return { credited: false, reason: "invalid_actor" };
    if (attribution.ownerUserId === actorUserId) return { credited: false, reason: "self_action" };
    if (alreadyTrackedBeforeInsert) return { credited: false, reason: "already_tracked" };

    const mediaKey = buildTastemakerMediaKey(
      params.canonicalMediaId,
      params.externalSource,
      params.externalId,
    );
    if (!mediaKey) return { credited: false, reason: "missing_media_key" };

    const mediaType = normalizeTastemakerMediaType(params.mediaType);

    const { error } = await adminClient
      .from("tastemaker_credits")
      .upsert(
        {
          tastemaker_user_id: attribution.ownerUserId,
          actor_user_id: actorUserId,
          media_key: mediaKey,
          media_type: mediaType,
          source_type: attribution.sourceType,
          source_id: attribution.sourceId,
        },
        { onConflict: "actor_user_id,media_key", ignoreDuplicates: true },
      );

    if (error) {
      console.warn("Tastemaker credit write skipped:", error.message);
      return { credited: false, reason: "db_error" };
    }
    return { credited: true };
  } catch (err) {
    console.warn("Tastemaker credit unexpected error (non-blocking):", err);
    return { credited: false, reason: "exception" };
  }
}
