import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMonthlyRecapSummary,
  buildRecapFileName,
  formatRecapMediaType,
  formatRecapRating,
} from "./monthly-media-recap";

test("buildMonthlyRecapSummary preserves half-stars, filter labels, and overflow counts", () => {
  const items = Array.from({ length: 14 }, (_, i) => ({
    id: `item-${i + 1}`,
    title: `Title ${i + 1}`,
    creator: `Creator ${i + 1}`,
    mediaType: i % 2 === 0 ? "book" : "movie",
    imageUrl: `https://example.com/${i + 1}.jpg`,
    rating: i < 4 ? 4.5 : null,
  }));

  const summary = buildMonthlyRecapSummary({
    periodHeading: "December 2026",
    displayName: "Heidi P.",
    mediaTypeFilter: "book",
    listFilter: "Finished",
    ratingFilter: "4",
    items,
  });

  assert.equal(summary.heading, "December 2026");
  assert.equal(summary.subtitle, "Heidi P. · Books · Finished · 4+ stars");
  assert.equal(summary.totalCount, 14);
  assert.equal(summary.ratedCount, 4);
  assert.equal(summary.averageRating, "4.5");
  assert.equal(summary.posterItems.length, 12);
  assert.equal(summary.posterOverflow, 2);
  assert.equal(summary.listItems.length, 10);
  assert.equal(summary.listOverflow, 4);
});

test("small months use up to 9 poster slots with zero overflow and omit average rating when unrated", () => {
  const summary = buildMonthlyRecapSummary({
    periodHeading: "November 2026",
    displayName: "Heidi",
    mediaTypeFilter: "all",
    listFilter: "all",
    ratingFilter: "all",
    items: [
      { id: "1", title: "Dune", mediaType: "movie", rating: null },
      { id: "2", title: "Cinder", mediaType: "book", rating: undefined },
    ],
  });

  assert.equal(summary.subtitle, "Heidi");
  assert.equal(summary.averageRating, null);
  assert.equal(summary.posterLimit, 9);
  assert.equal(summary.posterItems.length, 2);
  assert.equal(summary.posterOverflow, 0);
});

test("rating, media type, and filename formatting stay clean", () => {
  assert.equal(formatRecapRating(4.5), "4.5");
  assert.equal(formatRecapRating(5), "5");
  assert.equal(formatRecapRating(0), null);
  assert.equal(formatRecapRating(null), null);
  assert.equal(formatRecapMediaType("book_series"), "Book Series");
  assert.equal(formatRecapMediaType("youtube"), "YouTube");
  assert.equal(buildRecapFileName("December 2026", "posters"), "consumed-december-2026-posters.png");
  assert.equal(buildRecapFileName("All time", "list"), "consumed-all-time-list.png");
});
