import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";
import { googleBookEdition, sameBookEdition } from "./book-cover-candidates";
import { isAllowedCatalogVideo } from "./catalog-content-safety";
import { createCatalogVideoGate } from "./catalog-video-classification";
import { mediaPopularityBonus, mediaRecencyBonus, orderMediaSearchResults } from "./media-search-ranking";

const title = "This Book Made Me Think of You";
const story = "Tilly Nightingale receives a birthday present from her husband Joe. Alfie explains twelve carefully chosen books with handwritten letters.";
const image = "https://books.google.com/books/publisher/content?id=fixture-donor";
const original = { id: "fixture-original", volumeInfo: { title, authors: ["Libby Page"],
  language: "en", description: story,
  industryIdentifiers: [{ type: "ISBN_13", identifier: "9781420533804" }] } };
const alternate = { id: "fixture-donor", volumeInfo: { ...original.volumeInfo,
  industryIdentifiers: [{ type: "ISBN_13", identifier: "9798217186990" }],
  imageLinks: { thumbnail: image } } };
const source = readFileSync(new URL("../media-search/index.ts", import.meta.url), "utf8")
  .replace(/^import .*;\r?$/gm, "");
const code = transformSync(source, { loader: "ts", format: "cjs" }).code;

async function search(donor: any, first: any = original) {
  let handler!: (request: Request) => Promise<Response>;
  const requests: URL[] = [];
  const fetcher: typeof fetch = async input => {
    const url = new URL(String(input)); requests.push(url);
    if (url.hostname === "www.googleapis.com" && url.pathname === "/books/v1/volumes") {
      return Response.json({ items: [first, donor] });
    }
    if (url.hostname === "openlibrary.org" && url.pathname === "/search.json") return Response.json({ docs: [] });
    throw Error(`Unexpected provider/image/AI lookup: ${url.hostname}${url.pathname}`);
  };
  const bindings = {
    serve: (fn: typeof handler) => { handler = fn; },
    createClient: () => { throw Error("Unexpected database access"); },
    resolveCanonicalMedia: () => { throw Error("Unexpected identity write"); },
    Deno: { env: { get: (key: string) => key === "GOOGLE_BOOKS_API_KEY" ? "fixture" : undefined } },
    fetch: fetcher, EdgeRuntime: { waitUntil() {} },
    console: { log() {}, warn() {}, error() {} },
    googleBookEdition, sameBookEdition, isAllowedCatalogVideo,
    createCatalogVideoGate: (config: Parameters<typeof createCatalogVideoGate>[0]) =>
      createCatalogVideoGate({ ...config, fetcher }),
    mediaPopularityBonus, mediaRecencyBonus, orderMediaSearchResults,
  };
  new Function(...Object.keys(bindings), code)(...Object.values(bindings));
  const response = await handler(new Request("https://fixture.invalid/functions/v1/media-search", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: title, type: "book", include_book_series: false }),
  }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(requests.length, 3, "Only the existing two Google searches and parallel library search");
  assert.ok(requests.every(url => !url.pathname.includes("content") && !url.hostname.includes("openai")));
  // Preserve the handler's pre-existing media-word normalization: "Book" is
  // removed from the provider query. This artwork change must not alter it.
  const existingQuery = "This Made Me Think of You";
  assert.deepEqual(requests.filter(url => url.hostname === "www.googleapis.com")
    .map(url => url.searchParams.get("q")).sort(), [existingQuery, `intitle:${existingQuery}`].sort());
  return body.results as Record<string, any>[];
}

test("real search handler borrows verified same-story artwork without changing the chosen edition", async () => {
  const results = await search(alternate);
  const result = results.find(row => row.external_id === original.id)!;
  assert.ok(result);
  assert.equal(result.image_url, image);
  assert.equal(result.image, image);
  assert.equal(result.poster_url, image);
  assert.equal(result.creator, "Libby Page");
  assert.equal(result.external_source, "googlebooks");
  assert.deepEqual(result.isbn_identifiers, ["9781420533804"]);
  assert.ok(!JSON.stringify(results).includes("artworkEditions"), "Internal evidence is not a public response field");
});

for (const [label, override] of [
  ["another author", { authors: ["Another Author"] }],
  ["another language", { language: "fr" }],
  ["another volume", { subtitle: "Book 2" }],
  ["a guide instead of the novel", { subtitle: "Study Guide" }],
  ["insufficient story evidence", { description: "" }],
] as const) {
  test(`real search handler does not borrow a cover with ${label}`, async () => {
    const results = await search({ ...alternate, volumeInfo: { ...alternate.volumeInfo, ...override } });
    const result = results.find(row => row.external_id === original.id)!;
    assert.equal(result.poster_url, "");
    assert.equal(result.image_url, "");
    assert.equal(result.external_id, original.id);
  });
}

test("unknown-author results cannot obtain another book's artwork from title coincidence", async () => {
  const results = await search(alternate, { ...original, volumeInfo: { ...original.volumeInfo, authors: [] } });
  assert.equal(results.find(row => row.external_id === original.id)!.image_url, "");
});

test("a confirmed ISBN match can supply artwork without requiring a long description", async () => {
  const results = await search({ ...alternate, volumeInfo: { ...alternate.volumeInfo,
    description: "", industryIdentifiers: original.volumeInfo.industryIdentifiers } });
  assert.equal(results.find(row => row.external_id === original.id)!.image_url, image);
});

test("artwork acceptance does not change result ordering or any non-image result fields", async () => {
  const accepted = await search(alternate);
  const rejected = await search({ ...alternate, volumeInfo: { ...alternate.volumeInfo, language: "fr" } });
  const identity = (rows: Record<string, any>[]) => rows.map(row => {
    const { poster_url, image, image_url, ...rest } = row;
    return rest;
  });
  assert.deepEqual(identity(accepted), identity(rejected));
});
