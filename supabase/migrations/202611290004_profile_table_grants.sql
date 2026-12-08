create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  preferred_language text not null default 'English'
    check (preferred_language in ('English', 'తెలుగు', 'हिन्दी')),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.profiles enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
      and policyname = 'profiles_self'
  ) then
    create policy profiles_self on public.profiles
      for all using (id = auth.uid())
      with check (id = auth.uid());
  end if;
end
$$;

revoke all on table public.profiles from anon;
grant select, insert, update on table public.profiles to authenticated;

notify pgrst, 'reload schema';
