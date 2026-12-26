import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chooseMomentSource, compareWithFriends, isPositiveSave, pickSaveMomentLine, saveMomentGenres,
  saveMomentKind, saveMomentLinesFor, SAVE_MOMENT_LINES,
} from "./save-moment";

test("a star rating counts first, then what the person did", () => {
  assert.equal(saveMomentKind("Finished", 5), "rated:loved");
  assert.equal(saveMomentKind("Posted", 4), "rated:mixed");
  assert.equal(saveMomentKind("Posted", 3.5), "rated:mixed");
  assert.equal(saveMomentKind("Currently", 2), "rated:low");
  assert.equal(saveMomentKind("Posted"), "action:current");
  assert.equal(saveMomentKind("Currently"), "action:current");
  assert.equal(saveMomentKind("Want To"), "action:want");
  assert.equal(saveMomentKind("Finished"), "rated:mixed");
  assert.equal(saveMomentKind("Favorites"), "rated:loved");
  assert.equal(saveMomentKind("Did Not Finish", 1), "action:dnf");
  assert.equal(saveMomentKind(undefined), "action:saved");
});

test("lines do not repeat until the group has been used", () => {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  const lines = SAVE_MOMENT_LINES["action:want"];
  const seen = lines.map(() => pickSaveMomentLine(lines, storage, () => 0));
  assert.equal(new Set(seen).size, lines.length);
  assert.equal(pickSaveMomentLine(lines, storage, () => 0), seen[0]);
});

test("genre lines need the title to actually say that genre", () => {
  assert.deepEqual(saveMomentGenres("movie", ["science fiction", "adventure"]), ["science fiction", "adventure"]);
  // TV's combined tag is ambiguous until a keyword says which it is.
  const tv = [["science fiction", "fantasy"], ["sci-fi & fantasy"]];
  assert.deepEqual(saveMomentGenres("tv", tv[0], tv[1]), []);
  assert.deepEqual(saveMomentGenres("TV Show", tv[0], tv[1], ["magic", "wizard"]), ["fantasy"]);
  assert.deepEqual(saveMomentGenres("book", ["romance", "history"], ["fiction, romance, historical, regency"]),
    ["historical drama", "period romance", "romance"]);
  assert.deepEqual(saveMomentGenres("movie", ["history", "war"], ["history", "war"]), []);
  assert.deepEqual(saveMomentGenres("music", ["pop"], ["pop"]), ["pop"]);
});

test("the mix is genre 50, friend 30, general 20 for positive saves only", () => {
  assert.equal(isPositiveSave("Finished", 4), true);
  assert.equal(isPositiveSave("Favorites"), true);
  assert.equal(isPositiveSave("Finished"), false);
  assert.equal(chooseMomentSource(true, true, true, 0.29), "friend");
  assert.equal(chooseMomentSource(true, true, true, 0.31), "genre");
  assert.equal(chooseMomentSource(true, true, true, 0.81), "general");
  assert.equal(chooseMomentSource(true, false, true, 0.1), "genre");
  assert.equal(chooseMomentSource(false, true, true, 0.99), "friend");
});

test("saved library rows replace the built-in lines", () => {
  const rows = [{ category: "rated:loved", line: "New line.", active: true },
    { category: "title:horror", line: "Braver than most.", active: false }];
  assert.deepEqual(saveMomentLinesFor("rated:loved", rows), ["New line."]);
  assert.deepEqual(saveMomentLinesFor("title:horror", rows), []);
  assert.deepEqual(saveMomentLinesFor("action:want", rows), SAVE_MOMENT_LINES["action:want"]);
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
