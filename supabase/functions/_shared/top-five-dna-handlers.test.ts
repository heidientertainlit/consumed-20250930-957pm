import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

async function compile(name: string) {
  return (await build({
    entryPoints: [`supabase/functions/${name}/index.ts`], bundle: true,
    write: false, format: "cjs", platform: "node",
    plugins: [{
      name: "isolated-dna-endpoint",
      setup(builder) {
        builder.onResolve({ filter: /^https:\/\// }, args => ({ path: args.path, namespace: "fixture" }));
        builder.onResolve({ filter: /\/genre-cache\.ts$/ }, () => ({ path: "genres", namespace: "fixture" }));
        builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({
          contents: path === "genres"
            ? `export const SUPPORTED_GENRE_SOURCES=["tmdb"]; export const getOrResolveGenres=async(_svc,source,id)=>{fixture.genreCalls.push([source,id]);return fixture.genres[id]||[];};`
            : path.includes("/server.ts")
              ? "export const serve = handler => { fixture.handler = handler; };"
              : "export const createClient = () => fixture.svc;",
        }));
      },
    }],
  })).outputFiles[0].text;
}
const extractCode = await compile("extract-dna-signals");
const generateCode = await compile("generate-dna-profile-v2");
const favorite = { media_type: "movie", external_source: "tmdb", external_id: "1", title: "Example Favorite", creator: "Example Creator" };

function endpoint(code = extractCode, changes: Record<string, any[]> = {}, errors: Record<string, unknown> = {}) {
  const tables: Record<string, any[]> = {
    lists: [{ id: "list", user_id: "owner", title: "Finished" }],
    list_items: [{ ...favorite, user_id: "owner", list_id: "list" }],
    media_ratings: [{ user_id: "owner", media_type: "movie", media_title: favorite.title,
      media_external_source: "tmdb", media_external_id: "1", rating: 5 }],
    profile_top_fives: [{ user_id: "owner", media_type: "movie", picks: [favorite] }],
    dna_profiles: [{ id: "profile", user_id: "owner", label: "Existing identity" }],
    ...changes,
  };
  const fixture: any = {
    writes: [], reads: [], genreCalls: [], genres: { "1": ["thriller"] }, prompt: "",
    svc: {
      auth: { getUser: async (token: string) => ({ data: { user: token === "owner-token" ? { id: "owner" } : null }, error: null }) },
      from(table: string) {
        let filtered = tables[table] || [];
        let single = false;
        let operation = "read";
        let payload: any;
        const filters: any[] = [];
        const query: any = {
          select() { return query; },
          eq(field: string, value: unknown) { filters.push([field, value]); filtered = filtered.filter(row => row[field] === value); return query; },
          in(field: string, values: unknown[]) { filtered = filtered.filter(row => values.includes(row[field])); return query; },
          order() { return query; }, gte() { return query; },
          limit(n: number) { filtered = filtered.slice(0, n); return query; },
          single() { single = true; return query; }, maybeSingle() { single = true; return query; },
          delete() { operation = "delete"; return query; },
          insert(value: any) { operation = "insert"; payload = value; return query; },
          update(value: any) { operation = "update"; payload = value; return query; },
          then(resolve: any, reject: any) {
            if (operation === "read") fixture.reads.push({ table, filters });
            else fixture.writes.push({ table, operation, payload, filters });
            return Promise.resolve({ data: single ? filtered[0] || null : filtered, count: filtered.length, error: errors[table] || null }).then(resolve, reject);
          },
        };
        return query;
      },
    },
  };
  new Function("fixture", "Deno", "fetch", "console", code)(
    fixture, { env: { get: (key: string) => ({ SUPABASE_URL: "https://example.test", SUPABASE_SERVICE_ROLE_KEY: "test-service", OPENAI_API_KEY: "test-only" } as any)[key] } },
    async (_url: string, options: any) => {
      fixture.prompt = JSON.parse(options.body).messages.map((m: any) => m.content).join("\n");
      throw new Error("Stop before AI generation; this test never writes a real profile");
    }, { ...console, error() {} },
  );
  fixture.call = (body = {}, token = "owner-token") => fixture.handler(new Request("https://example.test/dna", {
    method: "POST", headers: token ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } : { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
  return fixture;
}

test("real extractor includes Top 5 without doubling tracked/rated evidence or changing engagement counts", async () => {
  const fixture = endpoint();
  const response = await fixture.call();
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.top_five_supported, true);
  assert.equal(body.breakdown.sources.top_five_picks, 1);
  const inserted = fixture.writes.find((w: any) => w.operation === "insert").payload;
  for (const type of ["media_type", "creator", "genre"]) {
    const signal = inserted.find((r: any) => r.signal_type === type);
    assert.equal(signal.sources.top_five, 1);
    assert.equal(signal.sources.tracked, 0);
    assert.equal(signal.sources.rated, 0);
    assert.equal(signal.user_id, "owner");
  }
  assert.equal(inserted.find((r: any) => r.signal_value === "items_tracked").source_count, 1);
  assert.equal(inserted.find((r: any) => r.signal_value === "ratings_given").source_count, 1);
  assert.deepEqual(fixture.genreCalls, [["tmdb", "1"]]);
  assert.ok(fixture.writes.every((w: any) => w.table === "user_dna_signals"));
});

test("real extractor denies guests and foreign owner requests before any database reads or writes", async () => {
  for (const [body, token, status] of [[{}, "", 401], [{}, "invalid", 401], [{ user_id: "stranger" }, "owner-token", 403]] as const) {
    const fixture = endpoint();
    assert.equal((await fixture.call(body, token)).status, status);
    assert.equal(fixture.reads.length, 0);
    assert.equal(fixture.writes.length, 0);
  }
});

test("failed favorite or alias reads preserve existing signals", async () => {
  for (const table of ["profile_top_fives", "media_provider_aliases"]) {
    const fixture = endpoint(extractCode, {}, { [table]: new Error("Read unavailable") });
    assert.equal((await fixture.call()).status, 500);
    assert.equal(fixture.writes.length, 0);
  }
});

test("empty Top 5 removes its extra influence while preserving ordinary taste evidence", async () => {
  const fixture = endpoint(extractCode, { profile_top_fives: [] });
  const response = await fixture.call();
  assert.equal(response.status, 200);
  const inserted = fixture.writes.find((w: any) => w.operation === "insert").payload;
  const media = inserted.find((row: any) => row.signal_type === "media_type");
  assert.equal(media.sources.top_five, 0);
  assert.equal(media.sources.tracked, 1);
  assert.equal(media.sources.rated_high, 1);
});

test("generator never creates first DNA from a Top 5 refresh", async () => {
  const fixture = endpoint(generateCode, { dna_profiles: [] });
  const response = await fixture.call({ refresh_existing_only: true });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).skipped, true);
  assert.equal(fixture.prompt, "");
  assert.equal(fixture.writes.length, 0);
});

test("generator receives explicit favorite context and preserves survey blend instructions", async () => {
  const fixture = endpoint(generateCode);
  await fixture.call({ refresh_existing_only: true });
  assert.match(fixture.prompt, /PROFILE TOP 5/);
  assert.match(fixture.prompt, /Example Favorite/);
  assert.match(fixture.prompt, /Example Creator/);
  assert.match(fixture.prompt, /NOT proof of consumption/);
  assert.match(fixture.prompt, /same evidence, not another vote/);
  assert.match(fixture.prompt, /Survey 90% \/ Behavior 10%/);
  assert.equal(fixture.writes.length, 0);
  const privateReads = fixture.reads.filter((r: any) => ["profile_top_fives", "dna_profiles"].includes(r.table));
  assert.ok(privateReads.every((r: any) => r.filters.some(([field, value]: any[]) => field === "user_id" && value === "owner")));
});

test("generator context counts canonical cross-provider duplicates once", async () => {
  const fixture = endpoint(generateCode, {
    profile_top_fives: [{ user_id: "owner", media_type: "book", picks: [
      { ...favorite, media_type: "book", external_source: "googlebooks", external_id: "g1" },
      { ...favorite, media_type: "book", external_source: "openlibrary", external_id: "OL1W" },
    ] }],
    media_provider_aliases: [
      { external_source: "googlebooks", external_id: "g1", canonical_media_id: "work" },
      { external_source: "openlibrary", external_id: "OL1W", canonical_media_id: "work" },
    ],
  });
  await fixture.call({ refresh_existing_only: true });
  const section = fixture.prompt.split("PROFILE TOP 5")[1].split("PRE-SCORED ARCHETYPES")[0];
  assert.equal((section.match(/Example Favorite/g) || []).length, 1);
});
