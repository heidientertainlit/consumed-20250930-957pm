import test from "node:test";
import assert from "node:assert/strict";
import { cachedGooglePosterArtwork, googlePosterReference, prepareBookArtwork, queueVisibleBookArtwork } from "./book-artwork";
import { createBookTitleCover } from "./book-title-cover";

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
  for (const [index, fetcher] of [
    async () => Response.json({ artwork: "unversioned" }),
    async () => new Response(null, { status: 503 }),
    async () => { throw new Error("offline"); },
  ].entries()) assert.equal(await prepareBookArtwork(media, {
    supabaseUrl: `https://legacy-${index}.example`, accessToken: "fixture", fetcher,
  }), media);
});

test("automatic display recovery accepts Google book image references, not empty or unrelated artwork", () => {
  for (const path of ["content", "publisher/content"]) {
    const image = `https://books.google.com/books/${path}?id=uO2m0QEACAAJ&printsec=frontcover`;
    assert.deepEqual(googlePosterReference(image), {
      type: "book", external_source: "googlebooks", external_id: "uO2m0QEACAAJ", image,
    });
  }
  for (const image of ["", undefined, "/local.jpg", "https://image.tmdb.org/movie.jpg",
    "https://books.google.com.evil.example/books/content?id=book",
    "https://user:pass@books.google.com/books/content?id=book",
    "https://books.google.com:444/books/content?id=book",
    "https://books.google.com/books/content", "javascript:alert(1)"]) {
    assert.equal(googlePosterReference(image), null);
  }
});

test("visible artwork work is limited to two concurrent tasks", async () => {
  let active = 0, peak = 0;
  const result = await Promise.all(Array.from({ length: 9 }, (_, index) => queueVisibleBookArtwork(async () => {
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setTimeout(resolve, 3));
    active--;
    return index;
  })));
  assert.equal(peak, 2);
  assert.deepEqual(result, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});

test("multiple visible copies coalesce and unavailable checks have a short backoff", async () => {
  const media = googlePosterReference("https://books.google.com/books/content?id=visible-copy")!;
  let calls = 0;
  const connection = { supabaseUrl: "https://visible-copies.example", accessToken: "fixture",
    fetcher: async () => {
      calls++;
      await new Promise(resolve => setTimeout(resolve, 3));
      return Response.json({ artwork: "https://covers.openlibrary.org/b/id/42-M.jpg",
        artwork_status: "replaced", artwork_resolution_version: 1 });
    } };
  const copies = await Promise.all(Array.from({ length: 6 }, () => prepareBookArtwork(media, connection)));
  assert.equal(calls, 1);
  assert.ok(copies.every(copy => copy.image === "https://covers.openlibrary.org/b/id/42-M.jpg"));
  let failures = 0;
  const failure = { ...connection, supabaseUrl: "https://visible-unavailable.example",
    fetcher: async () => { failures++; throw new Error("offline"); } };
  assert.equal(await prepareBookArtwork(media, failure), media);
  assert.equal(await prepareBookArtwork(media, failure), media);
  assert.equal(failures, 1);
});

test("background display uses the explicit bounded display request without changing book identity", async () => {
  const media = googlePosterReference("https://books.google.com/books/content?id=display-budget")!;
  let requested = "";
  const result = await prepareBookArtwork(media, {
    supabaseUrl: "https://display-budget.example", accessToken: "fixture", display: true,
    fetcher: async input => {
      requested = String(input);
      return Response.json({ artwork: media.image, artwork_status: "usable", artwork_resolution_version: 1 });
    },
  });
  assert.equal(new URL(requested).searchParams.get("artwork_display"), "1");
  assert.equal(result.external_id, media.external_id);
  assert.equal(result.image, media.image);
});

test("display cache exposes only a completed decision for the exact image and endpoint", async () => {
  const image = "https://books.google.com/books/content?id=peek-cover";
  const media = googlePosterReference(image)!;
  const connection = { supabaseUrl: "https://peek-cover.example", accessToken: "fixture",
    fetcher: async () => Response.json({ artwork: image, artwork_status: "usable", artwork_resolution_version: 1 }) };
  assert.equal(cachedGooglePosterArtwork(image, connection.supabaseUrl), null);
  await prepareBookArtwork(media, connection);
  assert.deepEqual(cachedGooglePosterArtwork(image, connection.supabaseUrl), { image });
  assert.equal(cachedGooglePosterArtwork(`${image}&zoom=2`, connection.supabaseUrl), null);
  assert.equal(cachedGooglePosterArtwork(image, "https://another-endpoint.example"), null);
  assert.equal(cachedGooglePosterArtwork("https://image.tmdb.org/a.jpg", connection.supabaseUrl), null);
});

