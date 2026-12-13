-- =============================================================================
-- "¿Te sirvió?": the person rates Vito's answers in their own conversations (up or down, or
-- takes it back). The company admin sees how many were useful, never which or what was said.
-- =============================================================================

alter table public.assistant_message add column feedback smallint check (feedback in (-1, 1));
alter table public.assistant_message add column feedback_at timestamptz;
comment on column public.assistant_message.feedback is 'The person''s rating of an answer: 1 useful, -1 not useful, null not rated.';
grant select (feedback) on public.assistant_message to authenticated;

-- Rates one of Vito's answers in a conversation of the caller's (null takes the rating back).
create function public.rate_assistant_answer(p_message bigint, p_value smallint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_value is not null and p_value not in (-1, 1) then
    raise exception 'A rating is 1 or -1' using errcode = '22023';
  end if;
  update public.assistant_message m set feedback = p_value, feedback_at = now()
  from public.assistant_conversation c
  where m.id = p_message and m.role = 'assistant' and m.replaced_at is null
    and c.id = m.conversation_id and c.person_id = private.current_person_id()
    and c.deleted_at is null and private.may_assist(c.company_id);
  if not found then
    raise exception 'That answer is not yours to rate' using errcode = '42501';
  end if;
end $$;
revoke all on function public.rate_assistant_answer(bigint, smallint) from public, anon;
grant execute on function public.rate_assistant_answer(bigint, smallint) to authenticated;

-- The admin's usage also counts this month's ratings (how many, not which).
create or replace function public.company_assistant_usage(p_company uuid) returns jsonb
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
                       where m.company_id = p_company and m.created_at >= private.ar_month_start()),
    'useful', (select count(*)::integer from public.assistant_message m
               where m.company_id = p_company and m.feedback = 1 and m.created_at >= private.ar_month_start()),
    'not_useful', (select count(*)::integer from public.assistant_message m
                   where m.company_id = p_company and m.feedback = -1 and m.created_at >= private.ar_month_start()));
end $$;
