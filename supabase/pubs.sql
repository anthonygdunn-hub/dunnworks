-- Pubs: dunnworks.io/pubs
-- Anthony's private pub guide: pubs and breweries in Great Britain within 300 miles of Bordon town centre.
-- Project acdpgarasgfhvupzsbxf. Prefix pb_.
--
-- Access: people register in the app (metadata app=pubs) and land as 'pending'.
-- The owner (info@dunnworks.io) approves them inside the app. Nothing is readable
-- without an approved profile. Only the owner edits pubs and events.
-- Pub data: OpenStreetMap contributors (ODbL), each one-degree square refreshed every 30 days by pg_cron.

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

-- ------------------------------------------------------------------ later columns and tables
alter table public.pb_events add column if not exists freq text not null default 'weekly' check (freq in ('weekly','fortnightly','monthly','once')), add column if not exists nth int check (nth in (-1,1,2,3,4));
alter table public.pb_pubs
  add column if not exists kind text not null default 'pub' check (kind in ('pub','brewery')),
  add column if not exists shut_by_owner boolean not null default false, add column if not exists site_by_owner boolean not null default false, add column if not exists menu_by_owner boolean not null default false,
  add column if not exists menu_url text, add column if not exists drinks_url text, add column if not exists serves text[] not null default '{}', add column if not exists pours text[] not null default '{}', add column if not exists menu_checked date,
  add column if not exists hay text not null default '', add column if not exists tags_mates text[] not null default '{}', add column if not exists score numeric(3,2) not null default 0, add column if not exists n_reviews int not null default 0;
create index if not exists pb_pubs_lat_idx on public.pb_pubs(lat, lon) where not closed;
-- pb_tiles: the import queue. pb_fetches: pub websites being read for menu links. Neither is readable from the app.
create table if not exists public.pb_tiles (s int not null, w int not null, far float8 not null, req bigint, asked_at timestamptz, done_at timestamptz, pubs int, note text, primary key (s,w));
create table if not exists public.pb_fetches (id bigint primary key, pub_id bigint not null references public.pb_pubs(id) on delete cascade, step text not null check (step in ('site','food','drink')), url text not null, asked_at timestamptz not null default now());
alter table public.pb_tiles enable row level security; alter table public.pb_fetches enable row level security;
revoke all on public.pb_tiles, public.pb_fetches from anon, authenticated;

-- ------------------------------------------------------------------ every pb_ function as deployed
CREATE OR REPLACE FUNCTION public.pb_count()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object('pubs', count(*) filter (where kind='pub'), 'breweries', count(*) filter (where kind='brewery')) from public.pb_pubs where not closed
$function$
;

