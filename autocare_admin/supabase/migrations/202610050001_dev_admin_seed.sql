-- Trusted development seeding uses the server-only service role to bootstrap
-- the first administrator. Never expose this key to a browser or client app.
grant insert on public.platform_admins to service_role;
