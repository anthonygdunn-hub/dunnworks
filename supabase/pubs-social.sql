-- The Pub Club: add and report pubs, mates' photos, pub nights, beer scores, town counts. Run after pubs-tally.sql and pubs-photos.sql.

-- pubs a mate added have no osm_key, so the monthly map refresh leaves them alone
alter table public.pb_pubs add column added_by uuid references auth.users(id) on delete set null;
create index pb_pubs_added_idx on public.pb_pubs(added_by) where added_by is not null;
create function public.pb_pub_add(p_name text, p_lat double precision, p_lon double precision, p_town text default null, p_street text default null, p_website text default null, p_kind text default 'pub') returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_gate(); i bigint; n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); k text;
begin
  if char_length(n) not between 2 and 80 then raise exception 'Give it a proper name.'; end if;
  if p_lat is null or p_lon is null or public.pb_metres(51.1130, -0.8620, p_lat, p_lon) > 300 * 1609.344 then raise exception 'That''s more than 300 miles away.'; end if;
  k := regexp_replace(regexp_replace(translate(lower(n), '''’', ''), '^the ', ''), '(\s+(inn|pub|hotel|tavern|bar))+$', '');
  -- already here? same name within 250 metres
  select id into i from public.pb_pubs where not closed and lat between p_lat - .004 and p_lat + .004 and lon between p_lon - .007 and p_lon + .007 and public.pb_metres(lat, lon, p_lat, p_lon) < 250
    and regexp_replace(regexp_replace(translate(lower(name), '''’', ''), '^the ', ''), '(\s+(inn|pub|hotel|tavern|bar))+$', '') = k limit 1;
  if i is not null then return jsonb_build_object('id', i, 'had', true); end if;
  if (select count(*) from public.pb_pubs where added_by = u and created_at > now() - interval '1 day') >= 20 then raise exception 'That''s 20 today. Come back tomorrow.'; end if;
  insert into public.pb_pubs(name, lat, lon, miles, town, street, website, kind, added_by, last_seen)
  values (n, p_lat, p_lon, round((public.pb_metres(51.1130, -0.8620, p_lat, p_lon) / 1609.344)::numeric, 1), left(nullif(btrim(p_town), ''), 60), left(nullif(btrim(p_street), ''), 100), left(nullif(btrim(p_website), ''), 200), case when p_kind = 'brewery' then 'brewery' else 'pub' end, u, now()) returning id into i;
  return jsonb_build_object('id', i, 'had', false);
end $$;

-- first name from the profile, never from the browser
create function public.pb_stamp_author() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.author := coalesce((select nullif(split_part(full_name, ' ', 1), '') from public.pb_profiles where user_id = new.user_id), (select split_part(name, ' ', 1) from public.pb_tallies where user_id = new.user_id), 'Someone');
  return new;
end $$;
revoke execute on function public.pb_stamp_author() from public, anon, authenticated;
create table public.pb_reports (
  id bigint generated always as identity primary key,
  pub_id bigint not null references public.pb_pubs(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('shut','wrong','twice')),
  note text check (char_length(note) <= 500), author text not null default '',
  done boolean not null default false, created_at timestamptz not null default now());
create index pb_reports_pub_idx on public.pb_reports(pub_id); create index pb_reports_user_idx on public.pb_reports(user_id);
alter table public.pb_reports enable row level security;
revoke all on public.pb_reports from anon, authenticated;
grant select, insert (pub_id, kind, note), update (done) on public.pb_reports to authenticated;
create policy "pb reports add" on public.pb_reports for insert to authenticated with check (user_id = (select auth.uid()) and (select public.pb_ok()));
create policy "pb reports read" on public.pb_reports for select to authenticated using ((select public.dw_is_owner()) or (user_id = (select auth.uid()) and (select public.pb_ok())));
create policy "pb reports done" on public.pb_reports for update to authenticated using ((select public.dw_is_owner())) with check ((select public.dw_is_owner()));
create trigger pb_reports_author before insert on public.pb_reports for each row execute function public.pb_stamp_author();

-- mates' photos: private bucket, shrunk on the phone first (which also strips the location out)
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values ('pub-photos', 'pub-photos', false, 3145728, array['image/jpeg']);
create policy "pb photos see" on storage.objects for select to authenticated using (bucket_id = 'pub-photos' and (select public.pb_ok()));
create policy "pb photos add" on storage.objects for insert to authenticated with check (bucket_id = 'pub-photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.pb_ok()));
create policy "pb photos bin" on storage.objects for delete to authenticated using (bucket_id = 'pub-photos' and (((storage.foldername(name))[1] = (select auth.uid())::text and (select public.pb_ok())) or (select public.dw_is_owner())));
create table public.pb_snaps (
  id bigint generated always as identity primary key,
  pub_id bigint not null references public.pb_pubs(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  path text not null unique, caption text check (char_length(caption) <= 140), author text not null default '',
  created_at timestamptz not null default now());
create index pb_snaps_pub_idx on public.pb_snaps(pub_id); create index pb_snaps_user_idx on public.pb_snaps(user_id);
alter table public.pb_snaps enable row level security;
revoke all on public.pb_snaps from anon, authenticated;
grant select, insert (pub_id, path, caption), delete on public.pb_snaps to authenticated;
create policy "pb snaps read" on public.pb_snaps for select to authenticated using ((select public.pb_ok()));
create policy "pb snaps add" on public.pb_snaps for insert to authenticated with check (user_id = (select auth.uid()) and split_part(path, '/', 1) = (select auth.uid())::text and (select public.pb_ok()));
create policy "pb snaps bin" on public.pb_snaps for delete to authenticated using ((user_id = (select auth.uid()) and (select public.pb_ok())) or (select public.dw_is_owner()));
create trigger pb_snaps_author before insert on public.pb_snaps for each row execute function public.pb_stamp_author();

-- pub tonight?
create table public.pb_nights (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.pb_groups(id) on delete cascade,
  by_user uuid not null references auth.users(id) on delete cascade,
  pub_id bigint references public.pb_pubs(id) on delete set null,
  place text not null check (char_length(place) between 1 and 120),
  at timestamptz not null, note text check (char_length(note) <= 200),
  off boolean not null default false, created_at timestamptz not null default now());
create index pb_nights_group_idx on public.pb_nights(group_id, at); create index pb_nights_by_idx on public.pb_nights(by_user); create index pb_nights_pub_idx on public.pb_nights(pub_id);
create table public.pb_night_votes (
  night_id uuid not null references public.pb_nights(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  vote text not null check (vote in ('in','maybe','out')), at timestamptz not null default now(),
  primary key (night_id, user_id));
create index pb_night_votes_user_idx on public.pb_night_votes(user_id);
alter table public.pb_nights enable row level security; alter table public.pb_night_votes enable row level security;
revoke all on public.pb_nights, public.pb_night_votes from anon, authenticated;

create function public.pb_night_new(p_group uuid, p_pub bigint, p_place text, p_at timestamptz, p_note text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_gate(); i uuid;
begin
  if not exists (select 1 from public.pb_members where group_id = p_group and user_id = u) then raise exception 'You''re not in that group.'; end if;
  if p_at is null or p_at < now() - interval '2 hours' or p_at > now() + interval '1 year' then raise exception 'Pick a time that hasn''t been and gone.'; end if;
  if (select count(*) from public.pb_nights where by_user = u and created_at > now() - interval '1 day') >= 15 then raise exception 'That''s plenty of plans for one day.'; end if;
  insert into public.pb_nights(group_id, by_user, pub_id, place, at, note) values (p_group, u, p_pub, left(btrim(p_place), 120), p_at, nullif(btrim(p_note), '')) returning id into i;
  insert into public.pb_night_votes(night_id, user_id, vote) values (i, u, 'in');
  return i;
end $$;
create function public.pb_night_vote(p_night uuid, p_vote text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_gate();
begin
  if not exists (select 1 from public.pb_nights n join public.pb_members m on m.group_id = n.group_id and m.user_id = u where n.id = p_night and not n.off) then raise exception 'That one isn''t on any more.'; end if;
  insert into public.pb_night_votes(night_id, user_id, vote) values (p_night, u, p_vote) on conflict (night_id, user_id) do update set vote = excluded.vote, at = now();
end $$;
create function public.pb_night_off(p_night uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.pb_gate();
begin
  update public.pb_nights n set off = true where n.id = p_night and (n.by_user = u or exists (select 1 from public.pb_groups g where g.id = n.group_id and g.owner = u));
  if not found then raise exception 'Only whoever set it up can call it off.'; end if;
end $$;
create function public.pb_night_list() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.pb_gate();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'group', g.name, 'gid', g.id, 'pub_id', n.pub_id, 'place', n.place, 'at', n.at, 'note', n.note, 'off', n.off, 'mine', n.by_user = u or g.owner = u,
      'by', (select t.name from public.pb_tallies t where t.user_id = n.by_user),
      'me', (select v.vote from public.pb_night_votes v where v.night_id = n.id and v.user_id = u),
      'votes', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'vote', v.vote, 'me', v.user_id = u) order by v.at) from public.pb_night_votes v join public.pb_members x on x.group_id = n.group_id and x.user_id = v.user_id join public.pb_tallies t on t.user_id = v.user_id where v.night_id = n.id and public.pb_live(v.user_id)), '[]')) order by n.at)
    from public.pb_nights n join public.pb_groups g on g.id = n.group_id join public.pb_members m on m.group_id = g.id and m.user_id = u where n.at > now() - interval '6 hours'), '[]');
end $$;

-- beer scores: averages only, never who gave them
alter table public.pb_drinks add column score smallint check (score between 1 and 5);
grant insert (score), update (score) on public.pb_drinks to authenticated;
create index pb_drinks_score_idx on public.pb_drinks(lower(beer)) where score is not null;
create function public.pb_beer_scores(p_pub bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.pb_gate();
  return coalesce((select jsonb_agg(to_jsonb(z)) from (select min(d.beer) beer, round(avg(d.score), 1) score, count(*) n, max(d.at)::date last from public.pb_drinks d where d.pub_id = p_pub and d.score is not null and d.beer is not null and d.status = 'ok' and public.pb_live(d.user_id) group by lower(d.beer) order by 2 desc, 3 desc limit 12) z), '[]');
end $$;
create function public.pb_beer_best(p_beer text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.pb_gate();
  return coalesce((select jsonb_agg(to_jsonb(z)) from (select p.id, p.name, p.town, round(avg(d.score), 1) score, count(*) n from public.pb_drinks d join public.pb_pubs p on p.id = d.pub_id and not p.closed where lower(d.beer) = lower(btrim(p_beer)) and d.score is not null and d.status = 'ok' and public.pb_live(d.user_id) group by p.id, p.name, p.town order by 4 desc, 5 desc limit 15) z), '[]');
end $$;

-- how many of a town's pubs I've done, for the badges
create function public.pb_towns() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.pb_gate();
begin
  return coalesce((select jsonb_agg(to_jsonb(z)) from (
    select b.town, b.got, (select count(*) from public.pb_pubs q where q.town = b.town and q.kind = 'pub' and not q.closed and q.lat between b.la - .1 and b.la + .1 and q.lon between b.lo - .16 and b.lo + .16) total
    from (select p.town, count(*) got, avg(p.lat) la, avg(p.lon) lo from public.pb_marks m join public.pb_pubs p on p.id = m.pub_id and not p.closed and p.kind = 'pub' where m.user_id = u and m.been and p.town is not null group by p.town, round(p.lat::numeric, 0)) b order by b.got desc limit 40) z), '[]');
end $$;

revoke execute on function public.pb_pub_add(text,double precision,double precision,text,text,text,text), public.pb_night_new(uuid,bigint,text,timestamptz,text), public.pb_night_vote(uuid,text), public.pb_night_off(uuid), public.pb_night_list(), public.pb_beer_scores(bigint), public.pb_beer_best(text), public.pb_towns() from public, anon;
grant execute on function public.pb_pub_add(text,double precision,double precision,text,text,text,text), public.pb_night_new(uuid,bigint,text,timestamptz,text), public.pb_night_vote(uuid,text), public.pb_night_off(uuid), public.pb_night_list(), public.pb_beer_scores(bigint), public.pb_beer_best(text), public.pb_towns() to authenticated;
