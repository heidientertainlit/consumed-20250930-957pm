-- Profile picks are independent of consumption lists, ratings and Play ranks.
begin;

create table public.profile_top_fives (
  user_id uuid not null references public.users(id) on delete cascade,
  media_type text not null check (media_type in ('movie','tv','book','music','podcast','game','youtube')),
  picks jsonb not null default '[]'::jsonb
    check (jsonb_typeof(picks) = 'array' and jsonb_array_length(picks) <= 5),
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, media_type)
);

alter table public.profile_top_fives enable row level security;
revoke all on public.profile_top_fives from public, anon, authenticated;
grant select on public.profile_top_fives to authenticated;
grant all on public.profile_top_fives to service_role;

-- Reuse the existing owner / unblocked accepted-friend privacy boundary.
create policy "profile_top_fives_owner_or_friend_reads"
on public.profile_top_fives for select to authenticated
using (public.can_read_dna_profile(user_id));

create function public.save_profile_top_five(
  p_media_type text,
  p_picks jsonb,
  p_expected_revision bigint
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  owner_id uuid := auth.uid();
  current_revision bigint;
  item jsonb;
  result public.profile_top_fives;
begin
  if owner_id is null then
    raise exception 'Sign in to edit your Top 5' using errcode = '42501';
  end if;
  if p_media_type is null or p_media_type not in ('movie','tv','book','music','podcast','game','youtube') then
    raise exception 'Invalid media type' using errcode = '22023';
  end if;
  if p_picks is null or jsonb_typeof(p_picks) <> 'array' then
    raise exception 'Picks must be an array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_picks) > 5 then
    raise exception 'Each media type can have up to five picks' using errcode = '22023';
  end if;
  if p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'Invalid revision' using errcode = '22023';
  end if;
  for item in select value from jsonb_array_elements(p_picks) loop
    if jsonb_typeof(item) <> 'object'
      or jsonb_typeof(item->'title') is distinct from 'string'
      or length(btrim(item->>'title')) not between 1 and 500
      or item->>'media_type' is distinct from p_media_type
      or jsonb_typeof(item->'external_source') is distinct from 'string'
      or length(btrim(item->>'external_source')) not between 1 and 100
      or jsonb_typeof(item->'external_id') is distinct from 'string'
      or length(btrim(item->>'external_id')) not between 1 and 500
      or (item->>'image_url' is not null and (
        jsonb_typeof(item->'image_url') <> 'string'
        or length(item->>'image_url') > 3000
        or item->>'image_url' !~* '^https?://'))
      or (item->>'creator' is not null and (
        jsonb_typeof(item->'creator') <> 'string' or length(item->>'creator') > 1000))
      or (item->>'media_subtype' is not null and (
        jsonb_typeof(item->'media_subtype') <> 'string' or length(item->>'media_subtype') > 100))
      or exists (
        select 1 from jsonb_object_keys(item) as field(name)
        where name not in ('title','creator','media_type','media_subtype','image_url','external_source','external_id')
      )
    then
      raise exception 'Invalid media pick' using errcode = '22023';
    end if;
  end loop;
  if exists (
    select 1 from jsonb_array_elements(p_picks) as element
    group by element->>'external_source', element->>'external_id'
    having count(*) > 1
  ) then
    raise exception 'That title is already in this Top 5' using errcode = '22023';
  end if;

  -- Serializes creation as well as edits, without trusting a client owner ID.
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text || ':' || p_media_type, 0));
  select revision into current_revision from public.profile_top_fives
  where user_id = owner_id and media_type = p_media_type for update;
  if coalesce(current_revision, 0) <> p_expected_revision then
    raise exception 'Top 5 changed in another window' using errcode = '40001';
  end if;

  insert into public.profile_top_fives(user_id, media_type, picks, revision)
  values(owner_id, p_media_type, p_picks, 1)
  on conflict (user_id, media_type) do update
    set picks = excluded.picks,
        revision = profile_top_fives.revision + 1,
        updated_at = now()
  returning * into result;
  return to_jsonb(result);
end;
$$;

revoke all on function public.save_profile_top_five(text,jsonb,bigint) from public, anon, authenticated;
grant execute on function public.save_profile_top_five(text,jsonb,bigint) to authenticated;
notify pgrst, 'reload schema';
commit;
