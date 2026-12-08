create table if not exists public.advisor_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  farm_id uuid,
  selected_language text not null default 'English',
  metadata jsonb not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.advisor_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.advisor_conversations(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('farmer', 'advisor', 'system')),
  content text not null check (char_length(content) between 1 and 10000),
  metadata jsonb not null default '{}',
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists advisor_conversations_owner_created_idx
  on public.advisor_conversations(owner_id, created_at desc);
create index if not exists advisor_messages_conversation_created_idx
  on public.advisor_messages(conversation_id, created_at);

alter table public.advisor_conversations enable row level security;
alter table public.advisor_messages enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'advisor_conversations'
      and policyname = 'conversations_owner'
  ) then
    create policy conversations_owner on public.advisor_conversations
      for all using (owner_id = auth.uid())
      with check (owner_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'advisor_messages'
      and policyname = 'messages_owner'
  ) then
    create policy messages_owner on public.advisor_messages
      for all using (
        owner_id = auth.uid()
        and exists (
          select 1 from public.advisor_conversations c
          where c.id = conversation_id and c.owner_id = auth.uid()
        )
      )
      with check (
        owner_id = auth.uid()
        and exists (
          select 1 from public.advisor_conversations c
          where c.id = conversation_id and c.owner_id = auth.uid()
        )
      );
  end if;
end
$$;

revoke all on table public.advisor_conversations, public.advisor_messages from anon;
grant select, insert on table public.advisor_conversations, public.advisor_messages to authenticated;

notify pgrst, 'reload schema';
