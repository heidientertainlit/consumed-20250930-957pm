import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { transformSync } from "esbuild";
import { mediaPopularityBonus, mediaRecencyBonus, orderMediaSearchResults, titleRelevance } from "./media-search-ranking";

// Execute the handler's actual scoring section, rather than duplicating its weights.
// No handler, network, secrets, catalog writes or identity resolution execute here.
const source = readFileSync(process.env.MEDIA_SEARCH_TEST_SOURCE || new URL("../media-search/index.ts", import.meta.url), "utf8");
const helperStart = source.indexOf("function levenshteinDistance(");
const helperEnd = source.indexOf("// Fetch with timeout", helperStart);
const start = source.indexOf("    const queryLower = searchQuery.toLowerCase().trim();");
const end = source.indexOf("    const seenSeriesVolumes", start);
assert.ok(helperStart >= 0 && helperEnd > helperStart && start >= 0 && end > start);
const helper = source.slice(source.indexOf("function bookSeriesKey("), source.indexOf("function canonicalAdmin("));
const code = transformSync(`
  const query = searchQuery, type = undefined;
  const queryHasBook=false, queryHasMovie=false, queryHasMusic=false, queryHasTv=false, queryHasPodcast=false;
  const romanSeqNum=null, romanSeqMatch=null;
  ${helper}
  ${source.slice(helperStart, helperEnd)}
  for (const item of allResults) if (item.type === "book") item._series_key = bookSeriesKey(item.title);
  ${source.slice(start, end)}
  return rankedResults;
`, { loader: "ts" }).code;
const execute = new Function("allResults", "searchQuery", "mediaPopularityBonus", "mediaRecencyBonus", "orderMediaSearchResults", code);
const rank = (items: any[], query: string) => execute(
  structuredClone(items), query, mediaPopularityBonus,
  (item: any) => mediaRecencyBonus(item, 2026), orderMediaSearchResults,
) as any[];

test("captured live Trinity candidates put every exact-title TV show above indirect church books", () => {
  // Public provider fields captured during the deployed search investigation.
  const items = [
    { title: "Trinity", type: "book", creator: "Leon Uris", edition_count: 19, release_date: "1976" },
    { title: "trinity", type: "youtube", creator: "trinity" },
    { title: "Trinity", type: "movie", popularity: 0.0525, vote_count: 0, release_date: "2025-02-18" },
    { title: "Report of the Select Committee on the Report of Trinity Church, Made in 1855", type: "book",
      creator: "New York (State). Legislature. Senate. Select Committee on the Report of Trinity Church", page_count: 298 },
    { title: "Narrative of Events Connected with the Bicentennial Celebration of Trinity Church, New York, in May 1897",
      type: "book", creator: "Trinity Church (New York, N.Y.)", page_count: 316 },
    { title: "Year Book and Register of the Parish of Trinity Church in the City of New York",
      type: "book", creator: "Trinity Church (New York, N.Y.)", page_count: 356 },
    { title: "The Trinity", type: "book", creator: "Dr Robert A Morey", page_count: 432 },
    { title: "Trinity", type: "tv", popularity: 9.327, vote_count: 6, release_date: "2026-12-01" },
    { title: "Trinity", type: "tv", popularity: 4.5362, vote_count: 2, release_date: "1998-10-16" },
    { title: "Trinity", type: "tv", popularity: 3.2572, vote_count: 6, release_date: "2009-09-20" },
  ].map((item, i) => ({ ...item, external_id: String(i), external_source: "fixture" }));
  const results = rank(items, "trinity");
  assert.equal(results[0].type, "tv");
  assert.equal(results[0].release_date, "2026-12-01");
  const firstIndirect = results.findIndex(r => r.title.includes("Church"));
  for (const tv of results.filter(r => r.type === "tv")) assert.ok(results.indexOf(tv) < firstIndirect);
  assert.deepEqual(results.map(r => r.external_id).sort(), items.map(r => r.external_id).sort());
  assert.ok(results.every(r => r.external_source === "fixture"));
});

test("exact titles beat very popular partial titles, without favoring any media type", () => {
  for (const type of ["book", "movie", "tv", "podcast", "music", "youtube"]) {
    const results = rank([
      { title: "Dark", type, creator: "Someone" },
      { title: "Dark Matter", type: "book", creator: "Dark", popularity: 1e9, ratings_count: 1e9, edition_count: 1e9 },
    ], "dark");
    assert.equal(results[0].title, "Dark");
  }
});

