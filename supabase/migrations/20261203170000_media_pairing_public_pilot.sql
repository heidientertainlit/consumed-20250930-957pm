-- Prepared only. Requires specific hosted migration/deployment approval.
begin;

alter table public.media_pairing_suggestions
  add column is_public boolean not null default false,
  add column published_at timestamptz,
  add column suggested_poster_url text not null default ''
    check (length(suggested_poster_url) <= 2048 and
      (suggested_poster_url = '' or suggested_poster_url ~ '^https://')),
  add constraint media_pairing_public_timestamp check (is_public = (published_at is not null));
alter table public.media_pairing_suggestions
  drop constraint media_pairing_suggestions_interaction_version_check,
  add constraint media_pairing_suggestions_interaction_version_check
    check (interaction_version in ('try-next-private-pilot-v1', 'try-next-community-pilot-v1'));
create index media_pairing_public_recent on public.media_pairing_suggestions(published_at desc, id desc)
  where is_public;

-- No existing row is published. The legacy submit RPC continues writing
-- private rows; only a new explicit publish request can call this wrapper.
create function public.publish_media_pairing_pilot(
  p_user_id uuid, p_title text, p_type text, p_source text, p_external_id text, p_poster_url text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  target_canonical uuid;
begin
  perform public.submit_media_pairing_pilot(p_user_id, p_title, p_type, p_source, p_external_id);
  select a.canonical_media_id into target_canonical
    from public.media_provider_aliases a join public.canonical_media c on c.id = a.canonical_media_id
    where a.external_source = p_source and a.external_id = p_external_id
      and a.source_verified and c.media_type = p_type;
  update public.media_pairing_suggestions
    set is_public = true, published_at = coalesce(published_at, now()),
      suggested_poster_url = coalesce(p_poster_url, ''),
      interaction_version = 'try-next-community-pilot-v1'
    where user_id = p_user_id and (
      (suggested_external_source = p_source and suggested_external_id = p_external_id and suggested_media_type = p_type)
      or (target_canonical is not null and suggested_canonical_media_id = target_canonical));
  if not found then raise exception 'pairing_publish_missing'; end if;
end $$;
revoke all on function public.publish_media_pairing_pilot(uuid,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.publish_media_pairing_pilot(uuid,text,text,text,text,text) to service_role;

-- A bounded projection of media metadata, never raw contributor records.
-- The HTTP handler requires an authenticated human account before calling it.
create function public.get_media_pairing_community_pilot()
returns table(title text, type text, poster_url text, external_source text, external_id text,
  canonical_media_id uuid, aliases jsonb)
language sql stable security definer set search_path = '' as $$
  with recent as (
    select s.id, s.suggested_title, s.suggested_media_type, s.suggested_poster_url,
      s.suggested_external_source, s.suggested_external_id, s.suggested_canonical_media_id, s.published_at
    from public.media_pairing_suggestions s
    where s.is_public and s.source_media_type = 'tv' and s.source_external_source = 'tmdb'
      and s.source_external_id = '244447'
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
revoke all on function public.get_media_pairing_community_pilot() from public, anon, authenticated;
grant execute on function public.get_media_pairing_community_pilot() to service_role;
commit;
