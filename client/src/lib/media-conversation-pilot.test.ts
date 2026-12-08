import assert from "node:assert/strict";
import test from "node:test";
import {
  isTerminalListConversationPilot,
  isUniversalConversationPilot,
  isUniversalConversationPilotPost,
} from "./media-conversation-pilot";

test("the conversation pilot enables only the exact Terminal List TV route", () => {
  assert.equal(isTerminalListConversationPilot({ type: "tv", source: "tmdb", id: "120911" }), true);
  for (const route of [
    undefined,
    null,
    {},
    { type: "tv", source: "tmdb", id: "120912" },
    { type: "movie", source: "tmdb", id: "120911" },
    { type: "tv", source: "other", id: "120911" },
    { type: "book", source: "googlebooks", id: "120911" },
    { type: "tv", source: "tmdb", id: "0120911" },
    { type: "tv", source: "tmdb", id: null },
  ]) {
    assert.equal(isTerminalListConversationPilot(route), false);
  }
});

test("the universal conversation pilot enables only You Can See Everything (movie/tmdb/1765072)", () => {
  assert.equal(isUniversalConversationPilot({ type: "movie", source: "tmdb", id: "1765072" }), true);
  assert.equal(isUniversalConversationPilot({ type: "MOVIE", source: "TMDB", id: "1765072" }), true);
  assert.equal(
    isUniversalConversationPilotPost({
      mediaType: "movie",
      externalSource: "tmdb",
      externalId: "1765072",
    }),
    true,
  );
  for (const route of [
    undefined,
    null,
    {},
    { type: "tv", source: "tmdb", id: "120911" },
    { type: "tv", source: "tmdb", id: "1765072" },
    { type: "movie", source: "tmdb", id: "286217" },
    { type: "movie", source: "other", id: "1765072" },
  ]) {
    assert.equal(isUniversalConversationPilot(route), false);
  }
  assert.equal(
    isUniversalConversationPilotPost({
      mediaType: "movie",
      externalSource: "tmdb",
      externalId: "286217",
    }),
    false,
  );
});
