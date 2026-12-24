-- APPLIED 24 Dec 2026. The site code hash and the passphrase are not in this file.
-- The Bordon Humbug: booking diary for dunnworks.io/preview/bordon-humbug/
-- Project acdpgarasgfhvupzsbxf.
--  * Visitors never touch the tables. They call hb_diary() and hb_book(), which
--    both need the site code that only exists inside the locked preview.
--  * One live booking per slot, enforced by hb_one_per_slot.
--  * Children's names are not collected. No money is taken here.
--  * Only the owner (dw_is_owner) can read or change bookings.
create table if not exists public.hb_private (k text primary key, v text not null);
alter table public.hb_private enable row level security;
comment on table public.hb_private is 'Bordon Humbug: hash of the site code. Deny-all by design. Do not add a policy.';

create table if not exists public.hb_bookings (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'HB-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','confirmed','cancelled','blocked')),
  day date not null check (day between '2027-12-18' and '2027-12-24'),
  slot text not null check (slot in ('10:00','10:40','11:20','12:00','14:00','14:40','15:20','16:00','16:40','17:20')),
  kind text not null default 'family' check (kind in ('family','care','children','group','blocked')),
  mood smallint not null default 1 check (mood between 0 and 2),
  name text, email text, phone text, postcode text, address text,
  children smallint check (children between 1 and 8),
  organisation text, group_size text, notes text,
  photos boolean not null default false, photos_web boolean not null default false,
  price int, paid boolean not null default false, owner_notes text, ip_hash text,
  check (not (day = '2027-12-24' and slot > '15:20'))
);
create unique index if not exists hb_one_per_slot on public.hb_bookings (day, slot) where status <> 'cancelled';
alter table public.hb_bookings enable row level security;
drop policy if exists "hb owner" on public.hb_bookings;
create policy "hb owner" on public.hb_bookings for all to authenticated using (public.dw_is_owner()) with check (public.dw_is_owner());
revoke all on public.hb_bookings, public.hb_private from anon;
revoke all on public.hb_private from authenticated;
drop trigger if exists hb_touch on public.hb_bookings;
create trigger hb_touch before update on public.hb_bookings for each row execute function public.dw_touch();

create or replace function public.hb_ok(p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.hb_private where k = 'code'
    and v = encode(sha256(convert_to(coalesce(p_code,''),'UTF8')),'hex'))
$$;
revoke all on function public.hb_ok(text) from public, anon, authenticated;

create or replace function public.hb_diary(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.hb_ok(p_code) then raise exception 'Not allowed'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('d', extract(day from day)::int, 's', slot)), '[]'::jsonb)
          from public.hb_bookings where status <> 'cancelled');
end $$;

create or replace function public.hb_book(p_code text, b jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k text := b->>'kind'; n int; r text; ip text;
  t_name text := left(trim(b->>'name'),120); t_email text := left(lower(trim(b->>'email')),200);
  t_pc text := upper(regexp_replace(coalesce(b->>'postcode',''),'\s','','g'));
begin
  if not public.hb_ok(p_code) then raise exception 'Not allowed'; end if;
  if coalesce(b->>'website','') <> '' then return jsonb_build_object('ok', false, 'error', 'Something went wrong. Please try again.'); end if;
  if k is null or k not in ('family','care','children','group') then return jsonb_build_object('ok', false, 'error', 'Pick a type of visit'); end if;
  if t_pc !~ '^GU35[0-9][A-Z]{2}$' then return jsonb_build_object('ok', false, 'error', 'He only covers GU35 for now'); end if;
  if coalesce(t_name,'') = '' or coalesce(t_email,'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or coalesce(trim(b->>'address'),'') = '' then
    return jsonb_build_object('ok', false, 'error', 'Please check your name, email and address'); end if;
  if coalesce((b->>'terms')::boolean,false) is not true or coalesce((b->>'adult')::boolean,false) is not true then
    return jsonb_build_object('ok', false, 'error', 'Please tick the two boxes about the adult and the terms'); end if;
  if k = 'family' then
    n := (b->>'children')::int;
    if n is null or n not between 1 and 8 or coalesce((b->>'ages')::boolean,false) is not true then
      return jsonb_build_object('ok', false, 'error', 'Please check the number of children and confirm their ages'); end if;
  elsif coalesce(trim(b->>'organisation'),'') = '' then
    return jsonb_build_object('ok', false, 'error', 'Add your organisation');
  end if;
  ip := encode(sha256(convert_to(coalesce(split_part(nullif(current_setting('request.headers',true),'')::json->>'x-forwarded-for',',',1),'none') || p_code,'UTF8')),'hex');
  if (select count(*) from public.hb_bookings where ip_hash = ip and created_at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'That’s a lot of bookings in an hour. Please email info@dunnworks.io instead.'); end if;
  insert into public.hb_bookings (day, slot, kind, mood, name, email, phone, postcode, address, children, organisation, group_size, notes, photos, photos_web, price, ip_hash)
  values ((b->>'day')::date, b->>'slot', k, (b->>'mood')::smallint, t_name, t_email, left(trim(b->>'phone'),40), left(t_pc,4)||' '||substr(t_pc,5), left(trim(b->>'address'),300),
    n, left(trim(b->>'organisation'),160), left(trim(b->>'group_size'),40), left(trim(b->>'notes'),2000),
    coalesce((b->>'photos')::boolean,false), coalesce((b->>'photos')::boolean,false) and coalesce((b->>'photos_web')::boolean,false),
    case when k = 'family' then 40 + greatest(0, n-3)*10 end, ip)
  returning ref into r;
  return jsonb_build_object('ok', true, 'ref', r);
exception
  when unique_violation then return jsonb_build_object('ok', false, 'taken', true, 'error', 'Someone just nabbed that slot. Please pick another.');
  when check_violation or invalid_text_representation or datetime_field_overflow or invalid_datetime_format or not_null_violation or numeric_value_out_of_range then
    return jsonb_build_object('ok', false, 'error', 'Please check the day, time and details');
end $$;
revoke all on function public.hb_diary(text), public.hb_book(text,jsonb) from public;
grant execute on function public.hb_diary(text), public.hb_book(text,jsonb) to anon, authenticated;
