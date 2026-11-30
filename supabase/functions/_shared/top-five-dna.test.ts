import assert from "node:assert/strict";
import test from "node:test";
import {
  addTopFiveDnaSignals, formatTopFiveDnaContext, loadTopFiveDnaContext,
  readTopFiveDnaPicks, TOP_FIVE_DNA_WEIGHT,
} from "./top-five-dna";

const pick = (id = "1", type = "movie", source = "tmdb") => ({
  title: `Example ${id}`, creator: "Example Creator", external_source: source,
  external_id: id, media_type: type,
});
const rows = (picks = [pick()]) => [{ media_type: picks[0]?.media_type || "movie", picks }];
const aliasService = (aliases: any[] = [], error: any = null) => ({
  from(table: string) {
    assert.equal(table, "media_provider_aliases");
    let filtered = aliases;
    return {
      select() { return this; },
      in(field: string, values: string[]) { filtered = filtered.filter(row => values.includes(row[field])); return this; },
      async limit(limit: number) { return { data: filtered.slice(0, limit), error }; },
    };
  },
});
async function signals(picks: ReturnType<typeof readTopFiveDnaPicks>, genres = ["Thriller", "thriller"]) {
  const result = new Map<string, { weightedCount: number; sources: { top_five: number } }>();
  await addTopFiveDnaSignals(picks, (type, value) => {
    const key = `${type}:${value.toLowerCase()}`;
    if (!result.has(key)) result.set(key, { weightedCount: 0, sources: { top_five: 0 } });
    return result.get(key)!;
  }, async () => genres);
  return result;
}

test("favorites are stronger than tracking plus a high rating, bounded to five per type", () => {
  assert.ok(TOP_FIVE_DNA_WEIGHT > 1 + 1.5);
  const allTypes = ["movie", "tv", "book", "music", "podcast", "game", "youtube"];
  assert.equal(readTopFiveDnaPicks(allTypes.map(type => ({ media_type: type, picks: Array.from({ length: 5 }, (_, i) => pick(String(i), type)) }))).length, 35);
  assert.throws(() => readTopFiveDnaPicks(rows(Array.from({ length: 6 }, (_, i) => pick(String(i))))));
  assert.throws(() => readTopFiveDnaPicks([{ media_type: "movie", picks: [pick("1", "book")] }]));
});

test("exact provider and existing canonical aliases deduplicate picks and library evidence", async () => {
  const aliases = [
    { external_source: "googlebooks", external_id: "g1", canonical_media_id: "work1" },
    { external_source: "openlibrary", external_id: "OL1W", canonical_media_id: "work1" },
  ];
  const context = await loadTopFiveDnaContext(aliasService(aliases), rows([
    pick("g1", "book", "googlebooks"), pick("OL1W", "book", "openlibrary"),
  ]));
  assert.equal(context.picks.length, 1);
  assert.equal(context.contains("Books", "openlibrary", "OL1W"), true);
  assert.equal(context.contains("movie", "openlibrary", "OL1W"), false);
  assert.equal(context.contains("book", "googlebooks", "unrelated"), false);
  const exact = await loadTopFiveDnaContext(aliasService(), rows([pick()]));
  assert.equal(exact.contains("Movies", "tmdb", "1"), true);
  assert.equal(exact.contains("tv", "tmdb", "1"), false);
});

test("same title without authoritative aliases never merges provider identities", async () => {
  const context = await loadTopFiveDnaContext(aliasService(), rows([pick("1", "book", "googlebooks"), pick("2", "book", "openlibrary")]));
  assert.equal(context.picks.length, 2);
});

test("reordering has identical weights and duplicate genres count once per title", async () => {
  const picks = readTopFiveDnaPicks(rows([pick("1"), pick("2")]));
  assert.deepEqual(await signals(picks), await signals([...picks].reverse()));
  const result = await signals(picks);
  assert.equal(result.get("genre:thriller")?.weightedCount, TOP_FIVE_DNA_WEIGHT * 2);
  assert.equal(result.get("genre:thriller")?.sources.top_five, 2);
});

test("removing or replacing a favorite removes its evidence, never creates negative evidence", async () => {
  const before = await signals(readTopFiveDnaPicks(rows([{ ...pick(), creator: "First Creator" }])), []);
  const replaced = await signals(readTopFiveDnaPicks(rows([{ ...pick("2"), creator: "Second Creator" }])), []);
  assert.ok(before.has("creator:first creator"));
  assert.equal(replaced.has("creator:first creator"), false);
  assert.ok(replaced.has("creator:second creator"));
  assert.equal((await signals([])).size, 0);
  assert.ok([...replaced.values()].every(s => s.weightedCount > 0));
});

test("missing genres still retain supplied creator/type evidence without invented themes", async () => {
  const result = await signals(readTopFiveDnaPicks(rows([pick("channel", "youtube", "youtube")])), []);
  assert.deepEqual([...result.keys()].sort(), ["creator:example creator", "media_type:youtube"]);
});

test("identity failure is explicit, and empty Top 5 needs no identity lookup", async () => {
  await assert.rejects(loadTopFiveDnaContext(aliasService([], new Error("Identity unavailable")), rows()), /Identity unavailable/);
  const empty = await loadTopFiveDnaContext({ from() { throw Error("Must not query"); } }, []);
  assert.equal(empty.picks.length, 0);
});

test("user-controlled metadata is sanitized in prompts and signal values", async () => {
  const malicious = [{ ...pick(), title: "Example\n# heading", creator: "Creator\n```# fake" }];
  const formatted = formatTopFiveDnaContext(readTopFiveDnaPicks(rows(malicious)));
  assert.doesNotMatch(formatted, /[`#]/);
  assert.equal(formatted.split("\n").length, 1);
  assert.equal(formatTopFiveDnaContext([]), "No Top 5 picks selected.");
  const result = await signals(readTopFiveDnaPicks(rows(malicious)), []);
  assert.ok([...result.keys()].every(key => !/[\r\n`#]/.test(key)));
});
