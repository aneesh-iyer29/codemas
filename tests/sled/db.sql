-- tests/sled/db.sql: 0004_sled.sql as players, as visitors and as an admin, in both editions.
--   ~/.codemas-localdb/check.sh supabase/migrations/0004_sled.sql tests/sled/db.sql
-- check.sh runs this right after the migration, in one transaction that rolls back, so nothing is kept. now() stands
-- still all the while, so a test ages a token and clears the 25 s rule as the owner (tok() and unsoon()).
-- The stack's players (its README): tester1 and tester2 have profiles; an account without one plays player3. The
-- board's test adds 11 more players of its own, rolled back with the rest.
-- The live edition answers NOT_RELEASED until Dec 14 (its questions can never open early), so its full path can't run
-- here: editions.sql holds its bodies to the beta's line for line, and this checks what each edition lets through.

-- Who's who, in settings any role can read.
do $t$
begin
  perform set_config('sled.t1', coalesce((select id::text from public.profiles where username = 'tester1'), ''), true);
  perform set_config('sled.t2', coalesce((select id::text from public.profiles where username = 'tester2'), ''), true);
  perform set_config('sled.p3', coalesce((select u.id::text from auth.users u
                                          where not exists (select 1 from public.profiles p where p.id = u.id)
                                          order by u.id limit 1), ''), true);
  if current_setting('sled.t1') = '' or current_setting('sled.t2') = '' then
    raise exception 'FAIL: the stack has no tester1 or tester2 (ask the lead to run reset.sh)';
  end if;
  if public.current_day() < 1 then raise exception 'FAIL: the beta has no released day, so nobody can ride'; end if;
  if (select count(*) from public.sled_runs) + (select count(*) from live.sled_runs) > 0 then
    raise exception 'FAIL: the sled tables start with rows';
  end if;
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

-- Runs p_sql as the owner; val answers its first value as text.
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
                         else json_build_object('sub', current_setting('sled.' || p_who), 'role', 'authenticated')::text end,
                    true);
$f$;

-- A token for the acting player from the beta's start_sled_run(), handed out p_age seconds ago.
create function pg_temp.tok(p_age numeric) returns uuid language plpgsql as $f$
declare v uuid := public.start_sled_run();
begin
  perform pg_temp.own(format('update public.sled_tokens set issued_at = now() - %s * interval ''1 second'' where token = %L', p_age, v));
  return v;
end $f$;

-- Ages every arrival by 30 s, so the next one isn't TOO_SOON.
create function pg_temp.unsoon() returns void language sql security definer as $f$
  update public.sled_runs set updated_at = now() - interval '30 seconds';
  update live.sled_runs set updated_at = now() - interval '30 seconds';
$f$;

grant execute on function pg_temp.fails(text, text), pg_temp.own(text), pg_temp.val(text), pg_temp.act(text),
                          pg_temp.tok(numeric), pg_temp.unsoon()
  to anon, authenticated;

