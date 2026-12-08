-- Run with psql -v ON_ERROR_STOP=1 on a DISPOSABLE Supabase/PostgreSQL DB
-- after migrations 0001 and 0002, as an administrative role. Nothing persists.
begin;
insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003');

set local role service_role;
insert into public.dashboard_user_profiles (user_id, display_name, avatar_url)
  values ('00000000-0000-4000-8000-000000000001', 'first', null),
         ('00000000-0000-4000-8000-000000000002', 'other', null)
  on conflict (user_id) do nothing;
insert into public.dashboard_user_profiles (user_id, display_name, avatar_url)
  values ('00000000-0000-4000-8000-000000000001', 'must not overwrite', null)
  on conflict (user_id) do nothing;
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$
begin
  if (select count(*) from public.dashboard_user_profiles
      where user_id = '00000000-0000-4000-8000-000000000001' and display_name = 'first') <> 1 then
    raise exception 'Missing, duplicated or overwritten own profile';
  end if;
  if exists (select from public.dashboard_user_profiles where user_id = '00000000-0000-4000-8000-000000000002') then
    raise exception 'Another user profile was visible';
  end if;
  if has_any_column_privilege(current_user, 'public.dashboard_user_profiles', 'INSERT')
    or has_any_column_privilege(current_user, 'public.dashboard_user_profiles', 'UPDATE')
    or has_table_privilege(current_user, 'public.dashboard_user_profiles', 'DELETE') then
    raise exception 'Unexpected authenticated write privileges';
  end if;
end $$;
-- Even a first-time user inserting their own UUID cannot use a user JWT to provision a row.
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
do $$
begin
  begin
    insert into public.dashboard_user_profiles (user_id, display_name, avatar_url)
      values ('00000000-0000-4000-8000-000000000003', 'denied', null);
    raise exception 'Authenticated INSERT unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role anon;
do $$
begin
  if has_any_column_privilege(current_user, 'public.dashboard_user_profiles', 'SELECT')
    or has_any_column_privilege(current_user, 'public.dashboard_user_profiles', 'INSERT') then
    raise exception 'Unexpected anonymous profile access';
  end if;
end $$;
rollback;
