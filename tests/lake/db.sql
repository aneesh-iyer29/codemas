-- tests/lake/db.sql: 0008_lake.sql as players and as an admin, in both editions.
--   ~/.codemas-localdb/check.sh supabase/migrations/0008_lake.sql tests/lake/db.sql
-- check.sh runs this right after the migration, in one transaction that rolls back, so nothing is kept. now() stands
-- still all the while, so a test that catches again first clears the caller's last catch time (as the owner).
-- The stack's players (its README): tester1 and tester2 have profiles; an account without one plays player3.

-- Who's who, in settings any role can read.
do $t$
begin
  perform set_config('lake.t1', coalesce((select id::text from public.profiles where username = 'tester1'), ''), true);
  perform set_config('lake.t2', coalesce((select id::text from public.profiles where username = 'tester2'), ''), true);
  perform set_config('lake.p3', coalesce((select u.id::text from auth.users u
                                          where not exists (select 1 from public.profiles p where p.id = u.id)
                                          order by u.id limit 1), ''), true);
  if current_setting('lake.t1') = '' or current_setting('lake.t2') = '' then
    raise exception 'FAIL: the stack has no tester1 or tester2 (ask the lead to run reset.sh)';
  end if;
  perform set_config('lake.coat1', (select case when avatar ->> 'coat' ~ '^#[0-9a-fA-F]{6}$' then lower(avatar ->> 'coat')
                                                else '#c8324a' end
                                    from public.profiles where username = 'tester1'), true);
  if public.current_day() < 1 then raise exception 'FAIL: the beta has no released day, so nothing here can be caught'; end if;
end $t$;

-- Passes only if p_sql fails with p_code: the code our functions raise, or a SQLSTATE such as 42501.
create function pg_temp.fails(p_sql text, p_code text) returns void language plpgsql as $f$
declare v_failed boolean := false;
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm <> p_code and sqlstate <> p_code then
      raise exception 'FAIL: % failed with % (%), not %', p_sql, sqlerrm, sqlstate, p_code;
    end if;
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL: % went through; expected %', p_sql, p_code; end if;
end $f$;

-- Runs p_sql as the owner (setting up a pile, clearing a rate limit); val answers its first value as text.
create function pg_temp.own(p_sql text) returns void language plpgsql security definer as $f$
begin
  execute p_sql;
end $f$;
create function pg_temp.val(p_sql text) returns text language plpgsql security definer as $f$
declare v text;
begin
  execute p_sql into v;
  return v;
end $f$;

-- Acts as a test player ('t1', 't2', 'p3'), or as a signed-in session with no user in it (null).
create function pg_temp.act(p_who text) returns void language sql as $f$
  select set_config('request.jwt.claims',
                    case when p_who is null then ''
                         else json_build_object('sub', current_setting('lake.' || p_who), 'role', 'authenticated')::text end,
                    true);
$f$;

-- Clears every player's last catch time, so the next catch isn't RATE_LIMITED.
create function pg_temp.unrate() returns void language sql security definer as $f$
  update public.lake_stats set last_at = null;
  update live.lake_stats set last_at = null;
$f$;

grant execute on function pg_temp.fails(text, text), pg_temp.own(text), pg_temp.val(text), pg_temp.act(text),
                          pg_temp.unrate()
  to anon, authenticated;

-- 1. Signed out: no catching in either edition. The pile's columns are readable; user_id and lake_stats are not.
set local role anon;
do $t$
begin
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'poi-1', '{}')$q$, '42501');
  perform pg_temp.fails($q$select live.catch_gift(0, 0, 'poi-1', '{}')$q$, '42501');
  perform pg_temp.fails($q$select public.lake_follow_me()$q$, '42501');
  perform pg_temp.fails($q$select live.lake_follow_me()$q$, '42501');
  perform slot, username, coat, wrap, golden, hole, caught_at from public.lake_gifts;
  perform slot, username, coat, wrap, golden, hole, caught_at from live.lake_gifts;
  perform pg_temp.fails($q$select user_id from public.lake_gifts$q$, '42501');
  perform pg_temp.fails($q$select user_id from live.lake_gifts$q$, '42501');
  perform pg_temp.fails($q$select 1 from public.lake_stats$q$, '42501');
  perform pg_temp.fails($q$select 1 from live.lake_stats$q$, '42501');
end $t$;
reset role;

set local role authenticated;

-- 2. A session with no user, and an account with no profile. lake_follow_me refuses only the first: the second has
-- nothing to catch up.
do $t$
begin
  perform pg_temp.act(null);
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'poi-1', '{}')$q$, 'NOT_SIGNED_IN');
  perform pg_temp.fails($q$select public.lake_follow_me()$q$, 'NOT_SIGNED_IN');
  perform pg_temp.fails($q$select live.lake_follow_me()$q$, 'NOT_SIGNED_IN');
  if current_setting('lake.p3') <> '' then
    perform pg_temp.act('p3');
    perform pg_temp.fails($q$select public.catch_gift(0, 0, 'poi-1', '{}')$q$, 'NO_PROFILE');
    if public.lake_follow_me() is distinct from 0 or live.lake_follow_me() is distinct from 0 then
      raise exception 'FAIL: lake_follow_me for an account with no profile answered other than 0';
    end if;
  else
    raise notice 'skipped NO_PROFILE: the stack has no account without a profile';
  end if;
end $t$;

