-- Reference PostgreSQL / Supabase schema for Stage 2 Cloud Sync
-- Stage 1 (MVP) runs completely on browser localStorage without Supabase Auth/SDK.

create extension if not exists pgcrypto;

create table if not exists public.dashboards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default 'Dashboard của tôi',
  schema_version integer not null default 1 check (schema_version = 1),
  document jsonb not null check (pg_column_size(document) <= 524288),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dashboards_user_id_idx
  on public.dashboards (user_id);

create index if not exists dashboards_updated_at_idx
  on public.dashboards (updated_at desc);

create or replace function public.set_dashboards_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_dashboards_updated_at on public.dashboards;
create trigger trg_dashboards_updated_at
  before update on public.dashboards
  for each row
  execute function public.set_dashboards_updated_at();

alter table public.dashboards enable row level security;

create policy "Users can view own dashboards"
  on public.dashboards
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert own dashboards"
  on public.dashboards
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update own dashboards"
  on public.dashboards
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own dashboards"
  on public.dashboards
  for delete
  to authenticated
  using (auth.uid() = user_id);
