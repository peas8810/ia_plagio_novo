-- Only the fields needed by the service-role pilot authorization checks.
grant select (id,email,email_confirmed_at) on auth.users to service_role;