-- 0. What each role may run, and the board's shape: names, times and days, nothing else.
do $t$
declare f text; p text;
begin
  foreach f in array array['public', 'live'] loop
    if pg_get_function_result(format('%s.sled_board()', f)::regprocedure) <> 'TABLE(username text, best_ms integer, day integer)' then
      raise exception 'FAIL: %.sled_board() answers %', f, pg_get_function_result(format('%s.sled_board()', f)::regprocedure);
    end if;
    if not has_function_privilege('anon', format('%s.sled_board()', f), 'execute')
       or not has_function_privilege('authenticated', format('%s.sled_board()', f), 'execute')
       or has_function_privilege('anon', format('%s.start_sled_run()', f), 'execute')
       or has_function_privilege('anon', format('%s.record_sled_run(uuid, int, int, int)', f), 'execute')
       or has_function_privilege('anon', format('%s.my_sled()', f), 'execute')
       or not has_function_privilege('authenticated', format('%s.start_sled_run()', f), 'execute')
       or not has_function_privilege('authenticated', format('%s.record_sled_run(uuid, int, int, int)', f), 'execute')
       or not has_function_privilege('authenticated', format('%s.my_sled()', f), 'execute') then
      raise exception 'FAIL: %''s sled functions are granted otherwise', f;
    end if;
    if has_table_privilege('anon', format('%s.sled_runs', f), 'select') or has_table_privilege('authenticated', format('%s.sled_runs', f), 'select')
       or has_table_privilege('anon', format('%s.sled_tokens', f), 'select') or has_table_privilege('authenticated', format('%s.sled_tokens', f), 'select') then
      raise exception 'FAIL: a client may read %''s sled tables', f;
    end if;
    -- service_role (the dashboard's and scripts' key) reaches everything in both editions
    foreach p in array array['select', 'insert', 'update', 'delete'] loop
      if not has_table_privilege('service_role', format('%s.sled_runs', f), p)
         or not has_table_privilege('service_role', format('%s.sled_tokens', f), p) then
        raise exception 'FAIL: service_role may not % in %''s sled tables', p, f;
      end if;
    end loop;
    if not has_function_privilege('service_role', format('%s.start_sled_run()', f), 'execute')
       or not has_function_privilege('service_role', format('%s.record_sled_run(uuid, int, int, int)', f), 'execute')
       or not has_function_privilege('service_role', format('%s.my_sled()', f), 'execute')
       or not has_function_privilege('service_role', format('%s.sled_board()', f), 'execute') then
      raise exception 'FAIL: service_role may not run %''s sled functions', f;
    end if;
  end loop;
  -- and nothing is granted to PUBLIC, in either edition
  if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
             where p.proname in ('start_sled_run', 'record_sled_run', 'my_sled', 'sled_board') and a.grantee = 0) then
    raise exception 'FAIL: PUBLIC may run a sled function';
  end if;
end $t$;

-- 1. Signed out: no riding in either edition, and no reading the tables; the board only.
set local role anon;
do $t$
begin
  perform pg_temp.fails($q$select public.start_sled_run()$q$, '42501');
  perform pg_temp.fails($q$select live.start_sled_run()$q$, '42501');
  perform pg_temp.fails($q$select public.record_sled_run(null, null, 0, 0)$q$, '42501');
  perform pg_temp.fails($q$select live.record_sled_run(null, null, 0, 0)$q$, '42501');
  perform pg_temp.fails($q$select public.my_sled()$q$, '42501');
  perform pg_temp.fails($q$select live.my_sled()$q$, '42501');
  perform * from public.sled_board();
  perform * from live.sled_board();
  perform pg_temp.fails($q$select 1 from public.sled_runs$q$, '42501');
  perform pg_temp.fails($q$select 1 from live.sled_runs$q$, '42501');
  perform pg_temp.fails($q$select 1 from public.sled_tokens$q$, '42501');
  perform pg_temp.fails($q$select 1 from live.sled_tokens$q$, '42501');
end $t$;
reset role;

set local role authenticated;

-- 2. A session with no user, and an account with no profile. my_sled answers an empty day to the first.
do $t$
declare j jsonb;
begin
  perform pg_temp.act(null);
  perform pg_temp.fails($q$select public.start_sled_run()$q$, 'NOT_SIGNED_IN');
  perform pg_temp.fails($q$select live.start_sled_run()$q$, 'NOT_SIGNED_IN');
  perform pg_temp.fails($q$select public.record_sled_run(null, null, 0, 0)$q$, 'NOT_SIGNED_IN');
  perform pg_temp.fails($q$select live.record_sled_run(null, null, 0, 0)$q$, 'NOT_SIGNED_IN');
  j := public.my_sled();
  if j <> jsonb_build_object('day', public.current_day(), 'best_ms', null, 'runs', 0, 'assist', null, 'arrived', false) then
    raise exception 'FAIL: my_sled with no user answered %', j;
  end if;
  if current_setting('sled.p3') <> '' then
    perform pg_temp.act('p3');
    perform pg_temp.fails($q$select public.start_sled_run()$q$, 'NO_PROFILE');
    perform pg_temp.fails($q$select public.record_sled_run(null, null, 0, 0)$q$, 'NO_PROFILE');
  end if;
