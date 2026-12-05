/**
 * Tests the real completion-trigger bodies in a disposable PostgreSQL instance.
 * Never connects to DATABASE_URL; hosted Supabase access is SELECT-only.
 * This does not certify production auth/RLS or the separate historical repair.
 */
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import { readAuditSql } from "./audit-book-artwork";

const output = resolve("generated-artifacts/book-artwork-audit");
await mkdir(output, { recursive: true });
const functions = await readAuditSql(`select p.proname,p.prosrc from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
  and p.proname in ('prepare_list_item_completion','record_list_item_completion')`);
if (functions.length !== 2 || functions.some(fn => /\b(execute|dblink|http_post|http_get|pg_read_file|pg_write_file)\b/i.test(fn.prosrc))) {
  throw new Error("Unexpected completion functions; refusing the fixture");
}
const scratch = await mkdtemp(join(output, "scratch-"));
const data = join(scratch, "data");
const socket = join(scratch, "socket");
await mkdir(socket);
// Deliberately exclude inherited PG*, DATABASE_URL, and credentials from libpq.
const env = { PATH: process.env.PATH!, LANG: "C" };
const run = (name: string, args: string[]) => execFileSync(name, args, {
  env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30_000,
});
let started = false;
try {
  run("initdb", ["-D", data, "-A", "trust", "-U", "artwork_fixture", "--no-locale"]);
  run("pg_ctl", ["-D", data, "-l", join(scratch, "postgres.log"), "-o",
    `-h '' -k '${socket}' -p 56433 -F`, "-w", "start"]);
  started = true;
  const definitions = functions.map(fn => {
    if (fn.prosrc.includes("$artwork_fixture$")) throw new Error("Unexpected SQL delimiter");
    return `create function public.${fn.proname}() returns trigger language plpgsql
      as $artwork_fixture$${fn.prosrc}$artwork_fixture$;`;
  }).join("\n");
  const sql = `
    begin;
    create table public.lists(id uuid primary key,user_id uuid,is_default boolean,title text);
    create table public.list_items(
      id uuid primary key,list_id uuid,user_id uuid,title text,media_type text,
      external_id text,external_source text,canonical_media_id uuid,image_url text,
      progress integer,total integer,progress_mode text,completed_at timestamptz,notes text
    );
    create table public.media_progress_events(
      list_item_id uuid,user_id uuid,event_type text,previous_progress integer,previous_total integer,
      progress integer,total integer,progress_mode text,media_type text,media_title text,
      media_external_id text,media_external_source text,occurred_at timestamptz
    );
    ${definitions}
    create trigger prepare_completion before insert or update on public.list_items
      for each row execute function public.prepare_list_item_completion();
    create trigger record_completion after insert or update on public.list_items
      for each row execute function public.record_list_item_completion();
    create function public.forbid_identity_side_effect() returns trigger language plpgsql as $guard$
      begin raise exception 'Image-only update fired an identity/progress/DNA guard'; end $guard$;
    create trigger identity_guard before update of external_id,external_source,canonical_media_id
      on public.list_items for each row execute function public.forbid_identity_side_effect();
    create trigger eligibility_guard after update of user_id
      on public.list_items for each row execute function public.forbid_identity_side_effect();
    insert into public.lists values
      ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000005',true,'Finished'),
      ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000005',true,'Currently');
    insert into public.list_items(id,list_id,user_id,title,media_type,external_id,external_source,
      canonical_media_id,image_url,progress,total,progress_mode,notes)
      values
      ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000005','Fixture finished book','book','original-edition-1',
        'googlebooks','00000000-0000-4000-8000-000000000006','https://fixture.invalid/old',25,300,'pages','Keep my notes'),
      ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000002',
        '00000000-0000-4000-8000-000000000005','Fixture current book','book','original-edition-2',
        'googlebooks','00000000-0000-4000-8000-000000000007','https://fixture.invalid/old',50,300,'pages','Keep my other notes');
    create temporary table before_items as select to_jsonb(t)-'image_url' as value from public.list_items t;
    create temporary table before_events as select to_jsonb(t) as value from public.media_progress_events t;
    update public.list_items set image_url='https://fixture.invalid/new'
      where image_url='https://fixture.invalid/old';
    update public.list_items set image_url='https://fixture.invalid/new'
      where image_url='https://fixture.invalid/old'; -- second application is a no-op
    do $assert$
    begin
      if exists((select value from before_items except select to_jsonb(t)-'image_url' from public.list_items t)
        union all (select to_jsonb(t)-'image_url' from public.list_items t except select value from before_items))
        then raise exception 'Non-image list fields changed'; end if;
      if exists((select value from before_events except select to_jsonb(t) from public.media_progress_events t)
        union all (select to_jsonb(t) from public.media_progress_events t except select value from before_events))
        then raise exception 'Progress events changed'; end if;
      if (select count(*) from public.list_items where image_url='https://fixture.invalid/new')<>2
        then raise exception 'Fixture did not exercise image replacement'; end if;
      if (select count(*) from public.media_progress_events)<>1
        then raise exception 'Finished fixture did not create the expected initial event'; end if;
    end $assert$;
    rollback;
  `;
  const sqlPath = join(output, "completion-trigger-fixture.sql");
  await writeFile(sqlPath, sql);
  run("psql", ["-X", "-h", socket, "-p", "56433", "-U", "artwork_fixture", "-d", "postgres",
    "-v", "ON_ERROR_STOP=1", "-f", sqlPath]);
  const result = {
    passed: true, checked_at: new Date().toISOString(), hosted_access: "SELECT-only",
    writes_target: "disposable Unix-socket PostgreSQL fixture; not the Replit or hosted app database",
    real_functions_tested: functions.map(fn => fn.proname),
    cases: ["Finished and Currently", "All non-image list fields unchanged",
      "No additional completion events", "Column-specific identity/eligibility guards not invoked",
      "Compare-and-set repeat application changed zero rows"],
    not_certified: ["Production RLS/auth", "Network analytics trigger", "Top 5 revision behavior",
      "Historical production repair execution"],
  };
  await writeFile(join(output, "completion-trigger-test.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally {
  if (started) run("pg_ctl", ["-D", data, "-m", "immediate", "-w", "stop"]);
  await rm(scratch, { recursive: true, force: true });
}
