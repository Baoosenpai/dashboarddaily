-- A minimal app profile. Login identity and email stay in Supabase Auth.
begin;

create table if not exists public.dashboard_user_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default ''
    check (char_length(display_name) <= 100),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 500),
  created_at timestamptz not null default now()
);

alter table public.dashboard_user_profiles enable row level security;

revoke all on public.dashboard_user_profiles from anon, authenticated;
grant select on public.dashboard_user_profiles to authenticated;
grant insert (user_id, display_name, avatar_url) on public.dashboard_user_profiles to authenticated;

drop policy if exists "Read own dashboard profile" on public.dashboard_user_profiles;
create policy "Read own dashboard profile"
  on public.dashboard_user_profiles for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Create own dashboard profile" on public.dashboard_user_profiles;
create policy "Create own dashboard profile"
  on public.dashboard_user_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);

commit;
