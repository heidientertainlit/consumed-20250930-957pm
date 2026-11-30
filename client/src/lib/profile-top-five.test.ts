import assert from "node:assert/strict";
import test from "node:test";
import {
  firstPopulatedTopFive, moveTopFivePick, topFiveMediaPath,
  topFivePickFromSearch, validateTopFive, TOP_FIVE_CATEGORIES,
  type TopFivePick,
} from "./profile-top-five";

const pick = (id: string, type = "movie") => topFivePickFromSearch({
  title: `Title ${id}`, type, external_source: "tmdb", external_id: id,
  image: "https://images.example/poster.jpg",
}, type as "movie");

test("all seven media types get independent Top 5 categories", () => {
  assert.deepEqual(TOP_FIVE_CATEGORIES.map(category => category.type), ["movie", "tv", "book", "music", "podcast", "game", "youtube"]);
  for (const category of TOP_FIVE_CATEGORIES) {
    validateTopFive(Array.from({ length: 5 }, (_, i) => pick(String(i), category.type)), category.type);
  }
});

test("five-pick limit, duplicate identities and category matching are enforced", () => {
  assert.throws(() => validateTopFive(Array.from({ length: 6 }, (_, i) => pick(String(i))), "movie"), /five/);
  assert.throws(() => validateTopFive([pick("1"), pick("1")], "movie"), /already/);
  assert.throws(() => validateTopFive([pick("1", "tv")], "movie"), /matching/);
  assert.doesNotThrow(() => validateTopFive([], "movie"));
});

test("search selections preserve provider identity and reject unusable or wrong-type results", () => {
  assert.equal(pick("42").external_id, "42");
  assert.throws(() => topFivePickFromSearch({ type: "book" }, "movie"), /media type/);
  assert.throws(() => topFivePickFromSearch({ type: "movie", title: "Missing ID" }, "movie"), /missing/);
  const unsafe = topFivePickFromSearch({ ...pick("1"), image: "javascript:alert(1)", image_url: undefined }, "movie");
  assert.equal(unsafe.image_url, null);
});

test("default category skips empty categories after loading persisted picks", () => {
  assert.equal(firstPopulatedTopFive([]), "movie");
  assert.equal(firstPopulatedTopFive([
    { user_id: "owner", media_type: "movie", picks: [], revision: 2 },
    { user_id: "owner", media_type: "book", picks: [pick("book", "book")], revision: 1 },
  ]), "book");
});

test("reordering, removing and replacing preserve a dense ordered list", () => {
  const original = [pick("1"), pick("2"), pick("3")];
  assert.deepEqual(moveTopFivePick(original, 2, 0).map(item => item.external_id), ["3", "1", "2"]);
  assert.deepEqual(original.map(item => item.external_id), ["1", "2", "3"]);
  assert.equal(moveTopFivePick(original, 0, -1), original);
  const removed = original.filter((_, index) => index !== 1);
  assert.deepEqual(removed.map(item => item.external_id), ["1", "3"]);
  const replaced = original.map((item, index) => index === 1 ? pick("4") : item);
  assert.deepEqual(replaced.map(item => item.external_id), ["1", "4", "3"]);
  validateTopFive(removed, "movie");
  validateTopFive(replaced, "movie");
});

test("poster links preserve nested provider IDs rather than changing saved identities", () => {
  assert.equal(topFiveMediaPath(pick("42")), "/media/movie/tmdb/42");
  const book: TopFivePick = { ...pick("1", "book"), external_source: "openlibrary", external_id: "/works/OL123W" };
  assert.equal(topFiveMediaPath(book), "/media/book/openlibrary/works/OL123W");
});
