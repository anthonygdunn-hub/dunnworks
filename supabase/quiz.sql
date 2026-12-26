-- Family film quiz (dunnworks.io/quiz). Tables are closed to everyone; the page only uses the qz_* functions.
create table if not exists public.qz_games (
  code text primary key, host uuid not null default gen_random_uuid(), deck jsonb not null,
  phase text not null default 'lobby' check (phase in ('lobby','q','reveal','end')),
  q int not null default -1, gone int not null default 0, asked_at timestamptz, created_at timestamptz not null default now());
create table if not exists public.qz_players (
  id bigint generated always as identity primary key, token uuid not null unique default gen_random_uuid(),
  code text not null references public.qz_games(code) on delete cascade, name text not null, avatar text not null,
  grown boolean not null default false, score int not null default 0, streak int not null default 0, delta int not null default 0);
alter table public.qz_games add column if not exists teams int not null default 0;   -- 0 = everyone for themselves
alter table public.qz_games add column if not exists tnames jsonb not null default '[]';   -- team names, in the order they were made (up to 6)
alter table public.qz_players add column if not exists team int not null default 0;
create index if not exists qz_players_code on public.qz_players(code);
create table if not exists public.qz_answers (
  player bigint not null references public.qz_players(id) on delete cascade, q int not null, pick int not null, ok boolean not null, pts int not null,
  primary key (player, q));
alter table public.qz_games enable row level security;
alter table public.qz_players enable row level security;
alter table public.qz_answers enable row level security;
revoke all on public.qz_games, public.qz_players, public.qz_answers from anon, authenticated;

drop function if exists public.qz_join(text,text,text,boolean);
create or replace function public.qz_join(p_code text, p_name text, p_avatar text, p_grown boolean, p_team text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid; c text := upper(trim(p_code)); n text := left(trim(coalesce(p_name,'')),40); ph text; tm int := 0; nt int; tn jsonb; w text := left(trim(coalesce(p_team,'')),16);
begin
  select phase, teams, tnames into ph, nt, tn from public.qz_games where code = c for update;
  if ph is null then raise exception 'no_game'; end if;
  if ph = 'end' then raise exception 'finished'; end if;
  if n = '' then raise exception 'no_name'; end if;
  if (select count(*) from public.qz_players where code = c) >= 20 then raise exception 'full'; end if;
  if exists (select 1 from public.qz_players where code = c and lower(name) = lower(n)) then raise exception 'name_taken'; end if;
  -- in a team game a new team name makes a new team, a known one joins it
  if nt > 0 then
    if w = '' then raise exception 'no_team'; end if;
    select o-1 into tm from jsonb_array_elements_text(tn) with ordinality e(v,o) where lower(v) = lower(w) limit 1;
    if tm is null then
      if jsonb_array_length(tn) >= 6 then raise exception 'teams_full'; end if;
      tm := jsonb_array_length(tn); update public.qz_games set tnames = tn || to_jsonb(w) where code = c;
    end if;
  end if;
  insert into public.qz_players(code,name,avatar,grown,team) values (c,n,left(p_avatar,8),coalesce(p_grown,false),tm) returning token into t;
  return t;
end $$;

drop function if exists public.qz_create(jsonb,text,text,boolean);
drop function if exists public.qz_create(jsonb,text,text,boolean,int);
create or replace function public.qz_create(p_deck jsonb, p_name text, p_avatar text, p_plays boolean, p_teams int default 0, p_team text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c text; h uuid; t uuid; al text := 'BCDFGHJKLMNPQRSTVWXZ';
begin
  if jsonb_typeof(p_deck) <> 'array' or jsonb_array_length(p_deck) not between 1 and 40 or length(p_deck::text) > 60000 then raise exception 'bad_deck'; end if;
  delete from public.qz_games where created_at < now() - interval '1 day';
  if (select count(*) from public.qz_games) >= 300 then raise exception 'busy'; end if;
  loop
    select string_agg(substr(al, 1 + floor(random()*20)::int, 1), '') into c from generate_series(1,4);
    exit when not exists (select 1 from public.qz_games where code = c);
  end loop;
  insert into public.qz_games(code,deck,teams) values (c,p_deck,case when p_teams > 0 then 1 else 0 end) returning host into h;
  if p_plays then t := public.qz_join(c,p_name,p_avatar,false,p_team); end if;
  return jsonb_build_object('code',c,'host',h,'token',t);
end $$;

create or replace function public.qz_state(p_code text, p_token uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g public.qz_games; x jsonb; me public.qz_players; a public.qz_answers; k text;
begin
  select * into g from public.qz_games where code = upper(p_code);
  if not found then return null; end if;
  select * into me from public.qz_players where token = p_token and code = g.code;
  if g.q >= 0 then
    x := g.deck -> g.q;
    -- the right answer only leaves the database once the host has revealed it
    if g.phase = 'q' then foreach k in array array['kid','big'] loop if jsonb_typeof(x->k) = 'object' then x := jsonb_set(x, array[k], (x->k) - 'ok'); end if; end loop; x := x - 'yr' - 'next'; end if;
    select * into a from public.qz_answers where player = me.id and q = g.q;
  end if;
  return jsonb_build_object('phase',g.phase,'q',g.q,'total',jsonb_array_length(g.deck),'gone',g.gone,'x',x,'teams',g.teams,'tn',g.tnames,
    'ms',(extract(epoch from now() - g.asked_at)*1000)::bigint,'me',me.id,'pick',a.pick,
    'players',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'avatar',p.avatar,'grown',p.grown,'team',p.team,'score',p.score,'delta',p.delta,'streak',p.streak,
       'in',exists(select 1 from public.qz_answers z where z.player = p.id and z.q = g.q)) order by p.score desc, p.id),'[]') from public.qz_players p where p.code = g.code));
