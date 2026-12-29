-- The Pint Club tally: drinks, groups, rounds, alcohol-free days. Run after pubs.sql.
-- A person's drinks are readable only by them. Group totals and the leaderboard come out of the
-- functions below, which check membership and each person's sharing choices first.
create table public.pb_tallies (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  share_recent boolean not null default true,
  share_spend boolean not null default false,
  board boolean not null default false,
  created_at timestamptz not null default now());
create table public.pb_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  owner uuid not null references auth.users(id) on delete cascade,
  code text not null unique default left(replace(gen_random_uuid()::text, '-', ''), 12),
  board boolean not null default false,
  created_at timestamptz not null default now());
create index pb_groups_owner_idx on public.pb_groups(owner);
create table public.pb_members (
  group_id uuid not null references public.pb_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id));
create index pb_members_user_idx on public.pb_members(user_id);
create table public.pb_drinks (
  id uuid primary key default gen_random_uuid(),   -- made on the phone, so a resend can't count twice
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  by_user uuid not null default auth.uid() references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  ml int not null check (ml between 20 and 3000),
  kind text not null default 'other' check (kind in ('lager','ale','pale','stout','cider','other')),
  beer text check (char_length(beer) <= 60),
  abv numeric(4,1) check (abv between 0 and 80),
  pub_id bigint references public.pb_pubs(id) on delete set null,
  place text check (char_length(place) <= 120),
  price numeric(7,2) check (price between 0 and 2000),
  status text not null default 'ok' check (status in ('ok','pending')),
  round_id uuid,
  created_at timestamptz not null default now());
create index pb_drinks_user_idx on public.pb_drinks(user_id, at);
create index pb_drinks_by_idx on public.pb_drinks(by_user);
create index pb_drinks_pub_idx on public.pb_drinks(pub_id);
create table public.pb_dry (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null, primary key (user_id, day));

alter table public.pb_tallies enable row level security;
alter table public.pb_groups  enable row level security;
alter table public.pb_members enable row level security;
alter table public.pb_drinks  enable row level security;
alter table public.pb_dry     enable row level security;
revoke all on public.pb_tallies, public.pb_groups, public.pb_members, public.pb_drinks, public.pb_dry from anon, authenticated;
grant select, update (name, share_recent, share_spend, board) on public.pb_tallies to authenticated;
grant select, delete on public.pb_drinks to authenticated;
grant insert (id, at, ml, kind, beer, abv, pub_id, place, price) on public.pb_drinks to authenticated;
grant update (at, ml, kind, beer, abv, pub_id, place, price, status) on public.pb_drinks to authenticated;
grant select, insert, delete on public.pb_dry to authenticated;

create policy "pb tally own read" on public.pb_tallies for select to authenticated using (user_id = (select auth.uid()) and (select public.pb_ok()));
create policy "pb tally own edit" on public.pb_tallies for update to authenticated using (user_id = (select auth.uid()) and (select public.pb_ok())) with check (user_id = (select auth.uid()));
create policy "pb drinks own" on public.pb_drinks for all to authenticated
  using (user_id = (select auth.uid()) and (select public.pb_ok())) with check (user_id = (select auth.uid()) and (select public.pb_ok()));
create policy "pb dry own" on public.pb_dry for all to authenticated
  using (user_id = (select auth.uid()) and (select public.pb_ok())) with check (user_id = (select auth.uid()) and (select public.pb_ok()));

-- still allowed in (barred mates drop out of groups and the leaderboard)
create function public.pb_live(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pb_profiles where user_id = u and status = 'approved')
      or exists (select 1 from auth.users where id = u and lower(email) = 'info@dunnworks.io') $$;

create function public.pb_gate() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin if auth.uid() is null or not public.pb_ok() then raise exception 'Not allowed'; end if; return auth.uid(); end $$;

create function public.pb_tally_me() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_gate(); r jsonb;
begin
  insert into public.pb_tallies(user_id, name)
  select u, coalesce(nullif(left(btrim((select full_name from public.pb_profiles where user_id = u)), 40), ''), case when public.dw_is_owner() then 'Anthony' end, 'Mystery drinker')
  on conflict (user_id) do nothing;
  select to_jsonb(t) || jsonb_build_object('groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) order by g.created_at)
      from public.pb_members m join public.pb_groups g on g.id = m.group_id where m.user_id = u), '[]'))
    into r from public.pb_tallies t where t.user_id = u;
  return r;