end $t$;

-- 3. A player can't write or read the tables themselves.
do $t$
begin
  perform pg_temp.act('t1');
  perform pg_temp.fails($q$insert into public.sled_runs (user_id, day, best_ms) values (auth.uid(), public.current_day(), 40000)$q$, '42501');
  perform pg_temp.fails($q$insert into live.sled_runs (user_id, day, best_ms) values (auth.uid(), 1, 40000)$q$, '42501');
  perform pg_temp.fails($q$update public.sled_runs set best_ms = 40000$q$, '42501');
  perform pg_temp.fails($q$delete from public.sled_runs$q$, '42501');
  perform pg_temp.fails($q$insert into public.sled_tokens (token, user_id, issued_at) values (gen_random_uuid(), auth.uid(), now() - interval '1 hour')$q$, '42501');
  perform pg_temp.fails($q$insert into live.sled_tokens (token, user_id, issued_at) values (gen_random_uuid(), auth.uid(), now() - interval '1 hour')$q$, '42501');
  perform pg_temp.fails($q$update public.sled_tokens set issued_at = now() - interval '1 hour'$q$, '42501');
  perform pg_temp.fails($q$select 1 from public.sled_runs$q$, '42501');
  perform pg_temp.fails($q$select 1 from public.sled_tokens$q$, '42501');
end $t$;

-- 4. Tokens and times in the beta.
do $t$
declare
  d int := public.current_day();
  t1 uuid := current_setting('sled.t1')::uuid;
  k uuid;
  k2 uuid;
  j jsonb;
