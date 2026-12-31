-- GOLFFELLAS: database, privacy rules and live updates.
-- Paste this whole file into Supabase > SQL Editor > Run. It is safe to run again.

create extension if not exists pgcrypto with schema extensions;

-- ---------- tables ----------
create table if not exists public.trips (
  id text primary key, trip_id text not null, name text not null, destination text not null default '', start_date date not null, end_date date not null,
  cover text, join_code text not null unique, invite_token text not null unique, settings jsonb not null default '{}',
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, check (id = trip_id));
create table if not exists public.players (
  id text primary key, trip_id text not null references public.trips(id) on delete cascade, name text not null check (length(name) between 1 and 60), nickname text not null default '', avatar text not null default 'mystery',
  handicap_index numeric(4,1) check (handicap_index between -10 and 54), hcp_locked boolean not null default false, role text not null default 'player' check (role in ('admin','player')), active boolean not null default true, sort int not null default 0,
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, unique (trip_id, id));
create table if not exists public.courses (
  id text primary key, trip_id text not null references public.trips(id) on delete cascade, name text not null, location text not null default '', holes jsonb not null, tees jsonb not null, photo text, note text not null default '',
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, unique (trip_id, id));
create table if not exists public.rounds (
  id text primary key, trip_id text not null references public.trips(id) on delete cascade, course_id text not null, name text not null, date date not null, seq int not null default 0, allowance numeric not null default 95 check (allowance between 0 and 100),
  status text not null default 'open' check (status in ('open','locked')), status_reason text not null default '',
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, unique (trip_id, id), foreign key (trip_id, course_id) references public.courses(trip_id, id));
create table if not exists public.groups (
  id text primary key, trip_id text not null, round_id text not null, no int not null, tee_time text not null default '',
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, foreign key (trip_id, round_id) references public.rounds(trip_id, id) on delete cascade);
create table if not exists public.round_players (
  id text primary key, trip_id text not null, round_id text not null, player_id text not null, group_no int not null default 1, tee_id text not null, locked_index numeric(4,1), approved_by text, dispute text not null default '',
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, unique (round_id, player_id),
  foreign key (trip_id, round_id) references public.rounds(trip_id, id) on delete cascade, foreign key (trip_id, player_id) references public.players(trip_id, id) on delete cascade);
create table if not exists public.scores (
  id text primary key, trip_id text not null, round_id text not null, player_id text not null, hole int not null check (hole between 1 and 18), gross int check (gross between 1 and 20), picked_up boolean not null default false,
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, unique (round_id, player_id, hole),
  foreign key (trip_id, round_id) references public.rounds(trip_id, id) on delete cascade, foreign key (trip_id, player_id) references public.players(trip_id, id) on delete cascade);
create table if not exists public.competitions (
  id text primary key, trip_id text not null references public.trips(id) on delete cascade, type text not null, name text not null, description text not null default '', buyin_cents int not null check (buyin_cents between 0 and 10000000),
  scope text not null check (scope in ('trip','round')), round_ids text[] not null default '{}', config jsonb not null default '{}', locked boolean not null default false, sort int not null default 0,
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, unique (trip_id, id));
create table if not exists public.entries (
  id text primary key, trip_id text not null, comp_id text not null, scope text not null, player_id text not null, active boolean not null default true, paid_cents int not null default 0 check (paid_cents >= 0),
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, unique (comp_id, scope, player_id),
  foreign key (trip_id, comp_id) references public.competitions(trip_id, id) on delete cascade, foreign key (trip_id, player_id) references public.players(trip_id, id) on delete cascade);
create table if not exists public.ctp_marks (
  id text primary key, trip_id text not null, comp_id text not null, round_id text not null, hole int not null check (hole between 1 and 18), player_id text not null, inches int check (inches between 0 and 3600), on_green boolean not null default false, photo_id text, club text, yards int check (yards between 1 and 700), note text not null default '' check (length(note) <= 140), how text check (how in ('photo','putter','steps','tape')), marked_at timestamptz not null default now(),
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, unique (comp_id, round_id, hole, player_id),
  foreign key (trip_id, comp_id) references public.competitions(trip_id, id) on delete cascade, foreign key (trip_id, round_id) references public.rounds(trip_id, id) on delete cascade, foreign key (trip_id, player_id) references public.players(trip_id, id) on delete cascade);
