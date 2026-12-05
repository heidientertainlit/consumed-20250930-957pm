// Community title relationships. Never changes tracking, Top 5, DNA or ranking.
export const PAIRING_PILOT = { source: "tmdb", externalId: "244447", type: "tv" } as const;
export type PairingIdentity = { source: string; externalId: string; type: string };
export type PairingSubmission = {
  id: string;
  suggested_title: string;
  suggested_media_type: string;
  suggested_external_source: string;
  suggested_external_id: string;
  is_public?: boolean;
};
export type PairingCommunityItem = {
  title: string;
  type: string;
  poster_url: string;
  external_source: string;
  external_id: string;
  canonical_media_id?: string | null;
  aliases?: PairingIdentity[];
};
export type PairingSnapshot = { suggestions: PairingSubmission[]; community: PairingCommunityItem[] };
export type PairingAction = {
  action: "list" | "submit" | "publish" | "remove" | "community";
  source: PairingIdentity;
  target?: PairingIdentity;
};
export function isPairingPilot(identity: PairingIdentity): boolean {
  return identity.source === PAIRING_PILOT.source &&
    identity.externalId === PAIRING_PILOT.externalId && identity.type === PAIRING_PILOT.type;
}
export function pairingTarget(value: unknown): PairingIdentity {
  const v = value as PairingIdentity | null;
  if (!v || typeof v.source !== "string" || typeof v.externalId !== "string" || typeof v.type !== "string")
    throw new Error("Choose a catalog title.");
  const aliases: Record<string, string> = { open_library: "openlibrary", google_books: "googlebooks" };
  const source = aliases[v.source] || v.source;
  const externalId = source === "openlibrary" ? v.externalId.replace(/^\/?works\//, "")
    : source === "spotify" ? v.externalId.replace(/^spotify_/, "") : v.externalId;
  const type = v.type;
  const valid = source === "tmdb" ? ["movie", "tv"].includes(type) && /^\d{1,12}$/.test(externalId)
    : source === "googlebooks" ? type === "book" && /^[\w-]{1,100}$/.test(externalId)
    : source === "openlibrary" ? type === "book" && /^OL\d+W$/.test(externalId)
    : source === "itunes" ? ["music", "podcast"].includes(type) && /^\d{1,20}$/.test(externalId)
    : source === "spotify" ? ["music", "podcast"].includes(type) &&
      /^[A-Za-z0-9]{22}$/.test(externalId)
    : source === "youtube" ? type === "youtube" &&
      /^(?:UC[\w-]{22}|[\w-]{11}|@[\w.-]{3,30})$/.test(externalId) : false;
  if (!valid) throw new Error("This catalog item cannot be suggested yet. Choose another result.");
  const target = { source, externalId, type };
  return target;
}
export function supportsMediaPairings(identity: PairingIdentity): boolean {
  try { pairingTarget(identity); return true; } catch { return false; }
}