test("display cache distinguishes confirmed no artwork from an unavailable check", async () => {
  const media = googlePosterReference("https://books.google.com/books/content?id=peek-empty")!;
  for (const [name, reply] of [
    ["empty", () => Response.json({ artwork: "", artwork_status: "unresolved", artwork_resolution_version: 1 })],
    ["unavailable", () => new Response(null, { status: 503 })],
  ] as const) {
    const supabaseUrl = `https://peek-${name}.example`;
    await prepareBookArtwork(media, { supabaseUrl, accessToken: "fixture", fetcher: async () => reply() });
    assert.deepEqual(cachedGooglePosterArtwork(media.image, supabaseUrl), name === "empty" ? { image: "" } : null);
  }
});

test("display cache never certifies an expired artwork decision", async t => {
  let clock = Date.now();
  t.mock.method(Date, "now", () => clock);
  const media = googlePosterReference("https://books.google.com/books/content?id=peek-expired")!;
  const supabaseUrl = "https://peek-expired.example";
  await prepareBookArtwork(media, { supabaseUrl, accessToken: "fixture",
    fetcher: async () => Response.json({ artwork: media.image, artwork_status: "usable", artwork_resolution_version: 1 }) });
  assert.deepEqual(cachedGooglePosterArtwork(media.image, supabaseUrl), { image: media.image });
  clock += 3_600_001;
  assert.equal(cachedGooglePosterArtwork(media.image, supabaseUrl), null);
});

test("generated covers are removed from every book artwork alias before selection or saving", async () => {
  const generated = createBookTitleCover("Faking Christmas", "Cindy Steel");
  const input = { type: "book", title: "Faking Christmas", external_source: "legacy",
    external_id: "fixture-book", image: generated, image_url: generated, imageUrl: generated,
    poster_url: generated, artwork: generated, fallback_image_url: generated,
    artwork_resolution_version: 1, artwork_status: "usable" };
  const result = await prepareBookArtwork(input, { supabaseUrl: "https://no-request.invalid",
    accessToken: "fixture", fetcher: async () => { throw Error("No provider identity to resolve"); } });
  for (const field of ["image", "image_url", "imageUrl", "poster_url", "artwork", "fallback_image_url"] as const) {
    assert.equal(result[field], "");
    assert.equal(input[field], generated, "The caller's original object remains untouched");
  }
  assert.equal(result.artwork_resolution_version, undefined);
  assert.equal(result.artwork_status, undefined);
  assert.equal(result.external_id, input.external_id);
  assert.equal(result.title, input.title);
});

test("a generated title cover is never sent to the metadata endpoint or retained after an outage", async () => {
  const input = { type: "book", external_source: "googlebooks", external_id: "no-inline-persist",
    title: "Faking Christmas", image_url: createBookTitleCover("Faking Christmas", "Cindy Steel") };
  let calls = 0;
  const result = await prepareBookArtwork(input, { supabaseUrl: "https://no-inline-persist.example",
    accessToken: "fixture", fetcher: async url => {
      calls++;
      assert.equal(new URL(String(url)).searchParams.get("image_url"), "");
      return new Response(null, { status: 503 });
    } });
  assert.equal(result.image_url, "");
  assert.equal(result.external_id, input.external_id);
  assert.equal(calls, 1);
});

test("an accidental generated artwork response cannot be copied into saveable media", async () => {
  const generated = createBookTitleCover("Faking Christmas", "Cindy Steel");
  const input = { type: "book", external_source: "googlebooks", external_id: "reject-inline-response", image: "" };
  const result = await prepareBookArtwork(input, { supabaseUrl: "https://reject-inline-response.example",
    accessToken: "fixture", fetcher: async () => Response.json({
      artwork: generated, artwork_status: "usable", artwork_resolution_version: 1,
    }) });
  assert.equal(result.image, "");
});

test("stripping a temporary alias preserves real supplied art and leaves non-books unchanged", async () => {
  const generated = createBookTitleCover("Faking Christmas");
  const image = "https://publisher.example/real-cover.jpg";
  const book = { type: "book", external_source: "legacy", image, poster_url: generated };
  const movie = { type: "movie", image: generated };
  const connection = { supabaseUrl: "https://no-call.invalid", accessToken: "fixture" };
  const result = await prepareBookArtwork(book, connection);
  assert.equal(result.image, image);
  assert.equal(result.poster_url, "");
  assert.equal(await prepareBookArtwork(movie, connection), movie);
});
