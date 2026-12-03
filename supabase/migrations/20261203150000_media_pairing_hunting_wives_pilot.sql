-- PREPARED ONLY. Do not apply to hosted Supabase without separate approval.
begin;

create table public.media_pairing_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade
    references auth.users(id) on delete cascade,
  source_title text not null default 'The Hunting Wives' check (source_title = 'The Hunting Wives'),
  source_media_type text not null default 'tv' check (source_media_type = 'tv'),
  source_external_source text not null default 'tmdb' check (source_external_source = 'tmdb'),
  source_external_id text not null default '244447' check (source_external_id = '244447'),
  source_canonical_media_id uuid references public.canonical_media(id) on delete set null,
  suggested_title text not null check (length(btrim(suggested_title)) between 1 and 500),
  suggested_media_type text not null check (suggested_media_type in ('movie','tv','book','music','podcast','youtube')),
  suggested_external_source text not null check (suggested_external_source in ('tmdb','googlebooks','openlibrary','itunes','spotify','youtube')),
  suggested_external_id text not null check (length(suggested_external_id) between 1 and 200),
  suggested_canonical_media_id uuid references public.canonical_media(id) on delete set null,
  interaction_version text not null default 'try-next-private-pilot-v1'
    check (interaction_version = 'try-next-private-pilot-v1'),
  created_at timestamptz not null default now(),
  constraint media_pairing_not_self check (not (
    suggested_media_type = source_media_type and suggested_external_source = source_external_source
    and suggested_external_id = source_external_id)),
  constraint media_pairing_unique_contributor_pair unique (
    user_id, source_media_type, source_external_source, source_external_id,
    suggested_media_type, suggested_external_source, suggested_external_id)
);

create index media_pairing_suggestions_created on public.media_pairing_suggestions(created_at desc);
create index media_pairing_suggestions_owner_created on public.media_pairing_suggestions(user_id, created_at desc);
create unique index media_pairing_unique_known_work on public.media_pairing_suggestions(user_id, suggested_canonical_media_id)
  where suggested_canonical_media_id is not null;
alter table public.media_pairing_suggestions enable row level security;
revoke all on public.media_pairing_suggestions from public, anon, authenticated;
grant select on public.media_pairing_suggestions to authenticated;
grant select, insert, delete on public.media_pairing_suggestions to service_role;
create policy media_pairing_read_own on public.media_pairing_suggestions
  for select to authenticated using (user_id = (select auth.uid()));
-- Only the authenticated Edge Function can write or remove rows. No public
-- aggregates or raw contribution access for other members.

-- Internal abuse counter: removing a suggestion must not reset the daily cap.
create table public.media_pairing_submission_limits (
  user_id uuid not null references public.users(id) on delete cascade
    references auth.users(id) on delete cascade,
  day date not null,
  submissions integer not null default 0 check (submissions between 0 and 20),
  primary key (user_id, day)
);
alter table public.media_pairing_submission_limits enable row level security;
revoke all on public.media_pairing_submission_limits from public, anon, authenticated, service_role;

create function public.submit_media_pairing_pilot(
  p_user_id uuid, p_title text, p_type text, p_source text, p_external_id text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  source_canonical uuid;
  target_canonical uuid;
begin
  if not exists(select 1 from public.users where id = p_user_id and is_persona = false) then
    raise exception 'pairing_account';
  end if;
  -- Serialize all submissions by an account: limits and retries cannot race.
  perform pg_advisory_xact_lock(hashtextextended('media-pairing:' || p_user_id::text, 0));
  if exists(select 1 from public.media_pairing_suggestions where user_id = p_user_id
      and suggested_external_source = p_source and suggested_external_id = p_external_id
      and suggested_media_type = p_type) then return; end if;
  -- Reuse exact existing verified aliases only. Never create/merge catalog
  -- records or infer a cross-provider identity from a title string.
  select a.canonical_media_id into source_canonical
    from public.media_provider_aliases a join public.canonical_media c on c.id = a.canonical_media_id
    where a.external_source = 'tmdb' and a.external_id = '244447' and a.source_verified and c.media_type = 'tv';
  select a.canonical_media_id into target_canonical
    from public.media_provider_aliases a join public.canonical_media c on c.id = a.canonical_media_id
    where a.external_source = p_source and a.external_id = p_external_id and a.source_verified and c.media_type = p_type;
  if source_canonical is not null and source_canonical = target_canonical then
    raise exception 'pairing_self';
  end if;
  if target_canonical is not null and exists(select 1 from public.media_pairing_suggestions
      where user_id = p_user_id and suggested_canonical_media_id = target_canonical) then
    return;
  end if;
  if coalesce((select submissions from public.media_pairing_submission_limits
      where user_id = p_user_id and day = (now() at time zone 'UTC')::date), 0) >= 20
     or (select count(*) from public.media_pairing_suggestions where user_id = p_user_id) >= 100 then
    raise exception 'pairing_limit';
  end if;
  insert into public.media_pairing_suggestions (
    user_id, suggested_title, suggested_media_type, suggested_external_source, suggested_external_id,
    source_canonical_media_id, suggested_canonical_media_id
  ) values (p_user_id, p_title, p_type, p_source, p_external_id, source_canonical, target_canonical);
  insert into public.media_pairing_submission_limits(user_id, day, submissions)
    values (p_user_id, (now() at time zone 'UTC')::date, 1)
    on conflict (user_id, day) do update set submissions = public.media_pairing_submission_limits.submissions + 1;
end $$;
revoke all on function public.submit_media_pairing_pilot(uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.submit_media_pairing_pilot(uuid,text,text,text,text) to service_role;
commit;
