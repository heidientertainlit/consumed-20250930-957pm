import assert from "node:assert/strict";
import test from "node:test";
import { buildShowSeasonCandidates, findMatchingTvSeason } from "./tv-season-match.ts";
import { formatSeasonLabel, hasCustomSeasonName } from "../../../client/src/lib/tv-season-label.ts";

const dimension20Seasons = [
  { season_number: 0, name: "Specials" },
  { season_number: 1, name: "Fantasy High" },
  { season_number: 5, name: "A Crown of Candy" },
  { season_number: 13, name: "A Starstruck Odyssey" },
  { season_number: 16, name: "Neverafter" },
  { season_number: 19, name: "Mentopolis" },
  { season_number: 26, name: "Cloudward, Ho!" },
];

test("buildShowSeasonCandidates splits show prefix and season subtitle cleanly", () => {
  const c1 = buildShowSeasonCandidates("Dimension 20 Neverafter");
  assert.deepEqual(c1[0], { showPrefix: "Dimension 20", seasonQuery: "Neverafter" });

  const c2 = buildShowSeasonCandidates("Dimension 20: A Crown of Candy");
  assert.deepEqual(c2[0], { showPrefix: "Dimension 20", seasonQuery: "A Crown of Candy" });

  const c3 = buildShowSeasonCandidates("American Horror Story Coven");
  assert.ok(c3.some((c) => c.showPrefix === "American Horror Story" && c.seasonQuery === "Coven"));
});

test("findMatchingTvSeason matches real custom season titles and ignores generic Season N", () => {
  assert.deepEqual(findMatchingTvSeason(dimension20Seasons, "Neverafter"), {
    seasonNumber: 16,
    seasonName: "Neverafter",
  });
  assert.deepEqual(findMatchingTvSeason(dimension20Seasons, "Starstruck Odyssey"), {
    seasonNumber: 13,
    seasonName: "A Starstruck Odyssey",
  });
  assert.deepEqual(findMatchingTvSeason(dimension20Seasons, "Mentopolis"), {
    seasonNumber: 19,
    seasonName: "Mentopolis",
  });
  assert.equal(findMatchingTvSeason([{ season_number: 1, name: "Season 1" }], "Season 1"), null);
  assert.equal(findMatchingTvSeason(dimension20Seasons, "Specials"), null);
});

test("formatSeasonLabel preserves plain Season N for generic names and shows custom titles", () => {
  assert.equal(formatSeasonLabel(1, undefined), "Season 1");
  assert.equal(formatSeasonLabel(4, "Season 4"), "Season 4");
  assert.equal(formatSeasonLabel(2, "Series 2"), "Season 2");
  assert.equal(hasCustomSeasonName("Miniseries"), false);
  assert.equal(formatSeasonLabel(5, "A Crown of Candy"), "S5 · A Crown of Candy");
  assert.equal(formatSeasonLabel(16, "Neverafter"), "S16 · Neverafter");
});
