import assert from "node:assert/strict";
import test from "node:test";
import { defaultDateChoice, isInRange, resolveDateRange } from "./media-date-range";

const now = new Date(2026, 11, 23, 12);
const range = (choice: Parameters<typeof resolveDateRange>[0], from = "", to = "") =>
  resolveDateRange(choice, { month: "2026-11", from, to, now });
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).toISOString();

test("presets include their own dates and exclude neighbours", () => {
  assert.ok(isInRange(at(2026, 12, 20), range("this-week")));
  assert.ok(!isInRange(at(2026, 12, 19), range("this-week")));
  assert.ok(isInRange(at(2026, 11, 30), range("last-month")));
  assert.ok(!isInRange(at(2026, 12, 1), range("last-month")));
  assert.ok(isInRange(at(2025, 6, 1), range("last-year")));
  assert.ok(!isInRange(null, range("this-month")));
  assert.ok(isInRange(null, range("anytime")));
});

test("custom range is inclusive and tolerates swapped dates", () => {
  for (const custom of [range("custom", "2026-06-01", "2026-08-31"), range("custom", "2026-08-31", "2026-06-01")]) {
    assert.ok(isInRange(at(2026, 6, 1), custom));
    assert.ok(isInRange(at(2026, 8, 31), custom));
    assert.ok(!isInRange(at(2026, 9, 1), custom));
  }
});

test("opens on this month, else the latest finished month, else all time", () => {
  assert.equal(defaultDateChoice([at(2026, 12, 1)], now).choice, "this-month");
  assert.deepEqual(defaultDateChoice([at(2026, 9, 1), at(2026, 11, 2)], now), { choice: "select-month", month: "2026-11" });
  assert.equal(defaultDateChoice([null], now).choice, "anytime");
});