end $$;

create function public.pb_group_new(p_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_gate(); g uuid;
begin
  if (select count(*) from public.pb_groups where owner = u) >= 20 then raise exception 'Twenty groups is plenty. Delete one first.'; end if;
  insert into public.pb_groups(name, owner) values (btrim(p_name), u) returning id into g;
  insert into public.pb_members(group_id, user_id) values (g, u);
  return g;
end $$;

create function public.pb_group_join(p_code text) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_gate(); g uuid;
begin
  select id into g from public.pb_groups where code = lower(btrim(p_code));
  if g is null then raise exception 'That group link doesn''t work any more.'; end if;
  insert into public.pb_members(group_id, user_id) values (g, u) on conflict do nothing;
  return g;
end $$;

-- leave, or remove someone if you run the group. The person who runs it deletes it instead.
create function public.pb_group_out(p_group uuid, p_user uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_gate(); boss uuid; t uuid := coalesce(p_user, u);
begin
  select owner into boss from public.pb_groups where id = p_group;
  if t <> u and boss is distinct from u then raise exception 'Only the person who runs the group can do that.'; end if;
  if t = boss then delete from public.pb_groups where id = p_group; return; end if;
  delete from public.pb_members where group_id = p_group and user_id = t;
end $$;

create function public.pb_group_set(p_group uuid, p_name text, p_board boolean, p_relink boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_gate();
begin
  update public.pb_groups set name = btrim(p_name), board = p_board, code = case when p_relink then left(replace(gen_random_uuid()::text, '-', ''), 12) else code end where id = p_group and owner = u;
  if not found then raise exception 'Only the person who runs the group can do that.'; end if;
end $$;

create function public.pb_group_view(p_group uuid, p_from timestamptz, p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.pb_gate(); r jsonb;
begin
  if not exists (select 1 from public.pb_members where group_id = p_group and user_id = u) then raise exception 'You''re not in that group.'; end if;
  with m as (select mm.user_id, t.name, t.share_recent, t.share_spend from public.pb_members mm join public.pb_tallies t on t.user_id = mm.user_id where mm.group_id = p_group and public.pb_live(mm.user_id)),
  d as (select x.* from public.pb_drinks x join m on m.user_id = x.user_id where x.status = 'ok' and x.at >= p_from and x.at < p_to),
  s as (select user_id, sum(ml) ml, count(*) n, min(at) first from d group by 1)
  select jsonb_build_object('id', g.id, 'name', g.name, 'code', g.code, 'mine', g.owner = u, 'board', g.board,
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', m.name, 'me', m.user_id = u, 'ml', coalesce(s.ml,0), 'n', coalesce(s.n,0), 'first', s.first) order by coalesce(s.ml,0) desc, m.name) from m left join s using (user_id)), '[]'),
    'spend', (select sum(d.price) from d join m using (user_id) where m.share_spend), 'spenders', (select count(*) from m where share_spend),
    'beers', coalesce((select jsonb_agg(jsonb_build_object('k', beer, 'ml', ml)) from (select min(d.beer) beer, sum(d.ml) ml from d join m using (user_id) where d.beer is not null and m.share_recent group by lower(d.beer) order by 2 desc limit 5) z), '[]'),
    'pubs', coalesce((select jsonb_agg(jsonb_build_object('k', place, 'n', n)) from (select min(d.place) place, count(distinct (d.user_id, (d.at at time zone 'Europe/London' - interval '5 hours')::date)) n from d join m using (user_id) where d.pub_id is not null and m.share_recent group by d.pub_id order by 2 desc limit 5) z), '[]'),
    'feed', coalesce((select jsonb_agg(to_jsonb(z)) from (select m.name, m.user_id = u me, x.at, x.ml, x.beer, x.abv, x.place, x.pub_id, x.round_id is not null round from public.pb_drinks x join m on m.user_id = x.user_id where x.status = 'ok' and (m.share_recent or m.user_id = u) order by x.at desc limit 40) z), '[]'))
  into r from public.pb_groups g where g.id = p_group;
  return r;
end $$;

-- one round: p_drinks = [{user_id, ml, kind, beer, abv}]. Yours counts now, everyone else's waits for their yes.
create function public.pb_round(p_id uuid, p_group uuid, p_at timestamptz, p_pub bigint, p_place text, p_price numeric, p_drinks jsonb) returns int language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_gate(); n int;
begin
  if not exists (select 1 from public.pb_members where group_id = p_group and user_id = u) then raise exception 'You''re not in that group.'; end if;
  if jsonb_typeof(p_drinks) is distinct from 'array' or jsonb_array_length(p_drinks) not between 1 and 30 then raise exception 'Pick between 1 and 30 people.'; end if;
  if exists (select 1 from jsonb_array_elements(p_drinks) e left join public.pb_members m on m.group_id = p_group and m.user_id = (e ->> 'user_id')::uuid where m.user_id is null) then raise exception 'Someone in that round isn''t in the group.'; end if;
  if (select count(*) from public.pb_drinks where by_user = u and user_id <> u and status = 'pending') > 100 then raise exception 'Let people answer the last few rounds first.'; end if;
  if exists (select 1 from public.pb_drinks where round_id = p_id) then return 0; end if;
  insert into public.pb_drinks(user_id, by_user, at, ml, kind, beer, abv, pub_id, place, price, status, round_id)
  select (e ->> 'user_id')::uuid, u, p_at, (e ->> 'ml')::int, coalesce(e ->> 'kind', 'other'), nullif(btrim(e ->> 'beer'), ''), (e ->> 'abv')::numeric, p_pub, p_place,
         case when (e ->> 'user_id')::uuid = u then p_price end, case when (e ->> 'user_id')::uuid = u then 'ok' else 'pending' end, p_id
  from jsonb_array_elements(p_drinks) e;
  get diagnostics n = row_count; return n;
end $$;

-- rounds waiting for my yes, with who logged them
create function public.pb_waiting() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.pb_gate();
begin return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'from', t.name) order by d.at) from public.pb_drinks d left join public.pb_tallies t on t.user_id = d.by_user where d.user_id = u and d.status = 'pending'), '[]'); end $$;