begin
  perform pg_temp.act('t1');
  k := public.start_sled_run();
  if pg_temp.val(format('select count(*) from public.sled_tokens where token = %L and user_id = %L', k, t1)) <> '1' then
    raise exception 'FAIL: start_sled_run kept no token of tester1''s';
  end if;
  -- a time claimed sooner than its token allows (5 s of slack) is refused, and the refusal keeps nothing
  perform pg_temp.fails(format('select public.record_sled_run(%L, 50000, 2, 0)', k), 'BAD_TIME');
  perform pg_temp.own(format('update public.sled_tokens set issued_at = now() - interval ''44.9 seconds'' where token = %L', k));
  perform pg_temp.fails(format('select public.record_sled_run(%L, 50000, 2, 0)', k), 'BAD_TIME');
  if pg_temp.val(format('select count(*) from public.sled_tokens where token = %L', k)) <> '1'
     or pg_temp.val('select count(*) from public.sled_runs') <> '0' then
    raise exception 'FAIL: a refused time kept something, or used up its token';
  end if;
  -- old enough: the time counts, and the token is used up
  perform pg_temp.own(format('update public.sled_tokens set issued_at = now() - interval ''45 seconds'' where token = %L', k));
  j := public.record_sled_run(k, 50000, 2, 0);
  if j <> jsonb_build_object('day', d, 'best_ms', 50000, 'runs', 1, 'timed', true, 'rank', 1) then
    raise exception 'FAIL: the first timed run answered %', j;
  end if;
  if pg_temp.val(format('select count(*) from public.sled_tokens where token = %L', k)) <> '0' then
    raise exception 'FAIL: the token outlived its run';
  end if;
  if pg_temp.val(format('select row(best_ms, runs, crashes, assist, arrived_at = now(), updated_at = now())::text
                         from public.sled_runs where user_id = %L and day = %s', t1, d)) <> '(50000,1,2,0,t,t)' then
    raise exception 'FAIL: the first run''s row is %', pg_temp.val(format('select row(s.*)::text from public.sled_runs s where user_id = %L', t1));
  end if;
  -- another arrival within 25 s is TOO_SOON, and that keeps its token too
  k2 := pg_temp.tok(60);
  perform pg_temp.fails(format('select public.record_sled_run(%L, 47000, 0, 0)', k2), 'TOO_SOON');
  perform pg_temp.fails($q$select public.record_sled_run(null, null, 0, 2)$q$, 'TOO_SOON');
  if pg_temp.val(format('select count(*) from public.sled_tokens where token = %L', k2)) <> '1' then
    raise exception 'FAIL: TOO_SOON used up the token';
  end if;
  -- a faster time is the new best; a slower one counts as a run and leaves the best
  perform pg_temp.unsoon();
  j := public.record_sled_run(k2, 47000, 0, 0);
  if j <> jsonb_build_object('day', d, 'best_ms', 47000, 'runs', 2, 'timed', true, 'rank', 1) then
    raise exception 'FAIL: the faster run answered %', j;
  end if;
  perform pg_temp.unsoon();
  k := pg_temp.tok(60);
  j := public.record_sled_run(k, 52000, 1, 0);
  if j <> jsonb_build_object('day', d, 'best_ms', 47000, 'runs', 3, 'timed', true, 'rank', 1) then
    raise exception 'FAIL: the slower run answered %', j;
  end if;
  -- a used token, no token, someone else's token, an assist: the arrival counts, the time doesn't
  perform pg_temp.unsoon();
  j := public.record_sled_run(k, 41000, 0, 0);
  if j ->> 'timed' <> 'false' or (j ->> 'best_ms')::int <> 47000 or (j ->> 'runs')::int <> 4 then
    raise exception 'FAIL: a used token''s time answered %', j;
  end if;
  perform pg_temp.unsoon();
  j := public.record_sled_run(null, 41000, 0, 0);
  if j ->> 'timed' <> 'false' or (j ->> 'best_ms')::int <> 47000 then raise exception 'FAIL: a time with no token answered %', j; end if;
  perform pg_temp.act('t2');
  k := pg_temp.tok(60);
  perform pg_temp.act('t1');
  perform pg_temp.unsoon();
  j := public.record_sled_run(k, 41000, 0, 0);
  if j ->> 'timed' <> 'false' or (j ->> 'best_ms')::int <> 47000 then raise exception 'FAIL: tester2''s token timed tester1''s run: %', j; end if;
  if pg_temp.val(format('select count(*) from public.sled_tokens where token = %L', k)) <> '1' then
    raise exception 'FAIL: tester1 used up tester2''s token';
  end if;
  perform pg_temp.unsoon();
  k := pg_temp.tok(60);
  j := public.record_sled_run(k, 41000, 0, 1);
  if j ->> 'timed' <> 'false' or (j ->> 'best_ms')::int <> 47000 then raise exception 'FAIL: an assisted time answered %', j; end if;
  if pg_temp.val(format('select count(*) from public.sled_tokens where token = %L', k)) <> '0' then
    raise exception 'FAIL: an assisted run kept its token';
  end if;
  if pg_temp.val(format('select row(best_ms, runs, crashes, assist)::text from public.sled_runs where user_id = %L', t1)) <> '(47000,7,3,0)' then
    raise exception 'FAIL: after seven arrivals tester1''s row is %', pg_temp.val(format('select row(s.*)::text from public.sled_runs s where user_id = %L', t1));
  end if;
  -- inputs out of range, with today's rule out of the way
  perform pg_temp.unsoon();
  perform pg_temp.fails($q$select public.record_sled_run(null, null, 0, 3)$q$, 'BAD_INPUT');
  perform pg_temp.fails($q$select public.record_sled_run(null, null, 0, -1)$q$, 'BAD_INPUT');
  perform pg_temp.fails($q$select public.record_sled_run(null, null, 0, null)$q$, 'BAD_INPUT');
  perform pg_temp.fails($q$select public.record_sled_run(null, null, -1, 0)$q$, 'BAD_INPUT');
  perform pg_temp.fails($q$select public.record_sled_run(null, null, 1001, 0)$q$, 'BAD_INPUT');
  perform pg_temp.fails($q$select public.record_sled_run(null, null, null, 0)$q$, 'BAD_INPUT');
  perform pg_temp.fails($q$select public.record_sled_run(null, 39999, 0, 0)$q$, 'BAD_TIME');
  perform pg_temp.fails($q$select public.record_sled_run(null, 600001, 0, 0)$q$, 'BAD_TIME');
  k := pg_temp.tok(600);
  perform pg_temp.fails(format('select public.record_sled_run(%L, 39999, 0, 0)', k), 'BAD_TIME');
  -- my_sled: tester1's day so far, tester2's still empty
  j := public.my_sled();
  if j <> jsonb_build_object('day', d, 'best_ms', 47000, 'runs', 7, 'assist', 0, 'arrived', true) then
    raise exception 'FAIL: tester1''s my_sled answered %', j;
  end if;
  perform pg_temp.act('t2');
  j := public.my_sled();
  if j <> jsonb_build_object('day', d, 'best_ms', null, 'runs', 0, 'assist', null, 'arrived', false) then
    raise exception 'FAIL: tester2''s my_sled before riding answered %', j;
  end if;
  -- tester2 gets down with the guide, then on the easier run: arrived, no time, the lowest assist
  j := public.record_sled_run(null, null, 3, 2);
  if j <> jsonb_build_object('day', d, 'best_ms', null, 'runs', 1, 'timed', false, 'rank', null) then
    raise exception 'FAIL: tester2''s guided run answered %', j;
  end if;
  perform pg_temp.unsoon();
  perform public.record_sled_run(null, null, 0, 1);
  j := public.my_sled();
  if j <> jsonb_build_object('day', d, 'best_ms', null, 'runs', 2, 'assist', 1, 'arrived', true) then
    raise exception 'FAIL: tester2''s my_sled after two assisted runs answered %', j;
  end if;
end $t$;

-- 5. Each player keeps at most 8 tokens, none older than an hour.
do $t$
declare t1 uuid := current_setting('sled.t1')::uuid;
begin
  perform pg_temp.act('t1');
  for i in 1 .. 10 loop perform public.start_sled_run(); end loop;
  if pg_temp.val(format('select count(*) from public.sled_tokens where user_id = %L', t1)) <> '8' then
    raise exception 'FAIL: after 10 tokens tester1 keeps %', pg_temp.val(format('select count(*) from public.sled_tokens where user_id = %L', t1));
  end if;
  perform pg_temp.own(format('update public.sled_tokens set issued_at = now() - interval ''61 minutes'' where user_id = %L', t1));
  perform public.start_sled_run();
  if pg_temp.val(format('select count(*) from public.sled_tokens where user_id = %L', t1)) <> '1' then
    raise exception 'FAIL: tokens over an hour old outlived the next start';
  end if;
  if pg_temp.val(format('select count(*) from public.sled_tokens where user_id = %L', current_setting('sled.t2'))) <> '1' then
    raise exception 'FAIL: tester1''s starts touched tester2''s tokens';
  end if;
end $t$;

-- 6. The board: today's 10 fastest times, ties by name, the assisted and other days and the other edition left out.
reset role;
do $t$
declare d int := public.current_day(); u uuid;
begin
  for i in 1 .. 11 loop
    u := ('00000000-0000-4000-8000-00000005' || lpad(i::text, 4, '0'))::uuid;
    insert into auth.users (id, aud, role) values (u, 'authenticated', 'authenticated');
    insert into public.profiles (id, full_name, username) values (u, 'Sled ' || i, 'sledder_' || lpad(i::text, 2, '0'));
    -- sledder_01 ties tester1 at 47000; sledder_11 is slowest and falls off the 10
    insert into public.sled_runs (user_id, day, best_ms, runs, assist, arrived_at)
    values (u, d, case when i = 1 then 47000 else 44000 + i * 500 end, 1, 0, now());
  end loop;
  -- a faster time yesterday, and one in the other edition, which today's beta board never shows
  if d >= 2 then
    insert into public.sled_runs (user_id, day, best_ms, runs, assist, arrived_at)
    values ('00000000-0000-4000-8000-000000050011', d - 1, 40000, 1, 0, now());
  end if;
  insert into live.sled_runs (user_id, day, best_ms, runs, assist, arrived_at)
  values ('00000000-0000-4000-8000-000000050011', 1, 40000, 1, 0, now());
end $t$;
set local role anon;
do $t$
declare got text; want text; d int := pg_temp.val('select public.current_day()')::int;
begin
  select string_agg(format('%s %s %s', username, best_ms, day), ', ' order by best_ms, username) into got from public.sled_board();
  -- 44000 + i·500 for i = 2..10 is 45000..49000; sledder_01 and tester1 tie at 47000, ordered by name
  want := format('sledder_02 45000 %1$s, sledder_03 45500 %1$s, sledder_04 46000 %1$s, sledder_05 46500 %1$s, '
                 'sledder_01 47000 %1$s, sledder_06 47000 %1$s, tester1 47000 %1$s, sledder_07 47500 %1$s, '
                 'sledder_08 48000 %1$s, sledder_09 48500 %1$s', d);
  if got is distinct from want then raise exception E'FAIL: the beta''s board is\n  %\nnot\n  %', got, want; end if;
  if (select count(*) from public.sled_board()) <> 10 then raise exception 'FAIL: the board has other than 10 rows'; end if;
  -- live has a Day 1 time (sledder_11's), which its board doesn't show before Day 1
  if pg_temp.val('select live.current_day()')::int < 1 and exists (select 1 from live.sled_board()) then
    raise exception 'FAIL: the live board shows rows before its Day 1';
  end if;
end $t$;
reset role;
set local role authenticated;
do $t$
declare j jsonb; k uuid;
begin
  -- the rank counts only those strictly faster: four beat 47000 (45000 to 46500), and the two others at 47000 tie
  perform pg_temp.act('t1');
  perform pg_temp.unsoon();
  k := pg_temp.tok(60);
  j := public.record_sled_run(k, 48000, 0, 0);
  if (j ->> 'rank')::int <> 5 then raise exception 'FAIL: tester1''s rank at 47000 is % (answer %)', j ->> 'rank', j; end if;
  -- the editions keep apart: tester1's beta rides are nowhere in live
  j := live.my_sled();
  if (j ->> 'runs')::int <> 0 or (j ->> 'arrived')::boolean then raise exception 'FAIL: live.my_sled sees the beta''s rides: %', j; end if;
  if pg_temp.val('select live.current_day()')::int < 1 then
    perform pg_temp.fails($q$select live.start_sled_run()$q$, 'NOT_RELEASED');
    perform pg_temp.fails($q$select live.record_sled_run(null, null, 0, 0)$q$, 'NOT_RELEASED');
    if j <> jsonb_build_object('day', 0, 'best_ms', null, 'runs', 0, 'assist', null, 'arrived', false) then
      raise exception 'FAIL: live.my_sled before Day 1 answered %', j;
    end if;
  end if;
end $t$;
reset role;

-- 7. A player's profile going takes their rows and tokens in both editions with it.
do $t$
declare u uuid := '00000000-0000-4000-8000-000000050011';
begin
  insert into public.sled_tokens (token, user_id) values (gen_random_uuid(), u);
  insert into live.sled_tokens (token, user_id) values (gen_random_uuid(), u);
  delete from public.profiles where id = u;
  if (select count(*) from public.sled_runs where user_id = u) + (select count(*) from live.sled_runs where user_id = u)
     + (select count(*) from public.sled_tokens where user_id = u) + (select count(*) from live.sled_tokens where user_id = u) > 0 then
    raise exception 'FAIL: a deleted profile left sled rows or tokens';
  end if;
end $t$;

-- 8. The edges, to the millisecond: the floor and the 5 s of slack, the 25 s rule, a token's hour; an untimed arrival
-- uses its token up too.
set local role authenticated;
do $t$
declare k uuid; j jsonb;
begin
  perform pg_temp.act('t1');
  perform pg_temp.unsoon();
  -- 40.000 s on a token 35.000 s old counts; on one 34.999 s old it is BAD_TIME, and the token stays
  k := pg_temp.tok(34.999);
  perform pg_temp.fails(format('select public.record_sled_run(%L, 40000, 0, 0)', k), 'BAD_TIME');
  if pg_temp.val(format('select count(*) from public.sled_tokens where token = %L', k)) <> '1' then
    raise exception 'FAIL: a refused 40 s time used up its token';
  end if;
  perform pg_temp.own(format('update public.sled_tokens set issued_at = now() - interval ''35 seconds'' where token = %L', k));
  j := public.record_sled_run(k, 40000, 0, 0);
  if j ->> 'timed' <> 'true' or (j ->> 'best_ms')::int <> 40000 then
    raise exception 'FAIL: 40.000 s on a token 35 s old answered %', j;
  end if;
  -- 24.999 s after an arrival is TOO_SOON; 25.000 s goes through
  perform pg_temp.own('update public.sled_runs set updated_at = now() - interval ''24.999 seconds''');
  perform pg_temp.fails($q$select public.record_sled_run(null, null, 0, 2)$q$, 'TOO_SOON');
  perform pg_temp.own('update public.sled_runs set updated_at = now() - interval ''25 seconds''');
  perform public.record_sled_run(null, null, 0, 2);
  -- an arrival with no time and no assist uses its token up
  perform pg_temp.unsoon();
  k := pg_temp.tok(60);
  j := public.record_sled_run(k, null, 0, 0);
  if j ->> 'timed' <> 'false' or pg_temp.val(format('select count(*) from public.sled_tokens where token = %L', k)) <> '0' then
    raise exception 'FAIL: an untimed arrival answered % or kept its token', j;
  end if;
  -- a token 59 min 59 s old still times a run; one 60 min 1 s old times nothing, and is used up all the same
  perform pg_temp.unsoon();
  k := pg_temp.tok(3599);
  j := public.record_sled_run(k, 50000, 0, 0);
  if j ->> 'timed' <> 'true' then raise exception 'FAIL: a token 59:59 old answered %', j; end if;
  perform pg_temp.unsoon();
  k := pg_temp.tok(3601);
  j := public.record_sled_run(k, 50000, 0, 0);
  if j ->> 'timed' <> 'false' or pg_temp.val(format('select count(*) from public.sled_tokens where token = %L', k)) <> '0' then
    raise exception 'FAIL: a token over an hour old answered % or was kept', j;
  end if;
end $t$;
reset role;

-- 9. Deleting a day: live's is refused while a sled row stands on it (its key restricts), the beta's takes its sled
-- rows with it (an admin's edit, with edit_beta on).
do $t$
declare t1 uuid := current_setting('sled.t1')::uuid; d int; c text;
begin
  insert into live.sled_runs (user_id, day, runs) values (t1, 1, 1);
  begin
    delete from live.questions where day = 1;
    raise exception 'FAIL: a live day with a sled row was deleted';
  exception when foreign_key_violation then
    get stacked diagnostics c = constraint_name;
    if c <> 'sled_runs_day_fkey' then raise exception 'FAIL: deleting a live day was refused by %, not the sled''s key', c; end if;
  end;
  d := (select min(day) from public.questions where day <> public.current_day());
  if d is null then raise exception 'FAIL: the stack has only one beta day'; end if;
  insert into public.sled_runs (user_id, day, runs) values (t1, d, 1);
  perform set_config('codemas.edit_beta', 'on', true);
  delete from public.questions where day = d;
  perform set_config('codemas.edit_beta', '', true);
  if exists (select 1 from public.sled_runs where day = d) then raise exception 'FAIL: deleting a beta day left its sled rows'; end if;
end $t$;

select 'sled db.sql: all checks passed' as result;
