import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";
import { isValidRating } from "./rating";

// Execute each real endpoint, replacing only transport/identity services.
// No external calls or database credentials are used.
function endpoint(slug: string, { authenticated = true, existing = false } = {}) {
  const mutations: { table: string; method: string; body: any; filters: any[] }[] = [];
  const reads: { table: string; filters: any[] }[] = [];
  const client = {
    auth: { getUser: async () => ({ data: { user: authenticated ? { id: "actor", email: "fixture@example.test" } : null }, error: null }) },
    rpc: async () => ({ data: null, error: null }),
    from(table: string) {
      let method = "select", body: any, singular = false;
      const filters: any[] = [];
      const result = () => {
        if (method !== "select") mutations.push({ table, method, body, filters });
        else reads.push({ table, filters });
        const data = table === "users" ? { id: "actor", email: "fixture@example.test", user_name: "Fixture" }
          : table === "media_ratings" ? method === "select" ? existing ? { id: "existing-rating" } : null
            : { id: "saved-rating", ...body }
          : singular ? null : [];
        return { data, error: null };
      };
      const query: any = new Proxy({}, { get(_, key) {
        if (key === "then") return (resolve: any, reject: any) => Promise.resolve(result()).then(resolve, reject);
        if (key === "single" || key === "maybeSingle") return () => { singular = true; return Promise.resolve(result()); };
        return (...args: any[]) => {
          if (["insert", "update", "upsert", "delete"].includes(String(key))) { method = String(key); body = args[0]; }
          else if (key !== "select") filters.push([key, ...args]);
          return query;
        };
      } });
      return query;
    },
  };
  let handle: (request: Request) => Promise<Response>;
  const serve = (fn: typeof handle) => { handle = fn; };
  const source = readFileSync(new URL(`../${slug}/index.ts`, import.meta.url), "utf8").replace(/^import .*;\r?$/gm, "");
  new Function("createClient", "serve", "Deno", "isValidRating", "resolveCanonicalMedia",
    "restoreSystemLists", "systemListTitle", "fetch", "console",
    transformSync(source, { loader: "ts", format: "cjs" }).code)(
    () => client, serve, { env: { get: () => "fixture" } }, isValidRating,
    async () => ({ canonicalMediaId: null }), async () => {}, (name: string) => name,
    async () => Response.json({ success: true }), { log() {}, warn() {}, error() {} },
  );
  return { mutations, reads, request: (body: any) => handle!(new Request("https://example.test/fixture", {
    method: "POST", headers: { Authorization: "Bearer fixture", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })) };
}
const media = {
  media_external_id: "fixture-media", media_external_source: "tmdb",
  media_title: "Fixture title", media_type: "movie", skip_social_post: true,
};

test("real rating endpoints reject invalid range, types and increments", async () => {
  for (const slug of ["rate-media", "track-media", "share-update"]) {
    for (const rating of [-1, 0.1, 3.3, 3.8, 5.25, "3.25", true, {}]) {
      const fixture = endpoint(slug);
      const response = await fixture.request({ ...media, rating, media: { title: "Fixture", mediaType: "movie" } });
      assert.equal(response.status, 400, `${slug} ${String(rating)}: ${await response.clone().text()}`);
      assert.match((await response.json()).error, /quarter-star/);
      assert.deepEqual(fixture.mutations, []);
    }
  }
});

test("real rate-media saves and edits all quarters exactly, scoped to the authenticated owner", async () => {
  for (const existing of [false, true]) {
    for (let quarter = 1; quarter <= 20; quarter++) {
      const rating = quarter / 4;
      const fixture = endpoint("rate-media", { existing });
      const response = await fixture.request({ ...media, rating });
      assert.equal(response.status, 200, await response.clone().text());
      const writes = fixture.mutations.filter(item => item.table === "media_ratings");
      assert.equal(writes.length, 1);
      assert.equal(writes[0].body.rating, rating);
      assert.equal(writes[0].method, existing ? "update" : "insert");
      // The existing ID comes from the real owner-filtered read, and update uses
      // the caller's RLS-protected client (not an arbitrary request-body user).
      if (existing) assert.ok(fixture.reads.some(read => read.table === "media_ratings" &&
        read.filters.some(filter => filter[0] === "eq" && filter[1] === "user_id" && filter[2] === "actor")));
      else assert.equal(writes[0].body.user_id, "actor");
    }
  }
});

test("zero still removes an existing rating instead of persisting an invalid star value", async () => {
  const fixture = endpoint("rate-media", { existing: true });
  const response = await fixture.request({ ...media, rating: 0 });
  assert.equal(response.status, 200, await response.clone().text());
  assert.ok(fixture.mutations.some(item => item.table === "media_ratings" && item.method === "delete"));
  assert.ok(fixture.mutations.every(item => item.method === "delete"));
});

test("unauthenticated rating requests cannot mutate any table", async () => {
  for (const slug of ["rate-media", "track-media", "share-update"]) {
    const fixture = endpoint(slug, { authenticated: false });
    assert.equal((await fixture.request({ ...media, rating: 3.25 })).status, 401);
    assert.deepEqual(fixture.mutations, []);
  }
});
