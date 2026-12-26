-- Applied to the TatNet russian-language database on 2026-12-26. Do not rerun on an initialized database.
begin;
create table public.buldozer_bank_publications (
  bank_type text primary key check (bank_type in ('collect','insert')),
  banks jsonb not null check (jsonb_typeof(banks) = 'array'),
  published_at timestamptz not null default now()
);
alter table public.buldozer_bank_publications enable row level security;
revoke all on public.buldozer_bank_publications from public, anon, authenticated;
grant select on public.buldozer_bank_publications to anon, authenticated;
create policy buldozer_bank_public_read on public.buldozer_bank_publications for select to anon, authenticated using (true);
insert into public.buldozer_bank_publications(bank_type,banks) values
('collect',$words$["КОТ","ДОМ","СОК","ЛЕС","МИР","СЫР","НОС","РАК","МОРЕ","ЗИМА","ВЕСНА","КНИГА","СТОЛ","ОКНО","РОЗА","ЛИСА","СОБАКА","МАШИНА","ЯБЛОКО","ТЕЛЕФОН","МАК","САД","ЛУК","ДУБ","СОН","РОТ","КИТ","БАК","БОК","ВЕК","РИС","ЖУК","СУП","ПАР","ЧАС","ЛЁД","ЙОД","ЗАЛ","МЕЛ","ШАР","РЕКА","ГОРА","ПОЛЕ","НЕБО","ЗВОН","КЛЮЧ","МОСТ","СНЕГ","ГРОМ","ЛИСТ","ЛУНА","ПЛАЩ","ПЕЧЬ","КОНЬ","СЛОН","ВОЛК","УТКА","РЫБА","КРАБ","ЦИРК","ПЕСОК","ТРАВА","ВЕТЕР","КАПЛЯ","СКАЛА","ПТИЦА","ЗЕБРА","БЕЛКА","МЫШКА","КОШКА","ЛОДКА","ПАРТА","ЧАШКА","ЛОЖКА","ВИЛКА","САХАР","БАТОН","ГРУША","СЛИВА","ЛИМОН","ОБЛАКО","СОЛНЦЕ","РАДУГА","БЕРЁЗА","КАЛИНА","МАЛИНА","РЯБИНА","ОРЕШЕК","ОГУРЕЦ","КОРОВА","ЛОШАДЬ","СВИНЬЯ","КРОЛИК","ПАУЧОК","БАРСУК","СИНИЦА","СОРОКА","ВОРОНА","КНИЖКА","СУНДУК","РОМАШКА","МОРКОВЬ","КАПУСТА","ЖУРАВЛЬ","МЕДВЕДЬ","МУРАВЕЙ","ВОРОБЕЙ","ПИНГВИН","ДЕЛЬФИН","КАРТИНА","ТЕТРАДЬ","УЧЕБНИК","ЛИНЕЙКА","АЛФАВИТ","КОРАБЛЬ","САМОЛЁТ","ТРАМВАЙ","АВТОБУС","МОЛОТОК","ФОНАРИК"]$words$::jsonb),
('insert',$banks$[{"id":"ege-9-test","name":"ЕГЭ · Задание 9 — орфография корней","words":["сообрАзить","отрАсль","пЕриодически","стрЕла","обвИнить","наклОниться","обогАтиться","акАдемия","динАмический","одрЯхлевший","загОреться","рАстение","предлАгать","кАсаться","замЕреть"]},{"id":"zarianelll-pack-01","name":"Zarianelll Pack 01","words":["брезжУщий","движИмый","зиждУщийся","незыблЕмый","неотъЕмлемый","приемлЕмый","мучАщий","мучИмый","каЮщийся","мелЮщий","настоЯнный","обвалЯнный","необстрелЯнный","пышУщее","курлычУщие","маЮщиеся"]},{"id":"grade-5","name":"5 класс","words":["трАва","лЕсной","вОдяной","гОристый","мОрской","цвЕточный","зИмовать","сАдовый","пОлевой","грОзовой","бЕрёза","сОбака","кОрова","мОлоко","кАртина","кАрман","вОробей","вОрона","кАпуста","мОрковь","жИраф","машИна","пружИна","шИповник","чАшка","щАвель","чАща","чУдо","щУка","чУгун","гриБ","зуБ","мороЗ","снеГ","дуБ","флаГ","утюГ","арбуЗ","лоДка","скаЗка","соЛнце","серДце","лесТница","чесТный","месТный","звёзДный","грусТный","позДний","извесТный","празДник","подЪезд","обЪявление","сЪёмка","разЪезд","обЪём","вЬюга","семЬя","воробЬи","ручЬи","обезЬяна","рОсток","рАстение","вырАщивать","зарОсли","полОжение","слАгаемое","предлОжение","излАгать","кОснуться","кАсание","шЁпот","жЁлтый","чЁрный","шЁлк","пчЁлы","цИрк","цИфра","цЫплёнок","огурцЫ","молодцЫ","раСсказ","беЗдомный","беСпокойный","раЗбудить","раСписание","иСправить","иЗбежать","воСход","воЗглавить","беЗзвучный"]}]$banks$::jsonb);
create function public.publish_buldozer_banks(p_bank_type text,p_banks jsonb,p_expected jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $fn$
declare
  current_banks jsonb;
  b jsonb;
  word_item jsonb;
  entry text;
  bank_id text;
  bank_name text;
  ids text[] := array[]::text[];
  names text[] := array[]::text[];
  seen text[];
  masks jsonb := '{}'::jsonb;
  mask text;
  mark text;
  total integer := 0;
begin
  if public.site_owner_status() <> 'owner' then
    raise exception 'Owner with MFA required' using errcode = '42501';
  end if;
  if p_bank_type is null or p_bank_type not in ('collect','insert') or p_banks is null or jsonb_typeof(p_banks) <> 'array' or octet_length(p_banks::text)>500000 then
    raise exception 'Invalid word bank' using errcode = '22023';
  end if;
  if p_bank_type = 'collect' then
    if jsonb_array_length(p_banks) not between 2 and 2000 then raise exception 'Invalid word count' using errcode='22023'; end if;
    seen := array[]::text[];
    for word_item in select value from jsonb_array_elements(p_banks) loop
      entry:=word_item#>>'{}';
      if jsonb_typeof(word_item)<>'string' or entry !~ '^[АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ]{2,12}$' or entry=any(seen) then raise exception 'Invalid or duplicate word' using errcode='22023'; end if;
      seen:=array_append(seen,entry);
    end loop;
    if not exists(select 1 from unnest(seen) as w group by char_length(w) having count(*)>=2) then raise exception 'A pair of equal-length words is required' using errcode='22023'; end if;
  else
    if jsonb_array_length(p_banks) not between 1 and 60 then raise exception 'Invalid number of banks' using errcode='22023'; end if;
    for b in select value from jsonb_array_elements(p_banks) loop
      if jsonb_typeof(b)<>'object' or jsonb_typeof(b->'id') is distinct from 'string' or jsonb_typeof(b->'name') is distinct from 'string' or jsonb_typeof(b->'words') is distinct from 'array' then raise exception 'Invalid bank structure' using errcode='22023'; end if;
      bank_id:=b->>'id';
      bank_name:=lower(btrim(b->>'name'));
      if bank_id !~ '^[a-z0-9-]{1,60}$' or bank_id='mix' or bank_id=any(ids) or bank_name='' or char_length(b->>'name')>100 or bank_name=any(names) then raise exception 'Invalid or duplicate bank ID or name' using errcode='22023'; end if;
      ids:=array_append(ids,bank_id); names:=array_append(names,bank_name);
      if jsonb_array_length(b->'words')<1 then raise exception 'Empty bank' using errcode='22023'; end if;
      total:=total+jsonb_array_length(b->'words');
      if total>4000 then raise exception 'Too many words' using errcode='22023'; end if;
      seen:=array[]::text[];
      for word_item in select value from jsonb_array_elements(b->'words') loop
        entry:=word_item#>>'{}';
        if jsonb_typeof(word_item)<>'string' or entry !~ '^[АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя]{2,18}$' or char_length(regexp_replace(entry,'[абвгдеёжзийклмнопрстуфхцчшщъыьэюя]','','g'))<>1 or entry=any(seen) then raise exception 'Invalid or duplicate gap word' using errcode='22023'; end if;
        seen:=array_append(seen,entry);
        mask:=replace(translate(entry,'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ','_________________________________'),' ','');
        mark:=regexp_replace(entry,'[абвгдеёжзийклмнопрстуфхцчшщъыьэюя]','','g');
        if masks ? mask and masks->>mask<>mark then raise exception 'Ambiguous gap' using errcode='22023'; end if;
        masks:=masks||jsonb_build_object(mask,mark);
      end loop;
    end loop;
  end if;
  select banks into current_banks from public.buldozer_bank_publications where bank_type=p_bank_type for update;
  if not found then raise exception 'Unknown bank' using errcode='22023'; end if;
  if current_banks=p_banks then return jsonb_build_object('unchanged',true); end if;
  if current_banks is distinct from p_expected then raise exception 'Published bank changed' using errcode='40001'; end if;
  update public.buldozer_bank_publications set banks=p_banks,published_at=now() where bank_type=p_bank_type;
  return jsonb_build_object('unchanged',false);
end;
$fn$;
revoke all on function public.publish_buldozer_banks(text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.publish_buldozer_banks(text,jsonb,jsonb) to authenticated;
commit;
