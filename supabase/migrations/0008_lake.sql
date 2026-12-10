-- 0008_lake.sql: the gift pile under the tree, one per edition (fishing.md "Supabase", build-lake.md, FEATURES §2.12).
-- The beta's objects in public, then the same again in live (0003): function bodies match line for line.
--
-- lake_gifts: at most 120 gifts, one row per slot (0..119), written only by catch_gift. Anyone may see the pile but
-- not whose account caught what: as in leaderboard() (0001), no player's auth.users id is handed out, so user_id is
-- left out of the column grants and out of catch_gift's answer. Clients tell their own gifts by username, which is
-- unique and which the profile-follow trigger and each catch keep current.
-- lake_stats: one row per player, for catch_gift's limits and the follow's throttle. No client reads it.
--
-- catch_gift(p_wrap, p_quality, p_hole, p_avoid) puts the caller's catch under the tree and answers
-- { gift, replaced, count }, the gifts as rows without user_id. What a direct call can do, even in a loop:
--   - One catch per cast: a player's catches are at least 6 s apart. That is about the fastest a real cast goes
--     round: the card, the drop to the shallowest glint, the shortest wait and the reel take about 5.5 s at best
--     (sim.ts TUNING). The client already waits to space its calls 6.25 s apart (session.ts). The check runs under
--     the caller's row lock, so parallel calls queue and then fail it (RATE_LIMITED).
--   - At most 300 catches per player per New York day (DAILY_LIMIT): about an hour and a half of nonstop sharp
--     fishing (fish-sim: about 200 gifts an hour).
--   - Only known values: one of the 11 holes in holes.ts, a wrap in 0..47, a quality in 0..2, and p_avoid with at most
--     16 slots in 0..119 (BAD_CATCH). Nothing takes JSON in, so json_bytes has nothing to measure.
--   - Golden is rolled here, at most 12 under the tree and 3 per player, so a client claiming a perfect reel every
--     time gains little.
--   - NOT_RELEASED before the edition's Day 1 (current_day() is 0 until then).
-- A catch takes the lowest free slot outside p_avoid (slots near an unsolved hide by the tree, build-lake.md 10c).
-- Failing that (the pile is full, or every free slot is avoided), it takes the place of the oldest gift of whoever has
-- the most, on the whole pile (lakePile.ts chooseSlot): p_avoid keeps free slots free, but never picks which gift goes.
--
-- lake_follow_me() catches up a profile follow that the throttle skipped (below): the caller's gifts take their
-- profile's name and ribbon, at most once every 10 s as with the follow, and only gifts out of date are written. The
-- client calls it about 11 s after the player's own name or coat changes, and once when the pile first loads for a
-- signed-in player (supabaseLake.ts). It answers 0, or while the throttle is shut the milliseconds until it opens,
-- for the client's one retry. Its one refusal is NOT_SIGNED_IN.
--
-- Realtime: the pile's changes reach players through postgres_changes on the private channel kernel.topic('lake'):
-- 'lake' in the beta, 'live:lake' in the real event. Players with a profile may join it. Signed-out visitors read
-- the pile once and follow no changes.
-- A season reset is an admin's `truncate lake_gifts, lake_stats` in the edition's schema.

-- Testers may be playing the beta while this applies. `create policy` holds realtime.messages and the triggers hold
-- profiles until commit, so give up after 5 s of waiting for any lock instead of queueing behind another session
-- (as 0003 and 0009 do); nothing is applied then, and it can simply run again.
set local lock_timeout = '5s';

-- ---------------------------------------------------------------------------
-- The beta (public)
-- ---------------------------------------------------------------------------
create table public.lake_gifts (
  slot       smallint primary key check (slot between 0 and 119),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  username   text not null,
  coat       text not null check (coat ~ '^#[0-9a-f]{6}$'),
  wrap       smallint not null check (wrap between 0 and 47),
  golden     boolean not null default false,
  hole       text not null check (hole in ('poi-1', 'poi-2', 'poi-3', 'long-1', 'long-2', 'long-3', 'long-4', 'long-5', 'tarn-1', 'tarn-2', 'tarn-3')),
  caught_at  timestamptz not null default now()
);
alter table public.lake_gifts enable row level security;
create policy "anyone can see the pile" on public.lake_gifts for select to anon, authenticated using (true);
revoke all on public.lake_gifts from anon, authenticated;
grant select (slot, username, coat, wrap, golden, hole, caught_at) on public.lake_gifts to anon, authenticated;

