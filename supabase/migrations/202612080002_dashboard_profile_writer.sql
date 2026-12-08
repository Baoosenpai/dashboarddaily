-- Upgrade without rewriting existing profiles. Only the verified server writer
-- creates rows; authenticated users keep the original owner-only SELECT policy.
begin;

revoke all privileges on public.dashboard_user_profiles from public, anon, authenticated;
-- The original migration granted INSERT on individual columns.
revoke all privileges (user_id, display_name, avatar_url, created_at)
  on public.dashboard_user_profiles from public, anon, authenticated;
drop policy if exists "Create own dashboard profile" on public.dashboard_user_profiles;
grant select on public.dashboard_user_profiles to authenticated;
grant select, insert on public.dashboard_user_profiles to service_role;

commit;
