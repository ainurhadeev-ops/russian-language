-- Prepared migration for a Supabase-compatible PostgreSQL + Auth backend.
-- Run only in the author's verified backend project. No account is created here.
-- Public registration must be disabled separately in the Auth provider settings.
-- No emails, passwords, API keys, student profiles or privileged tokens belong here.
begin;

create schema if not exists site_private;
revoke all on schema site_private from public, anon, authenticated;

-- One explicit site owner, assigned by a database administrator, not a signup form.
create table if not exists site_private.owner_account (
  singleton boolean primary key default true check (singleton),
  user_id uuid unique not null references auth.users(id) on delete restrict,
  assigned_at timestamptz not null default now()
);
alter table site_private.owner_account enable row level security;
revoke all on table site_private.owner_account from public, anon, authenticated;

-- Called after authentication to drive the UI.
-- Authorization uses the verified auth user ID plus MFA assurance, never input
-- such as an email, URL parameter, browser storage role or user-editable metadata.
create or replace function public.site_owner_status()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then 'not_owner'
    when not exists (
      select 1 from site_private.owner_account o
      where o.singleton and o.user_id = auth.uid()
    ) then 'not_owner'
    when coalesce(auth.jwt()->>'aal', '') <> 'aal2' then 'owner_mfa_required'
    else 'owner'
  end;
$$;

revoke all on function public.site_owner_status() from public, anon, authenticated;
grant execute on function public.site_owner_status() to authenticated;

-- No author content or private profiles are exposed by this migration.
-- Add separately protected server operations only after integration tests.
commit;

-- OWNER BOOTSTRAP (the next step, AFTER manually creating/verifying an Auth user):
-- Run a separate SQL statement in the authorized provider's SQL editor using
-- the exact UUID copied from Auth > Users, not an email or a password.
--
-- insert into site_private.owner_account (singleton, user_id)
-- values (true, '<verified-auth-user-uuid>');
--
-- Do not run that commented placeholder; don't use ON CONFLICT to replace an
-- already assigned owner. The role is assigned to one verified user only.
-- Enroll TOTP MFA, then test site_owner_status() using authenticated API calls
-- with the owner's actual AAL2 session, a non-owner session and an anonymous
-- request. Disable public signup; do not activate any real admin write API
-- before those integration tests pass.
