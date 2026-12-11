-- Vito, the assistant for supervisors and admins (stage 0: talking, within its limits).
-- Conversations are private: each person sees only their own. They are written by the
-- `assistant` Edge Function (service role), so what the model said, its cost and the
-- tools it used can't be forged from the app; the person can rename or delete them.
-- Messages are kept 90 days (purge_assistant).

create table public.assistant_conversation (
  id          uuid primary key default private.uuid_v7(),
  company_id  uuid not null references public.company (id) on delete cascade,
  person_id   uuid not null references public.person (id) on delete cascade,
  title       text check (title is null or char_length(title) between 1 and 120),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  version     integer not null default 1,
  deleted_at  timestamptz,
  unique (company_id, id)
);
create index assistant_conversation_person on public.assistant_conversation (person_id, updated_at desc) where deleted_at is null;
comment on table public.assistant_conversation is 'A conversation with Vito: private to the person who has it.';

create table public.assistant_message (
  id               bigint generated always as identity primary key,
  company_id       uuid not null,
  conversation_id  uuid not null,
  role             text not null check (role in ('user', 'assistant')),
  content          text not null check (char_length(content) <= 20000),
  -- The tools used for this answer, summed up: [{ "name": "...", "ok": true }]
  tools            jsonb not null default '[]'::jsonb,
  model            text,
  input_tokens     integer check (input_tokens >= 0),
  output_tokens    integer check (output_tokens >= 0),
  -- Estimated cost, in millionths of a dollar (a short answer costs a fraction of a cent).
  cost_micro_usd   integer check (cost_micro_usd >= 0),
  created_at       timestamptz not null default now(),
  foreign key (company_id, conversation_id) references public.assistant_conversation (company_id, id) on delete cascade
);
create index assistant_message_conversation on public.assistant_message (conversation_id, id);
create index assistant_message_day on public.assistant_message (created_at) where role = 'user';
comment on table public.assistant_message is 'What was said with Vito, with the model, tokens and cost of each answer.';

-- Who may talk with Vito in a company: its supervisors and admins.
create function private.may_assist(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_company in (select private.companies_with_role('supervisor') union select private.companies_with_role('admin'))
$$;
revoke all on function private.may_assist(uuid) from public, anon;
grant execute on function private.may_assist(uuid) to authenticated;

alter table public.assistant_conversation enable row level security;
alter table public.assistant_conversation force row level security;
revoke all on public.assistant_conversation from anon, authenticated;
-- (Deleted ones stay readable to their owner until the purge: a soft delete must still see
-- the row it changes; the app lists only those not deleted.)
create policy assistant_conversation_own on public.assistant_conversation for select to authenticated
  using (person_id = private.current_person_id() and private.may_assist(company_id));
create policy assistant_conversation_own_update on public.assistant_conversation for update to authenticated
  using (person_id = private.current_person_id() and deleted_at is null and private.may_assist(company_id))
  with check (person_id = private.current_person_id());
grant select on public.assistant_conversation to authenticated;
-- Renaming it or deleting it (soft), nothing else.
grant update (title, deleted_at) on public.assistant_conversation to authenticated;

alter table public.assistant_message enable row level security;
alter table public.assistant_message force row level security;
revoke all on public.assistant_message from anon, authenticated;
create policy assistant_message_own on public.assistant_message for select to authenticated
  using (exists (select 1 from public.assistant_conversation c
                 where c.id = conversation_id and c.person_id = private.current_person_id()
                   and private.may_assist(c.company_id)));
grant select (id, company_id, conversation_id, role, content, tools, created_at) on public.assistant_message to authenticated;

create trigger touch before insert or update on public.assistant_conversation for each row execute function private.touch();

-- Whether one more message may go to Vito now; null when yes, else why not: 'role' (not a
-- supervisor or admin), 'plan' (no AI in the company's plan), 'person_day' (the person's
-- messages today), 'platform_day' (everyone's today: the provider's free allowance).
create function public.assistant_allow(p_company uuid, p_person uuid, p_person_daily integer, p_platform_daily integer) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  today_start timestamptz := private.ar_day(now())::timestamp at time zone 'America/Argentina/Buenos_Aires';
begin
  if not exists (select 1 from public.membership m
                 where m.company_id = p_company and m.person_id = p_person and m.status = 'active'
                   and m.roles && array['supervisor', 'admin']::public.role[]) then
    return 'role';
  end if;
  if private.ai_month_limit(p_company) = 0 then return 'plan'; end if;
  if p_person_daily is not null and (select count(*) from public.assistant_message m
       join public.assistant_conversation c on c.id = m.conversation_id
       where c.person_id = p_person and m.role = 'user' and m.created_at >= today_start) >= p_person_daily then
    return 'person_day';
  end if;
  if p_platform_daily is not null and (select count(*) from public.assistant_message m
       where m.role = 'user' and m.created_at >= today_start) >= p_platform_daily then
    return 'platform_day';
  end if;
  return null;
end $$;
revoke all on function public.assistant_allow(uuid, uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.assistant_allow(uuid, uuid, integer, integer) to service_role;

-- Conversations older than 90 days go; deleted ones go at once.
create function public.purge_assistant() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  delete from public.assistant_conversation c
  where c.deleted_at is not null or c.updated_at < now() - interval '90 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.purge_assistant() from public, anon, authenticated;
grant execute on function public.purge_assistant() to service_role;
