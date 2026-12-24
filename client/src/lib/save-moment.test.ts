import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chooseMomentSource, compareWithFriends, isPositiveSave, pickSaveMomentLine, saveMomentGenres,
  saveMomentKind, saveMomentLinesFor, SAVE_MOMENT_LINES,
} from "./save-moment";

test("a line matches what the person just did", () => {
  assert.equal(saveMomentKind("Finished", 5), "love");
  assert.equal(saveMomentKind("Finished", 2), "notLove");
  assert.equal(saveMomentKind("Finished", 3.5), "finished");
  assert.equal(saveMomentKind("Want To"), "want");
  assert.equal(saveMomentKind("Currently"), "current");
  assert.equal(saveMomentKind("Favorites", 5), "favorites");
  assert.equal(saveMomentKind("Did Not Finish", 1), "dnf");
  assert.equal(saveMomentKind("Posted"), "posted");
  assert.equal(saveMomentKind("Posted", 3.5), "posted");
  assert.equal(saveMomentKind("Posted", 5), "love");
  assert.equal(saveMomentKind(undefined), "saved");
  assert.equal(saveMomentKind("My custom list", 3), "saved");
});

test("lines do not repeat until the group has been used", () => {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  const seen = SAVE_MOMENT_LINES.want.map(() => pickSaveMomentLine(SAVE_MOMENT_LINES.want, storage, () => 0));
  assert.equal(new Set(seen).size, SAVE_MOMENT_LINES.want.length);
  assert.equal(pickSaveMomentLine(SAVE_MOMENT_LINES.want, storage, () => 0), seen[0]);
});

test("genre lines need the title to actually say that genre", () => {
  assert.deepEqual(saveMomentGenres("movie", ["science fiction", "adventure"]), ["science fiction"]);
  assert.deepEqual(saveMomentGenres("book", ["romance", "history"], ["fiction, romance, historical, regency"]),
    ["historical drama", "period romance"]);
  assert.deepEqual(saveMomentGenres("movie", ["history", "war"], ["history", "war"]), []);
  assert.deepEqual(saveMomentGenres("tv", ["fantasy"]), []);
  assert.deepEqual(saveMomentGenres("movie", ["romance", "comedy"]), ["romantic comedy"]);
});

test("the mix is genre 50, friend 30, general 20 for positive saves only", () => {
  assert.equal(isPositiveSave("Finished", 4), true);
  assert.equal(isPositiveSave("Favorites"), true);
  assert.equal(isPositiveSave("Finished"), false);
  assert.equal(chooseMomentSource(true, true, true, 0.29), "friend");
  assert.equal(chooseMomentSource(true, true, true, 0.31), "genre");
  assert.equal(chooseMomentSource(true, true, true, 0.81), "general");
  assert.equal(chooseMomentSource(true, false, true, 0.1), "genre");
  assert.equal(chooseMomentSource(true, true, false, 0.5), "general");
  assert.equal(chooseMomentSource(false, true, true, 0.99), "friend");
});

test("saved library rows replace the built-in lines", () => {
  const rows = [{ category: "love", line: "New line.", active: true },
    { category: "genre:horror", line: "Braver than most.", active: false }];
  assert.deepEqual(saveMomentLinesFor("love", rows), ["New line."]);
  assert.deepEqual(saveMomentLinesFor("genre:horror", rows), []);
  assert.deepEqual(saveMomentLinesFor("want", rows), SAVE_MOMENT_LINES.want);
  assert.ok(!SAVE_MOMENT_LINES.love.includes("This feels very you." as never));
});

test("friend cards appear only for clear agreement or disagreement", () => {
  const kendall = (rating: number) => ({ name: "Kendall", rating, postId: "p" });
  assert.equal(compareWithFriends(5, [kendall(2)])?.line, "Well, this is awkward.");
  assert.equal(compareWithFriends(5, [kendall(5)])?.line, "Impeccable taste, you two.");
  assert.equal(compareWithFriends(1, [kendall(1)])?.line, "United in disappointment.");
  assert.equal(compareWithFriends(2, [kendall(4), kendall(4.5)])?.line, "A bold stance. Your friends loved it. You didn't.");
  assert.equal(compareWithFriends(4, [kendall(3)]), null);
  assert.equal(compareWithFriends(0, [kendall(5)]), null);
});