create table if not exists public.results (
  id text primary key, trip_id text not null, comp_id text not null, scope text not null, payouts jsonb not null default '{}', pool_cents int not null, is_final boolean not null default false, note text not null default '',
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, unique (comp_id, scope), foreign key (trip_id, comp_id) references public.competitions(trip_id, id) on delete cascade);
create table if not exists public.payments (
  id text primary key, trip_id text not null references public.trips(id) on delete cascade, kind text not null check (kind in ('payout','settle')), comp_id text, scope text, from_id text, to_id text, amount_cents int not null check (amount_cents > 0), note text not null default '', is_void boolean not null default false, at timestamptz not null default now(),
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false);
create table if not exists public.expenses (
  id text primary key, trip_id text not null references public.trips(id) on delete cascade, title text not null, category text not null default 'other', paid_by text not null, amount_cents int not null check (amount_cents > 0), split text[] not null, at timestamptz not null default now(), is_void boolean not null default false,
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, foreign key (trip_id, paid_by) references public.players(trip_id, id));
create table if not exists public.photos (
  id text primary key, trip_id text not null references public.trips(id) on delete cascade, data text not null check (length(data) < 600000 and data like 'data:image/%'),
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false);
create table if not exists public.audit_log (
  id text primary key default gen_random_uuid()::text, trip_id text not null references public.trips(id) on delete cascade, at timestamptz not null default clock_timestamp(), by_name text not null default '', entity text not null, entity_id text not null, action text not null, before jsonb, after jsonb,
  version int not null default 1, updated_at timestamptz not null default clock_timestamp(), updated_by uuid, deleted boolean not null default false);

-- Added with the feed, badges and scorekeepers
alter table public.groups add column if not exists scorekeeper_id text;
alter table public.scores add column if not exists putts int check (putts between 0 and 12), add column if not exists water int check (water between 0 and 9), add column if not exists path int check (path between 0 and 9), add column if not exists scored_at timestamptz;
-- Finished trips, frozen for good: they can be added, never changed.
create table if not exists public.archives (
  id text primary key, trip_id text not null references public.trips(id) on delete cascade, saved_at timestamptz not null default now(), summary jsonb not null,
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false);
-- Two people can never be the same Golffella on one trip.
create unique index if not exists one_of_each_character on public.players (trip_id, avatar) where active and not deleted and avatar <> 'mystery' and avatar not like 'photo:%';

-- Who is signed in to which trip, as which player. One player can use several phones.
create table if not exists public.trip_members (
  trip_id text not null references public.trips(id) on delete cascade, user_id uuid not null, player_id text not null, created_at timestamptz not null default now(), primary key (trip_id, user_id),
  foreign key (trip_id, player_id) references public.players(trip_id, id) on delete cascade);
-- Never readable from the app.
create table if not exists public.player_pins (player_id text primary key references public.players(id) on delete cascade, pin_hash text not null, fails int not null default 0, locked_until timestamptz);
create table if not exists public.join_attempts (user_id uuid not null, at timestamptz not null default now());
create index if not exists join_attempts_i on public.join_attempts (user_id, at);

-- ---------- who may do what ----------
create or replace function public.my_player(t text) returns text language sql stable security definer set search_path = '' as $$
  select m.player_id from public.trip_members m join public.players p on p.id = m.player_id where m.trip_id = t and m.user_id = (select auth.uid()) and p.active and not p.deleted $$;
create or replace function public.is_member(t text) returns boolean language sql stable security definer set search_path = '' as $$ select public.my_player(t) is not null $$;
create or replace function public.is_admin(t text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.players p where p.id = public.my_player(t) and p.role = 'admin') $$;
create or replace function public.can_score(t text, r text, p text) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin(t) or p = public.my_player(t) or exists (
    select 1 from public.trips tr join public.round_players a on a.round_id = r and a.player_id = public.my_player(t) and not a.deleted
      join public.round_players b on b.round_id = r and b.player_id = p and not b.deleted and b.group_no = a.group_no
    where tr.id = t and (coalesce(tr.settings->>'scoring','keeper') = 'group' or (coalesce(tr.settings->>'scoring','keeper') = 'keeper'
      and coalesce((select g.scorekeeper_id from public.groups g where g.round_id = r and g.no = a.group_no and not g.deleted limit 1), a.player_id) = a.player_id))) $$;

