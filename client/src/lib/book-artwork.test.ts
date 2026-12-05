import test from "node:test";
import assert from "node:assert/strict";
import { prepareBookArtwork } from "./book-artwork";

test("selected-book adapter changes all image aliases and no user/media identity fields", async () => {
  const media = {
    type: "book", title: "Original title", creator: "Original author", external_source: "googlebooks",
    external_id: "volume-original", canonical_media_id: "canonical-original",
    image: "https://books.google.com/old", image_url: "https://books.google.com/old",
    list_id: "list-original", rating: 4, progress: 70, review: "User's review", conversation_id: "thread-original",
  };
  const before = structuredClone(media);
  const result = await prepareBookArtwork(media, {
    supabaseUrl: "https://metadata.example", accessToken: "fixture",
    fetcher: async () => Response.json({
      artwork: "https://books.google.com/new", artwork_status: "replaced", artwork_resolution_version: 1,
      external_id: "must-not-copy", title: "must-not-copy", rating: 0,
    }),
  });
  for (const key of ["title", "creator", "external_id", "canonical_media_id", "list_id", "rating", "progress", "review", "conversation_id"]) {
    assert.equal(result[key as keyof typeof media], before[key as keyof typeof media]);
  }
  assert.equal(result.image, "https://books.google.com/new");
  assert.equal(result.image_url, result.image);
  assert.deepEqual(media, before);
});
test("verified empty artwork clears every alias instead of reviving an old default", async () => {
  const result = await prepareBookArtwork({
    type: "book", external_source: "googlebooks", external_id: "no-cover", image: "old",
    image_url: "old", poster_url: "old", artwork: "old", imageUrl: "old",
  }, { supabaseUrl: "https://empty.example", accessToken: "fixture",
    fetcher: async () => Response.json({ artwork: "", artwork_status: "unresolved", artwork_resolution_version: 1 }),
  });
  for (const key of ["image", "image_url", "poster_url", "artwork", "imageUrl"]) assert.equal(result[key], "");
});
test("non-books and unsupported sources make zero requests", async () => {
  let calls = 0;
  for (const media of [
    { type: "tv", external_source: "tmdb", external_id: "288672", image: "tv-cover" },
    { type: "book", external_source: "goodreads", external_id: "book", image: "known-cover" },
  ]) assert.equal(await prepareBookArtwork(media, {
    supabaseUrl: "https://unused.example", accessToken: "fixture", fetcher: async () => { calls++; throw new Error(); },
  }), media);
  assert.equal(calls, 0);
});
test("provider failure and an older deployed metadata endpoint preserve existing artwork", async () => {
  const media = { type: "book", external_source: "googlebooks", external_id: "legacy", image: "original" };
  for (const fetcher of [
    async () => Response.json({ artwork: "unversioned" }),
    async () => new Response(null, { status: 503 }),
    async () => { throw new Error("offline"); },
  ]) assert.equal(await prepareBookArtwork(media, {
    supabaseUrl: "https://legacy.example", accessToken: "fixture", fetcher,
  }), media);
});
