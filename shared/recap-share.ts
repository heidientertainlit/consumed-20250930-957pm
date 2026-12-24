export const RECAP_BUCKET = "recap-shares";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Public image address for a shared recap, or null when the link is malformed. */
export function recapImageUrl(supabaseUrl: string, ownerId: string, shareId: string): string | null {
  if (!supabaseUrl || !UUID.test(ownerId) || !UUID.test(shareId)) return null;
  return `${supabaseUrl}/storage/v1/object/public/${RECAP_BUCKET}/${ownerId}/${shareId}.jpg`;
}
