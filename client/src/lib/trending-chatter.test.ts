import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { selectTrendingChatter, splitChatterOpening, trendingChatterCandidates, trendingChatterDestination, trendingChatterPath, type ChatterReply } from "./trending-chatter";

const now = Date.parse("2026-11-30T20:00:00Z");
const options = { now, visibilityReady: true };
const post = (id: string, extra = {}) => ({
  id, type: "thought", content: "The ending changes everything about the opening scene.",
  timestamp: new Date(now - 3_600_000).toISOString(), comments: 4,
  user: { id: "author" }, mediaItems: [{ title: "A Film", imageUrl: "https://example.test/poster.jpg" }],
  ...extra,
});
const reply = (extra = {}): ChatterReply => ({
  content: "The opening scene makes so much more sense after that ending.",
  created_at: new Date(now - 3_600_000).toISOString(), user_id: "reader", ...extra,
});

test("selects two conversations by actual recent reply activity, not stale root counters", () => {
  const posts = [post("low", { comments: 100 }), post("busy"), post("mid")];
  const threads = { low: [reply()], busy: [reply(), reply(), reply()], mid: [reply(), reply()] };
  const before = JSON.stringify(posts);
  const result = selectTrendingChatter(posts, { ...options, threads });
  assert.deepEqual(result.map(item => item.id), ["busy", "mid"]);
  assert.equal(result[0].replies, 3);
  assert.equal(result[0].excerpt, posts[1].content);
  assert.notEqual(result[0].excerpt, threads.busy[0].content);
  assert.equal(result[0].imageUrl, "https://example.test/poster.jpg");
  assert.equal(JSON.stringify(posts), before);
});

test("older roots with new replies qualify, but old, missing or future replies never fill space", () => {
  const old = post("old-root", { timestamp: "2025-01-01T00:00:00Z", type: "add-to-list", content: "Added a title to my list" });
  assert.equal(selectTrendingChatter([old], { ...options, threads: { "old-root": [reply()] } }).length, 1);
  for (const entries of [
    [], [reply({ created_at: "invalid" })], [reply({ created_at: new Date(now + 1).toISOString() })],
    [reply({ created_at: new Date(now - 8 * 86_400_000).toISOString() })],
  ]) {
    assert.deepEqual(selectTrendingChatter([post("x")], { ...options, threads: { x: entries } }), []);
  }
  assert.deepEqual(selectTrendingChatter([post("x")], { ...options, threads: {} }), []);
});

test("features the original starter, never the newest response, even when replies are short", () => {
  const root = post("guarding-stars", { content: "  Who else loved the ending? \n I still have questions.  " });
  const result = selectTrendingChatter([root], {
    ...options, threads: { "guarding-stars": [reply({ content: "You read it too close to watching." }), reply({ content: "Yes!" })] },
  });
  assert.equal(result[0].excerpt, "Who else loved the ending? I still have questions.");
  assert.equal(result[0].id, root.id);
  assert.equal(result[0].replies, 2);
  assert.deepEqual(selectTrendingChatter([post("empty", { content: " \n " })], {
    ...options, threads: { empty: [reply()] },
  }), []);
});

test("opening emphasis preserves original words, punctuation and remaining text", () => {
  for (const [text, opening, remainder] of [
    ["What an ending! I loved it. Did you?", "What an ending!", "I loved it. Did you?"],
    ['“Was that real?” The last scene surprised me.', '“Was that real?”', "The last scene surprised me."],
    ["I gave it 3.75 stars. Would watch again.", "I gave it 3.75 stars.", "Would watch again."],
    ["No punctuation needed", "No punctuation needed", ""],
    ["  One thought. \n Another thought. ", "One thought.", "Another thought."],
    ["", "", ""],
  ]) assert.deepEqual(splitChatterOpening(text), { opening, remainder });
});

