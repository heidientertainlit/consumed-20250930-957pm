import { readBookResponse } from "./book-artwork-validation.ts";

/** Provider-derived metadata, never a canonical-media write or browser assertion. */
export interface BookEdition {
  title: string;
  authors: string[];
  language?: string;
  subtitle?: string;
  description?: string;
  isbns: string[];
  work_id?: string;
  images: string[];
  format?: string;
}
export const isBookSource = (value?: string | null) =>
  ["googlebooks", "google_books", "openlibrary", "open_library"].includes(value || "");
export const isBookType = (value?: string | null) => /^books?$/i.test(value || "");
export function exactLibraryCover(source?: string, id = ""): string {
  if (!["openlibrary", "open_library"].includes(source || "")) return "";
  const clean = id.replace(/^\/?books\//, "");
  if (/^OL\d+M$/.test(clean)) return `https://covers.openlibrary.org/b/olid/${clean}-L.jpg?default=false`;
  const number = clean.replace(/[-\s]/g, "");
  return /^(?:\d{13}|\d{9}[\dX])$/.test(number)
    ? `https://covers.openlibrary.org/b/isbn/${number}-L.jpg?default=false` : "";
}
const normalized = (value = "") => value.normalize("NFKC").toLowerCase()
  .replace(/<[^>]*>/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
const authorKey = (value: string) => normalized(value).split(" ").sort().join(" ");
const isbn = (value: unknown) => String(value || "").replace(/[-\s]/g, "");
const language = (value: string | undefined) =>
  ({ eng: "en", english: "en", fre: "fr", fra: "fr", french: "fr", spa: "es" }[value?.toLowerCase() || ""] || value?.toLowerCase() || "");

export function googleBookEdition(value: any): BookEdition {
  const info = value?.volumeInfo || {};
  return {
    title: info.title || "", subtitle: info.subtitle || "", authors: info.authors || [],
    language: language(info.language), description: info.description || "",
    isbns: (info.industryIdentifiers || [])
      .filter((id: any) => /^ISBN_(10|13)$/.test(id.type)).map((id: any) => isbn(id.identifier)),
    images: [...new Set([info.imageLinks?.thumbnail, info.imageLinks?.smallThumbnail]
      .filter(Boolean).map((url: string) => url.replace(/^http:/, "https:")))] as string[],
    format: info.printType || "",
  };
}

function libraryEdition(value: any, authorNames: string[] = []): BookEdition {
  return {
    title: value.title || "", subtitle: value.subtitle || "", authors: authorNames,
    isbns: [...(value.isbn_13 || []), ...(value.isbn_10 || [])].map(isbn),
    language: language(value.languages?.[0]?.key?.split("/").pop()),
    description: typeof value.description === "string" ? value.description : value.description?.value || "",
    work_id: value.works?.[0]?.key || (/\/works\/OL\d+W$/.test(value.key || "") ? value.key : undefined),
    format: value.physical_format || "",
    images: (value.covers || []).filter((id: unknown) => typeof id === "number" && id > 0).slice(0, 2)
      .map((id: number) => `https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false`),
  };
}

export function cleanBookQueryTitle(edition: BookEdition): string {
  const match = edition.title.match(/^(.*),\s*by\s+(.+)$/i);
  // Strip only a demonstrable author by-statement, not subtitles or volume labels.
  return match && edition.authors.some(author =>
    normalized(match[2]).startsWith(normalized(author))) ? match[1].trim() : edition.title;
}

export function nonBookEdition(edition: BookEdition): boolean {
  return /^(magazine|periodical)$/i.test(edition.format || "") ||
    edition.authors.some(author => /television (program|series)/i.test(author)) ||
    /\b(dvd|blu.?ray|stationery|boxed stationery)\b/i.test(`${edition.subtitle} ${edition.title} ${edition.format}`);
}

function kind(edition: BookEdition): string {
  const text = `${edition.title} ${edition.subtitle}`;
  if (/\b(study guide|summary|summaries|analysis of)\b/i.test(text)) return "guide";
  if (/\b(sample|excerpt|chapters? \d+[-–]\d+)\b/i.test(text)) return "sample";
  if (/\b(box set|boxed set|omnibus|collection of novels)\b/i.test(text)) return "bundle";
  if (/\b(graphic novel|manga|abridged|condensed|dramatized|dramatised|adaptation)\b/i.test(text)) return "adaptation";
  return "book";
}

function storyEvidence(original: BookEdition, candidate: BookEdition): boolean {
  const stop = new Set("about after again also been before being between book books could edition first from have into more most novel only other over read reading story than that their them then there these they this through what when where which while will with would your".split(" "));
  const words = (text = "") => new Set(normalized(text).split(" ").filter(word => word.length >= 5 && !stop.has(word)));
  const a = words(original.description), b = words(candidate.description);
  if (a.size >= 8 && b.size >= 8 && [...a].filter(word => b.has(word)).length >= 5) return true;
  // Old catalog bylines can independently corroborate the alternate's coauthors.
  const byline = original.title.match(/,\s*by\s+(.+)$/i)?.[1];
  const extras = candidate.authors.filter(author => !original.authors.some(a => authorKey(a) === authorKey(author)));
  const extraWords = words(extras.join(" "));
  return !!byline && extras.length > 0 && extraWords.size >= 2 &&
    [...extraWords].every(word => words(byline).has(word));
}

/** Hard contradictions veto even an ISBN hit. Broad title matching alone never authorizes art. */
export function sameBookEdition(original: BookEdition, candidate: BookEdition): boolean {
  if (!original.title || !candidate.title || nonBookEdition(original) || nonBookEdition(candidate)) return false;
  if (normalized(cleanBookQueryTitle(original)) !== normalized(cleanBookQueryTitle(candidate))) return false;
  if (kind(original) !== kind(candidate)) return false;
  const volume = (edition: BookEdition) => normalized(`${edition.title} ${edition.subtitle || ""}`)
    .match(/\b(?:volume|vol|book|part)\s+(?:\d+|[ivx]+)\b/)?.[0] || "";
  if (volume(original) !== volume(candidate)) return false;
  if (original.subtitle && candidate.subtitle &&
      normalized(original.subtitle) !== normalized(candidate.subtitle)) return false;
  if (original.language && candidate.language && language(original.language) !== language(candidate.language)) return false;
  const authorsMatch = original.authors.some(a => candidate.authors.some(b => authorKey(a) === authorKey(b)));
  if (original.authors.length && candidate.authors.length && !authorsMatch) return false;
  const linked = original.isbns.some(id => candidate.isbns.includes(id)) ||
    (!!original.work_id && original.work_id === candidate.work_id);
  if (linked) return true;
  return authorsMatch && !!original.language && !!candidate.language && storyEvidence(original, candidate);
}

export interface BookLookupOptions { fetcher: typeof fetch; googleBooksKey?: string }
async function json(url: string, options: BookLookupOptions): Promise<any | null> {
  const response = await options.fetcher(url, { redirect: "error" });
  if (!response.ok) { await response.body?.cancel(); return null; }
  return JSON.parse(new TextDecoder().decode(await readBookResponse(response, 750_000)));
}
function googleUrl(path: string, options: BookLookupOptions, params = new URLSearchParams()) {
  if (options.googleBooksKey) params.set("key", options.googleBooksKey);
  return `https://www.googleapis.com/books/v1/${path}?${params}`;
}

export async function originalBookEdition(
  source: string, id: string, options: BookLookupOptions,
): Promise<BookEdition | null> {
  if (source === "googlebooks" || source === "google_books") {
    const value = await json(googleUrl(`volumes/${encodeURIComponent(id)}`, options), options);
    return value?.id === id ? googleBookEdition(value) : null;
  }
  const cleanId = id.replace(/^\/?(works|books)\//, "");
  const numeric = /^\d{13}$|^\d{9}[\dX]$/.test(isbn(cleanId));
  const work = /^OL\d+W$/.test(cleanId), edition = /^OL\d+M$/.test(cleanId);
  if (!numeric && !work && !edition) return null;
  const path = numeric ? `isbn/${isbn(cleanId)}` : `${work ? "works" : "books"}/${cleanId}`;
  const value = await json(`https://openlibrary.org/${path}.json`, options);
  if (!value) return null;
  if (numeric && ![...(value.isbn_13 || []), ...(value.isbn_10 || [])].map(isbn).includes(isbn(cleanId))) return null;
  if (!numeric && value.key !== `/${path}`) return null;
  const authorId = (value.authors?.[0]?.author?.key || value.authors?.[0]?.key || "");
  const author = /^\/authors\/OL\d+A$/.test(authorId)
    ? await json(`https://openlibrary.org${authorId}.json`, options) : null;
  return libraryEdition(value, author?.name ? [author.name] : []);
}

/** Lookup only: the existing resolver owns validation, priority, caching, and the final choice. */
export async function alternateBookEditions(
  original: BookEdition, options: BookLookupOptions, provider: "googlebooks" | "openlibrary" = "googlebooks",
): Promise<BookEdition[]> {
  if (!original.authors.length || !original.language || nonBookEdition(original)) return [];
  const title = cleanBookQueryTitle(original);
  const q = `intitle:"${title.replace(/"/g, "")}" inauthor:"${original.authors[0].replace(/"/g, "")}"`;
  if (provider === "googlebooks") {
    const google = await json(googleUrl("volumes", options,
      new URLSearchParams({ q, maxResults: "8", printType: "books" })), options);
    return (google?.items || []).map(googleBookEdition).filter((candidate: BookEdition) =>
      sameBookEdition(original, candidate));
  }
  const library = await json(`https://openlibrary.org/search.json?${new URLSearchParams({
      title, author: original.authors[0], lang: original.language, limit: "3",
      fields: "key,title,author_name,cover_edition_key,first_sentence",
    })}`, options);
  const editions: BookEdition[] = [];
  for (const doc of (library?.docs || []).slice(0, 2)) {
    // Work-level cover_i and language/isbn arrays do not identify the pictured edition.
    if (!/^OL\d+M$/.test(doc.cover_edition_key || "")) continue;
    const raw = await json(`https://openlibrary.org/books/${doc.cover_edition_key}.json`, options);
    if (!raw?.works?.some((work: any) => work.key === doc.key)) continue;
    if (raw.languages?.length !== 1) continue;
    const candidate = libraryEdition(raw, doc.author_name || []);
    if (!candidate.description) candidate.description = doc.first_sentence?.join(" ") || "";
    if (sameBookEdition(original, candidate)) editions.push(candidate);
  }
  return editions;
}