end $$;

create or replace function public.qz_answer(p_token uuid, p_q int, p_pick int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me public.qz_players; g public.qz_games; x jsonb; s jsonb; good boolean; pts int; secs numeric;
begin
  select * into me from public.qz_players where token = p_token; if not found then return false; end if;
  select * into g from public.qz_games where code = me.code for share;
  x := g.deck -> g.q;
  if g.phase <> 'q' or g.q <> p_q or p_pick not between 0 and 8 or x->>'k' = 'dare' then return false; end if;
  s := case when me.grown and jsonb_typeof(x->'big') = 'object' then x->'big' else x->'kid' end;
  good := (s->>'ok')::int = p_pick;
  secs := extract(epoch from now() - g.asked_at);
  -- cards: the pick holds the side (even higher, odd lower) and the stake; a wrong call loses the stake
  if x->>'k' = 'card' then
    if p_pick > 5 then return false; end if;
    good := (s->>'ok')::int = p_pick % 2; pts := (array[200,500,1000])[p_pick/2 + 1];
    insert into public.qz_answers values (me.id, g.q, p_pick, good, case when good then pts else -pts end) on conflict do nothing;
    return found;
  end if;
  if x->>'k' = 'film' then pts := 1000 - 60*g.gone;
  else pts := 500 + 10*round(50*greatest(0, 1 - secs/(case when me.grown and x->>'k' <> 'tune' then 25 else 45 end))); end if;
  if x->>'k' = 'all' and me.grown then pts := pts/2; end if;
  insert into public.qz_answers values (me.id, g.q, p_pick, good, case when good then pts else 0 end) on conflict do nothing;
  return found;
end $$;

create or replace function public.qz_host(p_host uuid, p_act text, p_q int, p_ids bigint[] default '{}') returns boolean
language plpgsql security definer set search_path = '' as $$
declare g public.qz_games;
begin
  select * into g from public.qz_games where host = p_host for update;
  if not found or g.q <> p_q then return false; end if;  -- p_q stops a double tap skipping a question
  if p_act = 'next' and g.phase in ('lobby','reveal') then
    if g.q + 1 >= jsonb_array_length(g.deck) then update public.qz_games set phase='end' where code=g.code;
    else update public.qz_games set phase='q', q=g.q+1, gone=case when g.deck->(g.q+1)->>'k'='film' then 2 else 0 end, asked_at=now() where code=g.code; end if;
  elsif p_act = 'piece' and g.phase='q' then update public.qz_games set gone=least(12,g.gone+1) where code=g.code;
  elsif p_act = 'reveal' and g.phase='q' then
    if g.deck->g.q->>'k' = 'dare' then
      update public.qz_players set delta = case when id = any(p_ids) then 500 else 0 end, score = score + case when id = any(p_ids) then 500 else 0 end where code=g.code;
    else
      update public.qz_players p set
        streak = case when coalesce(a.ok,false) then p.streak+1 else 0 end,
        delta = greatest(-p.score, case when a.ok and g.deck->g.q->>'k' <> 'card' then a.pts + 100*least(p.streak,4) else coalesce(a.pts,0) end),
        score = p.score + greatest(-p.score, case when a.ok and g.deck->g.q->>'k' <> 'card' then a.pts + 100*least(p.streak,4) else coalesce(a.pts,0) end)
      from public.qz_players p2 left join public.qz_answers a on a.player=p2.id and a.q=g.q where p2.id=p.id and p.code=g.code;
    end if;
    update public.qz_games set phase='reveal', gone=12 where code=g.code;
  elsif p_act = 'team' and g.phase='lobby' and g.teams>0 then update public.qz_players set team=(team+1)%jsonb_array_length(g.tnames) where code=g.code and id = any(p_ids);
  elsif p_act = 'kick' then delete from public.qz_players where code=g.code and id = any(p_ids);
  elsif p_act = 'end' then update public.qz_games set phase='end' where code=g.code;
  else return false; end if;
  return true;
end $$;
revoke all on function public.qz_join(text,text,text,boolean,text), public.qz_create(jsonb,text,text,boolean,int,text), public.qz_state(text,uuid), public.qz_answer(uuid,int,int), public.qz_host(uuid,text,int,bigint[]) from public;
grant execute on function public.qz_join(text,text,text,boolean,text), public.qz_create(jsonb,text,text,boolean,int,text), public.qz_state(text,uuid), public.qz_answer(uuid,int,int), public.qz_host(uuid,text,int,bigint[]) to anon, authenticated;
notify pgrst, 'reload schema';

-- ---------- the record of past quizzes ----------
-- A family picks a password. A finished quiz is kept under a fingerprint of that password; the password itself is never stored.
-- Whoever knows the password can read that family's record and take quizzes out of it. Nobody else can see it.
create table if not exists public.qz_results (
  id bigint generated always as identity primary key,
  book text not null,                    -- fingerprint of the family password
  game text not null unique,             -- the game's code and start time, so one quiz is only ever kept once
  played_at timestamptz not null default now(),
  data jsonb not null);                  -- {turns, teams, tn: team names, players: [{name, avatar, team, grown, score}] best first}
create index if not exists qz_results_book on public.qz_results(book, played_at desc);
alter table public.qz_results enable row level security;
revoke all on public.qz_results from anon, authenticated;

-- capitals, spaces, apostrophes and punctuation do not count, so the same password typed on another phone still matches
create or replace function public.qz_bookkey(p text) returns text
language sql immutable set search_path = '' as $$
  select case when length(w) between 6 and 60 then encode(sha256(convert_to('shylas-big-quiz|' || w, 'UTF8')), 'hex') end
  from (select regexp_replace(lower(normalize(coalesce(p, ''), NFKC)), '[\s''’‘`"“”.,;:!?_-]+', '', 'g') as w) x $$;

-- the host's screen calls this on the winners screen.
-- a quiz the host stopped early can be kept too, if the host asks: "at" is the turn it stopped on
create or replace function public.qz_keep(p_host uuid, p_book text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare g public.qz_games; b text := public.qz_bookkey(p_book); gm text;
begin
  if b is null then raise exception 'short_word'; end if;
  select * into g from public.qz_games where host = p_host;
  -- only a quiz that has ended, got as far as a first question and has somebody in it goes in the record
  if not found or g.phase <> 'end' or g.q < 0 or not exists (select 1 from public.qz_players where code = g.code) then return false; end if;
  gm := g.code || '-' || to_char(g.created_at at time zone 'UTC', 'YYYYMMDDHH24MISSUS');
  if (select count(*) from public.qz_results where book = b and game <> gm) >= 300 then raise exception 'book_full'; end if;
  if (select count(*) from public.qz_results) >= 50000 then raise exception 'busy'; end if;
  insert into public.qz_results(book, game, data) values (b, gm,
    jsonb_build_object('turns', jsonb_array_length(g.deck), 'at', g.q + 1, 'teams', g.teams, 'tn', g.tnames, 'players',
      (select jsonb_agg(jsonb_build_object('name', p.name, 'avatar', p.avatar, 'team', p.team, 'grown', p.grown, 'score', p.score) order by p.score desc, p.id)
       from public.qz_players p where p.code = g.code)))
  on conflict (game) do update set book = excluded.book, data = excluded.data;   -- saved under the wrong password? saving again moves it
  return true;
end $$;

create or replace function public.qz_past(p_book text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b text := public.qz_bookkey(p_book);
begin
  if b is null then raise exception 'short_word'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'at', (extract(epoch from r.played_at) * 1000)::bigint, 'data', r.data) order by r.played_at desc, r.id desc), '[]'::jsonb)
    from public.qz_results r where r.book = b);
