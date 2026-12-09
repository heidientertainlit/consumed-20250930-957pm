import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTastemakerMediaKey,
  normalizeTastemakerMediaType,
  parseTastemakerAttribution,
  recordTastemakerCredit,
} from "./tastemaker-credits";

const OWNER = "11111111-1111-4111-8111-111111111111";
const ACTOR = "22222222-2222-4222-8222-222222222222";

function makeMockDb() {
  const rows: any[] = [];
  const seen = new Set<string>();
  return {
    rows,
    from(table: string) {
      assert.equal(table, "tastemaker_credits");
      return {
        async upsert(payload: any, opts: any) {
          assert.equal(opts.onConflict, "actor_user_id,media_key");
          assert.equal(opts.ignoreDuplicates, true);
          const key = `${payload.actor_user_id}|${payload.media_key}`;
          if (!seen.has(key)) {
            seen.add(key);
            rows.push(payload);
          }
          return { error: null };
        },
      };
    },
  };
}

test("records one credit for a qualifying brand-new media add", async () => {
  const db = makeMockDb();
  const attr = parseTastemakerAttribution({
    ownerUserId: OWNER,
    sourceType: "chatter_post",
    sourceId: "post-123",
  });
  assert.ok(attr);
  const res = await recordTastemakerCredit(db, {
    actorUserId: ACTOR,
    attribution: attr,
    alreadyTrackedBeforeInsert: false,
    canonicalMediaId: "33333333-3333-4333-8333-333333333333",
    externalSource: "tmdb",
    externalId: "619",
    mediaType: "TV Show",
  });
  assert.equal(res.credited, true);
  assert.equal(db.rows.length, 1);
  assert.equal(db.rows[0].tastemaker_user_id, OWNER);
  assert.equal(db.rows[0].actor_user_id, ACTOR);
  assert.equal(db.rows[0].media_type, "tv");
  assert.equal(db.rows[0].source_type, "chatter_post");
});

test("rejects self-credit", async () => {
  const db = makeMockDb();
  const res = await recordTastemakerCredit(db, {
    actorUserId: OWNER,
    attribution: parseTastemakerAttribution({ ownerUserId: OWNER, sourceType: "review" }),
    alreadyTrackedBeforeInsert: false,
    externalSource: "googlebooks",
    externalId: "f609EAAAQBAJ",
    mediaType: "book",
  });
  assert.equal(res.credited, false);
  assert.equal(res.reason, "self_action");
  assert.equal(db.rows.length, 0);
});

test("rejects credit if actor already tracked that media item", async () => {
  const db = makeMockDb();
  const res = await recordTastemakerCredit(db, {
    actorUserId: ACTOR,
    attribution: parseTastemakerAttribution({ ownerUserId: OWNER, sourceType: "profile" }),
    alreadyTrackedBeforeInsert: true,
    externalSource: "googlebooks",
    externalId: "f609EAAAQBAJ",
    mediaType: "book",
  });
  assert.equal(res.credited, false);
  assert.equal(res.reason, "already_tracked");
  assert.equal(db.rows.length, 0);
});

test("removing and re-adding the same title does not generate a second credit", async () => {
  const db = makeMockDb();
  const attr = parseTastemakerAttribution({ ownerUserId: OWNER, sourceType: "chatter_post" });
  await recordTastemakerCredit(db, {
    actorUserId: ACTOR,
    attribution: attr,
    alreadyTrackedBeforeInsert: false,
    externalSource: "googlebooks",
    externalId: "f609EAAAQBAJ",
    mediaType: "book",
  });
  // Simulate user removing from list and re-adding later
  await recordTastemakerCredit(db, {
    actorUserId: ACTOR,
    attribution: attr,
    alreadyTrackedBeforeInsert: false,
    externalSource: "googlebooks",
    externalId: "f609EAAAQBAJ",
    mediaType: "book",
  });
  assert.equal(db.rows.length, 1);
});

test("normalizes media types and builds canonical-first media keys", () => {
  assert.equal(normalizeTastemakerMediaType("TV Show"), "tv");
  assert.equal(normalizeTastemakerMediaType("books"), "book");
  assert.equal(normalizeTastemakerMediaType("Podcasts"), "podcast");
  assert.equal(normalizeTastemakerMediaType("album"), "music");
  assert.equal(
    buildTastemakerMediaKey("ABC-123", "tmdb", "99"),
    "canonical:abc-123",
  );
  assert.equal(
    buildTastemakerMediaKey(null, "googlebooks", "f609EAAAQBAJ"),
    "googlebooks:f609EAAAQBAJ",
  );
});
