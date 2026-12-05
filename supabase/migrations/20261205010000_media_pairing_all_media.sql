-- PREPARED ONLY. Requires explicit approval before hosted execution.
begin;

-- Preserve existing records and owner-only RLS. Expand only the source scope.
alter table public.media_pairing_suggestions
  drop constraint media_pairing_suggestions_source_title_check,
  drop constraint media_pairing_suggestions_source_media_type_check,
  drop constraint media_pairing_suggestions_source_external_source_check,
  drop constraint media_pairing_suggestions_source_external_id_check,
  add constraint media_pairing_source_title_valid check (length(btrim(source_title)) between 1 and 500),
  add constraint media_pairing_source_type_valid check (source_media_type in ('movie','tv','book','music','podcast','youtube')),
  add constraint media_pairing_source_provider_valid check (source_external_source in ('tmdb','googlebooks','openlibrary','itunes','spotify','youtube')),
  add constraint media_pairing_source_id_valid check (length(source_external_id) between 1 and 200);
drop index public.media_pairing_unique_known_work;
create unique index media_pairing_unique_known_work on public.media_pairing_suggestions(
  user_id, source_media_type, source_external_source, source_external_id, suggested_canonical_media_id)
  where suggested_canonical_media_id is not null;
create index media_pairing_source_public_recent on public.media_pairing_suggestions(
  source_media_type, source_external_source, source_external_id, published_at desc, id desc) where is_public;
create index media_pairing_source_owner on public.media_pairing_suggestions(
  user_id, source_media_type, source_external_source, source_external_id, created_at desc);

create function public.save_media_pairing(
  p_user_id uuid, p_origin_title text, p_origin_type text, p_origin_source text, p_origin_id text,
  p_title text, p_type text, p_source text, p_external_id text, p_poster_url text, p_publish boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare
  source_canonical uuid;
  target_canonical uuid;
  existing_id uuid;
begin
  if not exists(select 1 from public.users where id = p_user_id and is_persona = false) then
    raise exception 'pairing_account';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('media-pairing:' || p_user_id::text, 0));
  if p_origin_type = p_type and p_origin_source = p_source and p_origin_id = p_external_id then
    raise exception 'pairing_self';
  end if;
  select a.canonical_media_id into source_canonical
    from public.media_provider_aliases a join public.canonical_media c on c.id = a.canonical_media_id
    where a.external_source = p_origin_source and a.external_id = p_origin_id
      and a.source_verified and c.media_type = p_origin_type;
  select a.canonical_media_id into target_canonical
    from public.media_provider_aliases a join public.canonical_media c on c.id = a.canonical_media_id
    where a.external_source = p_source and a.external_id = p_external_id
      and a.source_verified and c.media_type = p_type;
  if source_canonical is not null and source_canonical = target_canonical then
    raise exception 'pairing_self';
  end if;
  select id into existing_id from public.media_pairing_suggestions
    where user_id = p_user_id and source_media_type = p_origin_type
      and source_external_source = p_origin_source and source_external_id = p_origin_id
      and ((suggested_media_type = p_type and suggested_external_source = p_source and suggested_external_id = p_external_id)
        or (target_canonical is not null and suggested_canonical_media_id = target_canonical))
    limit 1;
  if existing_id is not null then
    if p_publish then
      update public.media_pairing_suggestions
        set is_public = true, published_at = coalesce(published_at, now()),
          suggested_poster_url = coalesce(p_poster_url, ''),
          interaction_version = 'try-next-community-pilot-v1'
        where id = existing_id;
    end if;
    return;
  end if;
  -- These caps remain account-wide, not multiplied by the number of pages.
  if coalesce((select submissions from public.media_pairing_submission_limits
      where user_id = p_user_id and day = (now() at time zone 'UTC')::date), 0) >= 20
     or (select count(*) from public.media_pairing_suggestions where user_id = p_user_id) >= 100 then
    raise exception 'pairing_limit';
  end if;
  insert into public.media_pairing_suggestions (
    user_id, source_title, source_media_type, source_external_source, source_external_id,
    source_canonical_media_id, suggested_title, suggested_media_type, suggested_external_source,
    suggested_external_id, suggested_canonical_media_id, suggested_poster_url,
    is_public, published_at, interaction_version
  ) values (
    p_user_id, p_origin_title, p_origin_type, p_origin_source, p_origin_id,
    source_canonical, p_title, p_type, p_source, p_external_id, target_canonical,
    case when p_publish then coalesce(p_poster_url, '') else '' end,
    p_publish, case when p_publish then now() else null end,
    case when p_publish then 'try-next-community-pilot-v1' else 'try-next-private-pilot-v1' end
  );
  insert into public.media_pairing_submission_limits(user_id, day, submissions)
    values (p_user_id, (now() at time zone 'UTC')::date, 1)
    on conflict (user_id, day) do update set submissions = public.media_pairing_submission_limits.submissions + 1;