-- ---------- every change: version number, server time, who ----------
create or replace function public.touch() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id or new.trip_id <> old.trip_id then raise exception 'That cannot be moved'; end if;
    new.version := old.version + 1;
  else new.version := 1; end if;
  new.updated_at := clock_timestamp(); new.updated_by := auth.uid(); return new;
end $$;

-- ---------- rules the app also follows, enforced here ----------
create or replace function public.guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare n jsonb := to_jsonb(new); o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end; adm boolean := public.is_admin(new.trip_id);
begin
  if auth.uid() is null then return new; end if; -- SQL editor
  if current_setting('app.joining', true) = 'yes' then return new; end if;
  if tg_table_name in ('scores','ctp_marks') then
    if exists (select 1 from public.rounds r where r.id = n->>'round_id' and r.status = 'locked') then raise exception 'This round is locked'; end if;
    if tg_op = 'UPDATE' and (n->>'round_id' <> o->>'round_id' or n->>'player_id' <> o->>'player_id' or n->>'hole' <> o->>'hole') then raise exception 'That cannot be moved'; end if;
  elsif tg_table_name = 'players' and not adm then
    if n->>'role' <> o->>'role' or n->'active' <> o->'active' or n->'hcp_locked' <> o->'hcp_locked' or n->'deleted' <> o->'deleted' or n->'sort' <> o->'sort' then raise exception 'Only a trip admin can change that'; end if;
    if n->>'avatar' <> o->>'avatar' and o->>'avatar' <> 'mystery' and o->>'avatar' not like 'photo:%' and n->>'avatar' not like 'photo:%' then raise exception 'Ask a trip admin to switch characters'; end if;
    if (o->>'hcp_locked')::boolean and n->'handicap_index' is distinct from o->'handicap_index' then raise exception 'Handicaps are locked for this trip'; end if;
  elsif tg_table_name = 'round_players' then
    if exists (select 1 from public.rounds r where r.id = n->>'round_id' and r.status = 'locked') and tg_op = 'UPDATE' and (n->>'tee_id' <> o->>'tee_id' or n->>'group_no' <> o->>'group_no') then raise exception 'This round is locked'; end if;
    if not adm and (n->>'group_no' <> o->>'group_no' or n->'locked_index' is distinct from o->'locked_index' or n->'approved_by' is distinct from o->'approved_by' or n->'deleted' <> o->'deleted' or n->>'round_id' <> o->>'round_id' or n->>'player_id' <> o->>'player_id') then raise exception 'Only a trip admin can change that'; end if;
    if not adm and n->>'tee_id' <> o->>'tee_id' and exists (select 1 from public.players p where p.id = n->>'player_id' and p.hcp_locked) then raise exception 'Handicaps are locked for this trip'; end if;
  elsif tg_table_name = 'competitions' and tg_op = 'UPDATE' then
    if (o->>'locked')::boolean and (n->>'locked')::boolean and (n->'buyin_cents' <> o->'buyin_cents' or (n->'config') - 'pin_holes' - 'hole_prizes' <> (o->'config') - 'pin_holes' - 'hole_prizes' or n->'scope' <> o->'scope' or n->'round_ids' <> o->'round_ids' or n->'type' <> o->'type') then raise exception 'Unlock this game before changing it'; end if;
    -- closest to the pin holes and prizes can still be picked on a locked game, for rounds that are not paid out
    if (o->>'locked')::boolean and exists (select 1 from public.results r where r.comp_id = new.id and r.is_final and not r.deleted and (
      r.scope = 'trip' and (n->'config'->'pin_holes' is distinct from o->'config'->'pin_holes' or n->'config'->'hole_prizes' is distinct from o->'config'->'hole_prizes')
      or n->'config'->'pin_holes'->r.scope is distinct from o->'config'->'pin_holes'->r.scope
      or (select jsonb_object_agg(k, v) from jsonb_each(coalesce(n->'config'->'hole_prizes','{}')) as e(k,v) where starts_with(k, r.scope || ':')) is distinct from (select jsonb_object_agg(k, v) from jsonb_each(coalesce(o->'config'->'hole_prizes','{}')) as e(k,v) where starts_with(k, r.scope || ':')))) then raise exception 'Payouts are final. Reopen them first'; end if;
    if (o->>'locked')::boolean and not (n->>'locked')::boolean and exists (select 1 from public.results r where r.comp_id = new.id and r.is_final and not r.deleted) then raise exception 'Payouts are final. Reopen them first'; end if;
  elsif tg_table_name = 'entries' and tg_op = 'UPDATE' then
    if n->'active' <> o->'active' and exists (select 1 from public.competitions c where c.id = n->>'comp_id' and c.locked) then raise exception 'Unlock this game before changing who is in'; end if;
  elsif tg_table_name = 'rounds' and tg_op = 'UPDATE' then
    if n->>'status' <> o->>'status' and exists (select 1 from public.trips t where t.id = new.trip_id and t.settings->>'finished_at' is not null) then raise exception 'This trip is finished. Reopen the trip first'; end if;
    if o->>'status' = 'locked' and n->>'status' = 'open' then
      if exists (select 1 from public.results r join public.competitions c on c.id = r.comp_id where r.is_final and not r.deleted and not c.deleted and (r.scope = new.id or (r.scope = 'trip' and new.id = any (c.round_ids)))) then raise exception 'Payouts for this round are final. Reopen them first'; end if;
      if length(trim(coalesce(n->>'status_reason',''))) = 0 then raise exception 'Say why the round is being reopened'; end if;
    end if;
  elsif tg_table_name = 'results' then
    if (n->>'is_final')::boolean and coalesce((select sum(v::int) from jsonb_each_text(n->'payouts') as e(k,v)),0) <> (n->>'pool_cents')::int then raise exception 'Payouts do not match the pot'; end if;
  end if;
  return new;
