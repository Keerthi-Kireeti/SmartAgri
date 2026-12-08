revoke all on table public.advisor_conversations, public.advisor_messages from anon;
grant select, insert on table public.advisor_conversations, public.advisor_messages to authenticated;