test("popularity orders otherwise equal exact matches; raw provider numbers cannot stack unboundedly", () => {
  const result = rank([
    { title: "Paradise", type: "tv", popularity: 1, vote_count: 1 },
    { title: "Paradise", type: "tv", popularity: 80, vote_count: 1000 },
  ], "paradise");
  assert.equal(result[0].popularity, 80);
  assert.equal(mediaPopularityBonus({ _score: 0, popularity: 100, vote_count: 10000, ratings_count: 10000 }), 24);
  assert.equal(mediaPopularityBonus({ _score: 0, edition_count: 1e9 }), 16);
  assert.equal(mediaPopularityBonus({ _score: 0 }), 0);
  assert.equal(mediaPopularityBonus({ _score: 0, popularity: NaN, vote_count: -1 }), 0);
});

test("missing popularity is not filtered, does not produce NaN, and does not lower the base score", () => {
  const [result] = rank([{ title: "Unknown", type: "tv" }], "unknown");
  assert.equal(result._score, 150);
});

test("small recency contribution does not bury an established popular exact-title work", () => {
  const results = rank([
    { title: "From", type: "tv", release_date: "2026", popularity: 0.01 },
    { title: "From", type: "tv", release_date: "1990", popularity: 100, vote_count: 10000 },
  ], "from");
  assert.equal(results[0].release_date, "1990");
  assert.equal(mediaRecencyBonus({ _score: 0, release_date: "2099" }, 2026), 0);
  assert.equal(mediaRecencyBonus({ _score: 0, release_date: "invalid" }, 2026), 0);
});

test("creator-name searches still find books, albums and podcasts before unrelated metadata", () => {
  for (const [type, creator, title] of [
    ["book", "Stephen King", "The Shining"],
    ["music", "Metallica", "Master of Puppets"],
    ["podcast", "Ira Glass", "This American Life"],
  ]) {
    const results = rank([
      { title: "A Documentary", type: "movie", description: creator, popularity: 1000 },
      { title, type, creator },
    ], creator);
    assert.equal(results[0].title, title);
  }
});

test("articles, punctuation, compound words, partial typing and misspellings remain useful", () => {
  for (const [query, title] of [
    ["night manager", "The Night Manager"], ["fleabag", "Flea Bag"],
    ["spider man", "Spider-Man"], ["nuremburg", "Nuremberg"], ["sever", "Severance"],
  ]) {
    const results = rank([{ title: "Unrelated", type: "book", popularity: 10000 }, { title, type: "tv" }], query);
    assert.equal(results[0].title, title, query);
  }
});

test("series volumes retain reading order only in their earned slots, not a book-first override", () => {
  const results = rank([
    { title: "Saga Book 2", type: "book", creator: "Author", volume_number: 2, popularity: 100 },
    { title: "Saga", type: "tv", popularity: 50 },
    { title: "Saga Book 1", type: "book", creator: "Author", volume_number: 1 },
    { title: "Saga Book 3", type: "book", creator: "Author", volume_number: 3 },
  ], "saga");
  assert.equal(results[0].type, "tv");
  assert.deepEqual(results.filter(r => r.type === "book").map(r => r.volume_number), [1, 2, 3]);
  const explicit = rank([
    { title: "Saga Book 1", type: "book", creator: "Author", volume_number: 1 },
    { title: "Saga Book 2", type: "book", creator: "Author", volume_number: 2 },
  ], "saga book 2");
  assert.equal(explicit[0].volume_number, 2);
});

test("series with distinct authors and standalone books do not gain reading-order priority", () => {
  const items = [
    { title: "Saga Book 2", type: "book", creator: "A", volume_number: 2, _series_key: "saga", _score: 150 },
    { title: "Saga Book 1", type: "book", creator: "B", volume_number: 1, _series_key: "saga", _score: 100 },
    { title: "Saga", type: "book", _series_key: "saga", _score: 140 },
    { title: "Saga", type: "tv", _score: 170 },
  ];
  assert.deepEqual(orderMediaSearchResults(items, "saga", "saga").map(r => r._score), [170, 140, 150, 100]);
  assert.equal(titleRelevance({ title: "Star Wars: Episode IV – A New Hope", _episode_match: true, _score: 0 }, "star wars 4"), 3);
});

test("provider title-confirmation and same-name channel metadata do not award duplicate relevance", () => {
  const results = rank([
    { title: "Trinity", type: "book", _title_match: true },
    { title: "Trinity", type: "tv" },
    { title: "Trinity", type: "youtube", creator: "Trinity", description: "Trinity" },
  ], "trinity");
  assert.deepEqual(results.map(r => r._score), [150, 150, 150]);
});
