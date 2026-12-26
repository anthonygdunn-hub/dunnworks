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
alter table public.qz_players add column if not exists team int not null default 0;
create index if not exists qz_players_code on public.qz_players(code);
create table if not exists public.qz_answers (
  player bigint not null references public.qz_players(id) on delete cascade, q int not null, pick int not null, ok boolean not null, pts int not null,
  primary key (player, q));
alter table public.qz_games enable row level security;
alter table public.qz_players enable row level security;
alter table public.qz_answers enable row level security;
revoke all on public.qz_games, public.qz_players, public.qz_answers from anon, authenticated;

create or replace function public.qz_join(p_code text, p_name text, p_avatar text, p_grown boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid; c text := upper(trim(p_code)); n text := left(trim(coalesce(p_name,'')),14); ph text; tm int := 0; nt int;
begin
  select phase, teams into ph, nt from public.qz_games where code = c for update;
  if ph is null then raise exception 'no_game'; end if;
  if ph = 'end' then raise exception 'finished'; end if;
  if n = '' then raise exception 'no_name'; end if;
  if (select count(*) from public.qz_players where code = c) >= 20 then raise exception 'full'; end if;
  if exists (select 1 from public.qz_players where code = c and lower(name) = lower(n)) then raise exception 'name_taken'; end if;
  -- teams fill evenly, spreading kids and grown-ups across them; the host can move people in the lobby
  if nt > 0 then select s into tm from generate_series(0,nt-1) s
    order by (select count(*) from public.qz_players p where p.code=c and p.team=s and p.grown=coalesce(p_grown,false)), (select count(*) from public.qz_players p where p.code=c and p.team=s), s limit 1; end if;
  insert into public.qz_players(code,name,avatar,grown,team) values (c,n,left(p_avatar,8),coalesce(p_grown,false),tm) returning token into t;
  return t;
end $$;

drop function if exists public.qz_create(jsonb,text,text,boolean);
create or replace function public.qz_create(p_deck jsonb, p_name text, p_avatar text, p_plays boolean, p_teams int default 0) returns jsonb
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
  insert into public.qz_games(code,deck,teams) values (c,p_deck,case when p_teams between 2 and 4 then p_teams else 0 end) returning host into h;
  if p_plays then t := public.qz_join(c,p_name,p_avatar,false); end if;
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
    if g.phase = 'q' then foreach k in array array['kid','big'] loop if jsonb_typeof(x->k) = 'object' then x := jsonb_set(x, array[k], (x->k) - 'ok'); end if; end loop; x := x - 'yr'; end if;
    select * into a from public.qz_answers where player = me.id and q = g.q;
  end if;
  return jsonb_build_object('phase',g.phase,'q',g.q,'total',jsonb_array_length(g.deck),'gone',g.gone,'x',x,'teams',g.teams,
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
        delta = case when a.ok then a.pts + 100*least(p.streak,4) else 0 end,
        score = p.score + case when a.ok then a.pts + 100*least(p.streak,4) else 0 end
      from public.qz_players p2 left join public.qz_answers a on a.player=p2.id and a.q=g.q where p2.id=p.id and p.code=g.code;
    end if;
    update public.qz_games set phase='reveal', gone=12 where code=g.code;
  elsif p_act = 'team' and g.phase='lobby' and g.teams>0 then update public.qz_players set team=(team+1)%g.teams where code=g.code and id = any(p_ids);
  elsif p_act = 'kick' then delete from public.qz_players where code=g.code and id = any(p_ids);
  elsif p_act = 'end' then update public.qz_games set phase='end' where code=g.code;
  else return false; end if;
  return true;
end $$;
revoke all on function public.qz_join(text,text,text,boolean), public.qz_create(jsonb,text,text,boolean,int), public.qz_state(text,uuid), public.qz_answer(uuid,int,int), public.qz_host(uuid,text,int,bigint[]) from public;
grant execute on function public.qz_join(text,text,text,boolean), public.qz_create(jsonb,text,text,boolean,int), public.qz_state(text,uuid), public.qz_answer(uuid,int,int), public.qz_host(uuid,text,int,bigint[]) to anon, authenticated;
