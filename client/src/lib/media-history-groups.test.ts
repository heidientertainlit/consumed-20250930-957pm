import assert from "node:assert/strict";
import test from "node:test";
import { groupMediaHistory, IN_PROGRESS_GROUP, NO_FINISH_DATE_GROUP, recapStatus } from "./media-history-groups";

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

test("recap holds finishes in the period and, only for periods including today, current titles", () => {
  const finished = { listNames: ["Finished"] };
  const current = { listNames: ["Currently"] };
  assert.equal(recapStatus(finished, true, false), "finished");
  assert.equal(recapStatus(finished, false, true), null);
  assert.equal(recapStatus(current, false, true), "in-progress");
  assert.equal(recapStatus(current, false, false), null);
  assert.equal(recapStatus({ listNames: ["Want To"] }, true, true), null);
});

test("in-progress titles follow finished months", () => {
  const groups = groupMediaHistory([{ completed_at: null, in_progress: true }, ...items], "recap");
  assert.deepEqual(Object.keys(groups), ["December 2026", "November 2026", IN_PROGRESS_GROUP, NO_FINISH_DATE_GROUP]);
});
