-- Coastal Golf Co admin app: bookings inbox, jobs, customers, phone alerts, simple stats.
-- Applied as migration cgc_admin_app (12 Nov 2026). Push-alert keys are stored in cgc_private, never in this repo.
alter table public.cgc_bookings add column if not exists notes text;
alter table public.cgc_bookings add column if not exists handled_at timestamptz;

create policy "editors read bookings" on public.cgc_bookings for select using (public.cgc_is_editor());
create policy "editors update bookings" on public.cgc_bookings for update using (public.cgc_is_editor()) with check (public.cgc_is_editor());

create table if not exists public.cgc_customers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (length(name) between 1 and 120),
  phone text, email text, postcode text, notes text
);
create table if not exists public.cgc_jobs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  customer_id uuid references public.cgc_customers(id) on delete set null,
  booking_id uuid references public.cgc_bookings(id) on delete set null,
  service text, clubs integer check (clubs is null or clubs between 0 and 30), grip text,
  price numeric(8,2) check (price is null or price >= 0), paid boolean not null default false,
  status text not null default 'booked' check (status in ('booked','collected','in the workshop','ready','returned')),
  collect_on date, return_on date, notes text
);
create index if not exists cgc_jobs_status on public.cgc_jobs(status);
create index if not exists cgc_jobs_customer on public.cgc_jobs(customer_id);

create table if not exists public.cgc_push_subs (
  id bigint generated always as identity primary key,
  email text not null, endpoint text not null unique, p256dh text not null, auth text not null,
  created_at timestamptz not null default now()
);
-- VAPID keys and the internal key live here; no policies, so only the service role can read it
create table if not exists public.cgc_private (k text primary key, v text not null);

alter table public.cgc_customers enable row level security;
alter table public.cgc_jobs enable row level security;
alter table public.cgc_push_subs enable row level security;
alter table public.cgc_private enable row level security;

create policy "editors manage customers" on public.cgc_customers for all using (public.cgc_is_editor()) with check (public.cgc_is_editor());
create policy "editors manage jobs" on public.cgc_jobs for all using (public.cgc_is_editor()) with check (public.cgc_is_editor());
create policy "editors manage own phone alerts" on public.cgc_push_subs for all
  using (public.cgc_is_editor() and email = lower(coalesce(auth.jwt() ->> 'email', '')))
  with check (public.cgc_is_editor() and email = lower(coalesce(auth.jwt() ->> 'email', '')));

create or replace function public.cgc_jobs_touch() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists cgc_jobs_touch on public.cgc_jobs;
create trigger cgc_jobs_touch before update on public.cgc_jobs for each row execute function public.cgc_jobs_touch();

-- the app's home screen numbers; editors only (page views themselves stay owner-only)
create or replace function public.cgc_app_stats() returns json
language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not public.cgc_is_editor() then raise exception 'not allowed'; end if;
  select json_build_object(
    'visitors_7d', (select count(distinct coalesce(visitor, vid)) from cgc_pageviews where at > now() - interval '7 days'),
    'visitors_prev', (select count(distinct coalesce(visitor, vid)) from cgc_pageviews where at > now() - interval '14 days' and at <= now() - interval '7 days'),
    'views_7d', (select count(*) from cgc_pageviews where at > now() - interval '7 days'),
    'top_pages', (select coalesce(json_agg(t), '[]'::json) from (select path, count(*) n from cgc_pageviews where at > now() - interval '7 days' group by path order by n desc limit 5) t),
    'daily', (select coalesce(json_agg(d order by d.day), '[]'::json) from (
        select g::date as day, (select count(distinct coalesce(visitor, vid)) from cgc_pageviews p where (p.at at time zone 'Europe/London')::date = g::date) n
        from generate_series((now() at time zone 'Europe/London')::date - 6, (now() at time zone 'Europe/London')::date, interval '1 day') g) d),
    'bookings_7d', (select count(*) from cgc_bookings where created_at > now() - interval '7 days'),
    'bookings_new', (select count(*) from cgc_bookings where coalesce(status, 'new') = 'new'),
    'jobs_open', (select count(*) from cgc_jobs where status <> 'returned'),
    'jobs_ready', (select count(*) from cgc_jobs where status = 'ready'),
    'unpaid', (select coalesce(sum(price), 0) from cgc_jobs where not paid and status = 'returned')
  ) into r;
  return r;
end $$;
revoke all on function public.cgc_app_stats() from public, anon;
grant execute on function public.cgc_app_stats() to authenticated;