test("spoilers, blocked authors, dismissed posts and unresolved visibility are excluded", () => {
  const threads = { x: [reply()] };
  assert.deepEqual(selectTrendingChatter([post("x")], { ...options, threads, visibilityReady: false }), []);
  assert.deepEqual(selectTrendingChatter([post("x")], { ...options, threads, blockedUserIds: ["author"] }), []);
  assert.deepEqual(selectTrendingChatter([post("x")], { ...options, threads, dismissedPostIds: new Set(["x"]) }), []);
  assert.deepEqual(selectTrendingChatter([post("x", { containsSpoilers: true })], { ...options, threads }), []);
  assert.deepEqual(selectTrendingChatter([post("x", { user: undefined })], { ...options, threads }), []);
});

test("blocked reply subtrees cannot supply previews, recency or inflated counts", () => {
  const threads = { x: [reply({ user_id: "blocked", replies: [reply()] }), reply({ user_id: "visible" })] };
  const result = selectTrendingChatter([post("x")], { ...options, threads, blockedUserIds: ["blocked"] });
  assert.equal(result[0].replies, 1);
  assert.deepEqual(selectTrendingChatter([post("x")], {
    ...options, blockedUserIds: ["blocked"], threads: { x: [reply({ user_id: "blocked", replies: [reply()] })] },
  }), []);
});

test("no fabricated media, counters, gameplay, duplicate IDs or unbounded thread requests", () => {
  const invalid = [
    post("zero", { comments: 0 }), post("bad-count", { comments: NaN }),
    post("negative", { comments: -2 }), post("float", { comments: 2.1 }),
    post("no-title", { mediaItems: [] }), post("game", { type: "trivia" }),
    post("future", { timestamp: new Date(now + 1).toISOString() }),
  ];
  assert.deepEqual(trendingChatterCandidates(invalid, options), []);
  assert.equal(trendingChatterCandidates([post("same"), post("same")], options).length, 1);
  assert.equal(trendingChatterCandidates(Array.from({ length: 50 }, (_, i) => post(`${i}`)), options).length, 12);
  const sample = Array.from({ length: 200 }, (_, i) => post(`${i}`, { comments: 0 }));
  assert.deepEqual(trendingChatterCandidates([...sample, post("outside")], options), []);
});

test("conversation links route to media detail when media identity exists and fall back to exact post identity", () => {
  assert.equal(trendingChatterPath("post-id"), "/activity?post=post-id&source=chatter");
  assert.equal(new URL(trendingChatterPath("a&comment=other"), "https://example.test").searchParams.get("post"), "a&comment=other");
  assert.equal(
    trendingChatterDestination({ id: "p1", title: "Dune", excerpt: "Great", replies: 2, mediaType: "movie", externalSource: "tmdb", externalId: "438631" }),
    "/media/movie/tmdb/438631?post=p1",
  );
  assert.equal(
    trendingChatterDestination({ id: "p1", title: "Dune", excerpt: "Great", replies: 2 }),
    "/activity?post=p1&source=chatter",
  );
  const trending = readFileSync("client/src/pages/trending.tsx", "utf8");
  assert.match(trending, /onOpen=\{\(_id, item\) => setLocation\(trendingChatterDestination\(item\)\)\}/);
  const feed = readFileSync("client/src/pages/feed.tsx", "utf8");
  assert.match(feed, /setHighlightPostId\(postId\)/);
  assert.match(feed, /setExpandedComments\(prev => new Set\(prev\)\.add\(highlightPostId\)\)/);
  assert.match(feed, /<CommentsSection\s+postId=\{highlightedPost\.id\}/);
  const hook = readFileSync("client/src/hooks/use-trending-chatter.ts", "utf8");
  assert.match(hook, /blocks\.isSuccess/);
  assert.match(hook, /social-feed-comments\?post_id=/);
  assert.match(hook, /signal, headers: \{ Authorization:/);
  assert.match(hook, /offset \+= 4/);
  const ui = readFileSync("client/src/components/trending-chatter.tsx", "utf8");
  assert.doesNotMatch(ui, /data-guest-allowed|dangerouslySetInnerHTML|Active today/);
});
