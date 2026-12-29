-- The Pub Club: pint prices, phone notifications, hygiene ratings, mates' events, lifts and taxis, website reader. Run after pubs-social.sql.

-- ---------- prices: shown per pub, never with a name ----------
create table public.pb_prices (
  id bigint generated always as identity primary key,
  pub_id bigint not null references public.pb_pubs(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  beer text not null check (char_length(btrim(beer)) between 2 and 60),
  ml int not null default 568 check (ml between 20 and 3000),
  price numeric(5,2) not null check (price between 0.5 and 60),
  at timestamptz not null default now());
create index pb_prices_pub_idx on public.pb_prices(pub_id); create index pb_prices_user_idx on public.pb_prices(user_id);
alter table public.pb_prices enable row level security;
revoke all on public.pb_prices from anon, authenticated;
grant select, insert (pub_id, beer, ml, price), delete on public.pb_prices to authenticated;
create policy "pb prices own" on public.pb_prices for all to authenticated using (user_id = (select auth.uid()) and (select public.pb_ok())) with check (user_id = (select auth.uid()) and (select public.pb_ok()));
alter table public.pb_pubs add column pint numeric(5,2), add column pint_beer text, add column pint_on date;

create function public.pb_paid(p_pub bigint) returns table (beer text, ml int, price numeric, at timestamptz) language sql stable security definer set search_path = '' as $$
  select btrim(x.beer), x.ml, x.price, x.at from (
    select beer, ml, price, at from public.pb_prices where pub_id = p_pub
    union all select beer, ml, price, at from public.pb_drinks where pub_id = p_pub and status = 'ok' and price between 0.5 and 60 and beer is not null and round_id is null) x
  where x.at > now() - interval '1 year' and x.at < now() + interval '1 day' $$;
create function public.pb_pub_prices(p_pub bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.pb_gate();
  return coalesce((select jsonb_agg(to_jsonb(z)) from (select distinct on (lower(beer), ml) beer, ml, price, (at at time zone 'Europe/London')::date "on" from public.pb_paid(p_pub) order by lower(beer), ml, at desc) z), '[]');
end $$;
-- the pub's cheapest current pint, kept on the pub so the list can sort by it
create function public.pb_pint_set() returns trigger language plpgsql security definer set search_path = '' as $$
declare i bigint; r record;
begin
  foreach i in array array_remove(array[case when tg_op <> 'INSERT' then old.pub_id end, case when tg_op <> 'DELETE' then new.pub_id end], null) loop
    select * into r from (select distinct on (lower(beer)) beer, price, at from public.pb_paid(i) where ml = 568 and price >= 1.5 order by lower(beer), at desc) z order by price limit 1;
    update public.pb_pubs set pint = r.price, pint_beer = r.beer, pint_on = r.at::date where id = i and (pint, pint_beer, pint_on) is distinct from (r.price, r.beer, r.at::date);
  end loop;
  return null;
end $$;
create trigger pb_prices_pint after insert or update or delete on public.pb_prices for each row execute function public.pb_pint_set();
create trigger pb_drinks_pint after insert or update of price, pub_id, beer, ml, status, at or delete on public.pb_drinks for each row execute function public.pb_pint_set();

create or replace function public.pb_find(p_lat double precision, p_lon double precision, p_max double precision, p_words text[], p_tags text[], p_sort text default 'near', p_lim integer default 30, p_off integer default 0)
 returns jsonb language sql stable set search_path to '' as $function$
  with m as (
    select p.id,p.name,p.town,p.kind,p.lat,p.lon,p.blurb,p.tags_web,p.tags_map,p.tags_mates,p.score,p.n_reviews,p.pint,p.pint_on,
      sqrt(((p.lat-p_lat)*69.09)^2 + ((p.lon-p_lon)*69.17*cos(radians((p.lat+p_lat)/2)))^2) d
    from public.pb_pubs p where not p.closed and p.lat between p_lat - p_max/69 and p_lat + p_max/69
      and (p.tags_web||p.tags_map||p.tags_mates) @> p_tags
      and not exists (select 1 from unnest(p_words) w where position(w in p.hay) = 0))
  , f as (select * from m where d <= p_max)
  select jsonb_build_object('n', (select count(*) from f), 'rows', coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object('pic', (select ph.shots -> 0 ->> 't' from public.pb_photos ph where ph.pub_id = x.id))) from (
    select * from f order by case p_sort when 'best' then -score*1000 - n_reviews when 'reviews' then -n_reviews::numeric when 'price' then coalesce(pint, 999)
        when 'known' then -((blurb is not null)::int*20 + cardinality(tags_web))::numeric else 0 end,
      case when p_sort = 'name' then regexp_replace(lower(name), '^(the|ye olde) ', '') end, d, id
    limit least(p_lim,60) offset p_off) x), '[]'))