-- Added 12 Nov 2026 (migration cgc_admin_manual_bookings): add and delete bookings by hand; allow "not going ahead"
alter table public.cgc_bookings drop constraint cgc_bookings_status_check;
alter table public.cgc_bookings add constraint cgc_bookings_status_check check (status in ('new','contacted','booked','done','spam','declined'));
create policy "editors add bookings" on public.cgc_bookings for insert with check (public.cgc_is_editor());
create policy "editors delete bookings" on public.cgc_bookings for delete using (public.cgc_is_editor());

-- Added 12 Nov 2026 (migration cgc_admin_app_more): round, takings, prices, photos, review asks, regrip reminders
alter table public.cgc_jobs add column if not exists pay_method text check (pay_method is null or pay_method in ('cash','bank','card','other'));
alter table public.cgc_jobs add column if not exists paid_at timestamptz;
alter table public.cgc_jobs add column if not exists lines jsonb;
alter table public.cgc_jobs add column if not exists photos jsonb not null default '[]'::jsonb;
alter table public.cgc_jobs add column if not exists review_asked_at timestamptz;
alter table public.cgc_customers add column if not exists address text check (address is null or length(address) <= 200);
alter table public.cgc_customers add column if not exists reminded_at timestamptz;
alter table public.cgc_bookings add column if not exists address text check (address is null or length(address) <= 200);
create or replace function public.cgc_jobs_touch() returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if new.paid and new.paid_at is null then new.paid_at := now(); end if;
  if not new.paid then new.paid_at := null; end if;
  return new;
end $$;
drop trigger if exists cgc_jobs_touch on public.cgc_jobs;
create trigger cgc_jobs_touch before insert or update on public.cgc_jobs for each row execute function public.cgc_jobs_touch();
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cgc-photos', 'cgc-photos', false, 8388608, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create policy "cgc editors read photos" on storage.objects for select using (bucket_id = 'cgc-photos' and public.cgc_is_editor());
create policy "cgc editors add photos" on storage.objects for insert with check (bucket_id = 'cgc-photos' and public.cgc_is_editor());
create policy "cgc editors delete photos" on storage.objects for delete using (bucket_id = 'cgc-photos' and public.cgc_is_editor());

-- Added 12 Nov 2026 (migrations cgc_admin_app_extras, cgc_customers_grip_pref): track my clubs, mileage and expenses, grip stock, bag profiles, insights, calendar feed
alter table public.cgc_jobs add column if not exists track text unique default encode(gen_random_bytes(12), 'hex');
alter table public.cgc_jobs add column if not exists stock_taken boolean not null default false;
create or replace function public.cgc_track(t text) returns json language sql stable security definer set search_path = public as $$
  select json_build_object('first', split_part(coalesce(c.name, ''), ' ', 1), 'status', j.status, 'service', j.service, 'clubs', j.clubs,
    'collect_on', j.collect_on, 'return_on', j.return_on, 'updated_at', j.updated_at)
  from cgc_jobs j left join cgc_customers c on c.id = j.customer_id where t is not null and length(t) >= 20 and j.track = t $$;
revoke all on function public.cgc_track(text) from public;
grant execute on function public.cgc_track(text) to anon, authenticated;
create table if not exists public.cgc_expenses (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), on_date date not null default current_date,
  kind text not null check (kind in ('mileage','expense')), miles numeric(7,1) check (miles is null or miles >= 0), amount numeric(9,2) check (amount is null or amount >= 0),
  category text check (category is null or length(category) <= 60), note text check (note is null or length(note) <= 500), receipt text);
alter table public.cgc_expenses enable row level security;
create policy "editors manage expenses" on public.cgc_expenses for all using (public.cgc_is_editor()) with check (public.cgc_is_editor());
create table if not exists public.cgc_stock (item text primary key check (length(item) between 1 and 120), qty integer not null default 0, low integer not null default 3, updated_at timestamptz not null default now());
alter table public.cgc_stock enable row level security;
create policy "editors manage stock" on public.cgc_stock for all using (public.cgc_is_editor()) with check (public.cgc_is_editor());
alter table public.cgc_customers add column if not exists grip_size text check (grip_size is null or length(grip_size) <= 40);
alter table public.cgc_customers add column if not exists grip_pref text check (grip_pref is null or length(grip_pref) <= 80);
alter table public.cgc_customers add column if not exists bag text check (bag is null or length(bag) <= 500);
alter table public.cgc_customers add column if not exists specs text check (specs is null or length(specs) <= 1000);
insert into public.cgc_private(k, v) values ('ical', encode(gen_random_bytes(16), 'hex')) on conflict (k) do nothing;
create or replace function public.cgc_ical_key() returns text language plpgsql stable security definer set search_path = public as $$
begin if not public.cgc_is_editor() then raise exception 'not allowed'; end if; return (select v from cgc_private where k = 'ical'); end $$;
revoke all on function public.cgc_ical_key() from public, anon;
grant execute on function public.cgc_ical_key() to authenticated;
-- cgc_app_insights(): visitors and bookings by month for 6 months, traffic sources and devices for 30 days (editors only); see the live function for the full body

