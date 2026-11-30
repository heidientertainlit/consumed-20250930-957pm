import assert from "node:assert/strict";
import test from "node:test";
import { refreshTopFiveDna, topFiveDnaSignature } from "./top-five-dna-refresh";

test("extraction precedes profile refresh and never supplies a client owner ID", async () => {
  const calls: any[] = [];
  const result = await refreshTopFiveDna(async (name, options) => {
    calls.push({ name, options });
    return { error: null, data: name === "extract-dna-signals"
      ? { success: true, top_five_supported: true } : { id: "profile", user_id: "owner", top_five_supported: true } };
  }, true);
  assert.equal(result.state, "profile_updated");
  assert.deepEqual(calls, [
    { name: "extract-dna-signals", options: { body: {} } },
    { name: "generate-dna-profile-v2", options: { body: { refresh_existing_only: true } } },
  ]);
});

test("picks do not generate a first DNA profile or bypass onboarding", async () => {
  const calls: string[] = [];
  const result = await refreshTopFiveDna(async name => {
    calls.push(name);
    return { data: { success: true, top_five_supported: true }, error: null };
  }, false);
  assert.deepEqual(calls, ["extract-dna-signals"]);
  assert.equal(result.state, "signals_updated");
});

test("unsupported and failed extraction never trigger generation or claim success", async () => {
  for (const response of [{ data: { success: true }, error: null }, { data: null, error: new Error("Failed") }]) {
    let calls = 0;
    await assert.rejects(refreshTopFiveDna(async () => { calls++; return response; }, true), /picks are saved/);
    assert.equal(calls, 1);
  }
});

test("generation failures are retryable independently of saving picks", async () => {
  let fail = true;
  const invoke = async (name: string) => name === "extract-dna-signals"
    ? { data: { success: true, top_five_supported: true }, error: null }
    : fail ? { data: null, error: new Error("Unavailable") }
      : { data: { id: "profile", top_five_supported: true }, error: null };
  await assert.rejects(refreshTopFiveDna(invoke, true), /picks are saved/);
  fail = false;
  assert.equal((await refreshTopFiveDna(invoke, true)).state, "profile_updated");
});

test("a disappeared profile is skipped safely", async () => {
  assert.equal((await refreshTopFiveDna(async name => ({
    data: name === "extract-dna-signals" ? { success: true, top_five_supported: true }
      : { skipped: true, top_five_supported: true }, error: null,
  }), true)).state, "signals_updated");
});

test("signature ignores order, but detects additions, removals, replacements, and creator edits", () => {
  const first = { external_id: "1", external_source: "tmdb", title: "Example", creator: "Creator" };
  const second = { ...first, external_id: "2" };
  const row = (picks: any[]) => [{ media_type: "movie", picks }] as any;
  assert.equal(topFiveDnaSignature(row([first, second])), topFiveDnaSignature(row([second, first])));
  for (const changed of [[], [first, second], [second], [{ ...first, creator: "Other" }]]) {
    assert.notEqual(topFiveDnaSignature(row([first])), topFiveDnaSignature(row(changed)));
  }
});
