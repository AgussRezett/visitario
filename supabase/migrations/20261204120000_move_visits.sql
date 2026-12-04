-- A supervisor hands stops from one activador's day to another's (the route was split).
-- Only stops not started yet move: no arrival, no photos. On the other day they go last,
-- in the order they had; a store already there is not added twice. The stop leaves the
-- first day (soft delete, as everywhere) and a seller's request scheduled for it follows it.
-- The other day is created if there is none, published if the first one was.

create function public.move_visits(p_visits uuid[], p_to uuid)
returns table (moved integer, already integer, target_workday uuid)
language plpgsql security definer set search_path = '' as $$
declare
  me      uuid := private.current_person_id();
  w       public.workday%rowtype;
  ids     uuid[] := array(select distinct unnest(p_visits));
  existed boolean;
  base    integer;
  v       record;
  nid     uuid;
begin
  if me is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if cardinality(ids) = 0 or cardinality(ids) > 300 then
    raise exception 'Between 1 and 300 stops' using errcode = '22023';
  end if;
  select d.* into w from public.workday d
  where d.deleted_at is null
    and d.id = (select x.workday_id from public.visit x where x.id = ids[1] and x.deleted_at is null);
  -- Not seen is not found: another company's or team's day says nothing.
  if not found or (w.company_id, w.merchandiser_id) not in (select * from private.visible_merchandisers()) then
    raise exception 'Visit not found' using errcode = 'P0002';
  end if;
  if w.company_id not in (select private.companies_with_role('supervisor') union select private.companies_with_role('admin')) then
    raise exception 'Only a supervisor moves stops' using errcode = '42501';
  end if;
  if (select count(*) from public.visit x where x.id = any (ids) and x.workday_id = w.id and x.deleted_at is null) <> cardinality(ids) then
    raise exception 'The stops must be of the same day' using errcode = '22023';
  end if;
  if exists (select 1 from public.visit x where x.id = any (ids)
             and (x.work_status <> 'pending' or x.arrived_at is not null
                  or exists (select 1 from public.photo f where f.visit_id = x.id and f.deleted_at is null))) then
    raise exception 'Only stops not started yet can move' using errcode = '23514';
  end if;
  if p_to = w.merchandiser_id then
    raise exception 'The stops are already in that day' using errcode = '22023';
  end if;
  if (w.company_id, p_to) not in (select * from private.visible_merchandisers()) then
    raise exception 'Activador not found' using errcode = 'P0002';
  end if;

  select d.id into target_workday from public.workday d
  where d.company_id = w.company_id and d.merchandiser_id = p_to and d.work_date = w.work_date;
  existed := target_workday is not null;
  if not existed then
    insert into public.workday (company_id, merchandiser_id, work_date, status, created_by)
    values (w.company_id, p_to, w.work_date, w.status, me)
    returning id into target_workday;
  else
    update public.workday set deleted_at = null where id = target_workday and deleted_at is not null;
  end if;

  select coalesce(max(x.sort_order) + 1, 0) into base from public.visit x where x.workday_id = target_workday and x.deleted_at is null;
  moved := 0;
  already := 0;
  for v in select x.* from public.visit x where x.id = any (ids) order by x.sort_order, x.id loop
    select x.id into nid from public.visit x where x.workday_id = target_workday and x.store_id = v.store_id and x.deleted_at is null;
    if nid is null then
      insert into public.visit (company_id, workday_id, merchandiser_id, work_date, store_id, sort_order, task, added_by)
      values (w.company_id, target_workday, p_to, w.work_date, v.store_id, least(base + moved, 32767), v.task, me)
      returning id into nid;
      moved := moved + 1;
    else
      already := already + 1;
    end if;
    update public.activation_request a set visit_id = nid, scheduled_merchandiser = p_to
    where a.visit_id = v.id and a.deleted_at is null;
    update public.visit x set deleted_at = now() where x.id = v.id;
  end loop;
  return next;
end $$;
comment on function public.move_visits is 'A supervisor moves stops not started yet from one activador''s day to another''s, the same date; returns how many moved, how many the other day already had, and that day.';
revoke all on function public.move_visits(uuid[], uuid) from public, anon;
grant execute on function public.move_visits(uuid[], uuid) to authenticated;
