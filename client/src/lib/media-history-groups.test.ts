import assert from "node:assert/strict";
import test from "node:test";
import { groupMediaHistory, NO_FINISH_DATE_GROUP } from "./media-history-groups";

const items = [
  { id: "undated", created_at: "2026-12-10T12:00:00Z", completed_at: null },
  { id: "nov", created_at: "2026-02-10T12:00:00Z", completed_at: "2026-11-15T12:00:00Z" },
  { id: "dec", created_at: "2026-01-10T12:00:00Z", completed_at: "2026-12-15T12:00:00Z" },
];

test("finished views group by finish date, newest first, with undated last", () => {
  for (const list of ["Finished", "all", "Favorites"]) {
    const groups = groupMediaHistory(items, list);
    assert.deepEqual(Object.keys(groups), ["December 2026", "November 2026", NO_FINISH_DATE_GROUP]);
    assert.deepEqual(groups["December 2026"].map((i) => i.id), ["dec"]);
    assert.deepEqual(groups[NO_FINISH_DATE_GROUP].map((i) => i.id), ["undated"]);
  }
});

test("unfinished lists keep date-added months", () => {
  const groups = groupMediaHistory(items, "Want To");
  assert.deepEqual(Object.keys(groups), ["December 2026", "February 2026", "January 2026"]);
});
