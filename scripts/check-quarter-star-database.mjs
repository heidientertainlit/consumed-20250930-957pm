// Private, disposable PostgreSQL cluster. NEVER connects using DATABASE_URL,
// SUPABASE_URL, a configured database, or any TCP connection.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "consumed-quarter-pg-"));
const data = join(root, "data");
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("PG")));
const run = (bin, args) => execFileSync(bin, args, { env, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const sql = query => run("psql", ["-X", "-h", root, "-p", "65433", "-U", userInfo().username, "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq", "-c", query]);
const load = path => sql(readFileSync(path, "utf8"));
const owner = "10000000-0000-0000-0000-000000000001";
const other = "10000000-0000-0000-0000-000000000002";
const item = "20000000-0000-0000-0000-000000000001";
const asUser = (uid, query, role = "authenticated") => `set role ${role};set request.jwt.claim.sub='${uid}';${query}`;
const denied = (query, pattern) => {
  assert.throws(() => sql(query), error => pattern.test(String(error.stderr)), query);
};
let started = false;
try {
  run("initdb", ["-D", data, "-A", "trust", "--no-locale", "--encoding=UTF8"]);
  run("pg_ctl", ["-D", data, "-l", join(root, "postgres.log"), "-o", `-F -h '' -k ${root} -p 65433`, "-w", "start"]);
  started = true;
  sql(`
    create role anon nologin;create role authenticated nologin;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema public,auth to authenticated,anon;
    grant execute on function auth.uid() to authenticated,anon;
    create table public.users(id uuid primary key);
    create table public.lists(id uuid primary key default gen_random_uuid(),user_id uuid,title text);
    create table public.list_items(
      id uuid primary key,user_id uuid,list_id uuid,canonical_media_id uuid,external_id text,
      external_source text,title text,media_type text,creator text,image_url text,
      season_number integer,episode_number integer);
    create table public.social_posts(
      id uuid primary key default gen_random_uuid(),user_id uuid,content text,post_type text,rating real,
      media_title text,media_type text,media_creator text,image_url text,media_external_id text,
      media_external_source text,canonical_media_id uuid,media_season_number integer,
      media_episode_number integer,media_episode_title text,visibility text,contains_spoilers boolean);
    create table public.media_ratings(id uuid primary key default gen_random_uuid(),user_id uuid,rating numeric(3,1),note text);
    create table public.room_takes(id uuid primary key default gen_random_uuid(),user_id uuid,rating numeric);
    create table public.user_media_items(id uuid primary key default gen_random_uuid(),user_id uuid,rating numeric);
    insert into public.users values('${owner}'),('${other}');
    insert into public.lists(id,user_id,title) values('${item}','${owner}','Finished');
    insert into public.list_items(id,user_id,list_id,external_id,external_source,title,media_type)
      values('${item}','${owner}','${item}','fixture-tv','tmdb','Fixture TV','tv');
    insert into public.media_ratings(user_id,rating) select '${owner}',n/2.0 from generate_series(1,10) n;
    insert into public.social_posts(user_id,rating,content) values('${owner}',3.8,'historical');
  `);
  for (const table of ["media_ratings", "social_posts", "room_takes", "user_media_items"]) {
    // Isolated owner-only fixture policies; not a replacement for the live schema.
    sql(`alter table public.${table} enable row level security;
      grant select,insert,update,delete on public.${table} to authenticated;
      create policy fixture_owner on public.${table} for all to authenticated
        using(user_id=auth.uid()) with check(user_id=auth.uid());`);
  }
  load("supabase/migrations/20261110230000_finished_tv_scopes.sql");
  load("supabase/migrations/20261110233000_finished_tv_spoilers.sql");
  const protectionSnapshot = () => sql(`
    select jsonb_build_object(
      'policies',(select jsonb_agg(to_jsonb(p) order by tablename,policyname) from pg_policies p where schemaname='public'),
      'tables',(select jsonb_agg(jsonb_build_array(relname,relrowsecurity,relacl) order by relname) from pg_class where relnamespace='public'::regnamespace and relkind='r'),
      'functions',(select jsonb_agg(jsonb_build_array(oid::regprocedure::text,prosecdef,proconfig,proacl) order by oid::regprocedure::text)
        from pg_proc where pronamespace='public'::regnamespace and proname='save_finished_tv_scope')
    )`);
  const before = protectionSnapshot();
  const historical = sql("select jsonb_agg(rating order by rating) from public.media_ratings");
  const wrapper = sql("select pg_get_functiondef('public.save_finished_tv_scope(uuid,integer,integer,text,numeric,text,boolean)'::regprocedure)");
  load("supabase/migrations/20261201050000_quarter_star_ratings.sql");
  assert.equal(protectionSnapshot(), before, "RLS, grants, and TV security attributes must stay unchanged");
  assert.deepEqual(JSON.parse(sql("select jsonb_agg(rating order by rating) from public.media_ratings")), JSON.parse(historical));
  assert.equal(sql("select pg_get_functiondef('public.save_finished_tv_scope(uuid,integer,integer,text,numeric,text,boolean)'::regprocedure)"), wrapper);
  sql("create table fixture_ids(id uuid)");
  for (const rating of Array.from({ length: 20 }, (_, i) => (i + 1) / 4)) {
    for (const table of ["media_ratings", "social_posts", "room_takes", "user_media_items"]) {
      const result = sql(asUser(owner, `insert into public.${table}(user_id,rating) values('${owner}',${rating}) returning rating;`));
      assert.equal(Number(result), rating, `${table}: ${result}`);
    }
    sql(asUser(owner, `select public.save_finished_tv_scope('${item}',2,${rating * 4},null,${rating},'scope review',true);`));
  }
  assert.equal(Number(sql(`select count(*) from public.finished_tv_scopes where contains_spoilers and rating*4=episode_number`)), 20);
  assert.equal(Number(sql(`select count(*) from public.social_posts where media_season_number=2 and rating*4=media_episode_number and contains_spoilers`)), 20);
  // Edit/reload/clear/delete without affecting another user's rows.
  const id = sql(`insert into public.media_ratings(user_id,rating) values('${owner}',3.25) returning id`).split("\n")[0];
  sql(asUser(owner, `update public.media_ratings set rating=3.75 where id='${id}';`));
  assert.equal(Number(sql(asUser(owner, `select rating from public.media_ratings where id='${id}';`)).split("\n").at(-1)), 3.75);
  sql(asUser(other, `update public.media_ratings set rating=1.25 where id='${id}';delete from public.media_ratings where id='${id}';`));
  assert.equal(Number(sql(`select rating from public.media_ratings where id='${id}'`)), 3.75);
  sql(asUser(owner, `delete from public.media_ratings where id='${id}';`));
  assert.equal(Number(sql(`select count(*) from public.media_ratings where id='${id}'`)), 0);
  sql(asUser(owner, "update public.social_posts set content='Edited old review',rating=3.8 where content='historical'"));
  assert.equal(Number(sql("select rating from public.social_posts where content='Edited old review'")), 3.8);
  for (const table of ["media_ratings", "social_posts", "room_takes", "user_media_items"]) {
    for (const bad of ["0", "-0.25", "0.1", "3.3", "5.25", "'NaN'", "'Infinity'"]) {
      denied(asUser(owner, `insert into public.${table}(user_id,rating) values('${owner}',${bad})`), /quarter|check constraint|overflow/i);
    }
    denied(asUser(other, `insert into public.${table}(user_id,rating) values('${owner}',3.25)`), /row.level security/i);
    denied(asUser("", `insert into public.${table}(user_id,rating) values('${owner}',3.25)`, "anon"), /permission denied/i);
    sql(asUser(owner, `insert into public.${table}(user_id,rating) values('${owner}',null)`));
  }
  for (const args of ["2,1,null,3.3,null", "2,1,null,0,null", "2,1,null,5.25,null"]) {
    denied(asUser(owner, `select public.save_finished_tv_scope('${item}',${args})`), /Invalid season, episode, rating/i);
  }
  denied(asUser(other, `select public.save_finished_tv_scope('${item}',3,null,null,3.25,null,true)`), /Finished title not found/i);
  denied(asUser("", `select public.save_finished_tv_scope('${item}',3,null,null,3.25,null,true)`, "anon"), /permission denied/i);
  sql(asUser(owner, `select public.save_finished_tv_scope('${item}',3,null,null,null,'Review without a rating',false)`));
  assert.equal(sql("select rating is null from public.finished_tv_scopes where season_number=3"), "t");
  console.log("PASS: isolated PostgreSQL migration, all 20 values, edit/reload/delete, legacy preservation, TV wrappers/spoilers, owner/stranger/guest, invalid values, unchanged RLS/grants.");
} finally {
  if (started) run("pg_ctl", ["-D", data, "-m", "immediate", "-w", "stop"]);
  rmSync(root, { recursive: true, force: true });
}
