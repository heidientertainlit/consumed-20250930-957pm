import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";
import { resolveBookCover, type CoverCache } from "./book-cover-quality";
import { isBookType } from "./book-cover-candidates";
import { isValidRating } from "./rating";
import { systemListTitle } from "./system-lists";
import { mediaScopeToPostColumns } from "./media-scope";
import { createBookTitleCover } from "../../../client/src/lib/book-title-cover";

const title = "Faking Christmas", author = "Cindy Steel";
const generated = createBookTitleCover(title, author);
const realImage = "https://books.google.com/books/content?id=fixture-real-cover";
const png = Uint8Array.from(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=", "base64"));
const userId = "00000000-0000-4000-8000-000000000001";
const listId = "00000000-0000-4000-8000-000000000002";
const canonicalId = "00000000-0000-4000-8000-000000000003";
type Write = { table: string; action: string; payload: Record<string, any> };

/** Run complete production request handlers. Only auth, DB and network are
 * isolated; no SDK, credentials, production user or external request is used.
 */
function writer(name: string, options: {
  existing?: boolean; concurrentInsert?: boolean; authenticated?: boolean;
} = {}) {
  let handler!: (request: Request) => Promise<Response>;
  const writes: Write[] = [], requests: string[] = [];
  const list = { id: listId, title: "Want To", is_default: true, user_id: userId };
  const existing = { id: "existing-item", list_id: listId, user_id: userId,
    canonical_media_id: canonicalId, image_url: realImage, progress: 27, notes: "Keep my notes" };
  const cacheValues = new Map();
  const cache: CoverCache = {
    async get(key) { return cacheValues.get(key); },
    async set(key, value) { cacheValues.set(key, value); },
  };
  const fetcher: typeof fetch = async input => {
    const url = String(input); requests.push(url);
    if (url === realImage) return new Response(png, { headers: { "content-type": "image/png" } });
    if (url.startsWith("https://www.googleapis.com/books/v1/") ||
        url.startsWith("https://openlibrary.org/")) return Response.json({}, { status: 404 });
    if (url.startsWith("https://fixture.invalid/functions/v1/")) return Response.json({});
    throw new Error(`Unexpected isolated request: ${url}`);
  };
  function query(table: string) {
    let action = "read", payload: Record<string, any> = {};
    let executed = false, result: any;
    const execute = (single: boolean) => {
      if (executed) return result;
      executed = true;
      if (action !== "read") {
        writes.push({ table, action, payload: structuredClone(payload) });
        const row = { id: `${table}-saved`, ...payload };
        result = { data: action === "upsert" && table === "list_items" && (options.existing || options.concurrentInsert)
          ? { ...existing, ...row } : single ? row : [row], error: null };
      } else {
        const row = table === "users" ? { id: userId, email: "fixture@example.invalid", user_name: "fixture" }
          : table === "lists" ? list : table === "list_items" && options.existing ? existing : null;
        result = { data: single ? row : row ? [row] : [], error: null };
      }
      return result;
    };
    const chain: any = {
      select() { return chain; },
      insert(value: any) { action = "insert"; payload = value; return chain; },
      upsert(value: any) { action = "upsert"; payload = value; return chain; },
      update(value: any) { action = "update"; payload = value; return chain; },
      delete() { action = "delete"; return chain; },
      single: async () => execute(true),
      maybeSingle: async () => execute(true),
      then: (resolve: any, reject: any) => Promise.resolve(execute(false)).then(resolve, reject),
    };
    for (const method of ["eq", "neq", "is", "in", "or", "not", "order", "limit", "range", "gte", "lte"]) {
      chain[method] = () => chain;
    }
    return chain;
  }
  const client = {
    auth: { getUser: async () => ({ data: { user: options.authenticated === false ? null
      : { id: userId, email: "fixture@example.invalid" } }, error: null }) },
    from: query,
    rpc: () => query("fixture_rpc"),
  };
  const bindings = {
    serve: (fn: typeof handler) => { handler = fn; },
    createClient: () => client,
    Deno: { env: { get: (key: string) => key === "SUPABASE_URL" ? "https://fixture.invalid" : "fixture" } },
    fetch: fetcher,
    resolveCanonicalMedia: async () => ({ canonicalMediaId: canonicalId }),
    resolveBookCover: (input: any, config: any) => resolveBookCover(input, { ...config, cache, fetcher }),
    isBookType, isValidRating, systemListTitle, mediaScopeToPostColumns,
    restoreSystemLists: async () => [list],
    EdgeRuntime: { waitUntil() {} },
    console: { log() {}, warn() {}, error() {} },
  };
  const source = readFileSync(new URL(`../${name}/index.ts`, import.meta.url), "utf8")
    .replace(/^import .*;\r?$/gm, "");
  const code = transformSync(source, { loader: "ts", format: "cjs" }).code;
  new Function(...Object.keys(bindings), code)(...Object.values(bindings));
  async function save(image: string, source = "googlebooks", postType = "thought") {
    const fields = { media_title: title, media_type: "book", media_creator: author,
      media_image_url: image, media_external_id: "fixture-book", media_external_source: source };
    const body = name === "track-media"
      ? { media: { title, mediaType: "book", creator: author, imageUrl: image,
        externalId: "fixture-book", externalSource: source }, listType: listId, rating: 4, review: "Keep my review" }
      : name === "rate-media" ? { ...fields, rating: 4, review_content: "Keep my review" }
      : name === "inline-post" ? { ...fields, type: postType, content: "Keep my review",
        prediction_question: "Fixture question", prediction_options: ["First", "Second"],
        poll_question: "Fixture question", poll_options: ["First", "Second"] }
      : { ...fields, list_id: listId };
    return handler(new Request("https://fixture.invalid/", { method: "POST",
      headers: { Authorization: "Bearer fixture", "Content-Type": "application/json" },
      body: JSON.stringify(body) }));
  }
  return { save, writes, requests };
}

for (const name of ["track-media", "rate-media", "inline-post", "add-media-to-list"]) {
  test(`${name}: complete handler saves the book without persisting its generated cover`, async () => {
    const good = writer(name), fallback = writer(name);
    const goodResponse = await good.save(realImage);
    assert.ok(goodResponse.ok, `${name}: ${await goodResponse.text()}`);
    const response = await fallback.save(generated);
    assert.ok(response.ok, `${name}: ${await response.text()}`);
    assert.ok(fallback.writes.length, "Normal user action still writes");
    assert.ok(good.writes.some(write => write.payload.image_url === realImage));
    assert.ok(fallback.writes.every(write => !JSON.stringify(write.payload).includes("data:image")));
    assert.ok(fallback.writes.filter(write => ["list_items", "social_posts"].includes(write.table))
      .every(write => write.payload.image_url == null));
    const nonImage = (writes: Write[]) => writes.map(write => {
      const payload = { ...write.payload };
      delete payload.image_url;
      delete payload.updated_at;
      return { ...write, payload };
    });
    assert.deepEqual(nonImage(fallback.writes), nonImage(good.writes),
      "Artwork alone cannot change identity, list membership, ratings, review or other writes");
    assert.ok(fallback.requests.every(url => !url.startsWith("data:") && !url.includes("openai.com")));
    assert.ok(fallback.requests.filter(url => url.includes("googleapis.com")).length <= 1);
  });

  test(`${name}: unknown/legacy book sources cannot bypass the generated-cover guard`, async () => {
    const f = writer(name);
    const response = await f.save(generated, "openai");
    assert.ok(response.ok, await response.text());
    assert.ok(f.writes.length);
    assert.ok(f.writes.every(write => !JSON.stringify(write.payload).includes("data:image")));
  });

  test(`${name}: authentication is still required before any write or provider request`, async () => {
    const f = writer(name, { authenticated: false });
    assert.equal((await f.save(generated)).status, 401);
    assert.deepEqual(f.writes, []);
    assert.deepEqual(f.requests, []);
  });
}

for (const type of ["prediction", "poll"]) {
  test(`inline-post ${type} branch keeps generated book artwork out of every stored payload`, async () => {
    const f = writer("inline-post");
    const response = await f.save(generated, "googlebooks", type);
    assert.ok(response.ok, await response.text());
    assert.ok(f.writes.some(write => write.table === "prediction_pools"));
    const post = f.writes.find(write => write.table === "social_posts")!;
    assert.ok(post);
    assert.equal(post.payload.image_url, null);
    assert.equal(post.payload.media_external_id, "fixture-book");
    assert.ok(f.writes.every(write => !JSON.stringify(write.payload).includes("data:image")));
  });
}

test("a concurrent list-add upsert omits an unresolved cover and unrelated progress", async () => {
  const f = writer("add-media-to-list", { concurrentInsert: true });
  const response = await f.save(generated);
  assert.ok(response.ok, await response.text());
  const saved = f.writes.find(write => write.table === "list_items")!;
  assert.equal(saved.action, "upsert");
  assert.ok(!("image_url" in saved.payload), "Omitted update column preserves the existing cover");
  assert.ok(!("progress" in saved.payload));
  assert.ok(!("notes" in saved.payload));
});

test("an already saved list item keeps its good cover without another write or artwork lookup", async () => {
  const f = writer("add-media-to-list", { existing: true });
  const response = await f.save(generated);
  assert.ok(response.ok);
  assert.equal((await response.json()).data.image_url, realImage);
  assert.deepEqual(f.writes, []);
  assert.deepEqual(f.requests, []);
});

test("validation-only imports reject temporary images without adding any provider lookup", async () => {
  for (const image of [generated, "blob:https://fixture.invalid/title-cover"]) {
    let requests = 0;
    const input = { media_type: "book", title, creator: author, external_source: "googlebooks",
      external_id: "fixture-book", image_url: image };
    const result = await resolveBookCover(input, { mode: "missing", allowLookup: false,
      budgetMs: 700, maxRequests: 1, fetcher: async () => { requests++; throw Error("Unexpected request"); } });
    assert.equal(result.image_url, "");
    assert.equal(requests, 0);
    assert.equal(input.image_url, image, "The original object is not mutated");
  }
});

test("non-book artwork is untouched by the book-only transient guard", async () => {
  const result = await resolveBookCover({ media_type: "movie", title: "Fixture movie",
    image_url: "data:image/png;base64,fixture" }, { mode: "missing" });
  assert.equal(result.image_url, "data:image/png;base64,fixture");
});