$function$;

-- ---------- mates can add events ----------
alter table public.pb_events add column user_id uuid references auth.users(id) on delete set null, add column author text not null default '';
alter table public.pb_events alter column user_id set default auth.uid();
alter table public.pb_events add constraint pb_events_len check (char_length(title) <= 120 and char_length(coalesce(at_time, '')) <= 30 and char_length(coalesce(note, '')) <= 300) not valid;
create index pb_events_user_idx on public.pb_events(user_id);
alter policy "pb events add" on public.pb_events with check ((select public.pb_ok()) and user_id = (select auth.uid()));
alter policy "pb events del" on public.pb_events using ((select public.dw_is_owner()) or (user_id = (select auth.uid()) and (select public.pb_ok())));
create trigger pb_events_author before insert on public.pb_events for each row when (new.user_id is not null) execute function public.pb_stamp_author();

-- ---------- getting home ----------
create table public.pb_lifts (
  night_id uuid not null references public.pb_nights(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  seats int not null check (seats between 1 and 8), note text check (char_length(note) <= 120), primary key (night_id, user_id));
create index pb_lifts_user_idx on public.pb_lifts(user_id);
create table public.pb_seats (
  night_id uuid not null, user_id uuid not null references auth.users(id) on delete cascade, driver uuid not null,
  primary key (night_id, user_id), foreign key (night_id, driver) references public.pb_lifts(night_id, user_id) on delete cascade);
create index pb_seats_driver_idx on public.pb_seats(night_id, driver); create index pb_seats_user_idx on public.pb_seats(user_id);
alter table public.pb_lifts enable row level security; alter table public.pb_seats enable row level security;
revoke all on public.pb_lifts, public.pb_seats from anon, authenticated;
create function public.pb_in_night(p_night uuid) returns uuid language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.pb_gate();
begin
  if not exists (select 1 from public.pb_nights n join public.pb_members m on m.group_id = n.group_id and m.user_id = u where n.id = p_night and not n.off) then raise exception 'That one isn''t on any more.'; end if;
  return u;
end $$;
-- seats 0 means I'm not driving after all
create function public.pb_lift_set(p_night uuid, p_seats int, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_in_night(p_night);
begin
  if coalesce(p_seats, 0) = 0 then delete from public.pb_lifts where night_id = p_night and user_id = u; return; end if;
  if p_seats < (select count(*) from public.pb_seats where night_id = p_night and driver = u) then raise exception 'More people than that are already in your car.'; end if;
  delete from public.pb_seats where night_id = p_night and user_id = u;
  insert into public.pb_lifts(night_id, user_id, seats, note) values (p_night, u, p_seats, nullif(btrim(p_note), '')) on conflict (night_id, user_id) do update set seats = excluded.seats, note = excluded.note;
  insert into public.pb_night_votes(night_id, user_id, vote) values (p_night, u, 'in') on conflict (night_id, user_id) do update set vote = 'in' where pb_night_votes.vote <> 'in';
end $$;
create function public.pb_seat(p_night uuid, p_driver uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_in_night(p_night); s int;
begin
  if p_driver is null then delete from public.pb_seats where night_id = p_night and user_id = u; return; end if;
  if p_driver = u then raise exception 'You''re the one driving.'; end if;
  if exists (select 1 from public.pb_lifts where night_id = p_night and user_id = u) then raise exception 'You''re already driving. Cancel that first.'; end if;
  select seats into s from public.pb_lifts where night_id = p_night and user_id = p_driver for update;
  if s is null then raise exception 'They''re not driving any more.'; end if;
  if (select count(*) from public.pb_seats where night_id = p_night and driver = p_driver and user_id <> u) >= s then raise exception 'That car''s full.'; end if;
  insert into public.pb_seats(night_id, user_id, driver) values (p_night, u, p_driver) on conflict (night_id, user_id) do update set driver = excluded.driver;
end $$;
create or replace function public.pb_night_list() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.pb_gate();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'group', g.name, 'gid', g.id, 'pub_id', n.pub_id, 'place', n.place, 'town', (select p.town from public.pb_pubs p where p.id = n.pub_id), 'at', n.at, 'note', n.note, 'off', n.off, 'mine', n.by_user = u or g.owner = u,
      'by', (select t.name from public.pb_tallies t where t.user_id = n.by_user),
      'me', (select v.vote from public.pb_night_votes v where v.night_id = n.id and v.user_id = u),
      'votes', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'vote', v.vote, 'me', v.user_id = u) order by v.at) from public.pb_night_votes v join public.pb_members x on x.group_id = n.group_id and x.user_id = v.user_id join public.pb_tallies t on t.user_id = v.user_id where v.night_id = n.id and public.pb_live(v.user_id)), '[]'),
      'lifts', coalesce((select jsonb_agg(jsonb_build_object('id', l.user_id, 'name', t.name, 'me', l.user_id = u, 'seats', l.seats, 'note', l.note,
          'riders', coalesce((select jsonb_agg(jsonb_build_object('name', r.name, 'me', s.user_id = u) order by r.name) from public.pb_seats s join public.pb_tallies r on r.user_id = s.user_id where s.night_id = n.id and s.driver = l.user_id), '[]')) order by t.name)
        from public.pb_lifts l join public.pb_members x on x.group_id = n.group_id and x.user_id = l.user_id join public.pb_tallies t on t.user_id = l.user_id where l.night_id = n.id and public.pb_live(l.user_id)), '[]')) order by n.at)
    from public.pb_nights n join public.pb_groups g on g.id = n.group_id join public.pb_members m on m.group_id = g.id and m.user_id = u where n.at > now() - interval '6 hours'), '[]');