-- 3. tester1 catches: the first gift goes to slot 0 with their name and coat, and no account ids come back. A second
-- catch at once is refused and writes nothing. Bad input is refused before the rate limit. p_avoid is kept clear.
do $t$
declare r jsonb;
begin
  perform pg_temp.act('t1');
  r := public.catch_gift(5, 1, 'poi-2', '{}');
  if (r #>> '{gift,slot}')::int <> 0 or (r ->> 'count')::int <> 1 or r -> 'replaced' <> 'null'::jsonb
     or r #>> '{gift,username}' <> 'tester1' or r #>> '{gift,coat}' <> current_setting('lake.coat1')
     or (r #>> '{gift,wrap}')::int <> 5 or r #>> '{gift,hole}' <> 'poi-2' or (r #>> '{gift,golden}') is null
     or (r #>> '{gift,caught_at}') is null or (r -> 'gift') ? 'user_id' then
    raise exception 'FAIL: the first catch answered %', r;
  end if;
  if pg_temp.val(format($q$select gifts || ' ' || day_gifts || ' ' || (last_at = now()) from public.lake_stats
                           where user_id = %L$q$, current_setting('lake.t1'))) <> '1 1 true' then
    raise exception 'FAIL: lake_stats after one catch';
  end if;

  perform pg_temp.fails($q$select public.catch_gift(5, 1, 'poi-2', '{}')$q$, 'RATE_LIMITED');
  if (select count(*) from public.lake_gifts) <> 1 then raise exception 'FAIL: a refused catch landed'; end if;

  perform pg_temp.fails($q$select public.catch_gift(48, 0, 'poi-1', '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(-1, 0, 'poi-1', '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(null, 0, 'poi-1', '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 3, 'poi-1', '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, -1, 'poi-1', '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, null, 'poi-1', '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'poi-4', '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'long-6', '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'tarn-0', '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'POI-1', '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'poi-1 ', '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, repeat('x', 100000), '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, null, '{}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'poi-1', null)$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'poi-1', array(select generate_series(0, 16))::smallint[])$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'poi-1', '{120}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'poi-1', '{-1}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'poi-1', '{3,null}')$q$, 'BAD_CATCH');
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'poi-1', '{{1,2},{3,4}}')$q$, 'BAD_CATCH');

  perform pg_temp.unrate();
  r := public.catch_gift(7, 0, 'long-3', '{1,2}');
  if (r #>> '{gift,slot}')::int <> 3 then raise exception 'FAIL: avoiding 1 and 2 landed at %', r #>> '{gift,slot}'; end if;
  -- 16 slots is the most a catch may avoid
  perform pg_temp.unrate();
  r := public.catch_gift(7, 0, 'tarn-3', array(select generate_series(1, 16))::smallint[]);
  if (r #>> '{gift,slot}')::int <> 17 or (r ->> 'count')::int <> 3 then
    raise exception 'FAIL: avoiding 1..16 answered %', r;
  end if;
end $t$;

-- 4. No writing the tables directly, in either edition; the trigger's function is no RPC.
do $t$
begin
  perform pg_temp.act('t1');
  perform pg_temp.fails($q$insert into public.lake_gifts (slot, user_id, username, coat, wrap, hole)
                           values (50, auth.uid(), 'x', '#000000', 0, 'poi-1')$q$, '42501');
  perform pg_temp.fails($q$update public.lake_gifts set username = 'x'$q$, '42501');
  perform pg_temp.fails($q$delete from public.lake_gifts$q$, '42501');
  perform pg_temp.fails($q$insert into public.lake_stats (user_id) values (auth.uid())$q$, '42501');
  perform pg_temp.fails($q$update public.lake_stats set last_at = null$q$, '42501');
  perform pg_temp.fails($q$select user_id from public.lake_gifts$q$, '42501');
  perform pg_temp.fails($q$select 1 from public.lake_stats$q$, '42501');
  perform pg_temp.fails($q$select public.lake_follow_profile()$q$, '42501');
  perform pg_temp.fails($q$insert into live.lake_gifts (slot, user_id, username, coat, wrap, hole)
                           values (50, auth.uid(), 'x', '#000000', 0, 'poi-1')$q$, '42501');
  perform pg_temp.fails($q$update live.lake_gifts set username = 'x'$q$, '42501');
  perform pg_temp.fails($q$delete from live.lake_gifts$q$, '42501');
  perform pg_temp.fails($q$insert into live.lake_stats (user_id) values (auth.uid())$q$, '42501');
  perform pg_temp.fails($q$select user_id from live.lake_gifts$q$, '42501');
  perform pg_temp.fails($q$select 1 from live.lake_stats$q$, '42501');
  perform pg_temp.fails($q$select live.lake_follow_profile()$q$, '42501');
end $t$;

-- 5. A full pile: a catch takes the place of the oldest gift of whoever has the most, on the whole pile. p_avoid keeps
-- free slots free but never picks which gift goes, so a catch avoiding that gift's slot takes it all the same; so does
-- one whose every free slot is avoided. Ties: whose oldest gift is oldest gives way, then the lower id; between one
-- player's gifts caught at once, the lower slot.
do $t$
declare
  r jsonb;
  t1 constant uuid := current_setting('lake.t1');
  t2 constant uuid := current_setting('lake.t2');
begin
  perform pg_temp.own('delete from public.lake_gifts');
  perform pg_temp.own(format($q$insert into public.lake_gifts (slot, user_id, username, coat, wrap, hole, caught_at)
    select s, case when s < 70 then %L::uuid else %L::uuid end, case when s < 70 then 'tester2' else 'tester1' end,
           '#123456', s %% 48, 'poi-1', now() - interval '3 hours' + s * interval '1 minute'
    from generate_series(0, 119) s$q$, t2, t1));
  perform pg_temp.act('t1');
  perform pg_temp.unrate();
  r := public.catch_gift(9, 2, 'tarn-1', '{0}');
  if (r #>> '{gift,slot}')::int <> 0 or (r #>> '{replaced,slot}')::int <> 0 or r #>> '{replaced,username}' <> 'tester2'
     or (r ->> 'count')::int <> 120 or (r -> 'replaced') ? 'user_id' then
    raise exception 'FAIL: a catch on the full pile, avoiding the slot that goes, answered %', r;
  end if;
  if (select count(*) from public.lake_gifts) <> 120 or (select username from public.lake_gifts where slot = 0) <> 'tester1' then
    raise exception 'FAIL: the full pile after a catch';
  end if;

  -- 119 gifts and the free slot avoided: the same rule, so the count stays 119 (tester2's oldest is now slot 1)
  perform pg_temp.own('delete from public.lake_gifts where slot = 7');
  perform pg_temp.unrate();
  r := public.catch_gift(9, 2, 'tarn-1', '{7}');
  if (r #>> '{gift,slot}')::int <> 1 or r #>> '{replaced,username}' <> 'tester2' or (r ->> 'count')::int <> 119 then
    raise exception 'FAIL: a catch whose only free slot is avoided answered %', r;
  end if;

  -- 60 each, and the higher id's oldest gift is the oldest: it goes, though on a tie the lower id would give way (so
  -- the case holds whichever of the two ids is lower on this stack)
  perform pg_temp.own('delete from public.lake_gifts');
  perform pg_temp.own(format($q$insert into public.lake_gifts (slot, user_id, username, coat, wrap, hole, caught_at)
    select s, case when s < 60 then %L::uuid else %L::uuid end, case when s < 60 then %L else %L end,
           '#123456', 0, 'poi-1', now() - interval '3 hours' + s * interval '1 minute' - case when s = 60 then interval '1 day' else interval '0' end
    from generate_series(0, 119) s$q$, least(t1, t2), greatest(t1, t2),
    case when t1 < t2 then 'tester1' else 'tester2' end, case when t1 < t2 then 'tester2' else 'tester1' end));
  perform pg_temp.act('t2');
  perform pg_temp.unrate();
  r := public.catch_gift(1, 0, 'poi-3', '{}');
  if (r #>> '{replaced,slot}')::int <> 60 or r #>> '{replaced,username}' <> (case when t1 < t2 then 'tester2' else 'tester1' end)
     or r #>> '{gift,username}' <> 'tester2' then
    raise exception 'FAIL: the tie on a full pile answered % (whose oldest gift is oldest gives way)', r;
  end if;

  -- 60 each, and their oldest gifts caught at once (slots 0 and 60): the lower id gives way
  perform pg_temp.own('delete from public.lake_gifts');
  perform pg_temp.own(format($q$insert into public.lake_gifts (slot, user_id, username, coat, wrap, hole, caught_at)
    select s, case when s < 60 then %L::uuid else %L::uuid end, case when s < 60 then 'tester2' else 'tester1' end,
           '#123456', 0, 'poi-1', now() - interval '3 hours' + (s %% 60) * interval '1 minute'
    from generate_series(0, 119) s$q$, t2, t1));
  perform pg_temp.unrate();
  r := public.catch_gift(1, 0, 'poi-3', '{}');
  -- (each case in parentheses: an if's condition otherwise ends at the case's first then)
  if r #>> '{replaced,username}' <> (case when t1 < t2 then 'tester1' else 'tester2' end)
     or (r #>> '{replaced,slot}')::int <> (case when t1 < t2 then 60 else 0 end) then
    raise exception 'FAIL: a tie on the count and on the oldest gift answered % (the lower id gives way)', r;
  end if;

  -- tester2 has the most, and their two oldest (slots 9 and 4) were caught at once: the lower slot goes
  perform pg_temp.own('delete from public.lake_gifts');
  perform pg_temp.own(format($q$insert into public.lake_gifts (slot, user_id, username, coat, wrap, hole, caught_at)
    select s, case when s < 70 then %L::uuid else %L::uuid end, case when s < 70 then 'tester2' else 'tester1' end,
           '#123456', 0, 'poi-1',
           case when s in (4, 9) then now() - interval '1 day' else now() - interval '3 hours' + s * interval '1 minute' end
    from generate_series(0, 119) s$q$, t2, t1));
  perform pg_temp.unrate();
  r := public.catch_gift(1, 0, 'poi-3', '{}');
  if (r #>> '{replaced,slot}')::int <> 4 or r #>> '{replaced,username}' <> 'tester2' then
    raise exception 'FAIL: two gifts caught at once answered % (the lower slot goes)', r;
  end if;
end $t$;

-- 6. Golden: never a 13th under the tree, never a 4th for one player; with room, perfect tarn catches come golden.
do $t$
declare r jsonb; n int := 0;
begin
  perform pg_temp.act('t1');
  perform setseed(0.5);
  perform pg_temp.own('delete from public.lake_gifts');
  perform pg_temp.own(format($q$insert into public.lake_gifts (slot, user_id, username, coat, wrap, golden, hole, caught_at)
    select s, %L::uuid, 'tester2', '#123456', 0, true, 'poi-1', now() - interval '1 hour' from generate_series(0, 11) s$q$,
    current_setting('lake.t2')));
  for i in 1..40 loop
    perform pg_temp.unrate();
    r := public.catch_gift(0, 2, 'tarn-1', '{}');
    if (r #>> '{gift,golden}')::boolean then raise exception 'FAIL: a 13th golden gift (catch %)', i; end if;
  end loop;

  perform pg_temp.own('delete from public.lake_gifts');
  perform pg_temp.own(format($q$insert into public.lake_gifts (slot, user_id, username, coat, wrap, golden, hole, caught_at)
    select s, %L::uuid, 'tester1', '#123456', 0, true, 'poi-1', now() - interval '1 hour' from generate_series(0, 2) s$q$,
    current_setting('lake.t1')));
  for i in 1..40 loop
    perform pg_temp.unrate();
    r := public.catch_gift(0, 2, 'tarn-2', '{}');
    if (r #>> '{gift,golden}')::boolean then raise exception 'FAIL: a 4th golden gift for one player (catch %)', i; end if;
  end loop;

  perform pg_temp.own('delete from public.lake_gifts');
  for i in 1..40 loop
    perform pg_temp.unrate();
    r := public.catch_gift(0, 2, 'tarn-3', '{}');
    n := n + (r #>> '{gift,golden}')::boolean::int;
  end loop;
  if n <> 3 then raise exception 'FAIL: % golden from 40 perfect tarn catches (expected the cap, 3)', n; end if;
end $t$;

-- 7. At most 300 catches a day: the 301st is refused. Yesterday's count doesn't hold today.
do $t$
declare r jsonb; g int;
begin
  perform pg_temp.act('t1');
  perform pg_temp.own(format($q$update public.lake_stats set last_at = null, day_gifts = 300,
                                  day = (now() at time zone 'America/New_York')::date where user_id = %L$q$,
                             current_setting('lake.t1')));
  perform pg_temp.fails($q$select public.catch_gift(0, 0, 'poi-1', '{}')$q$, 'DAILY_LIMIT');
  g := pg_temp.val(format('select gifts from public.lake_stats where user_id = %L', current_setting('lake.t1')))::int;
  perform pg_temp.own(format('update public.lake_stats set day = day - 1 where user_id = %L', current_setting('lake.t1')));
  r := public.catch_gift(0, 0, 'poi-1', '{}');
  if pg_temp.val(format($q$select day_gifts || ' ' || gifts || ' ' || (day = (now() at time zone 'America/New_York')::date)
                           from public.lake_stats where user_id = %L$q$, current_setting('lake.t1')))
     <> '1 ' || (g + 1) || ' true' then
    raise exception 'FAIL: a new day''s first catch didn''t start the count again';
  end if;
end $t$;

-- 8. Live: closed until its Day 1 (noon ET on Dec 14). After that it plays like the beta, from its own empty pile.
do $t$
declare r jsonb;
begin
  perform pg_temp.act('t1');
  if pg_temp.val('select live.current_day()')::int < 1 then
    perform pg_temp.fails($q$select live.catch_gift(0, 0, 'poi-1', '{}')$q$, 'NOT_RELEASED');
  else
    r := live.catch_gift(0, 0, 'poi-1', '{}');
    if (r ->> 'count')::int < 1 or (r -> 'gift') ? 'user_id' then raise exception 'FAIL: live answered %', r; end if;
  end if;
  if (select count(*) from live.lake_gifts) > 1 then raise exception 'FAIL: the beta''s catches reached live'; end if;
end $t$;

reset role;

-- 9. Names and ribbons follow the profile in both editions; an edit that changes neither rewrites nothing, and a
-- case-only rename counts. A player's gifts are rewritten at most once every 10 s: a save sooner goes through but
-- isn't followed, and the next follow or the player's next catch brings their gifts up to date.
do $t$
declare
  t1 constant uuid := current_setting('lake.t1');
  t2 constant uuid := current_setting('lake.t2');
  c0 text;
  c1 text;
  c2 text;
  r jsonb;
begin
  delete from public.lake_gifts;
  delete from live.lake_gifts;
  update public.lake_stats set followed_at = null;
  delete from live.lake_stats;
  insert into public.lake_gifts (slot, user_id, username, coat, wrap, hole)
  values (0, t1, 'tester1', '#123456', 0, 'poi-1'), (1, t2, 'tester2', '#654321', 0, 'poi-1');
  insert into live.lake_gifts (slot, user_id, username, coat, wrap, hole) values (0, t1, 'tester1', '#123456', 0, 'poi-1');
  select ctid::text into c1 from public.lake_gifts where slot = 1;

  -- a new name and coat: followed in both editions (in live, where tester1 has no lake_stats row, the follow makes one)
  update public.profiles set username = 'tester1x', avatar = avatar || '{"coat": "#1A2B3C"}' where id = t1;
  if (select username || coat from public.lake_gifts where slot = 0) <> 'tester1x#1a2b3c'
     or (select username || coat from live.lake_gifts where slot = 0) <> 'tester1x#1a2b3c' then
    raise exception 'FAIL: the gifts didn''t follow the new name and coat';
  end if;
  if (select ctid::text from public.lake_gifts where slot = 1) <> c1 then raise exception 'FAIL: tester2''s gift was rewritten'; end if;
  if (select followed_at from live.lake_stats where user_id = t1) is distinct from now() then
    raise exception 'FAIL: the follow kept no time in live';
  end if;

  select ctid::text into c0 from public.lake_gifts where slot = 0;
  update public.profiles set avatar = avatar || '{"hat": "#000000"}' where id = t1;
  if (select ctid::text from public.lake_gifts where slot = 0) <> c0 then raise exception 'FAIL: a new hat rewrote the gifts'; end if;

  -- within 10 s of that follow: the save goes through, and the gifts stay as they are
  update public.profiles set avatar = avatar || '{"coat": "#0000FF"}' where id = t1;
  if (select avatar ->> 'coat' from public.profiles where id = t1) <> '#0000FF' then raise exception 'FAIL: a save within 10 s was lost'; end if;
  if (select ctid::text from public.lake_gifts where slot = 0) <> c0 or (select coat from live.lake_gifts where slot = 0) <> '#1a2b3c' then
    raise exception 'FAIL: a save within 10 s of the last follow rewrote the gifts';
  end if;
  -- a hat alone isn't followed (the WHEN reads only the name and the coat), even with the gifts out of date and the
  -- window open: they wait for the next followed save, lake_follow_me or a catch
  update public.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  update public.profiles set avatar = avatar || '{"hat": "#FFFFFF"}' where id = t1;
  if (select ctid::text from public.lake_gifts where slot = 0) <> c0 or (select coat from live.lake_gifts where slot = 0) <> '#1a2b3c'
     or (select followed_at from public.lake_stats where user_id = t1) is distinct from now() - interval '11 seconds'
     or (select followed_at from live.lake_stats where user_id = t1) is distinct from now() - interval '11 seconds' then
    raise exception 'FAIL: a new hat brought the gifts up to the profile, or took the window';
  end if;

  -- 10 s on, a case-only rename on its own is followed (usernames compare as text, not citext), with the coat it missed
  update public.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  update public.profiles set username = 'Tester1X' where id = t1;
  if (select username || coat from public.lake_gifts where slot = 0) <> 'Tester1X#0000ff'
     or (select username || coat from live.lake_gifts where slot = 0) <> 'Tester1X#0000ff' then
    raise exception 'FAIL: a case-only rename wasn''t followed';
  end if;

  -- a save the throttle skips, then a catch: the catch brings all of the catcher's gifts up to date, and only theirs
  update public.profiles set avatar = avatar || '{"coat": "#00FF00"}' where id = t1;
  if (select coat from public.lake_gifts where slot = 0) <> '#0000ff' then raise exception 'FAIL: the throttle didn''t skip'; end if;
  perform pg_temp.act('t1');
  perform pg_temp.unrate();
  r := public.catch_gift(3, 0, 'poi-1', '{}');
  if r #>> '{gift,coat}' <> '#00ff00' or r #>> '{gift,username}' <> 'Tester1X'
     or (select username || coat from public.lake_gifts where slot = 0) <> 'Tester1X#00ff00' then
    raise exception 'FAIL: the catch didn''t bring the catcher''s gifts up to date: %', r;
  end if;
  if (select ctid::text from public.lake_gifts where slot = 1) <> c1 then raise exception 'FAIL: the catch rewrote tester2''s gift'; end if;
  -- caught again: the catch rewrites only gifts out of date, so the catcher's others (slot 0, and slot 2 just caught)
  -- stay where they are on disk
  select ctid::text into c0 from public.lake_gifts where slot = 0;
  select ctid::text into c2 from public.lake_gifts where slot = 2;
  perform pg_temp.unrate();
  r := public.catch_gift(3, 0, 'poi-1', '{}');
  if (r #>> '{gift,slot}')::int <> 3 or (select ctid::text from public.lake_gifts where slot = 0) <> c0
     or (select ctid::text from public.lake_gifts where slot = 2) <> c2 then
    raise exception 'FAIL: a catch rewrote the catcher''s gifts that were up to date: %', r;
  end if;

  update public.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  update public.profiles set avatar = avatar - 'coat' where id = t1;
  if (select coat from public.lake_gifts where slot = 0) <> '#c8324a' or (select coat from live.lake_gifts where slot = 0) <> '#c8324a' then
    raise exception 'FAIL: without a coat the ribbon isn''t the default';
  end if;

  -- the app saves a profile as PostgREST's upsert (ProfileForm, backend.saveProfile): an insert that conflicts on the id
  -- and sets every column it sent. The follow fires on that path too.
  update public.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  insert into public.profiles (id, full_name, username, avatar)
  select id, full_name, 'tester1', avatar || '{"coat": "#ABCDEF"}' from public.profiles where id = t1
  on conflict (id) do update set id = excluded.id, full_name = excluded.full_name, username = excluded.username, avatar = excluded.avatar;
  if (select username || coat from public.lake_gifts where slot = 0) <> 'tester1#abcdef'
     or (select username || coat from live.lake_gifts where slot = 0) <> 'tester1#abcdef' then
    raise exception 'FAIL: a save made the app''s way (an upsert) wasn''t followed';
  end if;
end $t$;

-- 10. A burst of profile saves (a hundred coat flips by the player, as PostgREST would make them) rewrites the
-- player's gifts once in each edition, not a hundred times: each rewritten gift is a change every listener hears.
do $t$
declare t1 constant uuid := current_setting('lake.t1');
begin
  delete from public.lake_gifts;
  delete from live.lake_gifts;
  update public.lake_stats set followed_at = null;
  update live.lake_stats set followed_at = null;
  insert into public.lake_gifts (slot, user_id, username, coat, wrap, hole)
    select s, t1, 'x', '#123456', s % 48, 'poi-1' from generate_series(0, 119) s;
  insert into live.lake_gifts (slot, user_id, username, coat, wrap, hole)
    select s, t1, 'x', '#123456', s % 48, 'poi-1' from generate_series(0, 119) s;
  perform set_config('lake.upd', (select string_agg(n_tup_upd::text, ',' order by schemaname)
                                  from pg_stat_xact_user_tables where relname = 'lake_gifts'), true);
end $t$;
set local role authenticated;
do $t$
begin
  perform pg_temp.act('t1');
  for i in 1..100 loop
    update public.profiles set avatar = jsonb_build_object('coat', case when i % 2 = 0 then '#000002' else '#000001' end)
     where id = auth.uid();
  end loop;
end $t$;
reset role;
do $t$
declare
  b int[] := string_to_array(current_setting('lake.upd'), ',')::int[];
  a int[] := (select array_agg(n_tup_upd order by schemaname) from pg_stat_xact_user_tables where relname = 'lake_gifts');
begin
  -- schemaname order: live, then public
  if a[1] - b[1] <> 120 or a[2] - b[2] <> 120 then
    raise exception 'FAIL: 100 coat flips rewrote % gifts in live and % in the beta (expected 120 each)', a[1] - b[1], a[2] - b[2];
  end if;
  if (select count(*) from public.lake_gifts where coat = '#000001') <> 120 or (select count(*) from live.lake_gifts where coat = '#000001') <> 120 then
    raise exception 'FAIL: the burst''s first save wasn''t followed';
  end if;
end $t$;

-- 11. Realtime: both tables are published, and only players with a profile may join each edition's lake topic.
do $t$
begin
  if (select count(*) from pg_publication_tables
      where pubname = 'supabase_realtime' and tablename = 'lake_gifts' and schemaname in ('public', 'live')) <> 2 then
    raise exception 'FAIL: lake_gifts isn''t published in both editions';
  end if;
  begin
    insert into realtime.messages (topic, extension, payload, event, private)
    values ('lake', 'broadcast', '{}'::jsonb, 'lake_probe', true);
    perform set_config('lake.probe', '1', true);
  exception when others then
    perform set_config('lake.probe', '', true);
    raise notice 'skipped the topic checks: no probe row (%)', sqlerrm;
  end;
end $t$;

set local role authenticated;
do $t$
declare
  -- what Realtime's join check does: as the player, with realtime.topic() set to the channel, try to read a row
  sees constant text := $q$select count(*) from realtime.messages where event = 'lake_probe'$q$;
  n int;
begin
  if current_setting('lake.probe') = '' then return; end if;
  perform pg_temp.act('t1');
  perform set_config('realtime.topic', 'lake', true);
  execute sees into n;
  if n <> 1 then raise exception 'FAIL: a player can''t join lake'; end if;
  perform set_config('realtime.topic', 'live:lake', true);
  execute sees into n;
  if n <> 1 then raise exception 'FAIL: a player can''t join live:lake'; end if;
  perform set_config('realtime.topic', 'lakes', true);
  execute sees into n;
  if n <> 0 then raise exception 'FAIL: the lake policies let a player into another topic'; end if;
  if current_setting('lake.p3') <> '' then
    perform pg_temp.act('p3');
    perform set_config('realtime.topic', 'lake', true);
    execute sees into n;
    if n <> 0 then raise exception 'FAIL: an account without a profile can join lake'; end if;
  end if;
end $t$;
reset role;

-- 12. service_role, the dashboard's and scripts' key, has the same rights on both editions' lake objects. In both,
-- only authenticated may execute catch_gift and lake_follow_me, and no client role the trigger function.
do $t$
declare bad text;
begin
  select string_agg(t || ' ' || pr, ', ') into bad
  from unnest(array['lake_gifts', 'lake_stats']) t,
       unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) pr
  where has_table_privilege('service_role', 'public.' || t, pr) <> has_table_privilege('service_role', 'live.' || t, pr);
  if bad is not null then raise exception 'FAIL: service_role''s rights differ between the editions: %', bad; end if;
  if has_function_privilege('service_role', 'public.catch_gift(int, int, text, smallint[])', 'EXECUTE')
       <> has_function_privilege('service_role', 'live.catch_gift(int, int, text, smallint[])', 'EXECUTE')
     or has_function_privilege('service_role', 'public.lake_follow_profile()', 'EXECUTE')
       <> has_function_privilege('service_role', 'live.lake_follow_profile()', 'EXECUTE')
     or has_function_privilege('service_role', 'public.lake_follow_me()', 'EXECUTE')
       <> has_function_privilege('service_role', 'live.lake_follow_me()', 'EXECUTE')
     or not has_table_privilege('service_role', 'live.lake_gifts', 'SELECT') then
    raise exception 'FAIL: service_role''s rights on the lake functions differ between the editions';
  end if;
  -- and in both editions only signed-in players call catch_gift and lake_follow_me, and nobody calls the trigger
  -- function: none is executable by anon or by PUBLIC (which takes anon in). Calls can't show this in live, where anon
  -- can't use the schema at all
  select string_agg(r || ' ' || f, ', ') into bad
  from unnest(array['anon', 'public']) r,
       unnest(array['public.catch_gift(int, int, text, smallint[])', 'live.catch_gift(int, int, text, smallint[])',
                    'public.lake_follow_me()', 'live.lake_follow_me()',
                    'public.lake_follow_profile()', 'live.lake_follow_profile()']) f
  where has_function_privilege(r, f, 'EXECUTE');
  if bad is not null then raise exception 'FAIL: execute is granted to %', bad; end if;
  select string_agg(f, ', ') into bad
  from unnest(array['public.catch_gift(int, int, text, smallint[])', 'live.catch_gift(int, int, text, smallint[])',
                    'public.lake_follow_me()', 'live.lake_follow_me()']) f
  where not has_function_privilege('authenticated', f, 'EXECUTE');
  if bad is not null then raise exception 'FAIL: authenticated can''t execute %', bad; end if;
  if has_function_privilege('authenticated', 'public.lake_follow_profile()', 'EXECUTE')
     or has_function_privilege('authenticated', 'live.lake_follow_profile()', 'EXECUTE') then
    raise exception 'FAIL: authenticated can execute the follow''s trigger function';
  end if;
end $t$;

-- 13. lake_follow_me, the client's catch-up. Two saves within 10 s leave the gifts on the first. The call inside the
-- window is skipped as well, and answers the milliseconds until it opens (for the client's one retry); after it, the
-- gifts out of date come up to date in each edition, no others are written, and it answers 0. With nothing out of
-- date it writes nothing, not even the throttle's time. (Anon can't call it: test 1. Its one refusal is
-- NOT_SIGNED_IN: test 2. The window's edges: test 14.)
do $t$
declare
  t1 constant uuid := current_setting('lake.t1');
  t2 constant uuid := current_setting('lake.t2');
  c_fresh text;
  c_other text;
  n int;
  m int;
begin
  delete from public.lake_gifts;
  delete from live.lake_gifts;
  insert into public.lake_gifts (slot, user_id, username, coat, wrap, hole)
  values (0, t1, 'tester1', '#123456', 0, 'poi-1'), (1, t2, 'tester2', '#654321', 0, 'poi-1');
  insert into live.lake_gifts (slot, user_id, username, coat, wrap, hole) values (0, t1, 'tester1', '#123456', 0, 'poi-1');
  update public.lake_stats set followed_at = null where user_id = t1;
  delete from live.lake_stats where user_id = t1;

  -- two saves within 10 s: the first is followed, the second isn't
  update public.profiles set username = 'tester1a', avatar = avatar || '{"coat": "#AAAAAA"}' where id = t1;
  update public.profiles set username = 'tester1b', avatar = avatar || '{"coat": "#BBBBBB"}' where id = t1;
  if (select username || coat from public.lake_gifts where slot = 0) <> 'tester1a#aaaaaa'
     or (select username || coat from live.lake_gifts where slot = 0) <> 'tester1a#aaaaaa' then
    raise exception 'FAIL: two saves within 10 s weren''t followed once';
  end if;
  -- a gift already in the second save's name and ribbon, as a catch now would make it
  insert into public.lake_gifts (slot, user_id, username, coat, wrap, hole) values (2, t1, 'tester1b', '#bbbbbb', 0, 'poi-1');
  select ctid::text into c_fresh from public.lake_gifts where slot = 2;
  select ctid::text into c_other from public.lake_gifts where slot = 1;

  -- the call inside the window: skipped, in each edition, answering the 10 s left (now() stands still here)
  perform pg_temp.act('t1');
  n := public.lake_follow_me();
  m := live.lake_follow_me();
  if n is distinct from 10000 or m is distinct from 10000 then
    raise exception 'FAIL: lake_follow_me inside the window answered % and %, not the 10000 ms until it opens', n, m;
  end if;
  if (select username || coat from public.lake_gifts where slot = 0) <> 'tester1a#aaaaaa'
     or (select username || coat from live.lake_gifts where slot = 0) <> 'tester1a#aaaaaa' then
    raise exception 'FAIL: lake_follow_me inside the 10 s window rewrote the gifts';
  end if;
  -- 8 s into the window: the 2000 ms left, and still nothing written
  update public.lake_stats set followed_at = now() - interval '8 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '8 seconds' where user_id = t1;
  n := public.lake_follow_me();
  m := live.lake_follow_me();
  if n is distinct from 2000 or m is distinct from 2000 then
    raise exception 'FAIL: lake_follow_me 8 s into the window answered % and %, not the 2000 ms left', n, m;
  end if;
  if (select username || coat from public.lake_gifts where slot = 0) <> 'tester1a#aaaaaa'
     or (select username || coat from live.lake_gifts where slot = 0) <> 'tester1a#aaaaaa'
     or (select followed_at from public.lake_stats where user_id = t1) is distinct from now() - interval '8 seconds' then
    raise exception 'FAIL: lake_follow_me 8 s into the window rewrote the gifts or the throttle';
  end if;
  -- under a millisecond's difference the time left is rounded up, never down or to the nearest: 8.9999 s in, 1000.1 ms
  -- are left (answered 1001); a microsecond in, 9999.999 ms (answered 10000)
  update public.lake_stats set followed_at = now() - interval '8.9999 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '8.9999 seconds' where user_id = t1;
  n := public.lake_follow_me();
  m := live.lake_follow_me();
  if n is distinct from 1001 or m is distinct from 1001 then
    raise exception 'FAIL: lake_follow_me 8.9999 s into the window answered % and %, not 1001', n, m;
  end if;
  update public.lake_stats set followed_at = now() - interval '0.000001 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '0.000001 seconds' where user_id = t1;
  n := public.lake_follow_me();
  m := live.lake_follow_me();
  if n is distinct from 10000 or m is distinct from 10000 then
    raise exception 'FAIL: lake_follow_me a microsecond into the window answered % and %, not 10000', n, m;
  end if;

  -- after it: the gifts out of date take the second save's name and ribbon, in each edition, and only those
  update public.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  n := public.lake_follow_me();
  m := live.lake_follow_me();
  if n is distinct from 0 or m is distinct from 0 then raise exception 'FAIL: lake_follow_me''s rewrite answered % and %, not 0', n, m; end if;
  if (select username || coat from public.lake_gifts where slot = 0) <> 'tester1b#bbbbbb'
     or (select username || coat from live.lake_gifts where slot = 0) <> 'tester1b#bbbbbb' then
    raise exception 'FAIL: lake_follow_me after the window didn''t bring the gifts up to date';
  end if;
  if (select ctid::text from public.lake_gifts where slot = 2) <> c_fresh then
    raise exception 'FAIL: lake_follow_me rewrote a gift already up to date';
  end if;
  if (select ctid::text from public.lake_gifts where slot = 1) <> c_other then
    raise exception 'FAIL: lake_follow_me rewrote another player''s gift';
  end if;
  if (select followed_at from public.lake_stats where user_id = t1) is distinct from now()
     or (select followed_at from live.lake_stats where user_id = t1) is distinct from now() then
    raise exception 'FAIL: lake_follow_me''s rewrite didn''t restart the throttle';
  end if;

  -- nothing out of date: nothing written, the throttle's time included
  update public.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  n := public.lake_follow_me();
  if n is distinct from 0 then raise exception 'FAIL: lake_follow_me with nothing out of date answered %', n; end if;
  if (select followed_at from public.lake_stats where user_id = t1) is distinct from now() - interval '11 seconds' then
    raise exception 'FAIL: lake_follow_me with nothing out of date restarted the throttle';
  end if;
  -- so a player with nothing on the pile gets no lake_stats row from it
  delete from live.lake_stats where user_id = t2;
  perform pg_temp.act('t2');
  if live.lake_follow_me() is distinct from 0 or exists (select 1 from live.lake_stats where user_id = t2) then
    raise exception 'FAIL: lake_follow_me made a lake_stats row with nothing to do';
  end if;
end $t$;

-- 14. The follow writes only what's out of date, and only past its 10 s window. A save that leaves every gift as it is
-- (a coat in another case; a player with no gifts) writes nothing, not even the throttle's time, so a rename right
-- after is followed. 9.9 s after the last follow a save is skipped, and lake_follow_me answers the 100 ms left; at
-- exactly 10 s both are still skipped (lake_follow_me answers 1); 10.000001 s after, both follow, and a gift already in
-- the new look isn't rewritten. A follow that fails (here an owner's check on the beta's gifts) keeps the save, and
-- leaves that edition's gifts and throttle as they were.
do $t$
declare
  t1 constant uuid := current_setting('lake.t1');
  t2 constant uuid := current_setting('lake.t2');
  c0 text;
  c1 text;
  n int;
  m int;
begin
  -- tester1 as 'tester1' in #abcdef, with a gift in that look in each edition, and no throttle times
  delete from public.lake_gifts;
  delete from live.lake_gifts;
  update public.profiles set username = 'tester1', avatar = avatar || '{"coat": "#abcdef"}' where id = t1;
  delete from public.lake_stats;
  delete from live.lake_stats;
  insert into public.lake_gifts (slot, user_id, username, coat, wrap, hole) values (0, t1, 'tester1', '#abcdef', 0, 'poi-1');
  insert into live.lake_gifts (slot, user_id, username, coat, wrap, hole) values (0, t1, 'tester1', '#abcdef', 0, 'poi-1');
  select ctid::text into c0 from public.lake_gifts where slot = 0;

  -- the same coat in capitals: the WHEN fires, but no gift is out of date, so nothing is written in either edition
  update public.profiles set avatar = avatar || '{"coat": "#ABCDEF"}' where id = t1;
  if (select ctid::text from public.lake_gifts where slot = 0) <> c0
     or exists (select 1 from public.lake_stats) or exists (select 1 from live.lake_stats) then
    raise exception 'FAIL: a save that left every gift as it was wrote the gifts or the throttle';
  end if;
  -- so a rename right after is followed, in each edition
  update public.profiles set username = 'tester1r' where id = t1;
  if (select username from public.lake_gifts where slot = 0) <> 'tester1r' or (select username from live.lake_gifts where slot = 0) <> 'tester1r' then
    raise exception 'FAIL: a rename right after a save that changed no gift wasn''t followed';
  end if;
  -- a player with no gifts: their save makes no lake_stats row in either edition
  update public.profiles set avatar = avatar || '{"coat": "#111111"}' where id = t2;
  if exists (select 1 from public.lake_stats where user_id = t2) or exists (select 1 from live.lake_stats where user_id = t2) then
    raise exception 'FAIL: a save by a player with no gifts made a lake_stats row';
  end if;

  -- the last follow 9.9 s ago: a new coat is skipped in each edition, and lake_follow_me answers the 100 ms left
  update public.lake_stats set followed_at = now() - interval '9.9 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '9.9 seconds' where user_id = t1;
  update public.profiles set avatar = avatar || '{"coat": "#222222"}' where id = t1;
  if (select coat from public.lake_gifts where slot = 0) <> '#abcdef' or (select coat from live.lake_gifts where slot = 0) <> '#abcdef' then
    raise exception 'FAIL: a save 9.9 s after the last follow was followed';
  end if;
  perform pg_temp.act('t1');
  n := public.lake_follow_me();
  if n is distinct from 100 then raise exception 'FAIL: lake_follow_me 9.9 s into the window answered %, not 100', n; end if;
  n := live.lake_follow_me();
  if n is distinct from 100 then raise exception 'FAIL: live''s lake_follow_me 9.9 s into the window answered %, not 100', n; end if;

  -- exactly 10 s ago: still inside (the window is strict), for a save and for lake_follow_me, which answers 1 ms
  update public.lake_stats set followed_at = now() - interval '10 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '10 seconds' where user_id = t1;
  update public.profiles set avatar = avatar || '{"coat": "#2A2A2A"}' where id = t1;
  if (select coat from public.lake_gifts where slot = 0) <> '#abcdef' or (select coat from live.lake_gifts where slot = 0) <> '#abcdef' then
    raise exception 'FAIL: a save exactly 10 s after the last follow was followed';
  end if;
  n := public.lake_follow_me();
  m := live.lake_follow_me();
  if n is distinct from 1 or m is distinct from 1 then raise exception 'FAIL: lake_follow_me exactly 10 s on answered % and %, not 1', n, m; end if;
  if (select coat from public.lake_gifts where slot = 0) <> '#abcdef' or (select coat from live.lake_gifts where slot = 0) <> '#abcdef' then
    raise exception 'FAIL: lake_follow_me followed exactly 10 s on';
  end if;

  -- 10.000001 s ago: followed in each edition, and a gift already in the new look keeps its place on disk
  insert into public.lake_gifts (slot, user_id, username, coat, wrap, hole) values (1, t1, 'tester1r', '#333333', 0, 'poi-1');
  select ctid::text into c1 from public.lake_gifts where slot = 1;
  update public.lake_stats set followed_at = now() - interval '10.000001 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '10.000001 seconds' where user_id = t1;
  update public.profiles set avatar = avatar || '{"coat": "#333333"}' where id = t1;
  if (select coat from public.lake_gifts where slot = 0) <> '#333333' or (select coat from live.lake_gifts where slot = 0) <> '#333333' then
    raise exception 'FAIL: a save 10.000001 s after the last follow wasn''t followed';
  end if;
  if (select ctid::text from public.lake_gifts where slot = 1) <> c1 then
    raise exception 'FAIL: the follow rewrote a gift already up to date';
  end if;
  -- and lake_follow_me 10.000001 s on: it brings a gift put out of date by hand up to the profile, in each edition
  update public.lake_gifts set coat = '#444444' where slot = 0;
  update live.lake_gifts set coat = '#444444' where slot = 0;
  update public.lake_stats set followed_at = now() - interval '10.000001 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '10.000001 seconds' where user_id = t1;
  n := public.lake_follow_me();
  m := live.lake_follow_me();
  if n is distinct from 0 or m is distinct from 0 or (select coat from public.lake_gifts where slot = 0) <> '#333333' or (select coat from live.lake_gifts where slot = 0) <> '#333333' then
    raise exception 'FAIL: lake_follow_me 10.000001 s on answered % and %, leaving the gifts at % and %', n, m,
      (select coat from public.lake_gifts where slot = 0), (select coat from live.lake_gifts where slot = 0);
  end if;

  -- the window open again, and an owner's check that the beta's gifts can't be #0000ff (added NOT VALID: the rows
  -- already there aren't checked), so the beta's next follow fails and live's doesn't
  update public.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  update live.lake_stats set followed_at = now() - interval '11 seconds' where user_id = t1;
  alter table public.lake_gifts add constraint lake_test_no_blue check (coat <> '#0000ff') not valid;
end $t$;
-- the player saves #0000FF, the app's way: as authenticated, through the profiles policy
set local role authenticated;
do $t$
begin
  perform pg_temp.act('t1');
  update public.profiles set avatar = avatar || '{"coat": "#0000FF"}' where id = auth.uid();
end $t$;
reset role;
do $t$
declare t1 constant uuid := current_setting('lake.t1');
begin
  if (select avatar ->> 'coat' from public.profiles where id = t1) <> '#0000FF' then
    raise exception 'FAIL: a save whose follow failed was lost';
  end if;
  if exists (select 1 from public.lake_gifts where coat <> '#333333')
     or (select followed_at from public.lake_stats where user_id = t1) is distinct from now() - interval '11 seconds' then
    raise exception 'FAIL: the beta''s failed follow changed its gifts or its throttle';
  end if;
  if (select coat from live.lake_gifts where slot = 0) <> '#0000ff' or (select followed_at from live.lake_stats where user_id = t1) is distinct from now() then
    raise exception 'FAIL: live didn''t follow while the beta''s follow failed';
  end if;
end $t$;
-- a save right after: the failed follow took no window, so the beta follows it; live, which followed, is in its window
set local role authenticated;
do $t$
begin
  perform pg_temp.act('t1');
  update public.profiles set avatar = avatar || '{"coat": "#00FF00"}' where id = auth.uid();
end $t$;
reset role;
do $t$
begin
  if exists (select 1 from public.lake_gifts where coat <> '#00ff00') or (select coat from live.lake_gifts where slot = 0) <> '#0000ff' then
    raise exception 'FAIL: the save after a failed follow left the beta at % and live at % (expected #00ff00 and #0000ff)',
      (select string_agg(coat, ',' order by slot) from public.lake_gifts), (select coat from live.lake_gifts where slot = 0);
  end if;
  alter table public.lake_gifts drop constraint lake_test_no_blue;
end $t$;

-- 15. lake_follow_me's own failure: a rewrite that fails (an owner's check, added NOT VALID, against the new name)
-- raises nothing, answers 0, and rolls back what it wrote, its throttle time included, in each edition.
alter table public.lake_gifts add constraint lake_test_no_z check (username <> 'tester1z') not valid;
alter table live.lake_gifts add constraint lake_test_no_z_live check (username <> 'tester1z') not valid;
do $t$
declare t1 constant uuid := current_setting('lake.t1');
begin
  delete from public.lake_gifts;
  delete from live.lake_gifts;
  insert into public.lake_gifts (slot, user_id, username, coat, wrap, hole) values (5, t1, 'tester1', '#123456', 0, 'poi-1');
  insert into live.lake_gifts (slot, user_id, username, coat, wrap, hole) values (5, t1, 'tester1', '#123456', 0, 'poi-1');
  -- the rename leaves the gifts on the old name (its own follow is throttled, or fails on the checks), and the throttles
  -- are opened
  update public.profiles set username = 'tester1z' where id = t1;
  insert into public.lake_stats (user_id, followed_at) values (t1, null) on conflict (user_id) do update set followed_at = null;
  insert into live.lake_stats (user_id, followed_at) values (t1, null) on conflict (user_id) do update set followed_at = null;
end $t$;
set local role authenticated;
do $t$
begin
  perform pg_temp.act('t1');
  if public.lake_follow_me() is distinct from 0 or live.lake_follow_me() is distinct from 0 then
    raise exception 'FAIL: a failed lake_follow_me answered other than 0';
  end if;
end $t$;
reset role;
do $t$
declare t1 constant uuid := current_setting('lake.t1');
begin
  if (select username::text from public.profiles where id = t1) <> 'tester1z' then
    raise exception 'FAIL: the rename was lost';
  end if;
  if (select username from public.lake_gifts where slot = 5) <> 'tester1' or (select username from live.lake_gifts where slot = 5) <> 'tester1' then
    raise exception 'FAIL: a failed lake_follow_me changed gifts';
  end if;
  if (select followed_at from public.lake_stats where user_id = t1) is not null
     or (select followed_at from live.lake_stats where user_id = t1) is not null then
    raise exception 'FAIL: a failed lake_follow_me kept its throttle time: % / %',
      (select followed_at from public.lake_stats where user_id = t1), (select followed_at from live.lake_stats where user_id = t1);
  end if;
end $t$;
alter table public.lake_gifts drop constraint lake_test_no_z;
alter table live.lake_gifts drop constraint lake_test_no_z_live;

do $t$ begin raise notice 'lake: all checks passed'; end $t$;
