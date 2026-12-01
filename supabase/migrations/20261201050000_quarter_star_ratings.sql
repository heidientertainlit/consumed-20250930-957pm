-- PREPARED ONLY: production application requires separate explicit approval.
-- No legacy ratings/reviews/activity_logs tables, grants, RLS, or data rewrites.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

alter table public.media_ratings alter column rating type numeric(3,2);
alter table public.media_ratings add constraint media_ratings_quarter_step
  check (rating between 0.25 and 5 and rating * 4 = trunc(rating * 4));

alter table public.finished_tv_scopes drop constraint finished_tv_scopes_rating_check;
alter table public.finished_tv_scopes add constraint finished_tv_scopes_rating_check
  check (rating between 0.25 and 5 and rating * 4 = trunc(rating * 4));

-- Replace ONLY the verified rating guard in the current owner-checked function.
-- Fail closed on source drift rather than overwriting a newer security fix.
-- CREATE OR REPLACE preserves ownership, grants, and the seven-argument wrapper.
do $migration$
declare
  definition text;
  previous_guard text := 'p_rating not between 0.5 and 5 or p_rating * 2 <> trunc(p_rating * 2)';
  next_guard text := 'p_rating not between 0.25 and 5 or p_rating * 4 <> trunc(p_rating * 4)';
begin
  select pg_get_functiondef('public.save_finished_tv_scope(uuid,integer,integer,text,numeric,text)'::regprocedure)
    into definition;
  if position(previous_guard in definition) = 0 then
    raise exception 'TV rating guard has changed; review the live function before applying this migration';
  end if;
  execute replace(definition, previous_guard, next_guard);
end;
$migration$;

-- Live inspection found nine historical off-step social ratings. Preserve them:
-- validate only inserts and actual rating changes, not edits to unrelated fields.
-- Also protects direct SDK writers without changing their existing authorization.
create function public.validate_quarter_star_rating() returns trigger
language plpgsql set search_path = pg_catalog
as $function$
begin
  if TG_OP = 'UPDATE' then
    if NEW.rating is not distinct from OLD.rating then return NEW; end if;
  end if;
  if NEW.rating is not null and not (
    NEW.rating >= 0.25 and NEW.rating <= 5 and
    NEW.rating::numeric * 4 = trunc(NEW.rating::numeric * 4)
  ) then
    raise exception 'Rating must be from 0.25 to 5 in quarter-star increments' using errcode = '22023';
  end if;
  return NEW;
end;
$function$;
revoke all on function public.validate_quarter_star_rating() from public, anon, authenticated;

create trigger validate_social_post_quarter_rating before insert or update of rating
  on public.social_posts for each row execute function public.validate_quarter_star_rating();
create trigger validate_room_take_quarter_rating before insert or update of rating
  on public.room_takes for each row execute function public.validate_quarter_star_rating();
create trigger validate_user_media_quarter_rating before insert or update of rating
  on public.user_media_items for each row execute function public.validate_quarter_star_rating();

commit;