create function public.pb_board(p_from timestamptz, p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.pb_gate();
begin
  return jsonb_build_object(
    'people', coalesce((select jsonb_agg(jsonb_build_object('who', who, 'ml', ml, 'me', me) order by ml desc) from (
      select (select string_agg(upper(left(w, 1)), '' order by o) from regexp_split_to_table(btrim(t.name), '\s+') with ordinality q(w, o) where o <= 3) who, sum(d.ml) ml, t.user_id = u me
      from public.pb_tallies t join public.pb_drinks d on d.user_id = t.user_id and d.status = 'ok' and d.at >= p_from and d.at < p_to
      where t.board and public.pb_live(t.user_id) group by t.user_id, t.name order by 2 desc limit 100) z), '[]'),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('who', name, 'ml', ml, 'me', me) order by ml desc) from (
      select g.name, sum(d.ml) ml, bool_or(m.user_id = u) me from public.pb_groups g join public.pb_members m on m.group_id = g.id and public.pb_live(m.user_id)
      join public.pb_drinks d on d.user_id = m.user_id and d.status = 'ok' and d.at >= p_from and d.at < p_to where g.board group by g.id, g.name order by 2 desc limit 50) z), '[]'));
end $$;

revoke execute on function public.pb_live(uuid), public.pb_gate() from public, anon, authenticated;
revoke execute on function public.pb_tally_me(), public.pb_group_new(text), public.pb_group_join(text), public.pb_group_out(uuid,uuid), public.pb_group_set(uuid,text,boolean,boolean), public.pb_group_view(uuid,timestamptz,timestamptz), public.pb_round(uuid,uuid,timestamptz,bigint,text,numeric,jsonb), public.pb_waiting(), public.pb_board(timestamptz,timestamptz) from public, anon;
grant execute on function public.pb_tally_me(), public.pb_group_new(text), public.pb_group_join(text), public.pb_group_out(uuid,uuid), public.pb_group_set(uuid,text,boolean,boolean), public.pb_group_view(uuid,timestamptz,timestamptz), public.pb_round(uuid,uuid,timestamptz,bigint,text,numeric,jsonb), public.pb_waiting(), public.pb_board(timestamptz,timestamptz) to authenticated;
