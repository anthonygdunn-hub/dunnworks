-- Dunn Hub: to-dos and calendar phone alerts (applied 15 Dec 2026)
create table if not exists public.fam_todos (
  id uuid primary key default gen_random_uuid(), title text not null, notes text, assignee text, due_on date, due_time time,
  repeat text not null default 'none' check (repeat in ('none','daily','weekly','fortnightly','monthly','yearly')),
  on_calendar boolean not null default false, alert_at timestamptz, subtasks jsonb not null default '[]'::jsonb,
  done_at timestamptz, done_by text, created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table public.fam_todos enable row level security;
create policy "fam family only" on public.fam_todos for all to authenticated using (public.fam_is_member()) with check (public.fam_is_member());
alter table public.fam_nudges add column if not exists todo_id uuid references public.fam_todos(id) on delete cascade;
alter table public.fam_nudges drop constraint if exists fam_nudges_repeat_check;
alter table public.fam_nudges add constraint fam_nudges_repeat_check check (repeat in ('none','daily','weekly','fortnightly','monthly','yearly'));
alter table public.fam_events add column if not exists remind_mins int;
alter table public.fam_events add column if not exists remind_who text[];
alter table public.fam_events add column if not exists todo_id uuid;
create table if not exists public.fam_event_alerts (event_id text not null, alert_at timestamptz not null, sent_at timestamptz not null default now(), primary key (event_id, alert_at));
alter table public.fam_event_alerts enable row level security; -- service role only
alter publication supabase_realtime add table public.fam_todos;
-- repeat rules (15 Dec 2026): every n, weekdays, ends on a date or after n times
alter table public.fam_events add column if not exists rec_interval int, add column if not exists rec_days text[], add column if not exists rec_count int;
alter table public.fam_todos add column if not exists rep_interval int not null default 1, add column if not exists rep_days text[], add column if not exists rep_until date, add column if not exists rep_count int, add column if not exists rep_done int not null default 0, add column if not exists rep_start date;
alter table public.fam_nudges add column if not exists rep_interval int not null default 1, add column if not exists rep_days text[], add column if not exists rep_until date, add column if not exists rep_count int, add column if not exists sent_count int not null default 0;
-- self sign-up with approval (17 Dec 2026): fam_join_requests, fam_join_people(), fam_join_notify trigger; fam_members.person
-- who can see (17 Dec 2026): visible_to/owner on fam_events, fam_todos, fam_nudges, fam_notices; fam_people.sees_all (Nana = false);
-- fam_viewer_ids(), fam_viewer_limited(), fam_can_see() used by RLS; private events stay out of Google (sync_status 'private')
