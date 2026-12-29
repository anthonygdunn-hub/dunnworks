-- Pubs: dunnworks.io/pubs
-- Anthony's private pub guide: every pub within 30 miles of Bordon town centre.
-- Project acdpgarasgfhvupzsbxf. Prefix pb_.
--
-- Access: people register in the app (metadata app=pubs) and land as 'pending'.
-- The owner (info@dunnworks.io) approves them inside the app. Nothing is readable
-- without an approved profile. Only the owner edits pubs and events.
-- Pub data: OpenStreetMap contributors (ODbL), topped up monthly by pg_cron.

create table if not exists public.pb_profiles (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  full_name   text not null default '',
  status      text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at  timestamptz not null default now(),
  notified_at timestamptz
);
create table if not exists public.pb_pubs (
  id          bigint generated always as identity primary key,
  osm_key     text unique,
  name        text not null,
  lat         double precision not null,
  lon         double precision not null,
  miles       numeric(4,1) not null,
  street      text, town text, postcode text, phone text, website text, hours text, brewery text,
  tags_map    text[] not null default '{}',   -- worked out from map data
  tags_web    text[] not null default '{}',   -- confirmed by reading about the pub
  blurb       text,
  sources     text[] not null default '{}',
  researched_on date,
  closed      boolean not null default false,
  last_seen   timestamptz,
  created_at  timestamptz not null default now()
);
create table if not exists public.pb_events (
  id         bigint generated always as identity primary key,
  pub_id     bigint not null references public.pb_pubs(id) on delete cascade,
  title      text not null,
  kind       text not null default 'other' check (kind in ('quiz','music','sport','food','family','other')),
  weekday    int check (weekday between 0 and 6),  -- 0 Sunday; set for weekly events
  on_date    date,                                 -- set for one-offs
  at_time    text,
  note       text,
  source_url text,
  checked_on date not null default current_date,
  check (weekday is not null or on_date is not null)
);
create index if not exists pb_events_pub_idx on public.pb_events(pub_id);
create table if not exists public.pb_reviews (
  id         bigint generated always as identity primary key,
  pub_id     bigint not null references public.pb_pubs(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author     text not null default '',
  overall    int not null check (overall between 1 and 5),
  food       int check (food between 1 and 5),
  drink      int check (drink between 1 and 5),
  vibe       int check (vibe between 1 and 5),
  kids       int check (kids between 1 and 5),
  body       text check (char_length(body) <= 3000),
  tags       text[] not null default '{}',
  visited_on date,
  updated_at timestamptz not null default now(),
  unique (pub_id, user_id)
);
create index if not exists pb_reviews_user_idx on public.pb_reviews(user_id);
create table if not exists public.pb_marks (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pub_id  bigint not null references public.pb_pubs(id) on delete cascade,
  been    boolean not null default false,
  want    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, pub_id)
);
create index if not exists pb_marks_pub_idx on public.pb_marks(pub_id);

create or replace function public.pb_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.dw_is_owner() or exists (
    select 1 from public.pb_profiles where user_id = (select auth.uid()) and status = 'approved')
$$;
revoke execute on function public.pb_ok() from public, anon;
grant execute on function public.pb_ok() to authenticated;

alter table public.pb_profiles enable row level security;
alter table public.pb_pubs     enable row level security;
alter table public.pb_events   enable row level security;
alter table public.pb_reviews  enable row level security;
alter table public.pb_marks    enable row level security;

-- profiles: see your own; the owner sees and manages all
create policy "pb profile read" on public.pb_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.dw_is_owner()));
create policy "pb profile ask" on public.pb_profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and notified_at is null
              and email = lower((select auth.jwt()) ->> 'email'));
create policy "pb profile manage" on public.pb_profiles for update to authenticated
  using ((select public.dw_is_owner())) with check ((select public.dw_is_owner()));
create policy "pb profile remove" on public.pb_profiles for delete to authenticated
  using ((select public.dw_is_owner()));

