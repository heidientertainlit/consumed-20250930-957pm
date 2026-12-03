import test from "node:test";
import assert from "node:assert/strict";
import { createPairingHandler, type PairingDependencies } from "./media-pairing-handler.ts";
import { isPairingPilot, pairingTarget, PAIRING_PILOT } from "../../../shared/media-pairing.ts";

const target = { source: "tmdb", externalId: "123", type: "movie" };
function fixture() {
  const rows: Record<string, any[]> = {};
  const calls: string[] = [];
  const deps: PairingDependencies = {
    authenticate: async token => token === "valid" ? "owner" : token === "other" ? "other" : null,
    list: async user => { calls.push(`list:${user}`); return rows[user] || []; },
    verify: async identity => { calls.push("verify"); return { ...identity, title: "Catalog title" }; },
    save: async (user, item) => {
      calls.push(`save:${user}`);
      rows[user] = [...(rows[user] || []), { id: "saved", suggested_title: item.title,
        suggested_media_type: item.type, suggested_external_source: item.source, suggested_external_id: item.externalId }];
    },
    remove: async (user, identity) => {
      calls.push(`remove:${user}`);
      rows[user] = (rows[user] || []).filter(row => row.suggested_external_id !== identity.externalId);
    },
  };
  const handler = createPairingHandler(deps);
  const request = (body: any, token = "valid") => handler(new Request("https://example.invalid", {
    method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body),
  }));
  return { deps, rows, calls, handler, request };
}
test("pilot is exact: no other title or media type is opted in", () => {
  assert.equal(isPairingPilot(PAIRING_PILOT), true);
  for (const id of [{ ...PAIRING_PILOT, externalId: "30957" }, { ...PAIRING_PILOT, type: "movie" },
    { ...PAIRING_PILOT, source: "other" }]) assert.equal(isPairingPilot(id), false);
});
test("provider/type validation rejects malformed, unsupported, self and URL identities", () => {
  assert.deepEqual(pairingTarget(target), target);
  assert.deepEqual(pairingTarget({ source: "open_library", externalId: "/works/OL1W", type: "book" }),
    { source: "openlibrary", externalId: "OL1W", type: "book" });
  for (const value of [PAIRING_PILOT, { ...target, type: "book" }, { ...target, externalId: "../1" },
    { source: "https://evil.invalid", externalId: "1", type: "tv" },
    { source: "rawg", externalId: "1", type: "game" }, null]) assert.throws(() => pairingTarget(value));
});
test("unauthenticated calls cannot read, validate providers, or write", async () => {
  const f = fixture();
  assert.equal((await f.request({ source: PAIRING_PILOT, action: "submit", target }, "invalid")).status, 401);
  assert.deepEqual(f.calls, []);
});
test("nonpilot source is rejected before data or catalog work", async () => {
  const f = fixture();
  assert.equal((await f.request({ source: { ...PAIRING_PILOT, externalId: "30957" }, action: "list" })).status, 400);
  assert.deepEqual(f.calls, []);
});
test("save records catalog truth and authenticated identity, ignoring client metadata and actor", async () => {
  const f = fixture();
  const response = await f.request({ source: PAIRING_PILOT, action: "submit", target: { ...target, title: "Fake" }, user_id: "victim" });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.suggestions[0].suggested_title, "Catalog title");
  assert.ok(f.calls.includes("save:owner"));
  assert.equal(f.rows.victim, undefined);
});
test("repeat contribution is idempotent without repeated provider validation", async () => {
  const f = fixture();
  const body = { action: "submit", source: PAIRING_PILOT, target };
  await f.request(body); await f.request(body);
  assert.equal(f.rows.owner.length, 1);
  assert.equal(f.calls.filter(x => x === "verify").length, 1);
});
test("list and removal are scoped to caller; independent users keep independent support", async () => {
  const f = fixture();
  await f.request({ source: PAIRING_PILOT, action: "submit", target });
  await f.request({ source: PAIRING_PILOT, action: "submit", target }, "other");
  assert.equal((await (await f.request({ source: PAIRING_PILOT, action: "list" }, "other")).json()).suggestions.length, 1);
  await f.request({ source: PAIRING_PILOT, action: "remove", target, user_id: "other" });
  assert.equal(f.rows.owner.length, 0);
  assert.equal(f.rows.other.length, 1);
});
test("unavailable or mismatched provider result never saves", async () => {
  const f = fixture();
  f.deps.verify = async () => { throw new Error("provider credential details"); };
  let response = await f.request({ source: PAIRING_PILOT, action: "submit", target });
  assert.equal(response.status, 422);
  assert.equal((await response.text()).includes("credential"), false);
  f.deps.verify = async () => ({ ...target, externalId: "999", title: "Wrong identity" });
  response = await f.request({ source: PAIRING_PILOT, action: "submit", target });
  assert.equal(response.status, 422);
  assert.equal(f.calls.some(x => x.startsWith("save:")), false);
});
test("storage read failure fails closed and write errors do not show success", async () => {
  const f = fixture();
  f.deps.list = async () => { throw new Error("private database details"); };
  const response = await f.request({ source: PAIRING_PILOT, action: "submit", target });
  assert.equal(response.status, 503);
  assert.equal((await response.text()).includes("database details"), false);
  assert.equal(f.calls.includes("verify"), false);
});
test("rate limit is explicit and does not claim a confirmed submission", async () => {
  const f = fixture();
  f.deps.save = async () => { throw new Error("pairing_limit"); };
  assert.equal((await f.request({ source: PAIRING_PILOT, action: "submit", target })).status, 429);
});
test("malformed JSON and oversized streaming requests are rejected", async () => {
  const f = fixture();
  const send = (body: string) => f.handler(new Request("https://example.invalid", {
    method: "POST", headers: { authorization: "Bearer valid" }, body,
  }));
  assert.equal((await send("{")).status, 400);
  assert.equal((await send(" ".repeat(5000))).status, 413);
  assert.deepEqual(f.calls, []);
});