end $$;

create or replace function public.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) - '{version,updated_at,updated_by}'::text[] end; n jsonb := to_jsonb(new) - '{version,updated_at,updated_by}'::text[];
begin
  if o is not distinct from n then return null; end if;
  if tg_op = 'INSERT' and tg_table_name in ('entries','round_players','rounds','players','competitions') then return null; end if;
  insert into public.audit_log (trip_id, by_name, entity, entity_id, action, before, after, updated_by)
  values (new.trip_id, coalesce((select p.name from public.players p where p.id = public.my_player(new.trip_id)), ''), tg_table_name, new.id, lower(tg_op), o, n, auth.uid());
  return null;
end $$;

-- ---------- turn on row-level security everywhere ----------
do $$ declare t text; begin
  foreach t in array array['trips','players','courses','rounds','groups','round_players','scores','competitions','entries','ctp_marks','results','payments','expenses','photos','archives','audit_log','trip_members','player_pins','join_attempts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
  foreach t in array array['trips','players','courses','rounds','groups','round_players','scores','competitions','entries','ctp_marks','results','payments','expenses','photos'] loop
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('drop trigger if exists a_guard on public.%I', t);
    execute format('create trigger a_guard before insert or update on public.%I for each row execute function public.guard()', t);
    execute format('drop trigger if exists b_touch on public.%I', t);
    execute format('create trigger b_touch before insert or update on public.%I for each row execute function public.touch()', t);
    execute format('drop policy if exists read_own_trips on public.%I', t);
    execute format('create policy read_own_trips on public.%I for select to authenticated using (public.is_member(trip_id))', t);
    execute format('create index if not exists %I on public.%I (trip_id, updated_at)', t || '_sync', t);
  end loop;
  execute 'grant select, insert on public.archives to authenticated';
  execute 'drop trigger if exists b_touch on public.archives'; execute 'create trigger b_touch before insert on public.archives for each row execute function public.touch()';
  execute 'drop policy if exists read_own_trips on public.archives'; execute 'create policy read_own_trips on public.archives for select to authenticated using (public.is_member(trip_id))';
  execute 'drop policy if exists admin_add on public.archives'; execute 'create policy admin_add on public.archives for insert to authenticated with check (public.is_admin(trip_id))';
  execute 'create index if not exists archives_sync on public.archives (trip_id, updated_at)';
  foreach t in array array['players','courses','rounds','groups','round_players','competitions','entries','results','payments','expenses'] loop
    execute format('drop policy if exists admin_add on public.%I', t);
    execute format('create policy admin_add on public.%I for insert to authenticated with check (public.is_admin(trip_id))', t);
    execute format('drop policy if exists admin_edit on public.%I', t);
    execute format('create policy admin_edit on public.%I for update to authenticated using (public.is_admin(trip_id)) with check (public.is_admin(trip_id))', t);
  end loop;
  foreach t in array array['trips','players','rounds','round_players','scores','competitions','entries','ctp_marks','results','payments','expenses'] loop
    execute format('drop trigger if exists c_audit on public.%I', t);
    execute format('create trigger c_audit after insert or update on public.%I for each row execute function public.audit()', t);
  end loop;
end $$;
grant select on public.audit_log to authenticated;
grant select on public.trip_members to authenticated;
drop policy if exists read_own_trips on public.audit_log;
create policy read_own_trips on public.audit_log for select to authenticated using (public.is_member(trip_id));
drop policy if exists read_self on public.trip_members;
create policy read_self on public.trip_members for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists admin_edit on public.trips;
create policy admin_edit on public.trips for update to authenticated using (public.is_admin(id)) with check (public.is_admin(id));
drop policy if exists edit_self on public.players;
create policy edit_self on public.players for update to authenticated using (id = public.my_player(trip_id)) with check (id = public.my_player(trip_id));
drop policy if exists edit_self on public.round_players;
create policy edit_self on public.round_players for update to authenticated using (player_id = public.my_player(trip_id)) with check (player_id = public.my_player(trip_id));
drop policy if exists score_add on public.scores;
create policy score_add on public.scores for insert to authenticated with check (public.is_member(trip_id) and public.can_score(trip_id, round_id, player_id));
drop policy if exists score_edit on public.scores;
create policy score_edit on public.scores for update to authenticated using (public.can_score(trip_id, round_id, player_id)) with check (public.can_score(trip_id, round_id, player_id));
drop policy if exists mark_add on public.ctp_marks;
create policy mark_add on public.ctp_marks for insert to authenticated with check (public.is_member(trip_id) and public.can_score(trip_id, round_id, player_id));
drop policy if exists mark_edit on public.ctp_marks;
create policy mark_edit on public.ctp_marks for update to authenticated using (public.can_score(trip_id, round_id, player_id)) with check (public.can_score(trip_id, round_id, player_id));
drop policy if exists settle_add on public.payments;
create policy settle_add on public.payments for insert to authenticated with check (kind = 'settle' and public.my_player(trip_id) in (from_id, to_id));
drop policy if exists expense_add on public.expenses;
create policy expense_add on public.expenses for insert to authenticated with check (paid_by = public.my_player(trip_id));
drop policy if exists expense_edit on public.expenses;
create policy expense_edit on public.expenses for update to authenticated using (paid_by = public.my_player(trip_id)) with check (paid_by = public.my_player(trip_id));
drop policy if exists photo_add on public.photos;
create policy photo_add on public.photos for insert to authenticated with check (public.is_member(trip_id));

-- ---------- starting and joining a trip ----------
create or replace function public.make_code(n int) returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + get_byte(extensions.gen_random_bytes(1), 0) % 31, 1), '') from generate_series(1, n) $$;

