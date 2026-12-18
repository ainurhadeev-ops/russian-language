-- Limit cabinet authorization to the original Auth session's first seven days.
-- Applies to the owner RPC only, not public learning or future student sessions.
-- Re-running is safe: the signature and existing access grants are retained.
begin;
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
    when not exists (
      select 1 from auth.sessions s
      where s.user_id = auth.uid()
        and s.id::text = auth.jwt()->>'session_id'
        and s.created_at > now() - interval '7 days'
        and (s.not_after is null or s.not_after > now())
    ) then 'not_owner'
    when coalesce(auth.jwt()->>'aal', '') <> 'aal2' then 'owner_mfa_required'
    else 'owner'
  end;
$$;
revoke all on function public.site_owner_status() from public, anon, authenticated;
grant execute on function public.site_owner_status() to authenticated;
commit;
