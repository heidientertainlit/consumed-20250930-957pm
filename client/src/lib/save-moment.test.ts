import assert from "node:assert/strict";
import { test } from "node:test";
import { compareWithFriends, pickSaveMomentLine, saveMomentKind, SAVE_MOMENT_LINES } from "./save-moment";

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
});

test("lines do not repeat until the group has been used", () => {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  const seen = SAVE_MOMENT_LINES.want.map(() => pickSaveMomentLine("want", storage, () => 0));
  assert.equal(new Set(seen).size, SAVE_MOMENT_LINES.want.length);
  assert.equal(pickSaveMomentLine("want", storage, () => 0), seen[0]);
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
