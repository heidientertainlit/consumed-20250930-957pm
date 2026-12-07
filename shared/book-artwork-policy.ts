/** Local display images are not durable provider artwork, even if a caller
 * supplies them as an otherwise valid book's image. Never fetch these URLs.
 */
export function isTemporaryBookArtwork(value: unknown): boolean {
  return typeof value === "string" && /^\s*(?:data|blob):/i.test(value);
}
