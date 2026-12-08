create table if not exists public.farm_states (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.crop_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  analyzed_at timestamptz not null,
  crop text not null,
  disease text not null,
  confidence integer not null check (confidence between 0 and 100),
  health text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  type text not null,
  title text not null,
  detail text not null
);

create index if not exists crop_analyses_user_created_idx
  on public.crop_analyses(user_id, analyzed_at desc);
create index if not exists activities_user_created_idx
  on public.activities(user_id, created_at desc);

alter table public.farm_states enable row level security;
alter table public.crop_analyses enable row level security;
alter table public.activities enable row level security;

create policy farm_states_owner on public.farm_states
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy crop_analyses_owner on public.crop_analyses
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy activities_owner on public.activities
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'farm_states'
  ) then
    alter publication supabase_realtime add table public.farm_states;
  end if;
end $$;
