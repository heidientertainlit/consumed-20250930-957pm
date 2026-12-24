import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";
import { googleBookEdition, sameBookEdition } from "./book-cover-candidates";
import { isAllowedCatalogVideo } from "./catalog-content-safety";
import { createCatalogVideoGate } from "./catalog-video-classification";
import { mediaPopularityBonus, mediaRecencyBonus, orderMediaSearchResults } from "./media-search-ranking";

const source = readFileSync(new URL("../media-search/index.ts", import.meta.url), "utf8")
  .replace(/^import .*;\r?$/gm, "");
const code = transformSync(source, { loader: "ts", format: "cjs" }).code;

async function runBookSearch(query: string, gbItems: any[], olDocs: any[] = []) {
  let handler!: (request: Request) => Promise<Response>;
  const requestUrls: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input));
    requestUrls.push(url.toString());
    if (url.hostname === "www.googleapis.com" && url.pathname === "/books/v1/volumes") {
      return Response.json({ items: gbItems });
    }
    if (url.hostname === "openlibrary.org" && url.pathname === "/search.json") {
      return Response.json({ docs: olDocs });
    }
    throw Error(`Unexpected fetch: ${url.toString()}`);
  };

  const bindings = {
    serve: (fn: typeof handler) => { handler = fn; },
    createClient: () => { throw Error("Unexpected database access"); },
    resolveCanonicalMedia: () => { throw Error("Unexpected identity write"); },
    Deno: { env: { get: (key: string) => key === "GOOGLE_BOOKS_API_KEY" ? "fixture" : undefined } },
    fetch: fetcher,
    EdgeRuntime: { waitUntil() {} },
    console: { log() {}, warn() {}, error() {} },
    googleBookEdition,
    sameBookEdition,
    isAllowedCatalogVideo,
    createCatalogVideoGate: (config: Parameters<typeof createCatalogVideoGate>[0]) =>
      createCatalogVideoGate({ ...config, fetcher }),
    mediaPopularityBonus,
    mediaRecencyBonus,
    orderMediaSearchResults,
  };

  new Function(...Object.keys(bindings), code)(...Object.values(bindings));
  const response = await handler(new Request("https://fixture.invalid/functions/v1/media-search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, type: "book", include_book_series: false }),
  }));
  assert.equal(response.status, 200);
  const body = await response.json();
  return { results: body.results as any[], requestUrls };
}

test("prefers English edition over an earlier explicitly non-English equivalent edition of the same book", async () => {
  const { results, requestUrls } = await runBookSearch("The Bodyguard", [
    {
      id: "dutch-bodyguard",
      volumeInfo: {
        title: "The Bodyguard",
        authors: ["Katherine Center"],
        language: "nl",
        description: "Hannah Brooks ziet eruit als een onschuldige kleuterjuf.",
        imageLinks: { thumbnail: "https://books.google.com/books/content?id=dutch-bodyguard" },
      },
    },
    {
      id: "english-bodyguard",
      volumeInfo: {
        title: "The Bodyguard",
        authors: ["Katherine Center"],
        language: "en",
        description: "Hannah Brooks looks more like a kindergarten teacher than somebody who could kill you.",
        imageLinks: { thumbnail: "https://books.google.com/books/content?id=english-bodyguard" },
      },
    },
  ]);

  assert.equal(results.length, 1);
  assert.equal(results[0].external_id, "english-bodyguard");
  assert.equal(results[0].title, "The Bodyguard");
  assert.ok(requestUrls.every((u) => !u.includes("langRestrict")), "API request URLs remain unchanged");
});

test("keeps unknown/missing language edition without penalty when it appears first", async () => {
  const { results } = await runBookSearch("The Bodyguard", [
    {
      id: "untagged-bodyguard",
      volumeInfo: {
        title: "The Bodyguard",
        authors: ["Katherine Center"],
        description: "Untagged primary edition.",
        imageLinks: { thumbnail: "https://books.google.com/books/content?id=untagged-bodyguard" },
      },
    },
    {
      id: "english-bodyguard",
      volumeInfo: {
        title: "The Bodyguard",
        authors: ["Katherine Center"],
        language: "en",
        description: "English edition.",
        imageLinks: { thumbnail: "https://books.google.com/books/content?id=english-bodyguard" },
      },
    },
  ]);

  assert.equal(results.length, 1);
  assert.equal(results[0].external_id, "untagged-bodyguard");
});

test("does not exclude an explicitly non-English book when no equivalent English edition exists", async () => {
  const { results } = await runBookSearch("Der Vorleser", [
    {
      id: "german-only",
      volumeInfo: {
        title: "Der Vorleser",
        authors: ["Bernhard Schlink"],
        language: "de",
        description: "Roman.",
        imageLinks: { thumbnail: "https://books.google.com/books/content?id=german-only" },
      },
    },
  ]);

  assert.equal(results.length, 1);
  assert.equal(results[0].external_id, "german-only");
});

test("does not let a less relevant English book outrank a more relevant exact-title non-English book", async () => {
  const { results } = await runBookSearch("Der Vorleser", [
    {
      id: "german-exact",
      volumeInfo: {
        title: "Der Vorleser",
        authors: ["Bernhard Schlink"],
        language: "de",
        ratingsCount: 120,
        description: "Exact-title German novel.",
      },
    },
    {
      id: "english-partial",
      volumeInfo: {
        title: "Der Vorleser Study Notes and Essays",
        authors: ["Random Author"],
        language: "en",
        ratingsCount: 500,
        description: "Partial-title English companion.",
      },
    },
  ]);

  assert.equal(results[0].external_id, "german-exact");
  assert.equal(results[1].external_id, "english-partial");
});