end $$;
create table public.pb_taxis (
  id bigint generated always as identity primary key, town text not null check (char_length(town) between 2 and 60),
  name text not null check (char_length(btrim(name)) between 2 and 60), phone text not null check (phone ~ '^\+?[0-9][0-9 ()-]{6,18}$'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, author text not null default '', created_at timestamptz not null default now());
create index pb_taxis_user_idx on public.pb_taxis(user_id);
alter table public.pb_taxis enable row level security;
revoke all on public.pb_taxis from anon, authenticated;
grant select, insert (town, name, phone), delete on public.pb_taxis to authenticated;
create policy "pb taxis read" on public.pb_taxis for select to authenticated using ((select public.pb_ok()));
create policy "pb taxis add" on public.pb_taxis for insert to authenticated with check (user_id = (select auth.uid()) and (select public.pb_ok()));
create policy "pb taxis bin" on public.pb_taxis for delete to authenticated using ((select public.dw_is_owner()) or (user_id = (select auth.uid()) and (select public.pb_ok())));
create trigger pb_taxis_author before insert on public.pb_taxis for each row execute function public.pb_stamp_author();

-- ---------- phone notifications ----------
-- the private key is made by the pb-push function itself and only it (service role) can read it
create table public.pb_vapid (one boolean primary key default true check (one), pub text not null, priv jsonb not null);
create table public.pb_push_subs (endpoint text primary key check (endpoint ~ '^https://([a-z0-9-]+\.)*(googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' and char_length(endpoint) < 1000),
  user_id uuid not null references auth.users(id) on delete cascade, p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'), auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,40}$'), created_at timestamptz not null default now());