create or replace function public.create_trip(p_trip jsonb, p_admin jsonb, p_pin text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); t text := p_trip->>'id'; code text; tok text := public.make_code(20);
begin
  if u is null then return jsonb_build_object('error','Sign in first'); end if;
  if p_pin !~ '^\d{4,8}$' then return jsonb_build_object('error','PIN needs 4 to 8 digits'); end if;
  if (select count(*) from public.trip_members where user_id = u) > 20 then return jsonb_build_object('error','Too many trips'); end if;
  if exists (select 1 from public.trips where id = t) then return jsonb_build_object('error','That trip is already live'); end if;
  loop code := public.make_code(6); exit when not exists (select 1 from public.trips where join_code = code); end loop;
  perform set_config('app.joining','yes',true);
  insert into public.trips (id,trip_id,name,destination,start_date,end_date,cover,join_code,invite_token,settings)
    values (t,t,p_trip->>'name',coalesce(p_trip->>'destination',''),(p_trip->>'start_date')::date,(p_trip->>'end_date')::date,p_trip->>'cover',code,tok,coalesce(p_trip->'settings','{}'));
  insert into public.players (id,trip_id,name,nickname,avatar,handicap_index,role,sort)
    values (p_admin->>'id',t,p_admin->>'name',coalesce(p_admin->>'nickname',''),coalesce(p_admin->>'avatar','mystery'),(p_admin->>'handicap_index')::numeric,'admin',coalesce((p_admin->>'sort')::int,0));
  insert into public.trip_members (trip_id,user_id,player_id) values (t,u,p_admin->>'id');
  insert into public.player_pins (player_id,pin_hash) values (p_admin->>'id', extensions.crypt(p_pin, extensions.gen_salt('bf')));
  perform set_config('app.joining','',true);
  return jsonb_build_object('trip_id',t,'player_id',p_admin->>'id','join_code',code,'invite_token',tok);
