/** Image-body checks for the existing book resolver. No database or AI access. */
export const GOOGLE_BOOK_DEFAULT_HASHES = new Set([
  "e3f8c414b288cbdf4e6d1e00eb6d3826157d10a5b5628b9318f726ea490eca12",
  "3efa8c43e5b4348f303a528c81adf435f0111ea752fe9f0f6241478b60987fa6",
  "3abd7c366bd89e9e5e2fb472424b1245aacc948a34a751abca63381067628585",
]);

export type BookImageState = "image" | "placeholder" | "missing" | "unavailable" | "external";
export const BOOK_IMAGE_MAX_BYTES = 1_500_000;

export function providerImageUrl(value: string): URL | null {
  try {
    const url = new URL(value.replace(/^http:/, "https:"));
    const google = url.hostname === "books.google.com" ||
      url.hostname === "books.googleusercontent.com" || url.hostname.endsWith(".googleusercontent.com");
    const library = url.hostname === "covers.openlibrary.org";
    if (url.protocol !== "https:" || url.port || url.username || url.password || (!google && !library)) return null;
    if (url.hostname === "books.google.com" && !/^\/books\/(?:publisher\/)?content$/.test(url.pathname)) return null;
    if (library) url.searchParams.set("default", "false");
    return url;
  } catch { return null; }
}

/** A small, bounded reader shared by metadata and image lookups. */
export async function readBookResponse(response: Response, limit = BOOK_IMAGE_MAX_BYTES): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length"));
  if (declared > limit) {
    await response.body?.cancel();
    throw new Error("Book response exceeds size limit");
  }
  if (!response.body) throw new Error("Empty book response");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.byteLength;
      if (length > limit) throw new Error("Book response exceeds size limit");
      chunks.push(next.value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return body;
}

export async function bookImageHash(body: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", body);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function inspectBookImageBytes(body: Uint8Array): Promise<BookImageState> {
  if (GOOGLE_BOOK_DEFAULT_HASHES.has(await bookImageHash(body))) return "placeholder";
  // Check the actual container, not content-type alone. No small/grayscale rejection.
  const png = body.length >= 45 && body[0] === 137 && body[1] === 80 && body[2] === 78 &&
    body[3] === 71 && body[4] === 13 && body[5] === 10 && body[6] === 26 && body[7] === 10 &&
    new TextDecoder().decode(body.subarray(-8, -4)) === "IEND";
  const jpeg = body.length >= 4 && body[0] === 255 && body[1] === 216 &&
    body[body.length - 2] === 255 && body[body.length - 1] === 217;
  const webp = body.length >= 16 && new TextDecoder().decode(body.subarray(0, 4)) === "RIFF" &&
    new TextDecoder().decode(body.subarray(8, 12)) === "WEBP";
  return png || jpeg || webp ? "image" : "unavailable";
}

export async function inspectProviderBookImage(value: string, fetcher: typeof fetch): Promise<BookImageState> {
  if (!value) return "missing";
  let url = providerImageUrl(value);
  if (!url) return "external"; // Preserve unrelated/custom art; never fetch arbitrary caller URLs.
  try {
    for (let redirects = 0; redirects <= 2; redirects++) {
      const response = await fetcher(url.toString(), { redirect: "manual" });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        url = location ? providerImageUrl(new URL(location, url).toString()) : null;
        if (!url) return "unavailable";
        continue;
      }
      if (response.status === 404 || response.status === 410) {
        await response.body?.cancel();
        return "missing";
      }
      if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
        await response.body?.cancel();
        return "unavailable";
      }
      return await inspectBookImageBytes(await readBookResponse(response));
    }
  } catch { /* Availability failure is not proof of a placeholder. */ }
  return "unavailable";
}
