-- =============================================================================
-- Vito's limits and usage, like the captures' but its own (a question is not a capture):
--   · Visitario sets each company's questions a month (subscription.assistant_monthly_limit;
--     empty: the plan's, 0 on the free plan and 2000 on the others).
--   · The company admin sets questions per person per day (company.assistant_daily_per_person;
--     empty: no limit), so one person cannot use up the month.
--   · The platform keeps the provider's free daily allowance (the function passes it).
-- A question counts when it is asked, retried or edited ones too (replaced, they stay).
-- =============================================================================

alter table public.subscription add column assistant_monthly_limit integer check (assistant_monthly_limit between 0 and 100000);
comment on column public.subscription.assistant_monthly_limit is 'Questions to Vito a month Visitario allows this company (null: the plan''s).';

alter table public.company add column assistant_daily_per_person smallint default 40 check (assistant_daily_per_person between 1 and 500);
comment on column public.company.assistant_daily_per_person is 'Questions to Vito a person may ask a day (null: no limit). Set by the company admin.';
grant update (assistant_daily_per_person) on public.company to authenticated;

create index assistant_message_company_month on public.assistant_message (company_id, created_at) where role = 'user';

-- What a company may ask a month: Visitario's number, or its plan's; nothing when not active.
create function private.assistant_month_limit(p_company uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when s.status <> 'active' then 0
                else coalesce(s.assistant_monthly_limit, case when s.plan = 'free' then 0 else 2000 end) end
    from public.subscription s where s.company_id = p_company), 0)
$$;

create function private.ar_month_start() returns timestamptz
language sql stable set search_path = '' as $$
  select date_trunc('month', private.ar_day(now()))::timestamp at time zone 'America/Argentina/Buenos_Aires'
$$;

create function private.ar_day_start() returns timestamptz
language sql stable set search_path = '' as $$
  select private.ar_day(now())::timestamp at time zone 'America/Argentina/Buenos_Aires'
$$;

-- Questions asked: by the company this month, by a person in the company today.
create function private.assistant_asked(p_company uuid, p_person uuid, p_since timestamptz) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.assistant_message m
  join public.assistant_conversation c on c.id = m.conversation_id
  where m.company_id = p_company and m.role = 'user' and m.created_at >= p_since
    and (p_person is null or c.person_id = p_person)
$$;

-- Whether one more question may go to Vito now; null when yes, else why not: 'role', 'plan'
-- (no Vito in the plan), 'month' (the company's month), 'person_day' (the person's day, the
-- company's limit or the platform's ceiling, whichever is lower), 'platform_day'.
create or replace function public.assistant_allow(p_company uuid, p_person uuid, p_person_daily integer, p_platform_daily integer) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  per_person integer;
begin
  if not exists (select 1 from public.membership m
                 where m.company_id = p_company and m.person_id = p_person and m.status = 'active'
                   and m.roles && array['supervisor', 'admin']::public.role[]) then
    return 'role';
  end if;
  if private.assistant_month_limit(p_company) = 0 then return 'plan'; end if;
  if private.assistant_asked(p_company, null, private.ar_month_start()) >= private.assistant_month_limit(p_company) then
    return 'month';
  end if;
  select c.assistant_daily_per_person into per_person from public.company c where c.id = p_company;
  per_person := least(per_person, p_person_daily);
  if per_person is not null and private.assistant_asked(p_company, p_person, private.ar_day_start()) >= per_person then
    return 'person_day';
  end if;
  if p_platform_daily is not null and (select count(*) from public.assistant_message m
       where m.role = 'user' and m.created_at >= private.ar_day_start()) >= p_platform_daily then
    return 'platform_day';
  end if;
  return null;
end $$;

-- What is left for me: the company's month and my day (supervisors and admins of the company).
create function public.assistant_quota(p_company uuid)
returns table (month_used integer, month_limit integer, my_today integer, my_daily_limit integer)
language sql stable security definer set search_path = '' as $$
  select private.assistant_asked(p_company, null, private.ar_month_start()),
         private.assistant_month_limit(p_company),
         private.assistant_asked(p_company, private.current_person_id(), private.ar_day_start()),
         (select c.assistant_daily_per_person::integer from public.company c where c.id = p_company)
  where private.may_assist(p_company)
$$;
revoke all on function public.assistant_quota(uuid) from public, anon;
grant execute on function public.assistant_quota(uuid) to authenticated;

-- For the company admin: this month's questions by person, and what they would cost. Counts
-- only: never what was asked (conversations are private).
create function public.company_assistant_usage(p_company uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_company not in (select private.companies_with_role('admin')) then
    raise exception 'Only a company admin can see Vito''s usage' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'people', coalesce((
      select jsonb_agg(jsonb_build_object('name', coalesce(p.first_name || ' ' || p.last_name, 'Sin nombre'), 'month', x.month, 'today', x.today) order by x.month desc)
      from (select c.person_id, count(*)::integer as month,
                   count(*) filter (where m.created_at >= private.ar_day_start())::integer as today
            from public.assistant_message m join public.assistant_conversation c on c.id = m.conversation_id
            where m.company_id = p_company and m.role = 'user' and m.created_at >= private.ar_month_start()
            group by c.person_id) x
      left join public.person p on p.id = x.person_id), '[]'::jsonb),
    'cost_micro_usd', (select coalesce(sum(m.cost_micro_usd), 0)::bigint from public.assistant_message m
                       where m.company_id = p_company and m.created_at >= private.ar_month_start()));
end $$;
revoke all on function public.company_assistant_usage(uuid) from public, anon;
grant execute on function public.company_assistant_usage(uuid) to authenticated;