CREATE OR REPLACE FUNCTION public.pb_find(p_lat double precision, p_lon double precision, p_max double precision, p_words text[], p_tags text[], p_sort text DEFAULT 'near'::text, p_lim integer DEFAULT 30, p_off integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with m as (
    select p.id,p.name,p.town,p.kind,p.lat,p.lon,p.blurb,p.tags_web,p.tags_map,p.tags_mates,p.score,p.n_reviews,
      sqrt(((p.lat-p_lat)*69.09)^2 + ((p.lon-p_lon)*69.17*cos(radians((p.lat+p_lat)/2)))^2) d
    from public.pb_pubs p where not p.closed and p.lat between p_lat - p_max/69 and p_lat + p_max/69
      and (p.tags_web||p.tags_map||p.tags_mates) @> p_tags
      and not exists (select 1 from unnest(p_words) w where position(w in p.hay) = 0))
  , f as (select * from m where d <= p_max)
  select jsonb_build_object('n', (select count(*) from f), 'rows', coalesce((select jsonb_agg(x) from (
    select * from f order by case p_sort when 'best' then -score*1000 - n_reviews when 'reviews' then -n_reviews::numeric
        when 'known' then -((blurb is not null)::int*20 + cardinality(tags_web))::numeric else 0 end,
      case when p_sort = 'name' then regexp_replace(lower(name), '^(the|ye olde) ', '') end, d, id
    limit least(p_lim,60) offset p_off) x), '[]'))
$function$
;

CREATE OR REPLACE FUNCTION public.pb_handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if coalesce(new.raw_user_meta_data ->> 'app', '') = 'pubs' then
    insert into public.pb_profiles (user_id, email, full_name)
    values (new.id, lower(new.email), left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80))
    on conflict (user_id) do nothing;
  end if;
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.pb_menu_apply(n integer DEFAULT 50)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare f record; body text; txt text; org text; dir text; k text; best text; rid bigint; done int := 0; bad int := 0;
begin
  for f in select q.id, q.pub_id, q.step, q.url, r.status_code sc, r.content_type ct, left(r.content, 500000) content
             from public.pb_fetches q join net._http_response r on r.id = q.id order by q.id limit n loop
    begin
      if f.sc = 200 then
        if f.ct ~* 'pdf' or f.step <> 'site' then
          update public.pb_pubs set menu_url = case when f.step='food' then f.url else menu_url end,
             drinks_url = case when f.step='drink' then f.url else drinks_url end where id = f.pub_id and not menu_by_owner;
        end if;
        if f.content is not null and coalesce(f.ct,'') ~* 'html' then
          body := regexp_replace(regexp_replace(f.content, '<script[^>]*?>.*?</script>', ' ', 'gi'), '<style[^>]*?>.*?</style>', ' ', 'gi');
          txt := regexp_replace(regexp_replace(body, '<[^>]+>', ' ', 'g'), '(\s|&nbsp;)+', ' ', 'g');
          update public.pb_pubs p set
            serves = array(select distinct unnest(case when f.step='site' then '{}'::text[] else p.serves end || public.pb_menu_words(txt,'food'))),
            pours  = array(select distinct unnest(case when f.step='site' then '{}'::text[] else p.pours end || public.pb_menu_words(txt,'drink')))
            where p.id = f.pub_id;
          if f.step = 'site' then
            org := substring(f.url from '^(https?://[^/?#]+)');
            dir := regexp_replace(regexp_replace(f.url,'[?#].*$',''), '^(https?://[^/]+/?)$', '\1/'); dir := regexp_replace(dir, '[^/]*$', '');
            if dir ~ '^https?://$' then dir := org || '/'; end if;
            foreach k in array array['food','drink'] loop
              select l.u into best from (
                select case when h ~* '^https?://' then h when h ~ '^//' then 'https:' || h when h ~ '^/' then org || h else dir || h end u,
                  lower(h || ' ' || t) s
                from (select replace(trim(m[1]),'&amp;','&') h, regexp_replace(m[2],'<[^>]+>',' ','g') t
                        from regexp_matches(body, '<a\s[^>]*?href\s*=\s*["'']([^"''#]+)["''][^>]*>(.*?)</a>', 'gi') m limit 400) a
                where h !~* '^(mailto|tel|javascript|data|whatsapp|sms):') l
              cross join lateral (select case when k = 'food' then
                    (case when l.s ~ 'food.{0,3}menu|menu.{0,3}food|main.{0,3}menu' then 6 when l.s ~ '\mmenus?\M' then 5 when l.s ~ '\m(food|dining|eat)\M' then 3 else 0 end)
                    - (case when l.s ~ 'christmas|festive|function|wedding|party|buffet|drink|wine|cocktail|book|allerg|gift|privacy|vacanc|job|team|event|news|blog' then 4 else 0 end)
                    - (case when l.s ~ 'kid|child|sunday|dessert|set menu' then 1 else 0 end)
                  else (case when l.s ~ 'drinks?.{0,3}menu|wine.{0,3}(list|menu)' then 6 when l.s ~ '\m(drinks|drink|cocktails?)\M' then 5 when l.s ~ '\m(wines?|beers?|our-beers|ales?|bar)\M' then 3 else 0 end)
                    - (case when l.s ~ 'christmas|festive|function|wedding|party|book|gift|privacy|festival|garden|aware|vacanc|job|shop|team|event|news|blog|offers' then 4 else 0 end) end sc) z
              where z.sc >= 3 and l.u ~* '^https?://([a-z0-9-]+\.)+[a-z]{2,}(/|\?|$)' and l.u !~ '\s' and l.u !~* '(facebook|instagram|twitter|x|google|tripadvisor)\.com'
              order by z.sc desc, length(l.u) limit 1;
              if best is not null then
                rid := net.http_get(url := best, headers := '{"User-Agent":"dunnworks-pubs/1.0 (info@dunnworks.io)"}'::jsonb, timeout_milliseconds := 15000);
                insert into public.pb_fetches(id,pub_id,step,url) values (rid, f.pub_id, k, best);
              end if;
              best := null;
            end loop;
          end if;
        end if;
      end if;
      done := done + 1;
    exception when others then bad := bad + 1;
    end;
    update public.pb_pubs set menu_checked = current_date where id = f.pub_id and f.step = 'site';
    delete from public.pb_fetches where id = f.id;
    delete from net._http_response where id = f.id;
  end loop;
  return done || ' read, ' || bad || ' unreadable';
