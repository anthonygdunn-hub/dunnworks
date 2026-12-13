-- Dunn Hub — Money (Monefy-style personal money tracker) — dunnworks.io/family, Money tab
-- Project acdpgarasgfhvupzsbxf. Applied 13 Dec 2026.
--
-- How privacy works
--   Money has its OWN sign-in, separate from the joint Dunn Hub login. Each person signs in
--   to Money with their own email, and every fam_money_ table only ever returns rows where
--   owner = auth.uid(). There is no admin override: not the joint login, not info@dunnworks.io,
--   nobody can read someone else's money. Who may create a Money login is controlled by
--   fam_money_users. Anyone signed in to Dunn Hub (the joint login) can add their own email
--   from the Money tab ("Set up my Money"), so Zoe or anyone else can join when they like;
--   hub admins can remove people from Home > Settings.
--   fam_money_alerts is written by the fam-money edge function (service role) only.

-- ------------------------------------------------------------------ who may use Money
create table if not exists public.fam_money_users (
  email    text primary key check (email = lower(email)),
  name     text not null,
  added_at timestamptz not null default now()
);
alter table public.fam_money_users enable row level security;

create or replace function public.fam_money_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.fam_money_users where email = lower(coalesce(auth.jwt() ->> 'email', '')))
    or public.fam_is_member())
$$;

