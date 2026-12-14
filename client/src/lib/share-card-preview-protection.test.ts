import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";
import { createShareCardToken, handleShareCardImageRequest } from "../../../server/share-card-image.ts";

async function renderCardPng(input: Parameters<typeof createShareCardToken>[0]): Promise<Buffer> {
  const prevSecret = process.env.SESSION_SECRET;
  if (!prevSecret) process.env.SESSION_SECRET = "test-share-card-secret";
  try {
    const token = createShareCardToken(input);
    assert.ok(token, "expected signed share card token");
    let statusCode = 200;
    let body: Buffer | null = null;
    const res = {
      headers: {} as Record<string, string>,
      setHeader(name: string, value: string) {
        this.headers[name.toLowerCase()] = value;
      },
      status(code: number) {
        statusCode = code;
        return this;
      },
      send(payload: Buffer) {
        body = payload;
        return this;
      },
      json(payload: unknown) {
        throw new Error(`Unexpected JSON error response (${statusCode}): ${JSON.stringify(payload)}`);
      },
      end() {
        return this;
      },
    };
    await handleShareCardImageRequest({ method: "GET", query: { token } }, res);
    assert.equal(statusCode, 200);
    assert.ok(Buffer.isBuffer(body), "expected PNG buffer");
    return body;
  } finally {
    if (prevSecret === undefined) delete process.env.SESSION_SECRET;
  }
}

test("chatter post share card renders as a 900x1120 centered vertical card", async () => {
  const png = await renderCardPng({
    kind: "post",
    eyebrow: "TAKE",
    title: "Ashley H. on The Twister: Caught in the Storm",
    description: "See the full take on Consumed.",
    authorName: "Ashley H.",
    mediaTitle: "The Twister: Caught in the Storm",
    mediaType: "movie",
    rating: 4,
  });
  const meta = await sharp(png).metadata();
  assert.equal(meta.format, "png");
  assert.equal(meta.width, 900);
  assert.equal(meta.height, 1120);
});

test("media detail share card renders as a 900x1120 centered vertical card", async () => {
  const png = await renderCardPng({
    kind: "media",
    eyebrow: "MEDIA",
    title: "The Twister: Caught in the Storm",
    description: "See ratings and takes on Consumed.",
    mediaTitle: "The Twister: Caught in the Storm",
    mediaType: "movie",
    creator: "Alexandra Lacey",
    rating: 4,
  });
  const meta = await sharp(png).metadata();
  assert.equal(meta.format, "png");
  assert.equal(meta.width, 900);
  assert.equal(meta.height, 1120);
});

test("shared media detail and post routes remain viewable without logging in", () => {
  const appSource = fs.readFileSync(path.resolve("client/src/App.tsx"), "utf8");
  assert.match(
    appSource,
    /<Route path="\/media\/:type\/:source\/:id">\s*<IdentityAwareRoute>\s*<MediaDetail \/>\s*<\/IdentityAwareRoute>\s*<\/Route>/,
    "media detail route must stay on IdentityAwareRoute for logged-out viewing",
  );
  assert.match(
    appSource,
    /<Route path="\/post\/:id">\s*<IdentityAwareRoute>\s*<PostDetail \/>\s*<\/IdentityAwareRoute>\s*<\/Route>/,
    "shared post route must stay on IdentityAwareRoute for logged-out viewing",
  );
});

test("media detail page keeps guest read-only controls unlocked and uses Forward share icon", () => {
  const mediaDetailSource = fs.readFileSync(path.resolve("client/src/pages/media-detail.tsx"), "utf8");
  assert.match(
    mediaDetailSource,
    /data-testid="button-share"[\s\S]{0,120}data-guest-allowed[\s\S]{0,120}<Forward\b/,
    "media detail hero share button must allow guests and use the Forward icon matching Chatter posts",
  );
  assert.match(
    mediaDetailSource,
    /data-testid="button-toggle-description"[\s\S]{0,80}data-guest-allowed/,
    "Read more toggle must remain guest-allowed",
  );
  assert.match(
    mediaDetailSource,
    /fetchVisibleCommentTree\(postId,\s*session\?\.access_token \|\| SUPABASE_ANON_KEY/,
    "guest reply loading must fall back to SUPABASE_ANON_KEY",
  );
});

test("open-graph metadata advertises 900x1120 portrait dimensions for post and media cards", () => {
  const ogSource = fs.readFileSync(path.resolve("server/open-graph.ts"), "utf8");
  assert.match(ogSource, /imageWidth:\s*900,\s*imageHeight:\s*1120/);
});