end $function$
;

CREATE OR REPLACE FUNCTION public.pb_menu_ask(n integer DEFAULT 50)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; rid bigint; c int := 0;
begin
  delete from public.pb_fetches where asked_at < now() - interval '1 hour';
  for r in select id, case when website ~* '^https?://' then trim(website) else 'https://' || trim(website) end u from public.pb_pubs p
     where not closed and not menu_by_owner and website is not null and website !~ '[;\s]' and website !~* '(facebook|instagram|twitter|x|tripadvisor)\.com'
       and website ~* '^(https?://)?([a-z0-9-]+\.)+[a-z]{2,}(:443|:80)?([/?]|$)'
       and (menu_checked is null or menu_checked < current_date - 90)
       and not exists (select 1 from public.pb_fetches f where f.pub_id = p.id) order by miles limit n loop
    rid := net.http_get(url := r.u, headers := '{"User-Agent":"dunnworks-pubs/1.0 (info@dunnworks.io)","Accept":"text/html"}'::jsonb, timeout_milliseconds := 15000);
    insert into public.pb_fetches(id,pub_id,step,url) values (rid, r.id, 'site', r.u); c := c + 1;
  end loop;
  return c;
end $function$
;

CREATE OR REPLACE FUNCTION public.pb_menu_words(txt text, what text)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(w.label order by w.o), '{}') from (values
    ('food',1,'Sunday roasts','sunday (roast|lunch)|\mroasts?\M'),('food',2,'Pizza','\mpizzas?\M'),('food',3,'Burgers','\mburgers?\M'),
    ('food',4,'Pies','\mpies?\M'),('food',5,'Fish and chips','fish (and|&|&amp;) chips'),('food',6,'Steaks','\m(steaks?|ribeye|sirloin)\M'),
    ('food',7,'Curry','\mcurr(y|ies)\M'),('food',8,'Thai','\mthai\M'),('food',9,'Tapas','\mtapas\M'),('food',10,'Seafood','\m(seafood|mussels|scallops)\M'),
    ('food',11,'Breakfast','\m(breakfasts?|brunch)\M'),('food',12,'Sandwiches','\m(sandwich(es)?|baguettes?|ciabattas?)\M'),
    ('food',13,'Kids'' menu','(kid|child)(ren)?.{0,8}\mmenu\M|little ones'),('food',14,'Vegan','\mvegan\M'),('food',15,'Vegetarian','\mvegetarian\M'),('food',16,'Gluten free','gluten.?free'),
    ('drink',1,'Real ale','(cask|real) ales?'),('drink',2,'Craft beer','craft (beer|ale|keg)s?'),('drink',3,'Cider','\mciders?\M'),('drink',4,'Wine','\mwines?\M'),
    ('drink',5,'Cocktails','\mcocktails?\M'),('drink',6,'Gin','\mgins?\M'),('drink',7,'Whisky','\mwhisk(e)?(y|ies)\M'),('drink',8,'Low and no alcohol','alcohol.?free|low (and|&|&amp;) no|non.?alcoholic|\m0\.0 ?%'),
    ('drink',9,'Coffee','\mcoffees?\M'),('drink',10,'Guinness','\mguinness\M'),('drink',11,'London Pride','london pride'),('drink',12,'Doom Bar','doom bar'),
    ('drink',13,'Timothy Taylor','timothy taylor|\mlandlord bitter'),('drink',14,'Peroni','\mperoni\M'),('drink',15,'Madri','\mmadr[ií]\M'),('drink',16,'Birra Moretti','\mmoretti\M'),
    ('drink',17,'Camden','\mcamden (hells|town|pale)'),('drink',18,'Asahi','\masahi\M'),('drink',19,'Triple fff','triple ?fff'),('drink',20,'Hogs Back','hogs? back (tea|brewery)'),
    ('drink',21,'Langham','langham brewery'),('drink',22,'Abbot Ale','\mabbot ale'),('drink',23,'Greene King IPA','greene king ipa'),('drink',24,'6X','wadworth 6x|\m6x\M'),
    ('drink',25,'Tribute','\mtribute (ale|cornish)|st austell'),('drink',26,'Aspall','\maspall'),('drink',27,'Prosecco','\mprosecco\M')
  ) w(k,o,label,rx) where w.k = what and txt ~* w.rx