create policy "pb pubs read" on public.pb_pubs for select to authenticated using ((select public.pb_ok()));
create policy "pb pubs edit" on public.pb_pubs for update to authenticated
  using ((select public.dw_is_owner())) with check ((select public.dw_is_owner()));
create policy "pb pubs add" on public.pb_pubs for insert to authenticated with check ((select public.dw_is_owner()));

create policy "pb events read" on public.pb_events for select to authenticated using ((select public.pb_ok()));
create policy "pb events add" on public.pb_events for insert to authenticated with check ((select public.dw_is_owner()));
create policy "pb events del" on public.pb_events for delete to authenticated using ((select public.dw_is_owner()));

create policy "pb reviews read" on public.pb_reviews for select to authenticated using ((select public.pb_ok()));
create policy "pb reviews add" on public.pb_reviews for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.pb_ok()));
create policy "pb reviews edit" on public.pb_reviews for update to authenticated
  using (user_id = (select auth.uid()) and (select public.pb_ok()))
  with check (user_id = (select auth.uid()) and (select public.pb_ok()));
create policy "pb reviews del" on public.pb_reviews for delete to authenticated
  using ((user_id = (select auth.uid()) and (select public.pb_ok())) or (select public.dw_is_owner()));

create policy "pb marks own" on public.pb_marks for all to authenticated
  using (user_id = (select auth.uid()) and (select public.pb_ok()))
  with check (user_id = (select auth.uid()) and (select public.pb_ok()));

revoke all on public.pb_profiles, public.pb_pubs, public.pb_events, public.pb_reviews, public.pb_marks from anon;
grant select, insert, update, delete on public.pb_profiles, public.pb_pubs, public.pb_events, public.pb_reviews, public.pb_marks to authenticated;

-- the name on a review comes from the profile, never from the browser
create or replace function public.pb_review_author() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.author := coalesce((select nullif(split_part(full_name, ' ', 1), '') from public.pb_profiles where user_id = new.user_id),
                         case when public.dw_is_owner() then 'Anthony' else 'A mate' end);
  new.updated_at := now();
  return new;
end $$;
create trigger pb_review_author before insert or update on public.pb_reviews
  for each row execute function public.pb_review_author();

create or replace function public.pb_handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_user_meta_data ->> 'app', '') = 'pubs' then
    insert into public.pb_profiles (user_id, email, full_name)
    values (new.id, lower(new.email), left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80))
    on conflict (user_id) do nothing;
  end if;
  return new;
end $$;
create trigger pb_on_auth_user_created after insert on auth.users
  for each row execute function public.pb_handle_new_user();
revoke execute on function public.pb_review_author(), public.pb_handle_new_user() from public, anon, authenticated;

-- ------------------------------------------------------------------ monthly import
-- pb_import_request() asks OpenStreetMap's Overpass API; pb_import_apply() files the answer.
create table if not exists public.pb_imports (
  id bigint primary key, asked_at timestamptz not null default now(), applied_at timestamptz, pubs int, note text);
alter table public.pb_imports enable row level security;
revoke all on public.pb_imports from anon, authenticated;

create or replace function public.pb_import_request() returns bigint
language plpgsql security definer set search_path = '' as $$
declare rid bigint;
begin
  select net.http_get(
    url := 'https://overpass-api.de/api/interpreter',
    params := jsonb_build_object('data', '[out:json][timeout:170];nwr["amenity"="pub"](around:48280,51.1130,-0.8620)->.p;.p out center tags;nwr["leisure"="playground"](around.p:70);out center tags;way["waterway"~"^(river|canal)$"](around.p:100);out geom tags;node["place"~"^(city|town|village|suburb|hamlet)$"](around:52000,51.1130,-0.8620);out;'),
    headers := '{"User-Agent":"dunnworks-pubs/1.0 (info@dunnworks.io)","Accept":"application/json"}'::jsonb,
    timeout_milliseconds := 180000) into rid;
  insert into public.pb_imports(id) values (rid);
  return rid;
end $$;