create index pb_push_subs_user_idx on public.pb_push_subs(user_id);
create table public.pb_pushes (id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade, title text not null, body text not null, url text not null, tag text not null, at timestamptz not null default now(), sent_at timestamptz);
create index pb_pushes_user_idx on public.pb_pushes(user_id, tag, at); create index pb_pushes_todo_idx on public.pb_pushes(id) where sent_at is null;
alter table public.pb_vapid enable row level security; alter table public.pb_push_subs enable row level security; alter table public.pb_pushes enable row level security;
revoke all on public.pb_vapid, public.pb_push_subs, public.pb_pushes from anon, authenticated;
create function public.pb_push_on(p_endpoint text, p_key text, p_auth text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_gate();
begin
  if (select count(*) from public.pb_push_subs where user_id = u) >= 10 then delete from public.pb_push_subs where endpoint = (select endpoint from public.pb_push_subs where user_id = u order by created_at limit 1); end if;
  insert into public.pb_push_subs(endpoint, user_id, p256dh, auth) values (p_endpoint, u, p_key, p_auth) on conflict (endpoint) do update set user_id = u, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
create function public.pb_push_off(p_endpoint text) returns void language plpgsql security definer set search_path = '' as $$
begin delete from public.pb_push_subs where endpoint = p_endpoint and user_id = auth.uid(); end $$;
-- tell someone something, once per tag every ten minutes, only if they've turned notifications on and are still allowed in
create function public.pb_say(p_user uuid, p_title text, p_body text, p_url text, p_tag text) returns void language sql security definer set search_path = '' as $$
  insert into public.pb_pushes(user_id, title, body, url, tag) select p_user, left(p_title, 80), left(p_body, 180), p_url, p_tag
  where public.pb_live(p_user) and exists (select 1 from public.pb_push_subs where user_id = p_user) and not exists (select 1 from public.pb_pushes where user_id = p_user and tag = p_tag and at > now() - interval '10 minutes') $$;
create function public.pb_push_claim() returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  with c as (update public.pb_pushes set sent_at = now() where id in (select id from public.pb_pushes where sent_at is null and at > now() - interval '2 hours' order by id limit 100 for update skip locked) returning *)
  select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'title', c.title, 'body', c.body, 'url', c.url, 'tag', c.tag)) into r from c join public.pb_push_subs s on s.user_id = c.user_id;
  delete from public.pb_pushes where at < now() - interval '7 days';
  return coalesce(r, '[]');
end $$;
create function public.pb_push_kick() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from fresh) then perform net.http_post(url := 'https://acdpgarasgfhvupzsbxf.supabase.co/functions/v1/pb-push', body := '{"action":"send"}'::jsonb, timeout_milliseconds := 20000); end if;
  return null;
end $$;
create trigger pb_pushes_kick after insert on public.pb_pushes referencing new table as fresh for each statement execute function public.pb_push_kick();

create function public.pb_when(t timestamptz) returns text language sql stable set search_path = '' as $$
  select case (t at time zone 'Europe/London')::date - (now() at time zone 'Europe/London')::date when 0 then 'today' when 1 then 'tomorrow' else to_char(t at time zone 'Europe/London', 'FMDay FMDD FMMonth') end || ' at ' || replace(to_char(t at time zone 'Europe/London', 'FMHH12:MIam'), ':00', '') $$;
create function public.pb_first(u uuid) returns text language sql stable security definer set search_path = '' as $$ select coalesce((select split_part(name, ' ', 1) from public.pb_tallies where user_id = u), 'A mate') $$;
create function public.pb_say_night() returns trigger language plpgsql security definer set search_path = '' as $$
declare g text;
begin
  if tg_op = 'INSERT' then
    select name into g from public.pb_groups where id = new.group_id;
    perform public.pb_say(m.user_id, 'Pub? ' || new.place, public.pb_first(new.by_user) || ' says ' || public.pb_when(new.at) || '. In or out?', '/pubs/?n=' || new.id, 'n' || new.id) from public.pb_members m where m.group_id = new.group_id and m.user_id <> new.by_user;
  elsif new.off and not old.off then
    perform public.pb_say(v.user_id, 'Called off', new.place || ', ' || public.pb_when(new.at) || '. Stand down.', '/pubs/?n=' || new.id, 'x' || new.id) from public.pb_night_votes v where v.night_id = new.id and v.vote <> 'out' and v.user_id <> new.by_user;
  end if;
  return null;
