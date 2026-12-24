-- Imported rows keep only the finish date their file supplied. Without one,
-- completed_at stays null instead of being stamped with the import time.
-- created_at still records when the row was imported.
create or replace function public.prepare_list_item_completion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_is_finished boolean;
begin
  if tg_op = 'UPDATE'
     and old.list_id is not distinct from new.list_id
     and old.completed_at is not distinct from new.completed_at then
    return new;
  end if;

  select exists (
    select 1
    from public.lists l
    where l.id = new.list_id
      and l.user_id = new.user_id
      and l.is_default = true
      and lower(trim(l.title)) like '%finished%'
      and lower(trim(l.title)) not like '%not finish%'
  ) into v_target_is_finished;

  if v_target_is_finished then
    if not (tg_op = 'INSERT' and new.import_batch_id is not null) then
      new.completed_at := coalesce(
        new.completed_at,
        case when tg_op = 'UPDATE' then old.completed_at end,
        now()
      );
    end if;
    if tg_op = 'INSERT' or old.list_id is distinct from new.list_id then
      new.progress := 100;
      new.progress_mode := 'percent';
    end if;
  end if;
  return new;
end;
$$;
