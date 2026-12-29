-- The Pint Club photos: free-licence pictures from Wikimedia Commons (much of it from Geograph).
-- One polite request every 10 seconds, nearest pubs first, or sooner when someone opens a pub. Backs off when told to.
-- Commons files need the photographer and licence shown beside them: the app does that from shots.
create table public.pb_photos (
  pub_id bigint primary key references public.pb_pubs(id) on delete cascade,
  found text[] not null default '{}',      -- Commons file names, best first
  shots jsonb,                             -- [{f,t,b,p,by,lic,lu,yr}]; null until details arrive
  hidden text[] not null default '{}',     -- files the owner says are the wrong pub
  checked_at timestamptz not null default now());
create index pb_photos_todo_idx on public.pb_photos(checked_at) where shots is null;
create table public.pb_photo_want (pub_id bigint primary key references public.pb_pubs(id) on delete cascade, at timestamptz not null default now());
create table public.pb_photo_job (one boolean primary key default true check (one), rid bigint, kind text, pub_id bigint, files text[], asked_at timestamptz, wait_until timestamptz not null default now());
insert into public.pb_photo_job default values;
alter table public.pb_photos enable row level security; alter table public.pb_photo_want enable row level security; alter table public.pb_photo_job enable row level security;
revoke all on public.pb_photos, public.pb_photo_want, public.pb_photo_job from anon, authenticated;
grant select on public.pb_photos to authenticated;
create policy "pb photos read" on public.pb_photos for select to authenticated using ((select public.pb_ok()));

-- how likely a Commons file name is to be this pub. 0 or less means no.
create function public.pb_photo_score(p_name text, p_file text, p_dist numeric) returns numeric language plpgsql immutable set search_path = '' as $$
declare c text; t text; one boolean; s numeric;
  g constant text := '(inn|pub|hotel|tavern|bar|public house|freehouse|free house|restaurant|steakhouse|brewery|brewhouse|taproom|tap room|ale house|alehouse|bar and grill|and taproom|and grill)';