end $$;
create trigger pb_nights_say after insert or update of off on public.pb_nights for each row execute function public.pb_say_night();
create function public.pb_say_vote() returns trigger language plpgsql security definer set search_path = '' as $$
declare n public.pb_nights;
begin
  if tg_op = 'UPDATE' and new.vote = old.vote then return null; end if;
  select * into n from public.pb_nights where id = new.night_id;
  if n.by_user <> new.user_id and new.vote <> 'maybe' then perform public.pb_say(n.by_user, public.pb_first(new.user_id) || case new.vote when 'in' then '''s in' else ' can''t make it' end, n.place || ', ' || public.pb_when(n.at), '/pubs/?n=' || n.id, 'v' || n.id || new.user_id); end if;
  return null;
end $$;
create trigger pb_votes_say after insert or update of vote on public.pb_night_votes for each row execute function public.pb_say_vote();
create function public.pb_say_seat() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.pb_say(new.driver, public.pb_first(new.user_id) || ' wants a lift', 'They''ve taken a seat in your car.', '/pubs/?n=' || new.night_id, 's' || new.night_id || new.user_id); return null; end $$;
create trigger pb_seats_say after insert or update of driver on public.pb_seats for each row execute function public.pb_say_seat();
create function public.pb_say_round() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.pb_say(new.user_id, public.pb_first(new.by_user) || ' got you one in', 'Did you have it? Tap to say yes.', '/pubs/?t=1', 'r' || new.round_id); return null; end $$;
create trigger pb_drinks_say after insert on public.pb_drinks for each row when (new.status = 'pending') execute function public.pb_say_round();
create function public.pb_say_join() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.pb_say(u.id, 'Someone''s at the door', coalesce(new.full_name, 'Someone') || ' wants to join The Pub Club.', '/pubs/?m=1', 'j' || new.user_id) from auth.users u where lower(u.email) = 'info@dunnworks.io'; return null; end $$;
create trigger pb_profiles_say after insert on public.pb_profiles for each row when (new.status = 'pending') execute function public.pb_say_join();

-- ---------- food hygiene: Food Standards Agency open data (Open Government Licence) ----------
create table public.pb_hygiene (pub_id bigint primary key references public.pb_pubs(id) on delete cascade, fhrsid bigint not null, name text not null, rating text not null, seen date, fit numeric not null, at timestamptz not null default now());
create table public.pb_fsa_job (one boolean primary key default true check (one), step int not null default 1, page int not null default 1, rid bigint, asked_at timestamptz, started timestamptz not null default now(), done_at timestamptz);
insert into public.pb_fsa_job default values;
alter table public.pb_hygiene enable row level security; alter table public.pb_fsa_job enable row level security;
revoke all on public.pb_hygiene, public.pb_fsa_job from anon, authenticated;
grant select on public.pb_hygiene to authenticated;
create policy "pb hygiene read" on public.pb_hygiene for select to authenticated using ((select public.pb_ok()));
create function public.pb_core(n text) returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(' ' || btrim(regexp_replace(replace(translate(lower(regexp_replace(n, '\s*(\(| - |,| t/a ).*$', '', 'i')), '''’.', ''), '&', ' and '), '[^a-z0-9]+', ' ', 'g')) || ' ', '^ (the|ye olde|ye) ', ' '), '( (inn|pub|hotel|tavern|bar|public house|freehouse|restaurant|ph|and kitchen|and grill|limited|ltd))+ $', ' ')) $$;
create function public.pb_fsa_tick() returns text language plpgsql security definer set search_path = '' as $$
declare j public.pb_fsa_job; r record; b jsonb; kinds int[] := array[7843, 7842, 1]; pages int; n int := 0;
begin
  select * into j from public.pb_fsa_job for update skip locked; if not found then return 'busy'; end if;
  if j.done_at is not null then
    if j.done_at > now() - interval '30 days' then return 'up to date'; end if;
    update public.pb_fsa_job set step = 1, page = 1, rid = null, started = now(), done_at = null; j.step := 1; j.page := 1; j.rid := null;
  end if;
  if j.rid is not null then
    select status_code, content into r from net._http_response where id = j.rid;
    if not found then if j.asked_at < now() - interval '2 minutes' then update public.pb_fsa_job set rid = null; end if; return 'waiting'; end if;
    begin b := r.content::jsonb; exception when others then b := null; end;
    if r.status_code is distinct from 200 or b is null then if j.asked_at < now() - interval '1 minute' then update public.pb_fsa_job set rid = null; end if; return 'refused, resting'; end if;
    insert into public.pb_hygiene as h (pub_id, fhrsid, name, rating, seen, fit)
    select distinct on (p.id) p.id, e.id, e.nm, e.rv, e.rd, z.fit from (
        select (x ->> 'FHRSID')::bigint id, left(x ->> 'BusinessName', 120) nm, public.pb_core(x ->> 'BusinessName') c, x ->> 'RatingValue' rv, left(x ->> 'RatingDate', 10)::date rd, nullif(x #>> '{geocode,latitude}', '')::float8 la, nullif(x #>> '{geocode,longitude}', '')::float8 lo
        from jsonb_array_elements(b -> 'establishments') x where x ->> 'RatingValue' ~ '^([0-5]|Pass|Pass and Eat Safe|Improvement Required)$') e
      join public.pb_pubs p on not p.closed and p.lat between e.la - .003 and e.la + .003 and p.lon between e.lo - .005 and e.lo + .005
      cross join lateral (select public.pb_core(p.name) c, public.pb_metres(p.lat, p.lon, e.la, e.lo) d) q
      cross join lateral (select case when q.c = e.c and q.d < 300 then 1000 - q.d when j.step < 3 and q.d < 120 and length(least(q.c, e.c)) > 3 and (e.c ~ ('\m' || q.c || '\M') or q.c ~ ('\m' || e.c || '\M')) then 500 - q.d end fit) z
      where z.fit is not null and q.c <> '' and e.c <> '' order by p.id, z.fit desc, e.rd desc
    on conflict (pub_id) do update set fhrsid = excluded.fhrsid, name = excluded.name, rating = excluded.rating, seen = excluded.seen, fit = excluded.fit, at = now() where excluded.fit >= h.fit or h.at < j.started;
    get diagnostics n = row_count;
    pages := coalesce((b #>> '{meta,totalPages}')::int, 1);
    if j.page < pages then j.page := j.page + 1; elsif j.step < 3 then j.step := j.step + 1; j.page := 1; else update public.pb_fsa_job set rid = null, done_at = now(); return 'finished'; end if;
  end if;
  update public.pb_fsa_job set step = j.step, page = j.page, asked_at = now(), rid = net.http_get('https://api.ratings.food.gov.uk/Establishments', jsonb_build_object('businessTypeId', kinds[j.step]::text, 'pageSize', '1000', 'pageNumber', j.page::text), '{"x-api-version":"2","accept":"application/json"}'::jsonb, 60000);
  return n || ' matched, asked for ' || kinds[j.step] || ' page ' || j.page;
end $$;

-- ---------- website reader: the pub's own front page, so descriptions can be written from it ----------
create table public.pb_sites (pub_id bigint primary key references public.pb_pubs(id) on delete cascade, rid bigint, url text, txt text, at timestamptz not null default now());
create index pb_sites_rid_idx on public.pb_sites(rid) where rid is not null;
alter table public.pb_sites enable row level security; revoke all on public.pb_sites from anon, authenticated;
create function public.pb_site_read(p_max numeric default 30, n int default 40) returns text language plpgsql security definer set search_path = '' as $$
declare r record; b text; a int := 0; d int := 0;
begin
  for r in select s.pub_id, h.status_code sc, left(h.content, 400000) c from public.pb_sites s join net._http_response h on h.id = s.rid limit 60 loop
    begin
      b := case when r.sc = 200 then r.c end;
      b := regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(b, '<!--.*?-->', ' ', 'g'), '<script[^>]*?>.*?</script>', ' ', 'gi'), '<style[^>]*?>.*?</style>', ' ', 'gi'), '<svg[^>]*?>.*?</svg>', ' ', 'gi'), '<nav[^>]*?>.*?</nav>', ' ', 'gi'), '<noscript[^>]*?>.*?</noscript>', ' ', 'gi');
      update public.pb_sites set rid = null, at = now(), txt = left(concat_ws(' | ', btrim(substring(b from '(?i)<title[^>]*>([^<]*)<')), btrim(substring(b from '(?i)<meta[^>]+name=["'']description["''][^>]+content=["'']([^"]+)')),
        btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(b, '^.*?<body[^>]*>', '', 'i'), '<[^>]+>', ' ', 'g'), '&(nbsp|#160|amp|#8217|rsquo|#39|quot|ndash|#8211);', ' ', 'g'), '\s+', ' ', 'g'))), 5000) where pub_id = r.pub_id;
    exception when others then update public.pb_sites set rid = null, txt = null where pub_id = r.pub_id; end;
    d := d + 1;
  end loop;
  update public.pb_sites set rid = null where rid is not null and at < now() - interval '3 minutes';
  for r in select id, case when website ~* '^https?://' then trim(website) else 'https://' || trim(website) end u from public.pb_pubs p
     where not closed and miles <= p_max and blurb is null and website is not null and website !~ '[;\s]' and website !~* '(facebook|instagram|twitter|x|tripadvisor)\.com' and website ~* '^(https?://)?([a-z0-9-]+\.)+[a-z]{2,}(:443|:80)?([/?]|$)'
       and not exists (select 1 from public.pb_sites s where s.pub_id = p.id) order by miles limit n loop
    insert into public.pb_sites(pub_id, url, rid) values (r.id, r.u, net.http_get(r.u, '{}'::jsonb, '{"User-Agent":"dunnworks-pubs/1.0 (info@dunnworks.io)","Accept":"text/html"}'::jsonb, 15000)); a := a + 1;
  end loop;
  return d || ' read, ' || a || ' asked';