end $$;

create or replace function public.qz_forget(p_book text, p_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.qz_results where id = p_id and book = public.qz_bookkey(p_book);
  return found;
end $$;

revoke all on function public.qz_bookkey(text), public.qz_keep(uuid,text), public.qz_past(text), public.qz_forget(text,bigint) from public, anon, authenticated;
grant execute on function public.qz_keep(uuid,text), public.qz_past(text), public.qz_forget(text,bigint) to anon, authenticated;
notify pgrst, 'reload schema';

-- ---------- leaving, starting again and scrapping ----------
-- a player takes themselves out of a quiz: they come off the leaderboard and nobody waits for their answer
create or replace function public.qz_leave(p_token uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.qz_players where token = p_token;
  return found;
end $$;

-- the host starts again with the same players: scores back to nothing, new questions, back to the waiting room.
-- The start time moves on too, so the record of past quizzes treats it as a new quiz rather than writing over the last one.
create or replace function public.qz_again(p_host uuid, p_deck jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare g public.qz_games;
begin
  if jsonb_typeof(p_deck) <> 'array' or jsonb_array_length(p_deck) not between 1 and 40 or length(p_deck::text) > 60000 then raise exception 'bad_deck'; end if;
  select * into g from public.qz_games where host = p_host for update;
  if not found then return false; end if;
  delete from public.qz_answers a using public.qz_players p where a.player = p.id and p.code = g.code;
  update public.qz_players set score = 0, streak = 0, delta = 0 where code = g.code;
  update public.qz_games set deck = p_deck, phase = 'lobby', q = -1, gone = 0, asked_at = null, created_at = now() where code = g.code;
  return true;
end $$;

-- the host scraps a quiz: it is gone for everyone. Anything already in the record of past quizzes stays there.
create or replace function public.qz_scrap(p_host uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.qz_games where host = p_host;
  return found;
end $$;

revoke all on function public.qz_leave(uuid), public.qz_again(uuid,jsonb), public.qz_scrap(uuid) from public, anon, authenticated;
grant execute on function public.qz_leave(uuid), public.qz_again(uuid,jsonb), public.qz_scrap(uuid) to anon, authenticated;
notify pgrst, 'reload schema';
