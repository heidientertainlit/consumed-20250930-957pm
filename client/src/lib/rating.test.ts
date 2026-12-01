import assert from "node:assert/strict";
import test from "node:test";
import { formatRating, isValidRating, starFillPercent, ratingFromPosition, RATING_ENTRY_STEP } from "./rating";
import { saveFinishedReaction } from "./finished-media-follow-up";

const values = Array.from({ length: 20 }, (_, i) => (i + 1) / 4);

test("every quarter rating is finite, exact, and presented without rounding", () => {
  for (const rating of values) {
    assert.equal(isValidRating(rating), true);
    assert.equal(Number(formatRating(rating)), rating);
    const filled = [1, 2, 3, 4, 5].reduce((sum, star) => sum + starFillPercent(rating, star), 0) / 100;
    assert.equal(filled, rating);
  }
  assert.equal(formatRating(3.25), "3.25");
  assert.equal(formatRating(3.75), "3.75");
  assert.equal(formatRating(3.5), "3.5");
  assert.equal(formatRating(5), "5");
  // Historical social ratings are displayed, not rescaled.
  assert.equal(formatRating(3.8), "3.8");
  assert.equal(starFillPercent(3.75, 4), 75);
  assert.equal(starFillPercent(3.25, 4), 25);
});

test("invalid inputs never become a saved rating", () => {
  for (const rating of [0, -0.25, 0.1, 0.3, 3.3, 3.8, 5.25, Infinity, -Infinity, NaN, null, undefined, "3.25", {}, true]) {
    assert.equal(isValidRating(rating), false, String(rating));
  }
});

test("entry is safely half-step by default until the backend rollout", () => {
  assert.equal(RATING_ENTRY_STEP, 0.5);
});

test("hit testing uses actual stars at narrow widths, not labels or gutters", () => {
  for (const width of [12, 28, 36]) {
    const bounds = Array.from({ length: 5 }, (_, i) => ({
      left: 74 + i * (width + 6), right: 74 + i * (width + 6) + width, width,
    }));
    for (const step of [0.25, 0.5]) {
      for (let star = 0; star < 5; star++) {
        for (let n = 1; n <= 1 / step; n++) {
          assert.equal(ratingFromPosition(bounds[star].left + width * (n - 0.5) * step, bounds, step), star + n * step);
        }
      }
      assert.equal(ratingFromPosition(-500, bounds, step), step);
      assert.equal(ratingFromPosition(5000, bounds, step), 5);
      assert.equal(ratingFromPosition(bounds[0].right + 1, bounds, step), 1);
    }
  }
  assert.equal(ratingFromPosition(10, []), 0);
  assert.equal(ratingFromPosition(NaN, []), 0);
});

test("Finished title and TV requests keep all quarter values without clearing or retracking", async () => {
  const calls: { url: string; body: any }[] = [];
  const base = {
    media: { title: "Quarter fixture", mediaType: "tv", externalId: "fixture", externalSource: "tmdb" },
    accessToken: "isolated-fixture", supabaseUrl: "https://example.test",
    reaction: "A review without spoilers.", containsSpoilers: true,
    fetchImpl: async (url: any, init: any) => {
      calls.push({ url: String(url), body: JSON.parse(init.body) });
      return Response.json({ success: true });
    },
  };
  for (const rating of values) {
    await saveFinishedReaction({ ...base, rating });
    assert.equal(calls.at(-1)!.body.rating, rating);
    assert.ok(calls.at(-1)!.url.endsWith("/rate-media"));
    await saveFinishedReaction({ ...base, rating, scope: { listItemId: "fixture", seasonNumber: 2, episodeNumber: 3 } });
    assert.equal(calls.at(-1)!.body.p_rating, rating);
    assert.equal(calls.at(-1)!.body.p_contains_spoilers, true);
    assert.ok(calls.at(-1)!.url.endsWith("/rpc/save_finished_tv_scope"));
  }
  for (const rating of [-1, 0.1, 3.3, 5.25, NaN, Infinity]) {
    const previous = calls.length;
    await assert.rejects(saveFinishedReaction({ ...base, rating }), /quarter-star/);
    assert.equal(calls.length, previous);
  }
});