-- Added 15 Nov 2026 (migration cgc_social): social media results. cgc_bookings.src (where the booking came from, worked out in cgc-booking
-- from the visitor's page views), cgc_social_cache (service role only), cgc_set_buffer_key(k) (editor pastes the Buffer API key; stored in
-- cgc_private as 'buffer_key') and cgc_social_site(days) (visits and bookings from social networks). Buffer results come from the cgc-social function.

-- Added 1 Dec 2026 (migration cgc_club_mot): Club MOT sheet on a job (cgc_jobs.mot, filled in on the MOT screen of the app) and the
-- customer's report at coastalgolfco.co.uk/mot/?t=<cgc_jobs.track>, where they tick the recommended work and approve it (cgc_jobs.mot_approved).
-- mot = {v, hand, height, wrist, finger, glove, hcp, speed, miss, clubs:[{c,n,b,m,sh,fx,ls,lm,is,im,len,sw,bo,gr,gc}], notes:{<section>:text},
--        summary, recs:[{n,p,q,k}], valid (date), done (bool: the report link only works once this is true)}
-- mot_approved = {at, name, items:[index into recs], total, alerted}; an empty items list means they said no for now. The report page then
-- calls cgc-push (kind 'mot', with the track token) to alert Stuart's phone once (alerted = when it was sent).
alter table public.cgc_jobs add column if not exists mot jsonb;
alter table public.cgc_jobs add column if not exists mot_approved jsonb;
do $$ begin
  alter table public.cgc_jobs add constraint cgc_jobs_mot_size check (mot is null or pg_column_size(mot) <= 100000);
exception when duplicate_object then null; end $$;
create or replace function public.cgc_mot(t text) returns json language sql stable security definer set search_path = public as $$
  select json_build_object('name', c.name, 'mot', j.mot, 'approved', j.mot_approved, 'collect_on', j.collect_on, 'updated_at', j.updated_at)
  from cgc_jobs j left join cgc_customers c on c.id = j.customer_id
  where t is not null and length(t) >= 20 and j.track = t and j.mot is not null and coalesce(j.mot->>'done', 'false') = 'true' $$;
revoke all on function public.cgc_mot(text) from public;
grant execute on function public.cgc_mot(text) to anon, authenticated;
create or replace function public.cgc_mot_approve(t text, items integer[], who text) returns json language plpgsql volatile security definer set search_path = public as $$
declare j public.cgc_jobs; recs jsonb; tot numeric := 0; i integer; picked integer[];
begin
  if t is null or length(t) < 20 then raise exception 'not found'; end if;
  select * into j from cgc_jobs where track = t for update;
  if not found or j.mot is null or coalesce(j.mot->>'done', 'false') <> 'true' then raise exception 'not found'; end if;
  if j.mot_approved is not null then raise exception 'already answered'; end if;
  who := btrim(coalesce(who, ''));
  if length(who) < 2 or length(who) > 80 then raise exception 'please type your name'; end if;
  if nullif(j.mot->>'valid', '') is not null and (j.mot->>'valid')::date < current_date then raise exception 'this quote has run out'; end if;
  recs := coalesce(j.mot->'recs', '[]'::jsonb);
  picked := coalesce((select array_agg(distinct x order by x) from unnest(coalesce(items, '{}'::integer[])) x), '{}'::integer[]);
  foreach i in array picked loop
    if i < 0 or i >= jsonb_array_length(recs) then raise exception 'bad item'; end if;
    tot := tot + coalesce(nullif(recs->i->>'q', '')::numeric, 1) * coalesce(nullif(recs->i->>'p', '')::numeric, 0);
  end loop;
  update cgc_jobs set mot_approved = jsonb_build_object('at', now(), 'name', who, 'items', to_jsonb(picked), 'total', tot) where id = j.id;
  return json_build_object('ok', true, 'total', tot, 'items', to_jsonb(picked));
end $$;
revoke all on function public.cgc_mot_approve(text, integer[], text) from public;
grant execute on function public.cgc_mot_approve(text, integer[], text) to anon, authenticated;