create table public.lake_stats (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  gifts      int not null default 0,
  golden     int not null default 0,
  -- the New York calendar day day_gifts counts, for DAILY_LIMIT
  day        date,
  day_gifts  int not null default 0,
  last_at    timestamptz,
  -- when lake_follow_profile last rewrote this player's gifts: at most once every 10 s
  followed_at timestamptz
);
alter table public.lake_stats enable row level security;
revoke all on public.lake_stats from anon, authenticated;

create function public.catch_gift(p_wrap int, p_quality int, p_hole text, p_avoid smallint[]) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid    uuid := auth.uid();
  v_today  date := (now() at time zone 'America/New_York')::date;
  v_prof   public.profiles;
  v_stats  lake_stats;
  v_coat   text;
  v_slot   int;
  v_old    lake_gifts;
  v_new    lake_gifts;
  v_golden boolean := false;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if current_day() < 1 then raise exception 'NOT_RELEASED'; end if;
  if p_wrap is null or p_wrap not between 0 and 47
     or p_quality is null or p_quality not between 0 and 2
     or p_hole is null or p_hole not in ('poi-1', 'poi-2', 'poi-3', 'long-1', 'long-2', 'long-3', 'long-4', 'long-5', 'tarn-1', 'tarn-2', 'tarn-3')
     or p_avoid is null or array_ndims(p_avoid) > 1 or cardinality(p_avoid) > 16
     or exists (select 1 from unnest(p_avoid) a where a is null or a not between 0 and 119) then
    raise exception 'BAD_CATCH';
  end if;
  -- for share, so no profile save slips between this read and the insert: one under way finishes first and is what's
  -- read here; one that comes later waits for this catch, so the new gift is there for its follow
  select * into v_prof from public.profiles where id = v_uid for share;
  if not found then raise exception 'NO_PROFILE'; end if;

  -- the caller's row, locked before the limits are checked, so parallel calls queue here and then fail them
  insert into lake_stats (user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into v_stats from lake_stats where user_id = v_uid for update;
  if v_stats.last_at > now() - interval '6 seconds' then raise exception 'RATE_LIMITED'; end if;
  if v_stats.day = v_today and v_stats.day_gifts >= 300 then raise exception 'DAILY_LIMIT'; end if;

  -- one catch at a time in this edition, so two never pick the same slot
  perform pg_advisory_xact_lock(hashtext(current_schema() || '.lake_gifts'));

  v_coat := case when v_prof.avatar ->> 'coat' ~ '^#[0-9a-fA-F]{6}$' then lower(v_prof.avatar ->> 'coat') else '#c8324a' end;
  -- golden odds by reel quality, doubled at the tarn; counted before the catch lands
  -- (the case in parentheses: an if's condition otherwise ends at the case's first then)
  if random() < (array[0.03, 0.06, 0.12])[p_quality + 1] * (case when p_hole like 'tarn-%' then 2 else 1 end)
     and (select count(*) from lake_gifts where golden) < 12
     and (select count(*) from lake_gifts where golden and user_id = v_uid) < 3 then
    v_golden := true;
  end if;

  -- the lowest free slot outside p_avoid
  select s into v_slot from generate_series(0, 119) s
   where s <> all (p_avoid) and not exists (select 1 from lake_gifts g where g.slot = s)
   order by s limit 1;
  if v_slot is null then
    -- none (full, or every free slot avoided): the oldest gift of whoever has the most, on the whole pile, so that no
    -- p_avoid can pick which gift goes (ties: whose oldest gift is oldest, then the lower id; ties between gifts: the
    -- lower slot). Locked as it's read, so a follow renaming it meanwhile is waited for, and the answer has its new name
    select g.* into v_old
      from lake_gifts g
      join (select user_id, count(*) as n, min(caught_at) as oldest from lake_gifts group by user_id) u using (user_id)
     order by u.n desc, u.oldest, g.user_id, g.caught_at, g.slot
     limit 1
       for update of g;
    v_slot := v_old.slot;
  end if;
  if v_slot is null then raise exception 'BAD_CATCH'; end if;

  insert into lake_gifts (slot, user_id, username, coat, wrap, golden, hole, caught_at)
  values (v_slot, v_uid, v_prof.username, v_coat, p_wrap, v_golden, p_hole, now())
  on conflict (slot) do update set
    user_id = excluded.user_id, username = excluded.username, coat = excluded.coat, wrap = excluded.wrap,
    golden = excluded.golden, hole = excluded.hole, caught_at = excluded.caught_at
  returning * into v_new;
  -- the caller's other gifts take this name and ribbon too, so a profile follow its 10 s throttle skipped catches up
  update lake_gifts set username = v_prof.username, coat = v_coat
   where user_id = v_uid and (username is distinct from v_prof.username::text or coat is distinct from v_coat);

  update lake_stats set
    gifts = gifts + 1,
    golden = golden + v_golden::int,
    day_gifts = case when day = v_today then day_gifts + 1 else 1 end,
    day = v_today,
    last_at = now()
  where user_id = v_uid;

  return jsonb_build_object(
    'gift', to_jsonb(v_new) - 'user_id',
    'replaced', case when v_old.slot is null then null else to_jsonb(v_old) - 'user_id' end,
    'count', (select count(*) from lake_gifts));
end $$;
revoke execute on function public.catch_gift(int, int, text, smallint[]) from public, anon;
grant execute on function public.catch_gift(int, int, text, smallint[]) to authenticated;

-- Names and ribbons on the pile follow the catcher's profile. The trigger's WHEN skips edits that change neither (a
-- case-only rename counts: usernames compare as text), so an avatar's hat sends no changes to anyone. Each rewritten
-- gift is a change every listener hears, so a player's gifts are rewritten at most once every 10 s
-- (lake_stats.followed_at): a profile saved again sooner is kept but not followed. lake_follow_me, which the client
-- calls about 11 s later, or the player's next catch brings their gifts up to date. A save that leaves every gift as
-- it is (a coat in another case, a player with no gifts) writes nothing and leaves the 10 s free. The follow never
-- raises: no profile save fails because of the lake.
create function public.lake_follow_profile() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_coat text;
begin
  v_coat := case when new.avatar ->> 'coat' ~ '^#[0-9a-fA-F]{6}$' then lower(new.avatar ->> 'coat') else '#c8324a' end;
  -- nothing out of date (a coat in another case, a player with no gifts): nothing written, and the 10 s stay free
  if not exists (select 1 from lake_gifts
                  where user_id = new.id and (username is distinct from new.username::text or coat is distinct from v_coat)) then
    return new;
  end if;
  -- at most one rewrite every 10 s: a save sooner is skipped
  insert into lake_stats (user_id, followed_at) values (new.id, now())
  on conflict (user_id) do update set followed_at = now()
   where lake_stats.followed_at is null or lake_stats.followed_at < now() - interval '10 seconds';
  if not found then return new; end if;
  update lake_gifts set username = new.username, coat = v_coat
   where user_id = new.id and (username is distinct from new.username::text or coat is distinct from v_coat);
  return new;
exception when others then
  -- a profile save never fails because of the lake: lake_follow_me or the player's next catch catches up
  raise warning 'lake_follow_profile: % (%)', sqlerrm, sqlstate;
  return new;
end $$;
revoke execute on function public.lake_follow_profile() from public, anon, authenticated;
create trigger profiles_lake_follow after update of username, avatar on public.profiles
  for each row
  when (old.username::text is distinct from new.username::text or old.avatar ->> 'coat' is distinct from new.avatar ->> 'coat')
  execute function public.lake_follow_profile();

create function public.lake_follow_me() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_prof public.profiles;
  v_coat text;
  v_wait int;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  begin
    -- the order catch_gift and the follow take: the profile, the caller's stats row, then their gifts. The profile
    -- for share, as in catch_gift: a save under way finishes first and is what's read here
    select * into v_prof from public.profiles where id = v_uid for share;
    if not found then return 0; end if;
    v_coat := case when v_prof.avatar ->> 'coat' ~ '^#[0-9a-fA-F]{6}$' then lower(v_prof.avatar ->> 'coat') else '#c8324a' end;
    -- nothing out of date: nothing written, and the throttle's 10 s stay free for the player's next save
    if not exists (select 1 from lake_gifts
                    where user_id = v_uid and (username is distinct from v_prof.username::text or coat is distinct from v_coat)) then
      return 0;
    end if;
    -- the follow's throttle, shared with it: at most one rewrite of a player's gifts every 10 s. While it's shut, the
    -- answer is the milliseconds until it opens, for the client's one retry
    insert into lake_stats (user_id, followed_at) values (v_uid, now())
    on conflict (user_id) do update set followed_at = now()
     where lake_stats.followed_at is null or lake_stats.followed_at < now() - interval '10 seconds';
    if not found then
      select greatest(1, ceil(extract(epoch from followed_at + interval '10 seconds' - now()) * 1000))::int into v_wait
        from lake_stats where user_id = v_uid;
      return v_wait;
    end if;
    update lake_gifts set username = v_prof.username, coat = v_coat
     where user_id = v_uid and (username is distinct from v_prof.username::text or coat is distinct from v_coat);
  exception when others then
    -- nothing but NOT_SIGNED_IN comes back: the next call, followed save or catch brings the gifts up to date
    raise warning 'lake_follow_me: % (%)', sqlerrm, sqlstate;
  end;
  return 0;
end $$;
revoke execute on function public.lake_follow_me() from public, anon;
grant execute on function public.lake_follow_me() to authenticated;

alter publication supabase_realtime add table public.lake_gifts;
create policy "lake: players receive pile changes" on realtime.messages for select to authenticated
  using ((select realtime.topic()) = 'lake' and exists (select 1 from public.profiles p where p.id = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- The real event (live): the same again. Supabase grants nothing in live, so only what the beta keeps is granted.
-- ---------------------------------------------------------------------------
create table live.lake_gifts (
  slot       smallint primary key check (slot between 0 and 119),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  username   text not null,
  coat       text not null check (coat ~ '^#[0-9a-f]{6}$'),
  wrap       smallint not null check (wrap between 0 and 47),
  golden     boolean not null default false,
  hole       text not null check (hole in ('poi-1', 'poi-2', 'poi-3', 'long-1', 'long-2', 'long-3', 'long-4', 'long-5', 'tarn-1', 'tarn-2', 'tarn-3')),
  caught_at  timestamptz not null default now()
);
alter table live.lake_gifts enable row level security;
create policy "anyone can see the pile" on live.lake_gifts for select to anon, authenticated using (true);
grant select (slot, username, coat, wrap, golden, hole, caught_at) on live.lake_gifts to anon, authenticated;

create table live.lake_stats (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  gifts      int not null default 0,
  golden     int not null default 0,
  -- the New York calendar day day_gifts counts, for DAILY_LIMIT
  day        date,
  day_gifts  int not null default 0,
  last_at    timestamptz,
  -- when lake_follow_profile last rewrote this player's gifts: at most once every 10 s
  followed_at timestamptz
);
alter table live.lake_stats enable row level security;

create function live.catch_gift(p_wrap int, p_quality int, p_hole text, p_avoid smallint[]) returns jsonb
language plpgsql security definer set search_path = live, pg_temp as $$
declare
  v_uid    uuid := auth.uid();
  v_today  date := (now() at time zone 'America/New_York')::date;
  v_prof   public.profiles;
  v_stats  lake_stats;
  v_coat   text;
  v_slot   int;
  v_old    lake_gifts;
  v_new    lake_gifts;
  v_golden boolean := false;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if current_day() < 1 then raise exception 'NOT_RELEASED'; end if;
  if p_wrap is null or p_wrap not between 0 and 47
     or p_quality is null or p_quality not between 0 and 2
     or p_hole is null or p_hole not in ('poi-1', 'poi-2', 'poi-3', 'long-1', 'long-2', 'long-3', 'long-4', 'long-5', 'tarn-1', 'tarn-2', 'tarn-3')
     or p_avoid is null or array_ndims(p_avoid) > 1 or cardinality(p_avoid) > 16
     or exists (select 1 from unnest(p_avoid) a where a is null or a not between 0 and 119) then
    raise exception 'BAD_CATCH';
  end if;
  -- for share, so no profile save slips between this read and the insert: one under way finishes first and is what's
  -- read here; one that comes later waits for this catch, so the new gift is there for its follow
  select * into v_prof from public.profiles where id = v_uid for share;
  if not found then raise exception 'NO_PROFILE'; end if;

  -- the caller's row, locked before the limits are checked, so parallel calls queue here and then fail them
  insert into lake_stats (user_id) values (v_uid) on conflict (user_id) do nothing;
  select * into v_stats from lake_stats where user_id = v_uid for update;
  if v_stats.last_at > now() - interval '6 seconds' then raise exception 'RATE_LIMITED'; end if;
  if v_stats.day = v_today and v_stats.day_gifts >= 300 then raise exception 'DAILY_LIMIT'; end if;

  -- one catch at a time in this edition, so two never pick the same slot
  perform pg_advisory_xact_lock(hashtext(current_schema() || '.lake_gifts'));

  v_coat := case when v_prof.avatar ->> 'coat' ~ '^#[0-9a-fA-F]{6}$' then lower(v_prof.avatar ->> 'coat') else '#c8324a' end;
  -- golden odds by reel quality, doubled at the tarn; counted before the catch lands
  -- (the case in parentheses: an if's condition otherwise ends at the case's first then)
  if random() < (array[0.03, 0.06, 0.12])[p_quality + 1] * (case when p_hole like 'tarn-%' then 2 else 1 end)
     and (select count(*) from lake_gifts where golden) < 12
     and (select count(*) from lake_gifts where golden and user_id = v_uid) < 3 then
    v_golden := true;
  end if;

  -- the lowest free slot outside p_avoid
  select s into v_slot from generate_series(0, 119) s
   where s <> all (p_avoid) and not exists (select 1 from lake_gifts g where g.slot = s)
   order by s limit 1;
  if v_slot is null then
    -- none (full, or every free slot avoided): the oldest gift of whoever has the most, on the whole pile, so that no
    -- p_avoid can pick which gift goes (ties: whose oldest gift is oldest, then the lower id; ties between gifts: the
    -- lower slot). Locked as it's read, so a follow renaming it meanwhile is waited for, and the answer has its new name
    select g.* into v_old
      from lake_gifts g
      join (select user_id, count(*) as n, min(caught_at) as oldest from lake_gifts group by user_id) u using (user_id)
     order by u.n desc, u.oldest, g.user_id, g.caught_at, g.slot
     limit 1
       for update of g;
    v_slot := v_old.slot;
  end if;
  if v_slot is null then raise exception 'BAD_CATCH'; end if;

  insert into lake_gifts (slot, user_id, username, coat, wrap, golden, hole, caught_at)
  values (v_slot, v_uid, v_prof.username, v_coat, p_wrap, v_golden, p_hole, now())
  on conflict (slot) do update set
    user_id = excluded.user_id, username = excluded.username, coat = excluded.coat, wrap = excluded.wrap,
    golden = excluded.golden, hole = excluded.hole, caught_at = excluded.caught_at
  returning * into v_new;
  -- the caller's other gifts take this name and ribbon too, so a profile follow its 10 s throttle skipped catches up
  update lake_gifts set username = v_prof.username, coat = v_coat
   where user_id = v_uid and (username is distinct from v_prof.username::text or coat is distinct from v_coat);

  update lake_stats set
    gifts = gifts + 1,
    golden = golden + v_golden::int,
    day_gifts = case when day = v_today then day_gifts + 1 else 1 end,
    day = v_today,
    last_at = now()
  where user_id = v_uid;

  return jsonb_build_object(
    'gift', to_jsonb(v_new) - 'user_id',
    'replaced', case when v_old.slot is null then null else to_jsonb(v_old) - 'user_id' end,
    'count', (select count(*) from lake_gifts));
end $$;
revoke execute on function live.catch_gift(int, int, text, smallint[]) from public, anon;
grant execute on function live.catch_gift(int, int, text, smallint[]) to authenticated;

create function live.lake_follow_profile() returns trigger
language plpgsql security definer set search_path = live, pg_temp as $$
declare
  v_coat text;
begin
  v_coat := case when new.avatar ->> 'coat' ~ '^#[0-9a-fA-F]{6}$' then lower(new.avatar ->> 'coat') else '#c8324a' end;
  -- nothing out of date (a coat in another case, a player with no gifts): nothing written, and the 10 s stay free
  if not exists (select 1 from lake_gifts
                  where user_id = new.id and (username is distinct from new.username::text or coat is distinct from v_coat)) then
    return new;
  end if;
  -- at most one rewrite every 10 s: a save sooner is skipped
  insert into lake_stats (user_id, followed_at) values (new.id, now())
  on conflict (user_id) do update set followed_at = now()
   where lake_stats.followed_at is null or lake_stats.followed_at < now() - interval '10 seconds';
  if not found then return new; end if;
  update lake_gifts set username = new.username, coat = v_coat
   where user_id = new.id and (username is distinct from new.username::text or coat is distinct from v_coat);
  return new;
exception when others then
  -- a profile save never fails because of the lake: lake_follow_me or the player's next catch catches up
  raise warning 'lake_follow_profile: % (%)', sqlerrm, sqlstate;
  return new;
end $$;
revoke execute on function live.lake_follow_profile() from public, anon, authenticated;
create trigger profiles_lake_follow_live after update of username, avatar on public.profiles
  for each row
  when (old.username::text is distinct from new.username::text or old.avatar ->> 'coat' is distinct from new.avatar ->> 'coat')
  execute function live.lake_follow_profile();

create function live.lake_follow_me() returns int
language plpgsql security definer set search_path = live, pg_temp as $$
declare
  v_uid  uuid := auth.uid();
  v_prof public.profiles;
  v_coat text;
  v_wait int;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  begin
    -- the order catch_gift and the follow take: the profile, the caller's stats row, then their gifts. The profile
    -- for share, as in catch_gift: a save under way finishes first and is what's read here
    select * into v_prof from public.profiles where id = v_uid for share;
    if not found then return 0; end if;
    v_coat := case when v_prof.avatar ->> 'coat' ~ '^#[0-9a-fA-F]{6}$' then lower(v_prof.avatar ->> 'coat') else '#c8324a' end;
    -- nothing out of date: nothing written, and the throttle's 10 s stay free for the player's next save
    if not exists (select 1 from lake_gifts
                    where user_id = v_uid and (username is distinct from v_prof.username::text or coat is distinct from v_coat)) then
      return 0;
    end if;
    -- the follow's throttle, shared with it: at most one rewrite of a player's gifts every 10 s. While it's shut, the
    -- answer is the milliseconds until it opens, for the client's one retry
    insert into lake_stats (user_id, followed_at) values (v_uid, now())
    on conflict (user_id) do update set followed_at = now()
     where lake_stats.followed_at is null or lake_stats.followed_at < now() - interval '10 seconds';
    if not found then
      select greatest(1, ceil(extract(epoch from followed_at + interval '10 seconds' - now()) * 1000))::int into v_wait
        from lake_stats where user_id = v_uid;
      return v_wait;
    end if;
    update lake_gifts set username = v_prof.username, coat = v_coat
     where user_id = v_uid and (username is distinct from v_prof.username::text or coat is distinct from v_coat);
  exception when others then
    -- nothing but NOT_SIGNED_IN comes back: the next call, followed save or catch brings the gifts up to date
    raise warning 'lake_follow_me: % (%)', sqlerrm, sqlstate;
  end;
  return 0;
end $$;
revoke execute on function live.lake_follow_me() from public, anon;
grant execute on function live.lake_follow_me() to authenticated;

alter publication supabase_realtime add table live.lake_gifts;
create policy "live:lake: players receive pile changes" on realtime.messages for select to authenticated
  using ((select realtime.topic()) = 'live:lake' and exists (select 1 from public.profiles p where p.id = (select auth.uid())));

-- service_role, the dashboard's and scripts' key, keeps in live what Supabase gives it in public (as 0003 does)
grant all on live.lake_gifts, live.lake_stats to service_role;
grant execute on function live.catch_gift(int, int, text, smallint[]), live.lake_follow_profile(), live.lake_follow_me() to service_role;
