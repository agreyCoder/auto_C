-- Trusted SQL editor only. Replace the UUID with an existing Supabase Auth user.
-- The admin migration's trigger creates the matching Super Admin assignment.
insert into public.platform_admins(user_id)
values ('REPLACE_WITH_EXISTING_AUTH_USER_UUID'::uuid)
on conflict (user_id) do nothing;
-- Inspect the result:
select user_id,role,permissions,active from public.admin_role_assignments;