drop policy if exists "money users read" on public.fam_money_users;
create policy "money users read" on public.fam_money_users for select to authenticated
  using (public.fam_is_admin() or email = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists "money users admin" on public.fam_money_users;
drop policy if exists "money users join" on public.fam_money_users;
create policy "money users join" on public.fam_money_users for insert to authenticated
  with check (public.fam_is_member());
drop policy if exists "money users remove" on public.fam_money_users;
create policy "money users remove" on public.fam_money_users for delete to authenticated
  using (public.fam_is_admin());
drop policy if exists "money users rename" on public.fam_money_users;
create policy "money users rename" on public.fam_money_users for update to authenticated
  using (public.fam_is_admin()) with check (public.fam_is_admin());

insert into public.fam_money_users (email, name) values ('anthonygdunn@gmail.com', 'Anthony')
  on conflict (email) do nothing;

-- ------------------------------------------------------------------ tables (all owner-only)
create table if not exists public.fam_money_accounts (
  id       uuid primary key default gen_random_uuid(),
  owner    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name     text not null check (length(name) between 1 and 60),
  kind     text not null default 'current' check (kind in ('cash','current','savings','credit','other')),
  icon     text not null default '🏦',
  colour   text not null default '#16938f',
  opening  numeric(12,2) not null default 0,
  sort     int not null default 100,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.fam_money_categories (
  id       uuid primary key default gen_random_uuid(),
  owner    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name     text not null check (length(name) between 1 and 40),
  kind     text not null default 'expense' check (kind in ('expense','income')),
  icon     text not null default '🏷️',
  colour   text not null default '#9a9fab',
  sort     int not null default 100,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.fam_money_recurring (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null default 'expense' check (kind in ('expense','income','transfer')),
  amount      numeric(12,2) not null check (amount > 0),
  account_id  uuid not null references public.fam_money_accounts(id) on delete cascade,
  to_account_id uuid references public.fam_money_accounts(id) on delete cascade,
  category_id uuid references public.fam_money_categories(id) on delete set null,
  note        text not null check (length(note) between 1 and 80),
  freq        text not null default 'monthly' check (freq in ('weekly','fortnightly','monthly','yearly')),
  anchor_day  int not null default 1 check (anchor_day between 1 and 31),
  next_on     date not null,
  until_on    date,
  remind      boolean not null default true,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  check (kind <> 'transfer' or (to_account_id is not null and to_account_id <> account_id))
);
create table if not exists public.fam_money_tx (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('expense','income','transfer')),
  amount      numeric(12,2) not null check (amount > 0 and amount < 10000000),
  account_id  uuid not null references public.fam_money_accounts(id) on delete cascade,
  to_account_id uuid references public.fam_money_accounts(id) on delete cascade,
  category_id uuid references public.fam_money_categories(id) on delete set null,
  on_date     date not null default current_date,
  note        text check (length(note) <= 200),
  recurring_id uuid references public.fam_money_recurring(id) on delete set null,
  created_at  timestamptz not null default now(),
  check (kind <> 'transfer' or (to_account_id is not null and to_account_id <> account_id))
);
create index if not exists fam_money_tx_owner_date on public.fam_money_tx (owner, on_date desc);
create table if not exists public.fam_money_budgets (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category_id uuid references public.fam_money_categories(id) on delete cascade,  -- null = all spending
  amount      numeric(12,2) not null check (amount > 0),
  created_at  timestamptz not null default now()
);
create unique index if not exists fam_money_budgets_one on public.fam_money_budgets
  (owner, coalesce(category_id, '00000000-0000-0000-0000-000000000000'::uuid));
create table if not exists public.fam_money_push (
  id         bigint generated always as identity primary key,
  owner      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  budgets    boolean not null default true,
  bills      boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.fam_money_alerts (
  owner     uuid not null references auth.users(id) on delete cascade,
  budget_id uuid not null references public.fam_money_budgets(id) on delete cascade,
  period    text not null,   -- YYYY-MM
  level     int  not null,   -- 80 or 100
  sent_at   timestamptz not null default now(),
  primary key (budget_id, period, level)
);

-- Every row must point only at the owner's own accounts / categories / recurring items.
create or replace function public.fam_money_check_refs() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb; o uuid := new.owner;
begin
  r := to_jsonb(new);
  if (r ? 'account_id') and (r ->> 'account_id') is not null and not exists (select 1 from fam_money_accounts where id = (r ->> 'account_id')::uuid and owner = o) then raise exception 'Unknown account'; end if;
  if (r ? 'to_account_id') and (r ->> 'to_account_id') is not null and not exists (select 1 from fam_money_accounts where id = (r ->> 'to_account_id')::uuid and owner = o) then raise exception 'Unknown account'; end if;
  if (r ? 'category_id') and (r ->> 'category_id') is not null and not exists (select 1 from fam_money_categories where id = (r ->> 'category_id')::uuid and owner = o) then raise exception 'Unknown category'; end if;
  if (r ? 'recurring_id') and (r ->> 'recurring_id') is not null and not exists (select 1 from fam_money_recurring where id = (r ->> 'recurring_id')::uuid and owner = o) then raise exception 'Unknown repeat'; end if;
  return new;
end $$;

drop trigger if exists fam_money_tx_refs on public.fam_money_tx;
create trigger fam_money_tx_refs before insert or update on public.fam_money_tx for each row execute function public.fam_money_check_refs();
drop trigger if exists fam_money_rec_refs on public.fam_money_recurring;
create trigger fam_money_rec_refs before insert or update on public.fam_money_recurring for each row execute function public.fam_money_check_refs();
drop trigger if exists fam_money_bud_refs on public.fam_money_budgets;
create trigger fam_money_bud_refs before insert or update on public.fam_money_budgets for each row execute function public.fam_money_check_refs();

-- owner can never be changed to someone else
create or replace function public.fam_money_keep_owner() returns trigger language plpgsql set search_path = public as $$
begin if new.owner <> old.owner then raise exception 'Owner cannot change'; end if; return new; end $$;

do $$ declare t text; begin
  foreach t in array array['accounts','categories','recurring','tx','budgets','push'] loop
    execute format('alter table public.fam_money_%s enable row level security', t);
    execute format('drop policy if exists "own rows" on public.fam_money_%s', t);
    execute format('create policy "own rows" on public.fam_money_%s for all to authenticated using (owner = auth.uid() and public.fam_money_allowed()) with check (owner = auth.uid() and public.fam_money_allowed())', t);
    execute format('drop trigger if exists keep_owner on public.fam_money_%s', t);
    execute format('create trigger keep_owner before update on public.fam_money_%s for each row execute function public.fam_money_keep_owner()', t);
  end loop;
end $$;
alter table public.fam_money_alerts enable row level security;
comment on table public.fam_money_alerts is 'Which budget push alerts have been sent. Service role only, no policy by design.';

-- ------------------------------------------------------------------ first-time setup
create or replace function public.fam_money_setup() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not public.fam_money_allowed() then raise exception 'Not allowed'; end if;
  if exists (select 1 from fam_money_categories where owner = me) then return; end if;
  insert into fam_money_categories (owner, name, kind, icon, colour, sort) values
    (me,'Food & groceries','expense','🛒','#2f9e5b',1),(me,'Eating out','expense','🍔','#f2b33d',2),
    (me,'Transport & fuel','expense','⛽','#3b7dd8',3),(me,'Bills & utilities','expense','💡','#8a5cd6',4),
    (me,'Home','expense','🏠','#16938f',5),(me,'Kids','expense','🧸','#e8546f',6),
    (me,'Shopping','expense','🛍️','#d6609c',7),(me,'Health','expense','💊','#d23c3c',8),
    (me,'Entertainment','expense','🎬','#f07b3f',9),(me,'Golf & sport','expense','⛳','#5aa34a',10),
    (me,'Pets','expense','🐾','#a8763e',11),(me,'Gifts','expense','🎁','#c94f7c',12),
    (me,'Holidays','expense','✈️','#2bb0c9',13),(me,'Subscriptions','expense','📺','#6b6fd6',14),
    (me,'Other','expense','🏷️','#9a9fab',15),
    (me,'Salary','income','💼','#2f9e5b',1),(me,'Side work','income','🛠️','#16938f',2),
    (me,'Gifts received','income','🎁','#e8546f',3),(me,'Refunds','income','↩️','#3b7dd8',4),(me,'Other income','income','💷','#9a9fab',5);
  insert into fam_money_accounts (owner, name, kind, icon, colour, sort) values
    (me,'Current account','current','🏦','#16938f',1),(me,'Cash','cash','💵','#2f9e5b',2);
end $$;

-- ------------------------------------------------------------------ repeats (recurring)
create or replace function public.fam_money_next(freq text, d date, anchor int) returns date
language sql immutable as $$
  select case freq
    when 'weekly' then d + 7
    when 'fortnightly' then d + 14
    when 'yearly' then (d + interval '1 year')::date
    else (select m + (least(anchor, extract(day from (m + interval '1 month - 1 day'))::int) - 1)
          from (select (date_trunc('month', d) + interval '1 month')::date as m) x)
  end
$$;

-- Posts every due repeat for one owner (or everyone when p_owner is null). Internal only.
create or replace function public.fam_money__run(p_owner uuid)
returns table (owner uuid, recurring_id uuid, note text, amount numeric, kind text, on_date date)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare r record; today date := (now() at time zone 'Europe/London')::date; d date; n int;
begin
  for r in select * from fam_money_recurring x where x.active and x.next_on <= today and (p_owner is null or x.owner = p_owner) for update loop
    d := r.next_on; n := 0;
    while d <= today and (r.until_on is null or d <= r.until_on) and n < 400 loop
      insert into fam_money_tx (owner, kind, amount, account_id, to_account_id, category_id, on_date, note, recurring_id)
        values (r.owner, r.kind, r.amount, r.account_id, case when r.kind = 'transfer' then r.to_account_id end,
                case when r.kind = 'transfer' then null else r.category_id end, d, r.note, r.id);
      owner := r.owner; recurring_id := r.id; note := r.note; amount := r.amount; kind := r.kind; on_date := d; return next;
      d := public.fam_money_next(r.freq, d, r.anchor_day); n := n + 1;
    end loop;
    update fam_money_recurring set next_on = d, active = (r.until_on is null or d <= r.until_on) where id = r.id;
  end loop;
end $$;
revoke all on function public.fam_money__run(uuid) from public, anon, authenticated;

-- Called by the app on open: catches up your own repeats only.
create or replace function public.fam_money_catchup() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.fam_money_allowed() then return 0; end if;
  select count(*) into n from public.fam_money__run(auth.uid());
  return n;
end $$;
revoke all on function public.fam_money_catchup() from public, anon;
grant execute on function public.fam_money_catchup() to authenticated;
revoke all on function public.fam_money_setup() from public, anon;
grant execute on function public.fam_money_setup() to authenticated;

-- ------------------------------------------------------------------ 13 Dec 2026: Monefy-style schedule
-- More frequencies, weekdays for weekly repeats, and remind_on ('before' | 'day' | 'none').
-- Applied as migrations fam_money_schedule + fam_money_drop_old_next. fam_money_next() now takes a
-- 4th argument (weekdays int[]), and fam_money__run() also returns remind_on for the daily alerts.
alter table public.fam_money_recurring drop constraint if exists fam_money_recurring_freq_check;
alter table public.fam_money_recurring add constraint fam_money_recurring_freq_check
  check (freq in ('weekly','fortnightly','fourweekly','monthly','bimonthly','quarterly','halfyearly','yearly'));
alter table public.fam_money_recurring add column if not exists weekdays int[];
alter table public.fam_money_recurring add column if not exists remind_on text not null default 'before'
  check (remind_on in ('none','day','before'));