end $$;
revoke all on function public.save_media_pairing(uuid,text,text,text,text,text,text,text,text,text,boolean) from public, anon, authenticated;
grant execute on function public.save_media_pairing(uuid,text,text,text,text,text,text,text,text,text,boolean) to service_role;

-- Old app versions retain their original private/publish contracts and exact
-- Hunting Wives scope; they cannot modify another source's contributions.
create or replace function public.submit_media_pairing_pilot(
  p_user_id uuid, p_title text, p_type text, p_source text, p_external_id text
) returns void language sql security definer set search_path = '' as $$
  select public.save_media_pairing(p_user_id, 'The Hunting Wives', 'tv', 'tmdb', '244447',
    p_title, p_type, p_source, p_external_id, '', false);
$$;
create or replace function public.publish_media_pairing_pilot(
  p_user_id uuid, p_title text, p_type text, p_source text, p_external_id text, p_poster_url text
) returns void language sql security definer set search_path = '' as $$
  select public.save_media_pairing(p_user_id, 'The Hunting Wives', 'tv', 'tmdb', '244447',
    p_title, p_type, p_source, p_external_id, p_poster_url, true);
$$;

create function public.get_media_pairing_community(p_origin_type text, p_origin_source text, p_origin_id text)
returns table(title text, type text, poster_url text, external_source text, external_id text,
  canonical_media_id uuid, aliases jsonb)
language sql stable security definer set search_path = '' as $$
  with recent as (
    select s.id, s.suggested_title, s.suggested_media_type, s.suggested_poster_url,
      s.suggested_external_source, s.suggested_external_id, s.suggested_canonical_media_id, s.published_at
    from public.media_pairing_suggestions s
    where s.is_public and s.source_media_type = p_origin_type
      and s.source_external_source = p_origin_source and s.source_external_id = p_origin_id
    order by s.published_at desc, s.id desc limit 1000
  ), unique_works as (
    select distinct on (coalesce(r.suggested_canonical_media_id::text,
      r.suggested_media_type || ':' || r.suggested_external_source || ':' || r.suggested_external_id)) r.*
    from recent r
    order by coalesce(r.suggested_canonical_media_id::text,
      r.suggested_media_type || ':' || r.suggested_external_source || ':' || r.suggested_external_id),
      r.published_at desc, r.id desc
  )
  select u.suggested_title, u.suggested_media_type, u.suggested_poster_url,
    u.suggested_external_source, u.suggested_external_id, u.suggested_canonical_media_id,
    coalesce((select jsonb_agg(jsonb_build_object('source', a.external_source,
      'externalId', a.external_id, 'type', u.suggested_media_type)) from (
        select a.external_source, a.external_id from public.media_provider_aliases a
        where a.canonical_media_id = u.suggested_canonical_media_id and a.source_verified
        order by a.external_source, a.external_id limit 50
      ) a), '[]'::jsonb)
  from unique_works u order by u.published_at desc, u.id desc limit 40;
$$;
revoke all on function public.get_media_pairing_community(text,text,text) from public, anon, authenticated;
grant execute on function public.get_media_pairing_community(text,text,text) to service_role;
commit;