end $$;

create or replace function public.find_trip(p_code text) returns public.trips language plpgsql security definer set search_path = '' as $$
declare tr public.trips; u uuid := auth.uid(); begin
  delete from public.join_attempts where at < now() - interval '1 day';
  if u is null or (select count(*) from public.join_attempts where user_id = u and at > now() - interval '10 minutes') >= 10 then return null; end if;
  select * into tr from public.trips where (join_code = upper(trim(p_code)) or invite_token = upper(trim(p_code))) and not deleted;
  if tr.id is null then insert into public.join_attempts (user_id) values (u); end if;
  return tr;
end $$;
revoke all on function public.find_trip(text) from public, anon, authenticated;

create or replace function public.peek_trip(p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare tr public.trips := public.find_trip(p_code); begin
  if tr.id is null then return jsonb_build_object('error','No trip matches that code. Check it and try again, or wait 10 minutes if you have tried a lot.'); end if;
  return jsonb_build_object('trip', jsonb_build_object('name',tr.name,'destination',tr.destination,'start_date',tr.start_date,'end_date',tr.end_date,'cover',case when tr.cover like 'art/%' then tr.cover end),
    'allow_self_join', coalesce((tr.settings->>'allow_self_join')::boolean, true),
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'nickname',p.nickname,'avatar',case when p.avatar like 'photo:%' then 'mystery' else p.avatar end,'claimed', exists (select 1 from public.player_pins k where k.player_id = p.id)) order by p.sort),'[]') from public.players p where p.trip_id = tr.id and p.active and not p.deleted));
end $$;

