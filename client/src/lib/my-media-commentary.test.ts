import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMyMediaCommentaryIndex,
  extractGenuineCommentary,
  getMyMediaCommentary,
  shouldShowReadMore,
} from "./my-media-commentary";

test("excludes added_to_list and auto-generated boilerplate", () => {
  assert.equal(
    extractGenuineCommentary({
      post_type: "added_to_list",
      content: "Added Slewfoot to Finished",
    }),
    null
  );
  assert.equal(
    extractGenuineCommentary({
      post_type: "add-to-list",
      content: "Added Messiah to Finished",
    }),
    null
  );
  assert.equal(
    extractGenuineCommentary({
      post_type: "thought",
      content: "  Dark, atmospheric and so much better than I expected.  ",
    }),
    "Dark, atmospheric and so much better than I expected."
  );
});

test("matches newest genuine commentary by canonical id, external id, or title+type", () => {
  const index = buildMyMediaCommentaryIndex([
    {
      post_type: "thought",
      media_title: "Slewfoot",
      media_type: "book",
      media_external_source: "google_books",
      media_external_id: "fCATEAAAQBAJ",
      canonical_media_id: "canon-slewfoot",
      content: "Older note",
      created_at: "2026-12-01T10:00:00Z",
    },
    {
      post_type: "rate-review",
      media_title: "Slewfoot",
      media_type: "book",
      media_external_source: "googlebooks",
      media_external_id: "fCATEAAAQBAJ",
      canonical_media_id: "canon-slewfoot",
      content: "Dark, atmospheric and so much better than I expected.",
      created_at: "2026-12-02T10:00:00Z",
    },
    {
      post_type: "added_to_list",
      media_title: "Slewfoot",
      media_type: "book",
      canonical_media_id: "canon-slewfoot",
      content: "Added Slewfoot to Finished",
      created_at: "2026-12-03T10:00:00Z",
    },
  ]);

  assert.equal(
    getMyMediaCommentary(
      { title: "Slewfoot", media_type: "book", canonical_media_id: "canon-slewfoot" },
      index
    ),
    "Dark, atmospheric and so much better than I expected."
  );

  assert.equal(
    getMyMediaCommentary(
      {
        title: "Slewfoot",
        media_type: "book",
        external_source: "googlebooks",
        external_id: "fCATEAAAQBAJ",
      },
      index
    ),
    "Dark, atmospheric and so much better than I expected."
  );

  assert.equal(
    getMyMediaCommentary(
      {
        title: "Messiah",
        media_type: "tv",
        notes: "Personal note fallback",
      },
      index
    ),
    "Personal note fallback"
  );
});

test("shouldShowReadMore triggers on long or multi-line commentary", () => {
  assert.equal(shouldShowReadMore("Short note."), false);
  assert.equal(shouldShowReadMore("Line 1\nLine 2"), true);
  assert.equal(shouldShowReadMore("a".repeat(120)), true);
});
