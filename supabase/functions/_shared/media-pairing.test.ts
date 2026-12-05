import test from "node:test";
import assert from "node:assert/strict";
import { createPairingHandler, type PairingDependencies } from "./media-pairing-handler.ts";
import { supportsMediaPairings, pairingTarget, PAIRING_PILOT } from "../../../shared/media-pairing.ts";

const target = { source: "tmdb", externalId: "123", type: "movie" };
const sourceKey = (source: {source:string; externalId:string; type:string}) => `${source.type}:${source.source}:${source.externalId}`;
function fixture() {
  const rows: Record<string, any[]> = {};
  const calls: string[] = [];
  const deps: PairingDependencies = {
    authenticate: async token => token === "valid" ? "owner" : token === "other" ? "other" : null,
    list: async (user, source) => { calls.push(`list:${user}`); return (rows[user] || []).filter(row => row.origin === sourceKey(source)); },
    verify: async identity => { calls.push("verify"); return { ...identity, title: "Catalog title", poster_url: "https://example.invalid/verified.jpg" }; },
    save: async (user, item, publish, source) => {
      calls.push(`save:${user}`);
      const old = (rows[user] || []).find(row => row.suggested_external_id === item.externalId && row.origin === sourceKey(source));
      if (old) { old.is_public = publish || old.is_public; return; }
      rows[user] = [...(rows[user] || []), { id: "saved", suggested_title: item.title,
        suggested_media_type: item.type, suggested_external_source: item.source, suggested_external_id: item.externalId,
        is_public: publish, poster_url: item.poster_url, origin: sourceKey(source) }];
    },
    remove: async (user, identity, source) => {
      calls.push(`remove:${user}`);
      rows[user] = (rows[user] || []).filter(row => row.suggested_external_id !== identity.externalId || row.origin !== sourceKey(source));
    },
    community: async source => {
      calls.push("community");
      const unique = new Map();
      for (const row of Object.values(rows).flat().filter(row => row.is_public && row.origin === sourceKey(source))) {
        unique.set(`${row.suggested_media_type}:${row.suggested_external_source}:${row.suggested_external_id}`, {
          title: row.suggested_title, type: row.suggested_media_type, poster_url: row.poster_url,
          external_source: row.suggested_external_source, external_id: row.suggested_external_id,
        });
      }
      return [...unique.values()];
    },
    publicationAllowed: async () => true,
  };
  const handler = createPairingHandler(deps);
  const request = (body: any, token = "valid") => handler(new Request("https://example.invalid", {
    method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body),
  }));
  return { deps, rows, calls, handler, request };
}
test("every existing catalog media type supports suggestions; unknown providers remain rejected", () => {
  for (const id of [PAIRING_PILOT, target, { source:"googlebooks",externalId:"abc",type:"book" },
    {source:"itunes",externalId:"123",type:"music"}, {source:"spotify",externalId:"A".repeat(22),type:"podcast"},
    {source:"youtube",externalId:"abcdefghijk",type:"youtube"}]) assert.equal(supportsMediaPairings(id),true);
  assert.equal(supportsMediaPairings({...PAIRING_PILOT,source:"other"}),false);
});
test("provider/type validation rejects malformed, unsupported and URL identities", () => {
  assert.deepEqual(pairingTarget(target), target);
  assert.deepEqual(pairingTarget({ source: "open_library", externalId: "/works/OL1W", type: "book" }),
    { source: "openlibrary", externalId: "OL1W", type: "book" });
  for (const value of [{ ...target, type: "book" }, { ...target, externalId: "../1" },
    { source: "https://evil.invalid", externalId: "1", type: "tv" },
    { source: "rawg", externalId: "1", type: "game" }, null]) assert.throws(() => pairingTarget(value));
});
test("unauthenticated calls cannot read, validate providers, or write", async () => {
  const f = fixture();
  assert.equal((await f.request({ source: PAIRING_PILOT, action: "submit", target }, "invalid")).status, 401);
  assert.deepEqual(f.calls, []);
});
test("invalid source is rejected before data or catalog work", async () => {
  const f = fixture();
  assert.equal((await f.request({ source: { ...PAIRING_PILOT, externalId: "../30957" }, action: "list" })).status, 400);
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
  assert.equal(f.calls.filter(x => x === "verify").length, 2);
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

test("shared read requires authentication and valid source; never reads own raw submissions", async () => {
  const f = fixture();
  assert.equal((await f.request({ action: "community", source: PAIRING_PILOT }, "invalid")).status, 401);
  assert.equal((await f.request({ action: "community", source: { ...PAIRING_PILOT, externalId: "invalid" } })).status, 400);
  assert.deepEqual(f.calls, []);
  const response = await f.request({ action: "community", source: PAIRING_PILOT });
  assert.deepEqual(await response.json(), { community: [] });
  assert.deepEqual(f.calls, ["community"]);
});

test("legacy submissions stay private despite client flags; explicit publish verifies existing private identity", async () => {
  const f = fixture();
  await f.request({ action: "submit", source: PAIRING_PILOT, target, is_public: true });
  assert.deepEqual(await (await f.request({ action: "community", source: PAIRING_PILOT }, "other")).json(), { community: [] });
  const published = await f.request({ action: "publish", source: PAIRING_PILOT, target: { ...target, poster_url: "https://evil.invalid/fake" }, user_id: "victim" });
  assert.equal(published.status, 200);
  const result = await published.json();
  assert.equal(result.community.length, 1);
  assert.equal(result.community[0].poster_url, "https://example.invalid/verified.jpg");
  assert.equal(result.suggestions[0].is_public, true);
  assert.equal(f.rows.owner.length, 1);
  assert.equal(f.calls.filter(call => call === "verify").length, 4);
  assert.equal(f.rows.victim, undefined);
  assert.deepEqual(Object.keys(result.community[0]).sort(), ["external_id", "external_source", "poster_url", "title", "type"]);
});

test("published pairs survive reader changes and removing one of multiple supporters", async () => {
  const f = fixture();
  const body = { action: "publish", source: PAIRING_PILOT, target };
  await f.request(body); await f.request(body);
  assert.equal(f.calls.filter(call => call === "verify").length, 2);
  const otherRead = await (await f.request({ action: "community", source: PAIRING_PILOT }, "other")).json();
  assert.equal(otherRead.community.length, 1);
  await f.request(body, "other");
  const removed = await (await f.request({ action: "remove", source: PAIRING_PILOT, target })).json();
  assert.equal(removed.community.length, 1);
  assert.equal(removed.suggestions.length, 0);
  const last = await (await f.request({ action: "remove", source: PAIRING_PILOT, target }, "other")).json();
  assert.deepEqual(last.community, []);
});

test("shared-read failures return an error, not false confirmed publication; retry is idempotent", async () => {
  const f = fixture();
  const read = f.deps.community;
  f.deps.community = async () => { throw new Error("private details"); };
  const request = { action: "publish", source: PAIRING_PILOT, target };
  const failed = await f.request(request);
  assert.equal(failed.status, 503);
  assert.equal((await failed.text()).includes("private details"), false);
  f.deps.community = read;
  assert.equal((await f.request(request)).status, 200);
  assert.equal(f.rows.owner.length, 1);
});

test("public contributions require safety clearance; uncertain screening never saves or exposes metadata", async () => {
  const f = fixture();
  f.deps.publicationAllowed = async () => false;
  const response = await f.request({ action: "publish", source: PAIRING_PILOT, target });
  assert.equal(response.status, 422);
  assert.equal(f.calls.includes("verify"), false);
  assert.equal(f.rows.owner, undefined);
  // Existing private API contract is unchanged; it cannot publish.
  assert.equal((await f.request({ action: "submit", source: PAIRING_PILOT, target })).status, 200);
  assert.equal(f.rows.owner[0].is_public, false);
});

test("source-scoped reads, duplicates and removal never cross between media pages", async () => {
  const f = fixture();
  const movie = {source:"tmdb",type:"movie",externalId:"500"};
  const book = {source:"open_library",type:"book",externalId:"/works/OL1W"};
  for (const source of [PAIRING_PILOT,movie,book]) {
    const result = await f.request({action:"publish",source,target});
    assert.equal(result.status,200);
    assert.equal((await result.json()).community.length,1);
  }
  assert.equal(f.rows.owner.length,3,"Same target is independently valid for different source titles");
  await f.request({action:"remove",source:movie,target});
  assert.equal((await (await f.request({action:"community",source:movie})).json()).community.length,0);
  for(const source of [PAIRING_PILOT,book]) {
    assert.equal((await (await f.request({action:"list",source})).json()).suggestions.length,1);
    assert.equal((await (await f.request({action:"community",source})).json()).community.length,1);
  }
});

test("every source rejects exact self and requires server-verified source identity", async () => {
  const f=fixture();
  assert.equal((await f.request({action:"publish",source:target,target})).status,400);
  assert.deepEqual(f.calls,[]);
  const verify=f.deps.verify;
  f.deps.verify=async identity => identity.externalId===PAIRING_PILOT.externalId
    ? {...identity,title:"Forged source",externalId:"mismatched"} : verify(identity);
  assert.equal((await f.request({action:"publish",source:PAIRING_PILOT,target})).status,422);
  assert.equal(f.rows.owner,undefined);
});
