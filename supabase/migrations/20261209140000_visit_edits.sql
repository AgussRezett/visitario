-- Fixing a visit after finishing it, without undoing "finished": the real finish time stays.
-- A visit approved on its own (the activador is not reviewed) could not take a photo, a
-- statistic or a brand once finished: the database locked every approved visit, while the
-- visit itself and the app only lock one a supervisor approved. Now the same rule everywhere.
--
-- What changes after finishing is logged in visit_event as 'edited' (what: photos, displays,
-- metrics, brands, notes, answer). Light on purpose: one line per person and kind of change
-- every 15 minutes, however many changes it covers.

alter type public.visit_event_kind add value if not exists 'edited';

create or replace function private.visit_child_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me      uuid := private.current_person_id();
  vid     uuid;
  acting  text;
  review  public.review_status;
  auto    boolean;
begin
  if me is null then  -- service_role (Edge Functions) or maintenance
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and tg_table_name = 'photo' and current_setting('visitario.photo_crop', true) = 'on'
     and (to_jsonb(new) - array['crop', 'updated_at', 'version']) = (to_jsonb(old) - array['crop', 'updated_at', 'version']) then
    return new;
  end if;
  if tg_op = 'DELETE' then vid := old.visit_id; else vid := new.visit_id; end if;
  if tg_op = 'UPDATE' and new.visit_id <> old.visit_id then
    raise exception 'A record cannot move to another visit' using errcode = '23514';
  end if;
  acting := private.visit_role(vid);
  if acting is null then
    raise exception 'No permission on this visit' using errcode = '42501';
  end if;
  select v.review_status, v.auto_approved into review, auto from public.visit v where v.id = vid;
  -- Approved by a supervisor locks it; approved on its own (not reviewed) stays theirs to fix,
  -- as the visit itself (visit_guard) and the app say.
  if review = 'approved' and not auto then
    raise exception 'An approved visit is locked' using errcode = '42501';
  end if;
  if acting = 'supervisor' and tg_table_name in ('photo', 'visit_metric', 'visit_brand') then
    raise exception 'Photos and work are recorded by the merchandiser' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and tg_table_name = 'photo' then
    new.created_by := me;
    new.uploaded_at := null;  -- confirmed by the Edge Function after checking the file in R2
  elsif tg_op = 'INSERT' and tg_table_name = 'display' then
    new.created_by := me;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

-- One line per visit, person and kind of change every 15 minutes; only for finished visits
-- and only for people (an Edge Function confirming an upload is not a change).
create function private.log_visit_edit(p_visit uuid, p_what text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.current_person_id();
  v  record;
begin
  if me is null then return; end if;
  select x.company_id, x.work_status into v from public.visit x where x.id = p_visit;
  if not found or v.work_status not in ('done', 'refused', 'closed') then return; end if;
  if exists (select 1 from public.visit_event e
             where e.visit_id = p_visit and e.kind = 'edited' and e.to_value = p_what and e.actor_id = me
               and e.occurred_at > now() - interval '15 minutes') then
    return;
  end if;
  insert into public.visit_event (company_id, visit_id, actor_id, kind, to_value)
  values (v.company_id, p_visit, me, 'edited', p_what);
end $$;
revoke all on function private.log_visit_edit(uuid, text) from public;

create function private.visit_child_edited() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_visit_edit(
    case when tg_op = 'DELETE' then old.visit_id else new.visit_id end,
    case tg_table_name when 'photo' then 'photos' when 'display' then 'displays' when 'visit_metric' then 'metrics' else 'brands' end);
  return null;
end $$;
create trigger edited after insert or update or delete on public.photo        for each row execute function private.visit_child_edited();
create trigger edited after insert or update or delete on public.display      for each row execute function private.visit_child_edited();
create trigger edited after insert or update or delete on public.visit_metric for each row execute function private.visit_child_edited();
create trigger edited after insert or update or delete on public.visit_brand  for each row execute function private.visit_child_edited();

-- The visit's own fields, while it stays finished (finishing or undoing is already 'work').
create function private.visit_edited() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.work_status <> old.work_status or new.deleted_at is not null then return null; end if;
  if new.notes is distinct from old.notes then perform private.log_visit_edit(new.id, 'notes'); end if;
  if (new.consent, new.objection, new.rapport) is distinct from (old.consent, old.objection, old.rapport) then
    perform private.log_visit_edit(new.id, 'answer');
  end if;
  return null;
end $$;
create trigger edited after update on public.visit for each row execute function private.visit_edited();