test("prefers English edition when non-English equivalent omits leading article (Bodyguard nl vs The Bodyguard en)", async () => {
  const { results } = await runBookSearch("The Bodyguard Katherine Center", [
    {
      id: "vGM1EQAAQBAJ",
      volumeInfo: {
        title: "Bodyguard",
        authors: ["Katherine Center"],
        language: "nl",
        description: "Binnenkort verfilmd op Netflix als Guarding Stars.",
        imageLinks: { thumbnail: "https://books.google.com/books/content?id=vGM1EQAAQBAJ" },
      },
    },
    {
      id: "f609EAAAQBAJ",
      volumeInfo: {
        title: "The Bodyguard",
        authors: ["Katherine Center"],
        language: "en",
        description: "Now streaming on Netflix: Guarding Stars, the Netflix adaptation of The Bodyguard.",
        imageLinks: { thumbnail: "https://books.google.com/books/content?id=f609EAAAQBAJ" },
      },
    },
  ]);

  assert.equal(results.length, 1);
  assert.equal(results[0].external_id, "f609EAAAQBAJ");
  assert.equal(results[0].title, "The Bodyguard");
});

test("does not merge two English books that differ only by a leading article", async () => {
  const { results } = await runBookSearch("The Bodyguard", [
    {
      id: "en-no-article",
      volumeInfo: {
        title: "Bodyguard",
        authors: ["Katherine Center"],
        language: "en",
        description: "English book without article.",
      },
    },
    {
      id: "en-with-article",
      volumeInfo: {
        title: "The Bodyguard",
        authors: ["Katherine Center"],
        language: "en",
        description: "English book with article.",
      },
    },
  ]);

  assert.equal(results.length, 2);
});

test("keeps both books when different authors share the same title (Sandra Madden vs Katherine Center)", async () => {
  const { results } = await runBookSearch("The Bodyguard", [
    {
      id: "AvEBjNtdDY8C",
      volumeInfo: {
        title: "The Bodyguard",
        authors: ["Sandra Madden"],
        language: "en",
        publishedDate: "1998-07",
        description: "Older book by Sandra Madden.",
      },
    },
    {
      id: "f609EAAAQBAJ",
      volumeInfo: {
        title: "The Bodyguard",
        authors: ["Katherine Center"],
        language: "en",
        publishedDate: "2022-07-19",
        description: "Novel by Katherine Center.",
      },
    },
  ]);

  assert.equal(results.length, 2);
  assert.deepEqual(
    results.map((r) => r.external_id).sort(),
    ["AvEBjNtdDY8C", "f609EAAAQBAJ"],
  );
});

test("keeps both and does not swap across different authors who happen to share a title", async () => {
  const { results } = await runBookSearch("The Bodyguard", [
    {
      id: "dutch-author-a",
      volumeInfo: {
        title: "The Bodyguard",
        authors: ["Author A"],
        language: "nl",
        description: "Book by Author A.",
      },
    },
    {
      id: "english-author-b",
      volumeInfo: {
        title: "The Bodyguard",
        authors: ["Author B"],
        language: "en",
        description: "Different book by Author B.",
      },
    },
  ]);

  assert.equal(results.length, 2);
  assert.deepEqual(
    results.map((r) => r.external_id).sort(),
    ["dutch-author-a", "english-author-b"],
  );
});

const copy = (id: string, cover: boolean, language = "en", extra: Record<string, string> = {}) => ({
  id,
  volumeInfo: {
    title: "The Correspondent",
    authors: ["Virginia Evans"],
    language,
    ...(cover ? { description: "A novel in letters.", imageLinks: { thumbnail: `https://books.google.com/books/content?id=${id}` } } : {}),
    ...extra,
  },
});

test("a full copy replaces an earlier bare entry of the same title and author", async () => {
  const { results } = await runBookSearch("The Correspondent", [copy("empty", false), copy("covered", true)]);

  assert.equal(results.length, 1);
  assert.equal(results[0].external_id, "covered");
  assert.ok(results[0].poster_url);
});

test("keeps the first copy when it already has a cover", async () => {
  const { results } = await runBookSearch("The Correspondent", [copy("first", true), copy("second", true)]);

  assert.equal(results.length, 1);
  assert.equal(results[0].external_id, "first");
});

test("does not swap a coverless copy for a covered non-English one", async () => {
  const { results } = await runBookSearch("The Correspondent", [copy("empty", false), copy("french", true, "fr")]);

  assert.equal(results.length, 1);
  assert.equal(results[0].external_id, "empty");
});

for (const [label, bare, other] of [
  ["a study guide", {}, { subtitle: "Study Guide" }],
  ["another volume", {}, { subtitle: "Book 2" }],
  ["a copy when the first one has a description", { description: "Its own story." }, {}],
] as const) {
  test(`does not swap in ${label}`, async () => {
    const { results } = await runBookSearch("The Correspondent", [
      copy("empty", false, "en", bare), copy("covered", true, "en", other),
    ]);

    assert.equal(results[0].external_id, "empty");
  });
}
