-- Memberships are exposed only through the existing row-level security policy.
grant select on public.business_members to authenticated;