drop function if exists public.join_trip(text,text,text,text);
create or replace function public.join_trip(p_code text, p_player_id text, p_name text, p_pin text, p_avatar text default 'mystery') returns jsonb language plpgsql security definer set search_path = '' as $$
declare tr public.trips := public.find_trip(p_code); u uuid := auth.uid(); pid text; k public.player_pins; begin
  if tr.id is null then return jsonb_build_object('error','No trip matches that code.'); end if;
  if p_pin !~ '^\d{4,8}$' then return jsonb_build_object('error','PIN needs 4 to 8 digits'); end if;
  if p_player_id is not null then
    select id into pid from public.players where id = p_player_id and trip_id = tr.id and active and not deleted for update;
    if pid is null then return jsonb_build_object('error','That player is not on this trip.'); end if;
    select * into k from public.player_pins where player_id = pid;
    if k.player_id is null then insert into public.player_pins (player_id,pin_hash) values (pid, extensions.crypt(p_pin, extensions.gen_salt('bf')));
    elsif k.locked_until > now() then return jsonb_build_object('error','Too many wrong PINs. Wait 15 minutes, or ask the trip admin to reset it.');
    elsif k.pin_hash <> extensions.crypt(p_pin, k.pin_hash) then
      update public.player_pins set fails = case when fails >= 4 then 0 else fails + 1 end, locked_until = case when fails >= 4 then now() + interval '15 minutes' end where player_id = pid;
      return jsonb_build_object('error','Wrong PIN. Someone already joined as this player; the trip admin can reset the PIN.');
    else update public.player_pins set fails = 0, locked_until = null where player_id = pid; end if;
  else
    if not coalesce((tr.settings->>'allow_self_join')::boolean, true) then return jsonb_build_object('error','Ask the trip admin to add you.'); end if;
    if length(trim(coalesce(p_name,''))) not between 1 and 60 then return jsonb_build_object('error','Enter your name'); end if;
    if (select count(*) from public.players where trip_id = tr.id) >= 60 then return jsonb_build_object('error','This trip is full'); end if;
    pid := gen_random_uuid()::text;
    perform set_config('app.joining','yes',true);
    if coalesce(p_avatar,'') !~ '^[a-z0-9-]{1,40}$' then p_avatar := 'mystery'; end if;
    if p_avatar <> 'mystery' and exists (select 1 from public.players where trip_id = tr.id and avatar = p_avatar and active and not deleted) then return jsonb_build_object('error','Someone already has that character. Pick another.'); end if;
    insert into public.players (id,trip_id,name,avatar,sort) values (pid, tr.id, trim(p_name), p_avatar, (select coalesce(max(sort),0)+1 from public.players where trip_id = tr.id));
    perform set_config('app.joining','',true);
    insert into public.player_pins (player_id,pin_hash) values (pid, extensions.crypt(p_pin, extensions.gen_salt('bf')));
  end if;
  insert into public.trip_members (trip_id,user_id,player_id) values (tr.id,u,pid) on conflict (trip_id,user_id) do update set player_id = excluded.player_id;
  return jsonb_build_object('trip_id',tr.id,'player_id',pid);
end $$;

-- Lost PIN or lost phone: signs that player out everywhere and lets them pick a new PIN.
create or replace function public.reset_player(p_trip text, p_player text) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin(p_trip) then return jsonb_build_object('error','Only a trip admin can do that'); end if;
  if p_player = public.my_player(p_trip) then return jsonb_build_object('error','You cannot reset yourself'); end if;
  delete from public.player_pins k using public.players p where p.id = k.player_id and p.id = p_player and p.trip_id = p_trip;
  delete from public.trip_members where trip_id = p_trip and player_id = p_player; return jsonb_build_object('ok',true);
end $$;
create or replace function public.new_invite(p_trip text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c text; k text := public.make_code(20); begin
  if not public.is_admin(p_trip) then return jsonb_build_object('error','Only a trip admin can do that'); end if;
  loop c := public.make_code(6); exit when not exists (select 1 from public.trips where join_code = c); end loop;
  update public.trips set join_code = c, invite_token = k where id = p_trip; return jsonb_build_object('join_code',c,'invite_token',k);
end $$;

revoke all on function public.create_trip(jsonb,jsonb,text), public.peek_trip(text), public.join_trip(text,text,text,text,text), public.reset_player(text,text), public.new_invite(text), public.make_code(int), public.my_player(text), public.is_member(text), public.is_admin(text), public.can_score(text,text,text), public.guard(), public.touch(), public.audit() from public, anon;
grant execute on function public.create_trip(jsonb,jsonb,text), public.peek_trip(text), public.join_trip(text,text,text,text,text), public.reset_player(text,text), public.new_invite(text), public.my_player(text), public.is_member(text), public.is_admin(text), public.can_score(text,text,text) to authenticated;

-- ---------- live updates ----------
-- ---------- GPS: recorded shots, club distances, map fixes, live locations ----------
create table if not exists public.shots (
  id text primary key, trip_id text not null, round_id text not null, player_id text not null, hole int not null check (hole between 1 and 18), club text not null check (length(club) <= 4), from_at jsonb not null, to_at jsonb not null, yards numeric not null check (yards between 0 and 700), lie text not null default '', target jsonb, hit_at timestamptz not null default now(),
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false,
  foreign key (trip_id, round_id) references public.rounds(trip_id, id) on delete cascade, foreign key (trip_id, player_id) references public.players(trip_id, id) on delete cascade);
create table if not exists public.bags (
  id text primary key, trip_id text not null, player_id text not null unique, clubs jsonb not null default '{}', spots jsonb not null default '[]',
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false, foreign key (trip_id, player_id) references public.players(trip_id, id) on delete cascade);
create table if not exists public.maps (
  id text primary key, trip_id text not null references public.trips(id) on delete cascade, course text not null, edits jsonb not null default '{}',
  version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid, deleted boolean not null default false);
-- One row per golfer who chose to share. Never kept as history: it is overwritten, and wiped when the round is locked.
create table if not exists public.locations (
  player_id text primary key, trip_id text not null, round_id text not null, lat double precision not null check (lat between -90 and 90), lon double precision not null check (lon between -180 and 180), acc real, heading real, motion text not null default 'still', hole int, at timestamptz not null default now(),
  foreign key (trip_id, round_id) references public.rounds(trip_id, id) on delete cascade, foreign key (trip_id, player_id) references public.players(trip_id, id) on delete cascade);
create or replace function public.locate() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.rounds r where r.id = new.round_id and r.status = 'locked') then raise exception 'This round is over'; end if;
  new.at := clock_timestamp(); return new;
