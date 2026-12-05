/** Client adapter to the existing public metadata endpoint, not a second resolver. */
interface ArtworkConnection {
  supabaseUrl: string;
  accessToken: string;
  fetcher?: typeof fetch;
}
const choices = new Map<string, { expires: number; value: Record<string, unknown> }>();
const pending = new Map<string, Promise<Record<string, unknown> | null>>();

export async function prepareBookArtwork<T extends Record<string, any>>(
  media: T, connection: ArtworkConnection,
): Promise<T> {
  const type = media.type || media.media_type || media.mediaType;
  const source = media.external_source || media.externalSource;
  const id = media.external_id || media.externalId;
  if (!/^books?$/i.test(type || "") ||
      !["googlebooks", "google_books", "openlibrary", "open_library"].includes(source) || !id) return media;
  if (media.artwork_resolution_version === 1 && media.artwork_status &&
      !["check-unavailable", "lookup-unavailable"].includes(media.artwork_status)) return media;
  const image = media.image || media.image_url || media.imageUrl || media.poster_url || media.artwork || "";
  const key = JSON.stringify([connection.supabaseUrl, source, id, image]);
  const cached = choices.get(key);
  let result = cached && cached.expires > Date.now() ? cached.value : null;
  if (!result) {
    let request = pending.get(key);
    if (!request) {
      request = (async () => {
        try {
          const query = new URLSearchParams({
            source, external_id: String(id), media_type: "book", artwork_only: "1", image_url: image,
          });
          const response = await (connection.fetcher || fetch)(
            `${connection.supabaseUrl}/functions/v1/get-media-details?${query}`,
            { headers: { Authorization: `Bearer ${connection.accessToken}` }, signal: AbortSignal.timeout(3500) },
          );
          if (!response.ok) return null;
          const body = await response.json();
          // Older deployed endpoints do not implement this contract: retain current art.
          if (body.artwork_resolution_version !== 1 || typeof body.artwork !== "string" ||
              typeof body.artwork_status !== "string") return null;
          if (body.artwork_status === "check-unavailable") return null;
          if (choices.size >= 100) choices.delete(choices.keys().next().value!);
          choices.set(key, { expires: Date.now() + (body.artwork_status === "lookup-unavailable" ? 15_000 : 60_000), value: body });
          return body;
        } catch { return null; }
      })();
      pending.set(key, request);
    }
    try { result = await request; } finally { pending.delete(key); }
  }
  if (!result) return media;
  // Replace all artwork aliases together so an empty verified result cannot
  // accidentally fall through to a rejected old alias. Never copy identity metadata.
  return {
    ...media, image: result.artwork, image_url: result.artwork, imageUrl: result.artwork,
    poster_url: result.artwork, artwork: result.artwork,
    artwork_status: result.artwork_status, artwork_resolution_version: 1,
  };
}
