// Re-score real catalog responses locally. Never deploys or executes DB code.
// --live makes ordinary searches against the current hosted endpoint; otherwise
// use --input <saved response.json> --query <query> for fully offline checks.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { transform } from "esbuild";

const source = await readFile("supabase/functions/media-search/index.ts", "utf8");
const rankingSource = await readFile("supabase/functions/_shared/media-search-ranking.ts", "utf8");
const rankingCode = (await transform(rankingSource, { loader: "ts", format: "cjs" })).code;
const module = { exports: {} };
new Function("module", "exports", rankingCode)(module, module.exports);
const ranking = module.exports;
const helperStart = source.indexOf("function levenshteinDistance(");
const helperEnd = source.indexOf("// Fetch with timeout", helperStart);
const start = source.indexOf("    const queryLower = searchQuery.toLowerCase().trim();");
const end = source.indexOf("    const seenSeriesVolumes", start);
assert(helperStart >= 0 && helperEnd > helperStart && start >= 0 && end > start);
const helpers = source.slice(source.indexOf("function bookSeriesKey("), source.indexOf("function canonicalAdmin("));
const scoreCode = (await transform(`
  const query = searchQuery, type = undefined;
  const queryHasBook=false, queryHasMovie=false, queryHasMusic=false, queryHasTv=false, queryHasPodcast=false;
  const romanSeqNum=null, romanSeqMatch=null;
  ${helpers}
  ${source.slice(helperStart, helperEnd)}
  for (const item of allResults) if (item.type === "book") item._series_key = bookSeriesKey(item.title);
  ${source.slice(start, end)}
  return rankedResults;
`, { loader: "ts" })).code;
const score = new Function("allResults", "searchQuery", "mediaPopularityBonus", "mediaRecencyBonus", "orderMediaSearchResults", scoreCode);
const args = process.argv.slice(2);
const option = name => args[args.indexOf(name) + 1];
const live = args.includes("--live");
assert(live || args.includes("--input"), "Specify --live or --input <response.json> --query <query>");
const queries = live ? ["trinity", "paradise", "dune", "harry potter", "stephen king", "metallica", "nuremburg", "sever"]
  : [option("--query")];
assert(queries.every(Boolean), "Missing query");
const identity = r => `${r.type}|${r.external_source}|${r.external_id}`;
for (const query of queries) {
  let response;
  if (live) {
    const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_KEY;
    assert(key, "App anonymous key is required for live catalog checks");
    const http = await fetch("https://mahpgcogwpawvviapqza.supabase.co/functions/v1/media-search", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ query, include_book_series: true }),
      signal: AbortSignal.timeout(90000),
    });
    assert(http.ok, `Search failed for ${query}: HTTP ${http.status}`);
    response = await http.json();
  } else {
    response = JSON.parse(await readFile(option("--input"), "utf8"));
  }
  assert(Array.isArray(response.results) && response.results.length, `No results for ${query}`);
  // Synthetic whole-series choices are deliberately outside the changed scorer.
  const series = response.results.filter(r => r.type === "book_series");
  const candidates = response.results.filter(r => r.type !== "book_series");
  const result = score(structuredClone(candidates), query, ranking.mediaPopularityBonus, ranking.mediaRecencyBonus, ranking.orderMediaSearchResults);
  assert.deepEqual(result.map(identity).sort(), candidates.map(identity).sort(), "Ranking changed the set of provider identities");
  for (let i = 1; i < result.length; i++) {
    assert(ranking.titleRelevance(result[i - 1], query) >= ranking.titleRelevance(result[i], query), "Relevance groups are out of order");
  }
  if (query === "trinity") {
    const indirect = result.findIndex(r => /trinity church/i.test(r.title));
    if (indirect >= 0) {
      for (const show of result.filter(r => r.type === "tv" && r.title.toLowerCase() === "trinity")) {
        assert(result.indexOf(show) < indirect, "Indirect church book outranked exact TV title");
      }
    }
  }
  const summary = rows => rows.slice(0, 10).map(r => ({
    title: r.title, type: r.type, year: r.year,
    ...(r._score === undefined ? {} : { score: Math.round(r._score * 100) / 100, relevance: ranking.titleRelevance(r, query) }),
  }));
  console.log(JSON.stringify({
    query, candidates: candidates.length, preservedSeriesChoices: series.length,
    before: summary(candidates), after: summary(result),
    evidence: "Hosted catalog response re-scored locally, not a deployed ranking change",
  }));
}