end $$;
create or replace function public.stop_locating() returns trigger language plpgsql security definer set search_path = '' as $$
begin if new.status = 'locked' and old.status <> 'locked' then delete from public.locations where round_id = new.id; end if; return null; end $$;
do $$ declare t text; begin
  foreach t in array array['shots','bags','maps'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon, authenticated', t); execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('drop trigger if exists b_touch on public.%I', t); execute format('create trigger b_touch before insert or update on public.%I for each row execute function public.touch()', t);
    execute format('drop policy if exists read_own_trips on public.%I', t); execute format('create policy read_own_trips on public.%I for select to authenticated using (public.is_member(trip_id))', t);
    execute format('create index if not exists %I on public.%I (trip_id, updated_at)', t || '_sync', t);
  end loop;
  foreach t in array array['shots','bags'] loop
    execute format('drop policy if exists mine_add on public.%I', t); execute format('create policy mine_add on public.%I for insert to authenticated with check (player_id = public.my_player(trip_id))', t);
    execute format('drop policy if exists mine_edit on public.%I', t); execute format('create policy mine_edit on public.%I for update to authenticated using (player_id = public.my_player(trip_id)) with check (player_id = public.my_player(trip_id))', t);
  end loop;
end $$;
drop policy if exists admin_add on public.maps; create policy admin_add on public.maps for insert to authenticated with check (public.is_admin(trip_id));
drop policy if exists admin_edit on public.maps; create policy admin_edit on public.maps for update to authenticated using (public.is_admin(trip_id)) with check (public.is_admin(trip_id));
alter table public.locations enable row level security; revoke all on public.locations from anon, authenticated; grant select, insert, update, delete on public.locations to authenticated;
drop trigger if exists a_locate on public.locations; create trigger a_locate before insert or update on public.locations for each row execute function public.locate();
drop trigger if exists d_stop_locating on public.rounds; create trigger d_stop_locating after update on public.rounds for each row execute function public.stop_locating();
drop policy if exists see on public.locations; create policy see on public.locations for select to authenticated using (public.is_member(trip_id) and at > now() - interval '8 hours');
drop policy if exists mine_add on public.locations; create policy mine_add on public.locations for insert to authenticated with check (player_id = public.my_player(trip_id));
drop policy if exists mine_edit on public.locations; create policy mine_edit on public.locations for update to authenticated using (player_id = public.my_player(trip_id)) with check (player_id = public.my_player(trip_id));
drop policy if exists mine_gone on public.locations; create policy mine_gone on public.locations for delete to authenticated using (player_id = public.my_player(trip_id));
revoke all on function public.locate() from public, anon, authenticated; revoke all on function public.stop_locating() from public, anon, authenticated;

do $$ declare t text; begin
  foreach t in array array['trips','players','courses','rounds','groups','round_players','scores','competitions','entries','ctp_marks','results','payments','expenses','archives','audit_log','shots','bags','maps','locations'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t); exception when duplicate_object then null; end;
  end loop;
end $$;