begin
  c := btrim(regexp_replace(regexp_replace(translate(lower(regexp_replace(p_name, '\s*(\(| - |,).*$', '')), '''’.', ''), '&', ' and ', 'g'), '[^a-z0-9]+', ' ', 'g'));
  t := btrim(regexp_replace(regexp_replace(translate(lower(regexp_replace(regexp_replace(p_file, '^File:|\.[A-Za-z]+$', '', 'g'), '\s*- geograph\.org\.uk.*$', '')), '''’.', ''), '&', ' and ', 'g'), '[^a-z0-9,()-]+', ' ', 'g'));
  c := regexp_replace(c, '^(the|ye) ', '');
  while c ~ (' ' || g || '$') loop c := regexp_replace(c, ' ' || g || '$', ''); end loop;
  if length(c) < 3 or c ~ ('^' || g || '$') then return 0; end if;
  one := c !~ ' '; t := regexp_replace(t, '-', ' ', 'g'); t := regexp_replace(t, ' +', ' ', 'g');
  if t !~ ('\m' || c || '\M') then return 0; end if;
  if t ~ ('\m' || c || ' (road|street|lane|close|avenue|hill|court|place|way|drive|gardens?|farm|cottages?|bridge|school|church|roundabout|green|common|park|estate|terrace|square|row|yard|bus|stop|station|crescent|wood|lock|surgery|centre|shopping)\M') and t !~ ('\m' || c || ' ' || g || '\M') then return 0; end if;
  -- one-word names ("The Crown") must stand alone: not "Rose and Crown", not "Crown Post Office"
  if one and t !~ ('(^|, |the |\()' || c || '( ' || g || '\M|$|,|\)| \(| (at|in|near|public|beer|sign|from)\M| [0-9])') and t !~ ('^the ' || c || ' on\M') then return 0; end if;
  if one and t ~ ('\m(and|&) (the )?' || c || '\M|\m' || c || ' and\M') then return 0; end if;
  s := 3 + case when t ~ ('^(the )?' || c || '\M') then 3 else 0 end + case when t ~ ('\m' || g || '\M') then 1 else 0 end - p_dist / 100;
  if t ~ ('\m(near|opposite|behind|from|by|past|towards|beside|approaching|outside) (the )?' || c || '\M') then s := s - 5; end if;
  if t ~ '\m(sign|signs|signage|plaque|interior|inside|toilets?|car park|menu|window|door|lamp|milestone|bench mark|benchmark|flush bracket|map|logo|poster|letterbox|postbox|post box|bus)\M' then s := s - 3; end if;
  if t ~ '\m(former|formerly|closed|demolished|demolition|derelict|site of|once|remains|fire damage|18[0-9][0-9]|19[0-8][0-9])\M' then s := s - 4; end if;
  return greatest(0, s + coalesce(substring(p_file from 'geograph\.org\.uk - (\d{1,8})')::numeric, 3000000) / 5000000);
end $$;

-- "Binsted Inn" in Binsted: the file must say Binsted Inn, not just Binsted
create function public.pb_photo_village(p_name text, p_place text, p_file text) returns boolean language plpgsql immutable set search_path = '' as $$
declare g constant text := '(inn|pub|hotel|tavern|bar|public house|brewery|taproom|tap|club|ale house|alehouse)'; c text; t text;
begin
  c := regexp_replace(regexp_replace(translate(lower(p_name), '''’.', ''), '[^a-z0-9]+', ' ', 'g'), '^the ', '');
  c := btrim(regexp_replace(c, '( ' || g || ')+ *$', ''));
  if c = '' or translate(lower(coalesce(p_place, '')), '''’.', '') !~ ('\m' || c || '\M') then return false; end if;
  t := regexp_replace(translate(lower(p_file), '''’.', ''), '[^a-z0-9]+', ' ', 'g');
  return t !~ ('\m' || c || ' ' || g || '\M');
end $$;
revoke execute on function public.pb_photo_village(text,text,text) from public, anon, authenticated;

create function public.pb_photo_tick() returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare j public.pb_photo_job; r record; b jsonb; v record; fs text[]; q bigint; ua constant jsonb := '{"User-Agent":"ThePintClub/1.0 (https://dunnworks.io; info@dunnworks.io)"}'; api constant text := 'https://commons.wikimedia.org/w/api.php'; done_ text := '';
begin
  select * into j from public.pb_photo_job for update skip locked; if not found then return 'busy'; end if;
  if j.rid is not null then
    select status_code, content, headers into r from net._http_response where id = j.rid;
    if not found then
      if j.asked_at > now() - interval '45 seconds' then return 'waiting'; end if;
      update public.pb_photo_job set rid = null, wait_until = now() + interval '1 minute'; return 'lost';
    end if;
    begin b := r.content::jsonb; exception when others then b := null; end;
    if r.status_code = 200 and b #>> '{error,code}' like '%too-busy%' then
      update public.pb_photo_job set rid = null, wait_until = now() + interval '12 seconds'; return 'their search is busy';
    end if;
    if r.status_code is distinct from 200 or b is null or b ? 'error' then
      update public.pb_photo_job set rid = null, wait_until = now() + make_interval(secs => least(3600, 60 + coalesce(substring(r.headers ->> 'retry-after' from '^\d{1,5}$')::int, 60)));
      return 'told to wait: ' || coalesce(r.status_code::text, 'no answer');
    end if;
    if j.kind = 'geo' then
      select * into v from public.pb_pubs where id = j.pub_id;
      if found then
        select coalesce(array_agg(f order by s desc), '{}') into fs from (
          select e ->> 'title' f, max(public.pb_photo_score(v.name, e ->> 'title', (e ->> 'dist')::numeric)) s
          from jsonb_array_elements(coalesce(b -> 'query' -> 'geosearch', '[]')) e where e ->> 'title' ~* '\.(jpe?g|png|webp)$' and not public.pb_photo_village(v.name, concat_ws(' ', v.town, v.street), e ->> 'title') group by 1 order by 2 desc limit 4) z where s > 0;
        insert into public.pb_photos(pub_id, found, shots) values (v.id, fs, case when fs = '{}' then '[]'::jsonb end)
          on conflict (pub_id) do update set found = excluded.found, shots = case when excluded.found = '{}' then '[]'::jsonb when excluded.found = pb_photos.found then pb_photos.shots end, checked_at = now();
      end if;
      delete from public.pb_photo_want where pub_id = j.pub_id;
    else
      with i as (select x ->> 'title' f, x -> 'imageinfo' -> 0 ii from jsonb_array_elements(coalesce(b -> 'query' -> 'pages', '[]')) x where x ? 'imageinfo'),
      s as (select f, jsonb_build_object('f', f, 't', ii ->> 'thumburl', 'b', case when (ii ->> 'width')::int <= 1100 then ii ->> 'url' else coalesce(ii #>> '{responsiveUrls,2}', ii ->> 'thumburl') end, 'p', ii ->> 'descriptionurl',
          'by', left(btrim(regexp_replace(regexp_replace(coalesce(ii #>> '{extmetadata,Attribution,value}', ii #>> '{extmetadata,Artist,value}', ''), '<[^>]*>|&nbsp;|&#160;', ' ', 'g'), '\s+', ' ', 'g')), 80),
          'lic', left(ii #>> '{extmetadata,LicenseShortName,value}', 40), 'lu', ii #>> '{extmetadata,LicenseUrl,value}', 'yr', substring(ii #>> '{extmetadata,DateTimeOriginal,value}' from '(19\d\d|20\d\d)')) o
        from i where ii ->> 'thumburl' ~ '^https://(upload|thumb)\.wikimedia\.org/' and ii #>> '{extmetadata,LicenseShortName,value}' is not null)
      update public.pb_photos ph set shots = coalesce((select jsonb_agg(s.o order by u.n) from unnest(ph.found) with ordinality u(f, n) join s on s.f = u.f where u.f <> all (ph.hidden)), '[]')
      where ph.shots is null and ph.found <@ j.files;
    end if;
    update public.pb_photo_job set rid = null; done_ := j.kind || ' done, ';
  end if;
  if j.wait_until > now() then return done_ || 'resting'; end if;
  -- details for a batch of files, once there are enough or someone is waiting; otherwise the next pub
  select array_agg(distinct u.f) into fs from (select found, sum(cardinality(found)) over (order by checked_at, pub_id) c from public.pb_photos where shots is null) z, lateral unnest(z.found) u(f) where z.c <= 40;
  if fs is not null and (cardinality(fs) >= 24 or exists (select 1 from public.pb_photos where shots is null and checked_at < now() - interval '60 seconds')) then
    q := net.http_get(api, jsonb_build_object('action','query','format','json','formatversion','2','prop','imageinfo','iiprop','url|size|extmetadata','iiurlwidth','500','iiextmetadatafilter','Artist|Attribution|LicenseShortName|LicenseUrl|DateTimeOriginal','titles',array_to_string(fs,'|')), ua, 20000);
    update public.pb_photo_job set rid = q, kind = 'info', files = fs, pub_id = null, asked_at = now(); return done_ || 'asked for ' || cardinality(fs) || ' files';
  end if;
  select x.id, x.lat, x.lon into v from (
    (select p.id, p.lat, p.lon, 0 o, 0::numeric m from public.pb_photo_want w join public.pb_pubs p on p.id = w.pub_id order by w.at limit 1)
    union all (select p.id, p.lat, p.lon, 1, p.miles from public.pb_pubs p left join public.pb_photos ph on ph.pub_id = p.id where ph.pub_id is null and not p.closed order by p.miles limit 1)
    union all (select p.id, p.lat, p.lon, 2, 0 from public.pb_photos ph join public.pb_pubs p on p.id = ph.pub_id where ph.checked_at < now() - interval '1 year' order by ph.checked_at limit 1)) x order by o limit 1;
  if v.id is null then return done_ || 'nothing to do'; end if;
  q := net.http_get(api, jsonb_build_object('action','query','format','json','formatversion','2','list','geosearch','gsprimary','all','gsnamespace','6','gsradius','250','gslimit','500','gscoord',v.lat || '|' || v.lon), ua, 20000);
  update public.pb_photo_job set rid = q, kind = 'geo', pub_id = v.id, files = null, asked_at = now(); return done_ || 'asked about pub ' || v.id;
end $$;

-- someone opened a pub we haven't looked up: put it at the front
create function public.pb_photo_ask(p_pub bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.pb_ok() then raise exception 'Not allowed'; end if;
  if exists (select 1 from public.pb_photos where pub_id = p_pub) or not exists (select 1 from public.pb_pubs where id = p_pub) or (select count(*) from public.pb_photo_want) >= 50 then return; end if;
  insert into public.pb_photo_want(pub_id) values (p_pub) on conflict do nothing;
end $$;
-- owner only: that's not the pub
create function public.pb_photo_hide(p_pub bigint, p_file text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.dw_is_owner() then raise exception 'Not allowed'; end if;
  update public.pb_photos set hidden = array_append(hidden, p_file), shots = coalesce((select jsonb_agg(x) from jsonb_array_elements(shots) x where x ->> 'f' <> p_file), '[]') where pub_id = p_pub;
end $$;
revoke execute on function public.pb_photo_score(text,text,numeric), public.pb_photo_tick() from public, anon, authenticated;
revoke execute on function public.pb_photo_ask(bigint), public.pb_photo_hide(bigint,text) from public, anon;
grant execute on function public.pb_photo_ask(bigint), public.pb_photo_hide(bigint,text) to authenticated;

-- same search as before, plus the first photo for the card
create or replace function public.pb_find(p_lat double precision, p_lon double precision, p_max double precision, p_words text[], p_tags text[], p_sort text default 'near', p_lim integer default 30, p_off integer default 0)
 returns jsonb language sql stable set search_path to '' as $function$
  with m as (
    select p.id,p.name,p.town,p.kind,p.lat,p.lon,p.blurb,p.tags_web,p.tags_map,p.tags_mates,p.score,p.n_reviews,
      sqrt(((p.lat-p_lat)*69.09)^2 + ((p.lon-p_lon)*69.17*cos(radians((p.lat+p_lat)/2)))^2) d
    from public.pb_pubs p where not p.closed and p.lat between p_lat - p_max/69 and p_lat + p_max/69
      and (p.tags_web||p.tags_map||p.tags_mates) @> p_tags
      and not exists (select 1 from unnest(p_words) w where position(w in p.hay) = 0))
  , f as (select * from m where d <= p_max)
  select jsonb_build_object('n', (select count(*) from f), 'rows', coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object('pic', (select ph.shots -> 0 ->> 't' from public.pb_photos ph where ph.pub_id = x.id))) from (
    select * from f order by case p_sort when 'best' then -score*1000 - n_reviews when 'reviews' then -n_reviews::numeric
        when 'known' then -((blurb is not null)::int*20 + cardinality(tags_web))::numeric else 0 end,
      case when p_sort = 'name' then regexp_replace(lower(name), '^(the|ye olde) ', '') end, d, id
    limit least(p_lim,60) offset p_off) x), '[]'))
$function$;
select cron.schedule('pubs-photos', '10 seconds', 'select public.pb_photo_tick()');
select cron.schedule('pubs-log-tidy', '40 6 * * *', $$delete from cron.job_run_details d using cron.job j where j.jobid = d.jobid and j.jobname like 'pubs-%' and d.end_time < now() - interval '2 days'$$);
