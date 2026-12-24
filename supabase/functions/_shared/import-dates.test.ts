import assert from "node:assert/strict";
import test from "node:test";
import { latestDate, netflixDateParser, parseImportDate } from "./import-dates.ts";

test("year-first dates are kept; blank or impossible dates stay blank", () => {
  assert.equal(parseImportDate("2024/03/09"), "2024-03-09T12:00:00.000Z");
  assert.equal(parseImportDate("2024-12-31"), "2024-12-31T12:00:00.000Z");
  for (const bad of ["", undefined, "2024/02/30", "March 2024", "2999-01-01"]) {
    assert.equal(parseImportDate(bad), undefined);
  }
});

test("Netflix dates are used only when the file proves the order", () => {
  assert.equal(netflixDateParser(["3/4/24", "3/25/24"])("3/4/24"), "2024-03-04T12:00:00.000Z");
  assert.equal(netflixDateParser(["3/4/24", "25/3/24"])("3/4/24"), "2024-04-03T12:00:00.000Z");
  assert.equal(netflixDateParser(["3/4/24"])("3/4/24"), undefined);
});

test("latest of two finish dates wins", () => {
  assert.equal(latestDate(undefined, "2024-01-01"), "2024-01-01");
  assert.equal(latestDate("2025-01-01", "2024-01-01"), "2025-01-01");
});