$function$
;

CREATE OR REPLACE FUNCTION public.pb_metres(a1 double precision, o1 double precision, a2 double precision, o2 double precision)
 RETURNS double precision
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select 6371008.8 * 2 * asin(least(1, sqrt(power(sin(radians(a2-a1)/2),2) + cos(radians(a1))*cos(radians(a2))*power(sin(radians(o2-o1)/2),2))))
$function$
;

CREATE OR REPLACE FUNCTION public.pb_ok()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.dw_is_owner() or exists (
    select 1 from public.pb_profiles where user_id = (select auth.uid()) and status = 'approved')
$function$
;

CREATE OR REPLACE FUNCTION public.pb_pins(p_s double precision, p_w double precision, p_n double precision, p_e double precision, p_cell double precision, p_words text[], p_tags text[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_array(la, lo, n, id, name, k)), '[]') from (
    select round(avg(lat)::numeric,5) la, round(avg(lon)::numeric,5) lo, count(*) n, min(id) id, min(name) name,
      case when bool_or(kind='brewery') then 2 when bool_or(blurb is not null) then 1 else 0 end k
    from public.pb_pubs p where not closed and lat between p_s and p_n and lon between p_w and p_e
      and (tags_web||tags_map||tags_mates) @> p_tags and not exists (select 1 from unnest(p_words) w where position(w in p.hay) = 0)
    group by floor(lat/(p_cell*0.62)), floor(lon/p_cell), case when p_cell < 0.002 then id end limit 900) g
$function$
;