create or replace function public.pb_metres(a1 double precision, o1 double precision, a2 double precision, o2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 6371008.8 * 2 * asin(least(1, sqrt(power(sin(radians(a2-a1)/2),2) + cos(radians(a1))*cos(radians(a2))*power(sin(radians(o2-o1)/2),2))))
$$;

CREATE OR REPLACE FUNCTION public.pb_import_apply()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare rid bigint; doc jsonb; n int; t0 timestamptz := now();
begin
  select i.id, r.content::jsonb into rid, doc
    from public.pb_imports i join net._http_response r on r.id = i.id
   where i.applied_at is null and r.status_code = 200 order by i.id desc limit 1;
  if rid is null then return 'nothing to apply'; end if;

  create temp table _e on commit drop as
    select e->>'type' || '/' || (e->>'id') k, coalesce(e->'tags','{}'::jsonb) t,
           coalesce((e->>'lat')::float8,(e#>>'{center,lat}')::float8) lat,
           coalesce((e->>'lon')::float8,(e#>>'{center,lon}')::float8) lon, e->'geometry' g
      from jsonb_array_elements(doc->'elements') e;
  create temp table _p0 on commit drop as
    select k, t, lat, lon, lower(t->>'name') nm, (select count(*) from jsonb_object_keys(t)) sz
      from pg_temp._e where t->>'amenity'='pub' and t->>'name' is not null and lat is not null;
  create temp table _p on commit drop as    -- drop the thinner record when a pub is mapped twice
    select a.* from pg_temp._p0 a where not exists (select 1 from pg_temp._p0 b where b.nm = a.nm and b.k <> a.k
      and abs(a.lat-b.lat) < 0.0014 and abs(a.lon-b.lon) < 0.0021 and (a.sz, a.k) < (b.sz, b.k));
  select count(*) into n from pg_temp._p;
  if n < 300 then
    update public.pb_imports set applied_at = now(), pubs = n, note = 'too few, ignored' where id = rid;
    return 'only ' || n || ' pubs, ignored';
  end if;
  create temp table _s on commit drop as
    select e.k, x.i, (x.p->>'lat')::float8 a1, (x.p->>'lon')::float8 o1,
           lead((x.p->>'lat')::float8) over w a2, lead((x.p->>'lon')::float8) over w o2
      from pg_temp._e e, jsonb_array_elements(case when jsonb_typeof(e.g)='array' then e.g else '[]'::jsonb end) with ordinality x(p,i)
     where e.t ? 'waterway' and jsonb_typeof(x.p) = 'object'
     window w as (partition by e.k order by x.i);
  create index on pg_temp._s(a1);
  create temp table _v on commit drop as select t->>'name' name, lat, lon from pg_temp._e where t ? 'place' and t->>'name' is not null;
  create temp table _g on commit drop as select lat, lon from pg_temp._e where t->>'leisure'='playground';
  create temp table _near on commit drop as
    select p.k, (select v.name from pg_temp._v v order by ((v.lat-p.lat)*111200)^2 + ((v.lon-p.lon)*69900)^2 limit 1) vill,
      exists (select 1 from pg_temp._g g where ((g.lat-p.lat)*111200)^2 + ((g.lon-p.lon)*69900)^2 < 3600) play,
      exists (select 1 from pg_temp._s s,
        lateral (select (s.o1-p.lon)*69900 x1,(s.a1-p.lat)*111200 y1,(s.o2-p.lon)*69900 x2,(s.a2-p.lat)*111200 y2) c,
        lateral (select greatest(0,least(1,-(x1*(x2-x1)+y1*(y2-y1))/nullif((x2-x1)^2+(y2-y1)^2,0))) u) d
        where s.a2 is not null and s.a1 between p.lat-0.01 and p.lat+0.01
          and sqrt((x1+u*(x2-x1))^2+(y1+u*(y2-y1))^2) < 80) river
    from pg_temp._p p;

  insert into public.pb_pubs as q (osm_key,name,lat,lon,miles,street,town,postcode,phone,website,hours,brewery,tags_map,last_seen)
  select p.k, p.t->>'name', p.lat, p.lon,
    round((public.pb_metres(51.1130,-0.8620,p.lat,p.lon)/1609.344)::numeric,1),
    nullif(concat_ws(' ', p.t->>'addr:housenumber', p.t->>'addr:street'),''),
    coalesce(p.t->>'addr:village', p.t->>'addr:town', nr.vill, p.t->>'addr:city'),
    p.t->>'addr:postcode', coalesce(p.t->>'phone',p.t->>'contact:phone'),
    coalesce(p.t->>'website',p.t->>'contact:website',p.t->>'url'), p.t->>'opening_hours',
    coalesce(p.t->>'brewery',p.t->>'operator'),
    array_remove(array[
      case when p.t->>'beer_garden'='yes' or coalesce(p.t->>'outdoor_seating','no')<>'no' then 'garden' end,
      case when p.t->>'dog' in ('yes','leashed') or p.t->>'dogs'='yes' then 'dogs' end,
      case when coalesce(p.t->>'fireplace','no')<>'no' then 'fire' end,
      case when p.t->>'live_music'='yes' then 'music' end,
      case when p.t->>'real_ale'='yes' then 'ale' end,
      case when p.t->>'food'='yes' or p.t ? 'cuisine' then 'meals' end,
      case when coalesce(p.t->>'accommodation','no')<>'no' or p.t->>'rooms' is not null or p.t->>'tourism' in ('hotel','guest_house') then 'rooms' end,
      case when p.t ? 'heritage' or p.t ? 'HE_ref' or p.t ? 'listed_status' or p.t->>'roof:material'='thatch'
             or substring(p.t->>'start_date' from '^\d{4}') < '1850' then 'old' end,
      case when p.t->>'kids_area'='yes' or p.t ? 'playground' or nr.play then 'play' end,
      case when nr.river then 'river' end
    ]::text[], null), t0
  from pg_temp._p p join pg_temp._near nr on nr.k = p.k
  on conflict (osm_key) do update set name=excluded.name, lat=excluded.lat, lon=excluded.lon, miles=excluded.miles,
    street=coalesce(excluded.street,q.street), town=excluded.town, postcode=coalesce(excluded.postcode,q.postcode),
    phone=coalesce(excluded.phone,q.phone), website=coalesce(excluded.website,q.website),
    hours=coalesce(excluded.hours,q.hours), brewery=coalesce(excluded.brewery,q.brewery),
    tags_map=excluded.tags_map, last_seen=t0, closed=false;
  update public.pb_pubs set closed = true where osm_key is not null and last_seen < t0;
  update public.pb_imports set applied_at = now(), pubs = n where id = rid;
  return n || ' pubs';
end $function$
;

revoke execute on function public.pb_import_request(), public.pb_import_apply(), public.pb_metres(double precision,double precision,double precision,double precision) from public, anon, authenticated;
select cron.schedule('pubs-import-ask',   '10 3 1 * *', 'select public.pb_import_request()');
select cron.schedule('pubs-import-apply', '25 3 1 * *', 'select public.pb_import_apply()');

-- how often an event happens; nth is for monthly ones (1st to 4th, -1 is last)
alter table public.pb_events add column if not exists freq text not null default 'weekly' check (freq in ('weekly','fortnightly','monthly','once'));
alter table public.pb_events add column if not exists nth int check (nth in (-1,1,2,3,4));

-- the monthly refresh never undoes Anthony's own edits
alter table public.pb_pubs add column if not exists shut_by_owner boolean not null default false, add column if not exists site_by_owner boolean not null default false;
CREATE OR REPLACE FUNCTION public.pb_pubs_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  -- the monthly map refresh must not undo Anthony's own edits
  if coalesce(auth.role(), '') = 'authenticated' then
    if new.website is distinct from old.website then new.site_by_owner := true; end if;
  elsif old.site_by_owner then new.website := old.website;
  end if;
  if new.shut_by_owner then new.closed := true; end if;
  return new;
end $function$
;
create trigger pb_pubs_guard before update on public.pb_pubs for each row execute function public.pb_pubs_guard();
revoke execute on function public.pb_pubs_guard() from public, anon, authenticated;

-- First write-ups came from pubs/data/research.json (each with its source and date checked).
