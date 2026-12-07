import { isTemporaryBookArtwork } from "../../../shared/book-artwork-policy";

/** Client adapter to the existing public metadata endpoint, not a second resolver. */
interface ArtworkConnection {
  supabaseUrl: string;
  accessToken: string;
  fetcher?: typeof fetch;
  display?: boolean;
}
const choices = new Map<string, { expires: number; value: Record<string, unknown> | null }>();
const pending = new Map<string, Promise<Record<string, unknown> | null>>();

/** Only Google book image references are eligible for automatic display checks.
 * This is not a catalog matcher: the server still validates bytes and editions.
 * Empty artwork and unrelated images deliberately do not enter this path.
 */
export function googlePosterReference(src: unknown) {
  if (typeof src !== "string" || !src) return null;
  try {
    const url = new URL(src);
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !["books.google.com", "books.googleusercontent.com"].includes(url.hostname) ||
        !/^\/books\/(?:publisher\/)?content$/.test(url.pathname)) return null;
    const id = url.searchParams.get("id");
    return id && /^[\w-]{1,128}$/.test(id)
      ? { type: "book", external_source: "googlebooks", external_id: id, image: src }
      : null;
  } catch { return null; }
}

/** Read the existing resolver cache without starting any work. Already checked
 * covers can render immediately on remount instead of flashing a loading cover.
 * A null cache value is an unavailable check, never a verified image decision.
 */
export function cachedGooglePosterArtwork(src: unknown, supabaseUrl: string): { image: string } | null {
  const media = googlePosterReference(src);
  if (!media) return null;
  const key = JSON.stringify([supabaseUrl, media.external_source, media.external_id, media.image]);
  const cached = choices.get(key);
  const result = cached && cached.expires > Date.now() ? cached.value : null;
  return result?.artwork_resolution_version === 1 && typeof result.artwork === "string"
    ? { image: result.artwork } : null;
}

// Display work must never block the main search/feed request or selected-media actions.
let visibleRequests = 0;
const visibleQueue: Array<() => void> = [];
export function queueVisibleBookArtwork<T>(work: () => Promise<T>): Promise<T | undefined> {
  if (visibleQueue.length >= 64) return Promise.resolve(undefined);
  return new Promise((resolve, reject) => {
    const run = () => {
      visibleRequests++;
      Promise.resolve().then(work).then(resolve, reject).finally(() => {
        visibleRequests--;
        visibleQueue.shift()?.();
      });
    };
    if (visibleRequests < 2) run(); else visibleQueue.push(run);
  });
}

export async function prepareBookArtwork<T extends Record<string, any>>(
  media: T, connection: ArtworkConnection,
): Promise<T> {
  const type = media.type || media.media_type || media.mediaType;
  const source = media.external_source || media.externalSource;
  const id = media.external_id || media.externalId;
  if (!/^books?$/i.test(type || "")) return media;
  const imageFields = ["image", "image_url", "imageUrl", "poster_url", "artwork", "fallback_image_url"];
  if (imageFields.some(field => isTemporaryBookArtwork(media[field]))) {
    const cleaned: Record<string, any> = { ...media };
    for (const field of imageFields) if (isTemporaryBookArtwork(cleaned[field])) cleaned[field] = "";
    delete cleaned.artwork_resolution_version;
    delete cleaned.artwork_status;
    media = cleaned as T;
  }
  if (!["googlebooks", "google_books", "openlibrary", "open_library"].includes(source) || !id) return media;
  if (media.artwork_resolution_version === 1 && media.artwork_status &&
      !["check-unavailable", "lookup-unavailable"].includes(media.artwork_status)) return media;
  const image = media.image || media.image_url || media.imageUrl || media.poster_url || media.artwork || "";
  const key = JSON.stringify([connection.supabaseUrl, source, id, image]);
  const cached = choices.get(key);
  if (cached && cached.expires > Date.now() && cached.value === null) return media;
  let result = cached && cached.expires > Date.now() ? cached.value : null;
  if (!result) {
    let request = pending.get(key);
    if (!request) {
      request = (async () => {
        const unavailable = () => {
          if (choices.size >= 100) choices.delete(choices.keys().next().value!);
          choices.set(key, { expires: Date.now() + 15_000, value: null });
          return null;
        };
        try {
          const query = new URLSearchParams({
            source, external_id: String(id), media_type: "book", artwork_only: "1", image_url: image,
          });
          if (connection.display) query.set("artwork_display", "1");
          const response = await (connection.fetcher || fetch)(
            `${connection.supabaseUrl}/functions/v1/get-media-details?${query}`,
            { headers: { Authorization: `Bearer ${connection.accessToken}` },
              signal: AbortSignal.timeout(connection.display ? 6500 : 3500) },
          );
          if (!response.ok) return unavailable();
          const body = await response.json();
          // Older deployed endpoints do not implement this contract: retain current art.
          if (body.artwork_resolution_version !== 1 || typeof body.artwork !== "string" ||
              typeof body.artwork_status !== "string") return unavailable();
          if (isTemporaryBookArtwork(body.artwork)) return unavailable();
          if (body.artwork_status === "check-unavailable") return unavailable();
          if (choices.size >= 100) choices.delete(choices.keys().next().value!);
          const ttl = body.artwork_status === "lookup-unavailable" ? 15_000 :
            ["usable", "replaced"].includes(body.artwork_status) ? 3_600_000 : 60_000;
          choices.set(key, { expires: Date.now() + ttl, value: body });
          return body;
        } catch { return unavailable(); }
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
