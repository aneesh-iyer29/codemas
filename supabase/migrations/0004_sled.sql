-- 0004_sled.sql: the sled's times and arrivals, one row per player per puzzle day, in each edition (sled.md
-- "Persistence", build-sled.md items 8 and 9, FEATURES §2.12). The beta's objects in public, then the same again in
-- live (0003): function bodies match line for line.
--
-- sled_runs: one row per player per day: the fastest unassisted time (best_ms), how many times they reached the
-- bottom (runs) and crashed on the way (crashes), the lowest assist that reached it (2 the guide, 1 the easier run,
-- 0 the full run), and when they first got down (arrived_at: the house door, on every device). Written only by
-- record_sled_run. No client reads it: the player reads their own row through my_sled(), and everyone the board.
-- sled_tokens: the run tokens. start_sled_run() hands one out at each push-off, and record_sled_run takes it back
-- with the time. No client reads it.
--
-- start_sled_run() answers a new token. Each player keeps at most their 8 newest, none older than an hour, and
-- record_sled_run times nothing with one older than that either.
-- record_sled_run(p_token, p_ms, p_crashes, p_assist) records one arrival on today's day (current_day(), server time)
-- and answers { day, best_ms, runs, timed, rank }: rank is 1 + how many beat best_ms today, null without a time.
-- What a direct call can do, even in a loop:
--   - A time counts only with no assist and with a token of the caller's that was handed out at least as long ago as
--     the time claims, less 5 s, and within the hour: start_sled_run's trip may be slower than this one, a cold
--     connection's first call especially. The token is used up, whatever comes of the time. The client times the run
--     on the physics clock, which runs no faster than the wall clock. Without such a token the arrival still counts,
--     with no time (timed false): a token that never came back from a push-off made offline costs the time, not the
--     door.
--   - A time claimed sooner than its token allows, or under 40 s or over 10 minutes, is refused (BAD_TIME). Kicking
--     off the platform, the fastest line found takes about 40.3 s with the course's obstacles left out and about
--     42.4 s on the course (the review's searches), so 40 s refuses no real run, with little room: a change that
--     speeds the sled up has to keep its kicking floor above it (sled-sim). A refusal keeps nothing, so the token
--     stays: the client sends the arrival again untimed (api.ts), and the door still opens.
--   - At most one arrival every 25 s (TOO_SOON), under the caller's row lock, so parallel calls queue and then fail.
--     A real run takes over 40 s.
--   - Only known values: p_assist 0..2, p_crashes 0..1000 (BAD_INPUT). Nothing takes JSON in.
--   - NOT_RELEASED before the edition's Day 1 (current_day() is 0 until then), NO_PROFILE without a profile.
-- The client trusts itself (find_question has no location check either): this keeps out only nonsense, replays and
-- assisted times.
--
-- my_sled() answers the caller's { day, best_ms, runs, assist, arrived } for today: the door's state across devices.
-- sled_board() answers today's 10 fastest times, as rows of username, best_ms and day and nothing else, so anon may
-- read it: usernames are public on the leaderboard already, and no account id or avatar is handed out. Ties go by
-- username; the client ranks equal times alike.
-- A season reset is an admin's `truncate sled_runs, sled_tokens` in the edition's schema.

-- Testers may be playing the beta while this applies: give up after 5 s of waiting for any lock instead of queueing
-- behind another session (as 0003, 0008 and 0009 do). Nothing is applied then, and it can simply run again.
set local lock_timeout = '5s';

-- ---------------------------------------------------------------------------
-- The beta (public)
-- ---------------------------------------------------------------------------
create table public.sled_runs (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  day         int  not null references public.questions (day) on delete cascade,
  best_ms     int  check (best_ms between 40000 and 600000),
  runs        int  not null default 0,
  crashes     int  not null default 0,
  assist      smallint not null default 2 check (assist between 0 and 2),
  arrived_at  timestamptz,
  updated_at  timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.sled_runs enable row level security;
revoke all on public.sled_runs from anon, authenticated;
create index sled_runs_board on public.sled_runs (day, best_ms) where best_ms is not null;

create table public.sled_tokens (
  token      uuid primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  issued_at  timestamptz not null default now()
);
alter table public.sled_tokens enable row level security;
revoke all on public.sled_tokens from anon, authenticated;
create index sled_tokens_user on public.sled_tokens (user_id, issued_at);

create function public.start_sled_run() returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_token uuid := gen_random_uuid();
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if current_day() < 1 then raise exception 'NOT_RELEASED'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'NO_PROFILE'; end if;
  -- the caller keeps this one and their 7 newest from the last hour
  delete from sled_tokens t
  where t.user_id = v_uid
    and (t.issued_at < now() - interval '1 hour'
         or t.token not in (select k.token from sled_tokens k where k.user_id = v_uid order by k.issued_at desc limit 7));
  insert into sled_tokens (token, user_id) values (v_token, v_uid);
  return v_token;
end $$;

create function public.record_sled_run(p_token uuid, p_ms int, p_crashes int, p_assist int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_day int := current_day(); v_issued timestamptz; v_ms int; r sled_runs;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if v_day < 1 then raise exception 'NOT_RELEASED'; end if;
  if p_assist is null or p_assist not between 0 and 2 or p_crashes is null or p_crashes not between 0 and 1000 then
    raise exception 'BAD_INPUT';
  end if;
  if p_ms is not null and p_ms not between 40000 and 600000 then raise exception 'BAD_TIME'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'NO_PROFILE'; end if;
  -- today's row, locked: a second call in parallel waits here, then finds this one's arrival and is TOO_SOON
  insert into sled_runs (user_id, day) values (v_uid, v_day) on conflict (user_id, day) do nothing;
  select * into r from sled_runs where user_id = v_uid and day = v_day for update;
  if r.runs > 0 and r.updated_at > now() - interval '25 seconds' then raise exception 'TOO_SOON'; end if;
  -- the token is used up whatever comes of the time; one over an hour old vouches for nothing (start_sled_run
  -- prunes those too, but only at the caller's next start)
  delete from sled_tokens where token = p_token and user_id = v_uid returning issued_at into v_issued;
  if p_assist = 0 and p_ms is not null and v_issued > now() - interval '1 hour' then
    if now() - v_issued < (p_ms - 5000) * interval '1 millisecond' then raise exception 'BAD_TIME'; end if;
    v_ms := p_ms;
  end if;
  update sled_runs set best_ms    = least(best_ms, v_ms),
                       runs       = runs + 1,
                       crashes    = crashes + p_crashes,
                       assist     = least(assist, p_assist),
                       arrived_at = coalesce(arrived_at, now()),
                       updated_at = now()
  where user_id = v_uid and day = v_day
  returning * into r;
  return jsonb_build_object('day', v_day, 'best_ms', r.best_ms, 'runs', r.runs, 'timed', v_ms is not null,
                            'rank', case when r.best_ms is not null
                                         then (select count(*) + 1 from sled_runs o where o.day = v_day and o.best_ms < r.best_ms) end);
end $$;

create function public.my_sled() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('day', d.day, 'best_ms', s.best_ms, 'runs', coalesce(s.runs, 0), 'assist', s.assist,
                            'arrived', s.arrived_at is not null)
  from (select current_day() as day) d
  left join sled_runs s on s.user_id = auth.uid() and s.day = d.day
$$;

create function public.sled_board() returns table (username text, best_ms int, day int)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.username::text, s.best_ms, s.day
  from sled_runs s join public.profiles p on p.id = s.user_id
  where s.day = current_day() and s.best_ms is not null
  order by s.best_ms, p.username
  limit 10
$$;

revoke execute on function public.start_sled_run(), public.record_sled_run(uuid, int, int, int), public.my_sled(),
                           public.sled_board()
  from public, anon;
grant execute on function public.start_sled_run(), public.record_sled_run(uuid, int, int, int), public.my_sled()
  to authenticated;
grant execute on function public.sled_board() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- The real event (live): the same again
-- ---------------------------------------------------------------------------
create table live.sled_runs (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  day         int  not null references live.questions (day) on delete restrict,
  best_ms     int  check (best_ms between 40000 and 600000),
  runs        int  not null default 0,
  crashes     int  not null default 0,
  assist      smallint not null default 2 check (assist between 0 and 2),
  arrived_at  timestamptz,
  updated_at  timestamptz not null default now(),
  primary key (user_id, day)
);
alter table live.sled_runs enable row level security;
create index sled_runs_board on live.sled_runs (day, best_ms) where best_ms is not null;

create table live.sled_tokens (
  token      uuid primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  issued_at  timestamptz not null default now()
);
alter table live.sled_tokens enable row level security;
create index sled_tokens_user on live.sled_tokens (user_id, issued_at);

create function live.start_sled_run() returns uuid
language plpgsql security definer set search_path = live, pg_temp as $$
declare v_uid uuid := auth.uid(); v_token uuid := gen_random_uuid();
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if current_day() < 1 then raise exception 'NOT_RELEASED'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'NO_PROFILE'; end if;
  -- the caller keeps this one and their 7 newest from the last hour
  delete from sled_tokens t
  where t.user_id = v_uid
    and (t.issued_at < now() - interval '1 hour'
         or t.token not in (select k.token from sled_tokens k where k.user_id = v_uid order by k.issued_at desc limit 7));
  insert into sled_tokens (token, user_id) values (v_token, v_uid);
  return v_token;
end $$;

create function live.record_sled_run(p_token uuid, p_ms int, p_crashes int, p_assist int) returns jsonb
language plpgsql security definer set search_path = live, pg_temp as $$
declare v_uid uuid := auth.uid(); v_day int := current_day(); v_issued timestamptz; v_ms int; r sled_runs;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if v_day < 1 then raise exception 'NOT_RELEASED'; end if;
  if p_assist is null or p_assist not between 0 and 2 or p_crashes is null or p_crashes not between 0 and 1000 then
    raise exception 'BAD_INPUT';
  end if;
  if p_ms is not null and p_ms not between 40000 and 600000 then raise exception 'BAD_TIME'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'NO_PROFILE'; end if;
  -- today's row, locked: a second call in parallel waits here, then finds this one's arrival and is TOO_SOON
  insert into sled_runs (user_id, day) values (v_uid, v_day) on conflict (user_id, day) do nothing;
  select * into r from sled_runs where user_id = v_uid and day = v_day for update;
  if r.runs > 0 and r.updated_at > now() - interval '25 seconds' then raise exception 'TOO_SOON'; end if;
  -- the token is used up whatever comes of the time; one over an hour old vouches for nothing (start_sled_run
  -- prunes those too, but only at the caller's next start)
  delete from sled_tokens where token = p_token and user_id = v_uid returning issued_at into v_issued;
  if p_assist = 0 and p_ms is not null and v_issued > now() - interval '1 hour' then
    if now() - v_issued < (p_ms - 5000) * interval '1 millisecond' then raise exception 'BAD_TIME'; end if;
    v_ms := p_ms;
  end if;
  update sled_runs set best_ms    = least(best_ms, v_ms),
                       runs       = runs + 1,
                       crashes    = crashes + p_crashes,
                       assist     = least(assist, p_assist),
                       arrived_at = coalesce(arrived_at, now()),
                       updated_at = now()
  where user_id = v_uid and day = v_day
  returning * into r;
  return jsonb_build_object('day', v_day, 'best_ms', r.best_ms, 'runs', r.runs, 'timed', v_ms is not null,
                            'rank', case when r.best_ms is not null
                                         then (select count(*) + 1 from sled_runs o where o.day = v_day and o.best_ms < r.best_ms) end);
end $$;

create function live.my_sled() returns jsonb
language sql stable security definer set search_path = live, pg_temp as $$
  select jsonb_build_object('day', d.day, 'best_ms', s.best_ms, 'runs', coalesce(s.runs, 0), 'assist', s.assist,
                            'arrived', s.arrived_at is not null)
  from (select current_day() as day) d
  left join sled_runs s on s.user_id = auth.uid() and s.day = d.day
$$;

create function live.sled_board() returns table (username text, best_ms int, day int)
language sql stable security definer set search_path = live, pg_temp as $$
  select p.username::text, s.best_ms, s.day
  from sled_runs s join public.profiles p on p.id = s.user_id
  where s.day = current_day() and s.best_ms is not null
  order by s.best_ms, p.username
  limit 10
$$;

revoke execute on function live.start_sled_run(), live.record_sled_run(uuid, int, int, int), live.my_sled(),
                           live.sled_board()
  from public, anon;
grant execute on function live.start_sled_run(), live.record_sled_run(uuid, int, int, int), live.my_sled()
  to authenticated;
grant execute on function live.sled_board() to anon, authenticated;

-- service_role, the dashboard's and scripts' key, keeps in live what Supabase gives it in public (as 0003 and 0008 do)
grant all on live.sled_runs, live.sled_tokens to service_role;
grant execute on function live.start_sled_run(), live.record_sled_run(uuid, int, int, int), live.my_sled(),
                          live.sled_board()
  to service_role;