end $$;

revoke execute on function public.pb_paid(bigint), public.pb_pint_set(), public.pb_in_night(uuid), public.pb_say(uuid,text,text,text,text), public.pb_push_claim(), public.pb_push_kick(), public.pb_when(timestamptz), public.pb_first(uuid), public.pb_say_night(), public.pb_say_vote(), public.pb_say_seat(), public.pb_say_round(), public.pb_say_join(), public.pb_core(text), public.pb_fsa_tick(), public.pb_site_read(numeric,int) from public, anon, authenticated;
grant execute on function public.pb_push_claim() to service_role; grant select, insert on public.pb_vapid to service_role; grant select, delete on public.pb_push_subs to service_role;
revoke execute on function public.pb_pub_prices(bigint), public.pb_lift_set(uuid,int,text), public.pb_seat(uuid,uuid), public.pb_push_on(text,text,text), public.pb_push_off(text) from public, anon;
grant execute on function public.pb_pub_prices(bigint), public.pb_lift_set(uuid,int,text), public.pb_seat(uuid,uuid), public.pb_push_on(text,text,text), public.pb_push_off(text) to authenticated;
select cron.schedule('pubs-hygiene', '20 seconds', 'select public.pb_fsa_tick()');
-- one-off, stopped once the write-ups were done: select cron.schedule('pubs-sites', '30 seconds', 'select public.pb_site_read(30, 25)');
