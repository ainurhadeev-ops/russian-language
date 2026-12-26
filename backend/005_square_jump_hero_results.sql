begin;

-- Храним только десять лучших результатов, без профилей игроков.
create table public.square_jump_hero_results (
  run_id uuid primary key,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 32
    and nickname = btrim(nickname) and nickname !~ '[[:cntrl:]]'),
  score integer not null check (score > 0),
  created_at timestamptz not null default clock_timestamp()
);
create index square_jump_hero_rank_idx on public.square_jump_hero_results
  (score desc, created_at asc, run_id asc);

alter table public.square_jump_hero_results enable row level security;
revoke all on public.square_jump_hero_results from public, anon, authenticated;

-- Нулевой порог, пока десять мест не заполнены; иначе только балл десятого места.
create function public.square_jump_cutoff() returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select score from public.square_jump_hero_results
    order by score desc, created_at asc, run_id asc offset 9 limit 1), 0);
$$;

-- Только псевдонимы и баллы, без идентификаторов и времени.
create function public.square_jump_top10() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('nickname', r.nickname, 'score', r.score)
    order by r.score desc, r.created_at asc, r.run_id asc), '[]'::jsonb)
  from (select nickname, score, created_at, run_id from public.square_jump_hero_results
    order by score desc, created_at asc, run_id asc limit 10) r;
$$;

-- Сериализуем публикации: перепроверка порога, запись и очистка в одной транзакции.
create function public.submit_square_jump_hero_result(
  p_run_id uuid, p_nickname text, p_score integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  threshold integer;
  accepted boolean := false;
begin
  if p_run_id is null or p_nickname is null
     or char_length(btrim(p_nickname)) not between 1 and 32
     or p_nickname ~ '[[:cntrl:]]' or p_score is null or p_score <= 0 then
    raise exception 'Invalid result' using errcode = '22023';
  end if;

  lock table public.square_jump_hero_results in share row exclusive mode;
  select public.square_jump_cutoff() into threshold;

  if exists (select 1 from public.square_jump_hero_results where run_id = p_run_id) then
    accepted := exists (select 1 from public.square_jump_hero_results
      where run_id = p_run_id and score = p_score);
  elsif p_score > threshold then
    insert into public.square_jump_hero_results (run_id, nickname, score)
      values (p_run_id, btrim(p_nickname), p_score);
    delete from public.square_jump_hero_results
    where run_id in (select run_id from public.square_jump_hero_results
      order by score desc, created_at asc, run_id asc offset 10);
    accepted := true;
  end if;

  select public.square_jump_cutoff() into threshold;
  return jsonb_build_object('accepted', accepted, 'cutoff', threshold);
end;
$$;

revoke all on function public.square_jump_cutoff() from public;
revoke all on function public.square_jump_top10() from public;
revoke all on function public.submit_square_jump_hero_result(uuid,text,integer) from public;
grant execute on function public.square_jump_cutoff() to anon, authenticated;
grant execute on function public.square_jump_top10() to anon, authenticated;
grant execute on function public.submit_square_jump_hero_result(uuid,text,integer) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
