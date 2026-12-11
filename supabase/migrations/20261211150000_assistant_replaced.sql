-- Retrying or editing a question with Vito: the question and what came after it are set
-- aside, not deleted, so they still count toward the day's limits. The app and the model
-- only see the messages that were not replaced.
alter table public.assistant_message add column replaced_at timestamptz;
comment on column public.assistant_message.replaced_at is 'When a retry or an edit replaced this message (hidden from the chat; still counts for limits).';
grant select (replaced_at) on public.assistant_message to authenticated;