CREATE OR REPLACE FUNCTION public.pb_pubs_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' then
    if coalesce(auth.role(), '') = 'authenticated' then
      if new.website is distinct from old.website then new.site_by_owner := true; end if;
      if new.menu_url is distinct from old.menu_url or new.drinks_url is distinct from old.drinks_url then new.menu_by_owner := true; end if;
    elsif old.site_by_owner then new.website := old.website;
    end if;
  end if;
  if new.shut_by_owner then new.closed := true; end if;
  new.hay := translate(lower(concat_ws(' ', new.name, new.town, new.street, new.postcode, new.brewery, array_to_string(new.serves,' '), array_to_string(new.pours,' '))), '''’', '');
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.pb_review_author()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  new.author := coalesce((select nullif(split_part(full_name, ' ', 1), '') from public.pb_profiles where user_id = new.user_id),
                         case when public.dw_is_owner() then 'Anthony' else 'A mate' end);
  new.updated_at := now();
  return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.pb_review_totals()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p bigint := coalesce(new.pub_id, old.pub_id);
begin
  update public.pb_pubs set n_reviews = (select count(*) from public.pb_reviews where pub_id = p),
    score = coalesce((select avg(overall) from public.pb_reviews where pub_id = p), 0),
    tags_mates = array(select distinct t from public.pb_reviews r, unnest(r.tags) t where r.pub_id = p) where id = p;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION public.pb_tile_tick()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare t record; r record; doc jsonb; b record; hit bigint; n int; nb int := 0; t0 timestamptz := now(); out text := ''; box text; rid bigint;
begin
  select * into t from public.pb_tiles where req is not null order by asked_at limit 1;
  if t.req is not null then
    select status_code, content into r from net._http_response where id = t.req;
    if not found then
      if t.asked_at < now() - interval '6 minutes' then update public.pb_tiles set req = null, note = 'no answer' where s = t.s and w = t.w; end if;
      return 'waiting for ' || t.s || ',' || t.w;
    end if;
    delete from net._http_response where id = t.req;
    if r.status_code is distinct from 200 or r.content !~ '^\s*\{' or r.content ~ '"remark":\s*"runtime error' then
      update public.pb_tiles set req = null, note = 'failed ' || coalesce(r.status_code::text,'') where s = t.s and w = t.w;
      return 'failed ' || t.s || ',' || t.w;
    end if;
    doc := r.content::jsonb;
    create temp table _e on commit drop as
      select distinct on (1) e->>'type' || '/' || (e->>'id') k, coalesce(e->'tags','{}'::jsonb) t, coalesce((e->>'lat')::float8,(e#>>'{center,lat}')::float8) lat,
             coalesce((e->>'lon')::float8,(e#>>'{center,lon}')::float8) lon, e->'geometry' g from jsonb_array_elements(doc->'elements') e;
    create temp table _p0 on commit drop as select k, t, lat, lon, lower(t->>'name') nm, (select count(*) from jsonb_object_keys(t)) sz
      from pg_temp._e where t->>'amenity' = 'pub' and t->>'name' is not null and lat is not null;
    create temp table _p on commit drop as select a.* from pg_temp._p0 a where not exists (select 1 from pg_temp._p0 b where b.nm = a.nm and b.k <> a.k
      and abs(a.lat-b.lat) < 0.0014 and abs(a.lon-b.lon) < 0.0021 and (a.sz, a.k) < (b.sz, b.k));
    create temp table _s on commit drop as select e.k, x.i, (x.p->>'lat')::float8 a1, (x.p->>'lon')::float8 o1, lead((x.p->>'lat')::float8) over w a2, lead((x.p->>'lon')::float8) over w o2
      from pg_temp._e e, jsonb_array_elements(case when jsonb_typeof(e.g)='array' then e.g else '[]'::jsonb end) with ordinality x(p,i)
      where e.t ? 'waterway' and jsonb_typeof(x.p) = 'object' window w as (partition by e.k order by x.i);
    create index on pg_temp._s(a1);
    create temp table _v on commit drop as select t->>'name' name, lat, lon from pg_temp._e where t ? 'place' and t->>'name' is not null;
    create index on pg_temp._v(lat);
    create temp table _g on commit drop as select lat, lon from pg_temp._e where t->>'leisure' = 'playground';
    create index on pg_temp._g(lat);
    analyze pg_temp._s; analyze pg_temp._v; analyze pg_temp._g; analyze pg_temp._p;

    insert into public.pb_pubs as q (osm_key,name,lat,lon,miles,street,town,postcode,phone,website,hours,brewery,tags_map,last_seen)
    select p.k, p.t->>'name', p.lat, p.lon, mm.mi, nullif(concat_ws(' ', p.t->>'addr:housenumber', p.t->>'addr:street'),''),
      coalesce(p.t->>'addr:village', p.t->>'addr:town',
        (select v.name from pg_temp._v v where v.lat between p.lat-0.08 and p.lat+0.08 order by ((v.lat-p.lat)*111200)^2 + ((v.lon-p.lon)*111320*cos(radians(p.lat)))^2 limit 1), p.t->>'addr:city'),
      p.t->>'addr:postcode', coalesce(p.t->>'phone',p.t->>'contact:phone'), coalesce(p.t->>'website',p.t->>'contact:website',p.t->>'url'), p.t->>'opening_hours',
      coalesce(p.t->>'brewery',p.t->>'operator'),
      array_remove(array[
        case when p.t->>'beer_garden'='yes' or coalesce(p.t->>'outdoor_seating','no')<>'no' then 'garden' end,
        case when p.t->>'dog' in ('yes','leashed') or p.t->>'dogs'='yes' then 'dogs' end,
        case when coalesce(p.t->>'fireplace','no')<>'no' then 'fire' end, case when p.t->>'live_music'='yes' then 'music' end,
        case when p.t->>'real_ale'='yes' then 'ale' end, case when p.t->>'food'='yes' or p.t ? 'cuisine' then 'meals' end,
        case when p.t->>'microbrewery'='yes' or p.t->>'craft'='brewery' then 'brewery' end,
        case when coalesce(p.t->>'accommodation','no')<>'no' or p.t->>'rooms' is not null or p.t->>'tourism' in ('hotel','guest_house') then 'rooms' end,
        case when p.t ? 'heritage' or p.t ? 'HE_ref' or p.t ? 'listed_status' or p.t->>'roof:material'='thatch' or substring(p.t->>'start_date' from '^\d{4}') < '1850' then 'old' end,
        case when p.t->>'kids_area'='yes' or p.t ? 'playground' or exists (select 1 from pg_temp._g g where g.lat between p.lat-0.001 and p.lat+0.001
          and ((g.lat-p.lat)*111200)^2 + ((g.lon-p.lon)*111320*cos(radians(p.lat)))^2 < 3600) then 'play' end,
        case when exists (select 1 from pg_temp._s s,
          lateral (select (s.o1-p.lon)*kx x1,(s.a1-p.lat)*111200 y1,(s.o2-p.lon)*kx x2,(s.a2-p.lat)*111200 y2 from (select 111320*cos(radians(p.lat)) kx) kk) c,
          lateral (select greatest(0,least(1,-(x1*(x2-x1)+y1*(y2-y1))/nullif((x2-x1)^2+(y2-y1)^2,0))) u) d
          where s.a2 is not null and s.a1 between p.lat-0.01 and p.lat+0.01 and sqrt((x1+u*(x2-x1))^2+(y1+u*(y2-y1))^2) < 80) then 'river' end
      ]::text[], null), t0
    from pg_temp._p p, lateral (select round((public.pb_metres(51.1130,-0.8620,p.lat,p.lon)/1609.344)::numeric,1) mi) mm where mm.mi <= 300
    on conflict (osm_key) do update set kind='pub', name=excluded.name, lat=excluded.lat, lon=excluded.lon, miles=excluded.miles, street=coalesce(excluded.street,q.street), town=excluded.town,
      postcode=coalesce(excluded.postcode,q.postcode), phone=coalesce(excluded.phone,q.phone), website=coalesce(excluded.website,q.website), hours=coalesce(excluded.hours,q.hours),
      brewery=coalesce(excluded.brewery,q.brewery), tags_map=excluded.tags_map, last_seen=t0, closed=false;
    get diagnostics n = row_count;

    for b in select * from pg_temp._e e where e.t->>'name' is not null and coalesce(e.t->>'amenity','') <> 'pub' and e.lat is not null
               and (e.t->>'craft'='brewery' or e.t->>'industrial'='brewery' or e.t->>'microbrewery'='yes') loop
      select id into hit from public.pb_pubs p where p.lat between b.lat-0.0014 and b.lat+0.0014 and p.lon between b.lon-0.0021 and b.lon+0.0021 and p.osm_key is distinct from b.k and not p.closed
        and split_part(regexp_replace(lower(p.name),'^the ',''),' ',1) = split_part(regexp_replace(lower(b.t->>'name'),'^the ',''),' ',1) and (p.kind='pub' or p.last_seen = t0) limit 1;
      if hit is not null then update public.pb_pubs set tags_map = array(select distinct unnest(tags_map || '{brewery}'::text[])) where id = hit;
      else
        insert into public.pb_pubs as q (osm_key,kind,name,lat,lon,miles,street,town,postcode,phone,website,hours,tags_map,last_seen)
        select b.k,'brewery',b.t->>'name',b.lat,b.lon,mi, nullif(concat_ws(' ', b.t->>'addr:housenumber', b.t->>'addr:street'),''),
          coalesce(b.t->>'addr:village', b.t->>'addr:town', (select v.name from pg_temp._v v where v.lat between b.lat-0.08 and b.lat+0.08 order by ((v.lat-b.lat)*111200)^2+((v.lon-b.lon)*69900)^2 limit 1), b.t->>'addr:city'),
          b.t->>'addr:postcode', coalesce(b.t->>'phone',b.t->>'contact:phone'), coalesce(b.t->>'website',b.t->>'contact:website',b.t->>'url'), b.t->>'opening_hours', '{brewery}', t0
        from (select round((public.pb_metres(51.1130,-0.8620,b.lat,b.lon)/1609.344)::numeric,1) mi) z where mi <= 300
        on conflict (osm_key) do update set name=excluded.name, lat=excluded.lat, lon=excluded.lon, town=excluded.town, phone=coalesce(excluded.phone,q.phone), website=coalesce(excluded.website,q.website),
          hours=coalesce(excluded.hours,q.hours), last_seen=t0, closed=false;
        nb := nb + 1;
      end if;
    end loop;
    -- gone from the map: only trust that if the square came back with a sensible number
    if n >= coalesce(t.pubs,0) * 0.7 then
      update public.pb_pubs set closed = true where osm_key is not null and not closed and last_seen < t0 and lat >= t.s and lat < t.s+1 and lon >= t.w and lon < t.w+1;
    end if;
    update public.pb_tiles set req = null, done_at = now(), pubs = n, note = null where s = t.s and w = t.w;
    out := t.s || ',' || t.w || ': ' || n || ' pubs, ' || nb || ' breweries. ';
  end if;

  select * into t from public.pb_tiles where req is null and (done_at is null or done_at < now() - interval '30 days') and (asked_at is null or note is null or asked_at < now() - interval '5 minutes')
    order by done_at is not null, far limit 1;
  if t.s is not null then
    box := '(' || t.s || ',' || t.w || ',' || t.s+1 || ',' || t.w+1 || ')';
    rid := net.http_get(url := 'https://overpass-api.de/api/interpreter',
      params := jsonb_build_object('data', '[out:json][timeout:170];area["ISO3166-1"="GB"][admin_level=2]->.a;nwr["amenity"="pub"](area.a)' || box || '->.p;.p out center tags;nwr["leisure"="playground"](around.p:70);out center tags;way["waterway"~"^(river|canal)$"](around.p:100);out geom tags;node["place"~"^(city|town|village|suburb|hamlet)$"](' || t.s-0.05 || ',' || t.w-0.05 || ',' || t.s+1.05 || ',' || t.w+1.05 || ');out;(nwr["craft"="brewery"](area.a)' || box || ';nwr["industrial"="brewery"](area.a)' || box || ';nwr["microbrewery"="yes"]["amenity"!="pub"](area.a)' || box || ';);out center tags;'),
      headers := '{"User-Agent":"dunnworks-pubs/1.0 (info@dunnworks.io)","Accept":"application/json"}'::jsonb, timeout_milliseconds := 180000);
    update public.pb_tiles set req = rid, asked_at = now() where s = t.s and w = t.w;
    out := out || 'asked for ' || t.s || ',' || t.w;
  end if;
  return coalesce(nullif(out,''), 'all up to date');
end $function$
;

create trigger pb_pubs_guard before insert or update on public.pb_pubs for each row execute function public.pb_pubs_guard();
create trigger pb_review_totals after insert or update or delete on public.pb_reviews for each row execute function public.pb_review_totals();
-- Internal ones (import, menus, triggers) are revoked from public, anon and authenticated; pb_ok, pb_find, pb_pins and pb_count are granted to authenticated only.
insert into public.pb_tiles(s,w,far) select s, w, public.pb_metres(51.1130,-0.8620, greatest(s, least(s+1, 51.113)), greatest(w, least(w+1, -0.862)))/1609.344
  from generate_series(49,55) s, generate_series(-7,1) w where public.pb_metres(51.1130,-0.8620, greatest(s, least(s+1, 51.113)), greatest(w, least(w+1, -0.862)))/1609.344 < 300 on conflict do nothing;
select cron.schedule('pubs-tiles', '* * * * *', 'select pg_advisory_xact_lock(7717); select public.pb_tile_tick();');
select cron.schedule('pubs-menus', '* 1-5 * * *', 'select case when pg_try_advisory_xact_lock(7717) then public.pb_menu_apply(60) || public.pb_menu_ask(25) else ''busy'' end');
