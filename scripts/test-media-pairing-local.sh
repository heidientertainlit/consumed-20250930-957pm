#!/usr/bin/env bash
# Disposable PostgreSQL only. Never reads project database URLs or secrets.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="$(mktemp -d /tmp/media-pairing-pg.XXXXXX)"
SOCKET_DIR="$(mktemp -d /tmp/media-pairing-sock.XXXXXX)"
trap 'pg_ctl -D "$DATA_DIR" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA_DIR" "$SOCKET_DIR"' EXIT
initdb -D "$DATA_DIR" --no-locale --encoding=UTF8 >/dev/null
pg_ctl -D "$DATA_DIR" -o "-k '$SOCKET_DIR' -p 55457 -c listen_addresses='' -c fsync=off" start >/dev/null
PSQL=(psql -X -q -v ON_ERROR_STOP=1 -h "$SOCKET_DIR" -p 55457 -U "$(whoami)" -d postgres)
"${PSQL[@]}" <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users select ('00000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid from generate_series(1,4) n;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
create table public.users(id uuid primary key references auth.users on delete cascade, is_persona boolean not null default false);
insert into public.users select id, false from auth.users;
update public.users set is_persona = true where id = '00000000-0000-4000-8000-000000000004';
create table public.canonical_media(id uuid primary key, media_type text);
create table public.media_provider_aliases(external_source text, external_id text, source_verified boolean,
  canonical_media_id uuid references public.canonical_media);
insert into public.canonical_media values ('10000000-0000-4000-8000-000000000001','tv');
insert into public.media_provider_aliases values
  ('tmdb','244447',true,'10000000-0000-4000-8000-000000000001'),
  ('tmdb','999',true,'10000000-0000-4000-8000-000000000001');
create function assert_true(ok boolean,label text) returns void language plpgsql as $$
begin if not coalesce(ok,false) then raise exception 'FAIL: %',label; end if; raise notice 'PASS: %',label; end $$;
create function rejects(q text,label text) returns void language plpgsql as $$
declare failed boolean=false;
begin begin execute q; exception when others then failed=true; end;
  perform assert_true(failed,label); end $$;
SQL
"${PSQL[@]}" -f "$ROOT/supabase/migrations/20261203150000_media_pairing_hunting_wives_pilot.sql"
"${PSQL[@]}" <<'SQL'
set role service_role;
select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000001','Movie','movie','tmdb','1');
select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000001','Changed title','movie','tmdb','1');
select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000002','Movie','movie','tmdb','1');
reset role;
select assert_true((select count(*)=2 from media_pairing_suggestions),'independent users; duplicate retry creates no extra row');
select assert_true((select submissions=1 from media_pairing_submission_limits where user_id='00000000-0000-4000-8000-000000000001'),'retry does not consume another daily slot');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select assert_true((select count(*)=1 from media_pairing_suggestions),'owner reads only own submission');
select rejects($q$insert into media_pairing_suggestions(user_id,suggested_title,suggested_media_type,suggested_external_source,suggested_external_id)
values ('00000000-0000-4000-8000-000000000001','Fake','movie','tmdb','2')$q$,'client cannot insert unverified metadata');
select rejects($q$select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000002','Fake','movie','tmdb','2')$q$,'client cannot impersonate another contributor through service function');
select rejects($q$delete from media_pairing_suggestions$q$,'client cannot bypass endpoint removal');
select rejects($q$select * from media_pairing_submission_limits$q$,'abuse counters are not public');
reset role;
set role anon;
select rejects($q$select * from media_pairing_suggestions$q$,'guests cannot read submissions');
reset role;
set role service_role;
select rejects($q$select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000001','Self','tv','tmdb','244447')$q$,'same identity is rejected');
select rejects($q$select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000001','Alias','tv','tmdb','999')$q$,'same canonical work is rejected');
select rejects($q$select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000004','Persona','movie','tmdb','3')$q$,'personas cannot submit');
select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000001','Movie','movie','tmdb', n::text) from generate_series(2,20) n;
select rejects($q$select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000001','Extra','movie','tmdb','21')$q$,'daily cap enforced');
delete from media_pairing_suggestions where user_id='00000000-0000-4000-8000-000000000001';
select rejects($q$select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000001','Extra','movie','tmdb','21')$q$,'deletion does not reset daily cap');
reset role;
select assert_true((select count(*)=1 from media_pairing_suggestions where user_id='00000000-0000-4000-8000-000000000002'),'other contributor support preserved');
delete from auth.users where id='00000000-0000-4000-8000-000000000002';
select assert_true((select count(*)=0 from media_pairing_suggestions),'auth deletion cascades');
select assert_true(not has_function_privilege('authenticated','public.submit_media_pairing_pilot(uuid,text,text,text,text)','execute'),'write RPC is service-only');
SQL
# Concurrent independent calls must create one row and consume one rate slot.
PIDS=()
for n in $(seq 1 8); do
  "${PSQL[@]}" -c "set role service_role; select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000003','Concurrent','movie','tmdb','100');" >/dev/null &
  PIDS+=("$!")
done
for pid in "${PIDS[@]}"; do wait "$pid"; done
"${PSQL[@]}" <<'SQL'
select assert_true((select count(*)=1 from media_pairing_suggestions),'concurrent duplicates are idempotent');
select assert_true((select submissions=1 from media_pairing_submission_limits where user_id='00000000-0000-4000-8000-000000000003'),'concurrent retries consume one daily slot');
insert into public.canonical_media values ('10000000-0000-4000-8000-000000000002','book');
insert into public.media_provider_aliases values
  ('googlebooks','book123',true,'10000000-0000-4000-8000-000000000002'),
  ('openlibrary','OL2W',true,'10000000-0000-4000-8000-000000000002');
set role service_role;
select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000003','Book','book','googlebooks','book123');
select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000003','Book alias','book','openlibrary','OL2W');
reset role;
select assert_true((select count(*)=1 from media_pairing_suggestions where suggested_media_type='book'),'known cross-provider aliases do not double-count a contribution');
delete from public.users where id='00000000-0000-4000-8000-000000000003';
select assert_true((select count(*)=0 from media_pairing_suggestions),'public account deletion cascades');
select assert_true((select count(*)=0 from media_pairing_submission_limits where user_id='00000000-0000-4000-8000-000000000003'),'deletion cleans internal counters');
SQL
# Apply the second migration over existing private data, not an empty schema.
"${PSQL[@]}" <<'SQL'
insert into auth.users values ('00000000-0000-4000-8000-000000000005'),('00000000-0000-4000-8000-000000000006');
insert into public.users select id,false from auth.users where id in
  ('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000006');
set role service_role;
select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000005','Private book','book','googlebooks','book123');
select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000005','Private movie','movie','tmdb','101');
reset role;
SQL
"${PSQL[@]}" -f "$ROOT/supabase/migrations/20261203170000_media_pairing_public_pilot.sql"
"${PSQL[@]}" <<'SQL'
select assert_true((select count(*)=0 from media_pairing_suggestions where is_public),'migration never retroactively publishes private rows');
set role service_role;
select assert_true((select count(*)=0 from get_media_pairing_community_pilot()),'shared projection initially excludes all old private data');
select publish_media_pairing_pilot('00000000-0000-4000-8000-000000000005','Verified book','book','openlibrary','OL2W','https://example.invalid/book.jpg');
select assert_true((select count(*)=1 from get_media_pairing_community_pilot()),'explicitly reselecting a private work publishes only that work');
select assert_true((select count(*)=2 from media_pairing_suggestions where user_id='00000000-0000-4000-8000-000000000005'),'promotion through known alias does not duplicate owner records');
select publish_media_pairing_pilot('00000000-0000-4000-8000-000000000006','Another book edition','book','openlibrary','OL2W','https://example.invalid/other.jpg');
select assert_true((select count(*)=1 from get_media_pairing_community_pilot()),'independent cross-provider support creates one shared poster');
select assert_true((select jsonb_array_length(aliases)=2 from get_media_pairing_community_pilot()),'only verified catalog aliases support cross-provider dedupe');
select assert_true((select array_agg(k order by k)=array['aliases','canonical_media_id','external_id','external_source','poster_url','title','type']
  from get_media_pairing_community_pilot() c cross join lateral jsonb_object_keys(to_jsonb(c)) k),'projection contains media metadata only, no contributor IDs or private records');
select submit_media_pairing_pilot('00000000-0000-4000-8000-000000000006','Legacy remains private','movie','tmdb','102');
select assert_true((select count(*)=1 from get_media_pairing_community_pilot()),'old clients can still save privately after the migration');
select rejects($q$select publish_media_pairing_pilot('00000000-0000-4000-8000-000000000005','Self','tv','tmdb','244447','')$q$,'publication cannot bypass self rejection');
select rejects($q$select publish_media_pairing_pilot('00000000-0000-4000-8000-000000000004','Persona','movie','tmdb','103','')$q$,'publication cannot bypass human account check');
select rejects($q$select publish_media_pairing_pilot('00000000-0000-4000-8000-000000000001','Over limit','movie','tmdb','104','')$q$,'publication preserves daily limits');
select rejects($q$select publish_media_pairing_pilot('00000000-0000-4000-8000-000000000005','Invalid artwork','movie','tmdb','105','javascript:alert(1)')$q$,'unsafe artwork cannot be stored');
select assert_true((select count(*)=0 from media_pairing_suggestions where suggested_external_id='105'),'invalid artwork rolls back the underlying contribution too');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000005',false);
select assert_true((select count(*)=2 from media_pairing_suggestions),'raw-table owner-only policy preserved after publishing');
select rejects($q$update media_pairing_suggestions set is_public=true$q$,'client cannot publish raw rows');
select rejects($q$select * from get_media_pairing_community_pilot()$q$,'shared projection RPC is service-only, authenticated clients use checked HTTP handler');
select rejects($q$select publish_media_pairing_pilot('00000000-0000-4000-8000-000000000006','Forged','movie','tmdb','106','')$q$,'client cannot impersonate a publisher');
reset role;
set role anon;
select rejects($q$select * from get_media_pairing_community_pilot()$q$,'anonymous direct shared RPC rejected');
select rejects($q$select * from media_pairing_suggestions$q$,'anonymous raw-table access still rejected');
reset role;
delete from public.users where id='00000000-0000-4000-8000-000000000005';
set role service_role;
select assert_true((select count(*)=1 from get_media_pairing_community_pilot()),'other support keeps a poster after account deletion');
delete from media_pairing_suggestions where user_id='00000000-0000-4000-8000-000000000006' and is_public;
select assert_true((select count(*)=0 from get_media_pairing_community_pilot()),'removing last public supporter removes the poster without publishing private rows');
reset role;
SQL
echo 'Media pairing disposable PostgreSQL checks passed, including public-pilot migration.'
