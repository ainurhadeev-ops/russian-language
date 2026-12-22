begin;
-- One record per completed five-level campaign; no account or IP association.
create table if not exists public.buldozer_hero_results (
  run_id uuid primary key,
  bank_id text not null check (bank_id ~ '^[a-z0-9-]{1,60}$'),
  nickname text not null check (char_length(btrim(nickname)) between 1 and 32
    and nickname = btrim(nickname) and nickname !~ '[[:cntrl:]]'),
  elapsed_ms integer not null check (elapsed_ms > 0)
);
create index if not exists buldozer_hero_results_rank_idx
  on public.buldozer_hero_results (bank_id, elapsed_ms asc, run_id asc);
alter table public.buldozer_hero_results enable row level security;
revoke all on public.buldozer_hero_results from public, anon, authenticated;
grant select on public.buldozer_hero_results to anon, authenticated;
drop policy if exists buldozer_hero_read on public.buldozer_hero_results;
create policy buldozer_hero_read on public.buldozer_hero_results
  for select to anon, authenticated using (true);
create or replace function public.submit_buldozer_hero_result(
  p_run_id uuid, p_bank_id text, p_nickname text, p_elapsed_ms integer
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_run_id is null or p_bank_id is null or p_bank_id !~ '^[a-z0-9-]{1,60}$'
     or p_nickname is null or char_length(btrim(p_nickname)) not between 1 and 32
     or p_nickname ~ '[[:cntrl:]]' or p_elapsed_ms is null or p_elapsed_ms <= 0 then
    raise exception 'Invalid result' using errcode = '22023';
  end if;
  insert into public.buldozer_hero_results (run_id, bank_id, nickname, elapsed_ms)
    values (p_run_id, p_bank_id, btrim(p_nickname), p_elapsed_ms)
    on conflict (run_id) do nothing;
end;
$$;
revoke all on function public.submit_buldozer_hero_result(uuid,text,text,integer) from public;
grant execute on function public.submit_buldozer_hero_result(uuid,text,text,integer) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
