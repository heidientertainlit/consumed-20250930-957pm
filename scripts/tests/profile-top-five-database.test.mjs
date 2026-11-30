import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { execFileSync, execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

// An isolated disposable PostgreSQL cluster, never the app's database.
const temporary = mkdtempSync(join(tmpdir(), "profile-top-five-pg-"));
const cluster = join(temporary, "data");
const port = "55439";
const pgArgs = ["-X", "-qAt", "-h", temporary, "-p", port, "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1"];
let started = false;
function sql(query) {
  return execFileSync("psql", pgArgs, { input: query, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
}
const owner = "00000000-0000-4000-8000-000000000001";
const friend = "00000000-0000-4000-8000-000000000002";
const stranger = "00000000-0000-4000-8000-000000000003";
const pending = "00000000-0000-4000-8000-000000000004";
const asUser = (id, query) => `set role authenticated; set request.jwt.claim.sub='${id}'; ${query}`;
const pick = (id, type = "movie") => ({
  title: `Title ${id}`, media_type: type, external_source: "tmdb", external_id: id,
  creator: null, image_url: null, media_subtype: null,
});
const save = (type, picks, revision) => `select public.save_profile_top_five('${type}', '${JSON.stringify(picks).replaceAll("'", "''")}'::jsonb, ${revision});`;

before(() => {
  execFileSync("initdb", ["-D", cluster, "-U", "postgres", "--auth=trust", "--no-locale"], { stdio: "pipe" });
  execFileSync("pg_ctl", ["-D", cluster, "-l", join(temporary, "postgres.log"), "-o", `-F -k ${temporary} -p ${port} -c listen_addresses=''`, "-w", "start"], { stdio: "pipe" });
  started = true;
  sql(`
    create role authenticated nologin;
    create role anon nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
    create table public.users(id uuid primary key);
    create table public.friendships(user_id uuid, friend_id uuid, status text);
    create table public.user_blocks(blocker_id uuid, blocked_id uuid);
    create table public.dna_profiles(user_id uuid);
    insert into public.users values ('${owner}'),('${friend}'),('${stranger}'),('${pending}');
    insert into public.friendships values ('${friend}','${owner}','accepted'), ('${owner}','${pending}','pending');
  `);
  sql(readFileSync("supabase/migrations/20260908000100_restrict_dna_profile_reads_to_friends.sql", "utf8"));
  sql(readFileSync("supabase/migrations/20261130000000_add_profile_top_fives.sql", "utf8"));
});
after(() => {
  if (started) execFileSync("pg_ctl", ["-D", cluster, "-m", "immediate", "-w", "stop"], { stdio: "pipe" });
  rmSync(temporary, { recursive: true, force: true });
});

test("saves and reloads five ordered picks independently per category", () => {
  const movies = Array.from({ length: 5 }, (_, index) => pick(String(index)));
  const row = JSON.parse(sql(asUser(owner, save("movie", movies, 0))));
  assert.equal(row.revision, 1);
  assert.deepEqual(row.picks, movies);
  sql(asUser(owner, save("book", [pick("book", "book")], 0)));
  assert.equal(sql(asUser(owner, "select count(*) from public.profile_top_fives;")), "2");
  const reordered = [movies[4], movies[0], movies[1]];
  const saved = JSON.parse(sql(asUser(owner, save("movie", reordered, 1))));
  assert.deepEqual(saved.picks, reordered);
  assert.equal(saved.revision, 2);
  const reloaded = JSON.parse(sql(asUser(owner, "select picks from public.profile_top_fives where media_type='movie';")));
  assert.deepEqual(reloaded, reordered);
});

test("server rejects over-limit, duplicate, wrong-type and unsafe picks", () => {
  for (const picks of [
    Array.from({ length: 6 }, (_, index) => pick(String(index))),
    [pick("duplicate"), pick("duplicate")],
    [pick("wrong", "book")],
    [{ ...pick("bad"), image_url: "javascript:alert(1)" }],
    [{ ...pick("bad"), title: "" }],
  ]) {
    assert.throws(() => sql(asUser(owner, save("movie", picks, 2))));
  }
  assert.equal(sql(asUser(owner, "select revision from public.profile_top_fives where media_type='movie';")), "2");
});

test("only owner and accepted unblocked friends can read; writes cannot target another owner", () => {
  assert.equal(sql(asUser(friend, "select count(*) from public.profile_top_fives;")), "2");
  assert.equal(sql(asUser(stranger, "select count(*) from public.profile_top_fives;")), "0");
  assert.equal(sql(asUser(pending, "select count(*) from public.profile_top_fives;")), "0");
  assert.throws(() => sql("set role anon; select * from public.profile_top_fives;"));
  assert.throws(() => sql(`set role authenticated; ${save("game", [], 0)}`));
  assert.throws(() => sql(asUser(friend, `update public.profile_top_fives set picks='[]' where user_id='${owner}';`)));
  assert.throws(() => sql(asUser(owner, `insert into public.profile_top_fives(user_id,media_type) values('${owner}','game');`)));
  const own = JSON.parse(sql(asUser(stranger, save("movie", [pick("stranger-own")], 0))));
  assert.equal(own.user_id, stranger);
  sql(`insert into public.user_blocks values ('${owner}','${friend}');`);
  assert.equal(sql(asUser(friend, "select count(*) from public.profile_top_fives;")), "0");
  sql("delete from public.user_blocks;");
});

test("stale edits fail without overwriting saved picks, including concurrent creation", async () => {
  assert.throws(() => sql(asUser(owner, save("movie", [], 1))));
  const run = promisify(execFile);
  const query = asUser(owner, save("tv", [pick("tv", "tv")], 0));
  const outcomes = await Promise.allSettled([
    run("psql", [...pgArgs, "-c", query]),
    run("psql", [...pgArgs, "-c", query]),
  ]);
  assert.equal(outcomes.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(outcomes.filter(result => result.status === "rejected").length, 1);
  assert.equal(sql(asUser(owner, "select revision from public.profile_top_fives where media_type='tv';")), "1");
});

test("empty categories persist a revision and cannot be resurrected by a stale save", () => {
  const row = JSON.parse(sql(asUser(owner, save("book", [], 1))));
  assert.deepEqual(row.picks, []);
  assert.equal(row.revision, 2);
  assert.throws(() => sql(asUser(owner, save("book", [pick("old", "book")], 1))));
});
