begin;

-- Публичный рейтинг 5 Levels Escape. Идентификатор относится только к одной
-- попытке, нужен для повторной отправки без дубликатов; никакой связи с игроком.
create table if not exists public.escape_hero_results (
  run_id uuid primary key,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 32
    and nickname = btrim(nickname) and nickname !~ '[[:cntrl:]]'),
  elapsed_ms integer not null check (elapsed_ms > 0),
  lives smallint not null check (lives between 1 and 3)
);
create index if not exists escape_hero_results_rank_idx
  on public.escape_hero_results (elapsed_ms asc, lives desc, run_id asc);

alter table public.escape_hero_results enable row level security;
revoke all on public.escape_hero_results from public, anon, authenticated;
grant select on public.escape_hero_results to anon, authenticated;
drop policy if exists escape_hero_read on public.escape_hero_results;
create policy escape_hero_read on public.escape_hero_results
  for select to anon, authenticated using (true);

-- Запись через отдельную функцию без прав изменять или удалять чужие результаты.
create or replace function public.submit_escape_hero_result(
  p_run_id uuid, p_nickname text, p_elapsed_ms integer, p_lives smallint
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_run_id is null or p_nickname is null or char_length(btrim(p_nickname)) not between 1 and 32
     or p_nickname ~ '[[:cntrl:]]' or p_elapsed_ms is null or p_elapsed_ms <= 0
     or p_lives is null or p_lives not between 1 and 3 then
    raise exception 'Invalid result' using errcode = '22023';
  end if;
  insert into public.escape_hero_results (run_id, nickname, elapsed_ms, lives)
    values (p_run_id, btrim(p_nickname), p_elapsed_ms, p_lives)
    on conflict (run_id) do nothing;
end;
$$;
revoke all on function public.submit_escape_hero_result(uuid,text,integer,smallint) from public;
grant execute on function public.submit_escape_hero_result(uuid,text,integer,smallint) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
