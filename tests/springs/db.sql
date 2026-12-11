-- tests/springs/db.sql: 0010_springs.sql (the sky bath's visitors' book) as players, as visitors and as an admin, in
-- both editions.
--   ~/.codemas-localdb/check.sh supabase/migrations/0010_springs.sql tests/springs/db.sql
-- check.sh runs this right after the migration, in one transaction that rolls back, so nothing is kept. now() stands
-- still all the while, so a test ages a signature as the owner (age()).
-- The stack's players (its README): tester1 and tester2 have profiles; an account without one plays player3. The recent
-- list's test adds 9 bathers of its own, rolled back with the rest.
-- The live edition answers NOT_RELEASED until noon ET on Dec 14, so its signing can't run here before then: editions.sql
-- holds its bodies to the beta's line for line, and this checks what each edition lets through either way.

-- Who's who, in settings any role can read.
do $t$
begin
  perform set_config('book.t1', coalesce((select id::text from public.profiles where username = 'tester1'), ''), true);
  perform set_config('book.t2', coalesce((select id::text from public.profiles where username = 'tester2'), ''), true);
  perform set_config('book.p3', coalesce((select u.id::text from auth.users u
                                          where not exists (select 1 from public.profiles p where p.id = u.id)
                                          order by u.id limit 1), ''), true);
  if current_setting('book.t1') = '' or current_setting('book.t2') = '' or current_setting('book.p3') = '' then
    raise exception 'FAIL: the stack has no tester1, tester2 or player3 (ask the lead to run reset.sh)';
  end if;
  if public.current_day() < 1 then raise exception 'FAIL: the beta has no released day, so nobody can sign'; end if;
  if (select count(*) from public.book_signatures) + (select count(*) from live.book_signatures) > 0 then
    raise exception 'FAIL: the book tables start with rows';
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

-- Runs p_sql as the owner and answers its first value as text.
create function pg_temp.val(p_sql text) returns text language plpgsql security definer as $f$
declare v text;
begin
  execute p_sql into v;
  return v;
end $f$;

-- Acts as a test player ('t1', 't2', 'p3', or a bather 'b1'…'b9'), or as a signed-in session with no user in it (null).
create function pg_temp.act(p_who text) returns void language sql as $f$
  select set_config('request.jwt.claims',
                    case when p_who is null then ''
                         else json_build_object('sub', current_setting('book.' || p_who), 'role', 'authenticated')::text end,
                    true);
$f$;

-- Sets p_who's signature in edition p_ed to p_s seconds ago, as the owner; age_of answers how old it is, in seconds.
create function pg_temp.age(p_ed text, p_who text, p_s numeric) returns void language plpgsql security definer as $f$
begin
  execute format('update %I.book_signatures set signed_at = now() - %s * interval ''1 second'' where user_id = %L',
                 p_ed, p_s, current_setting('book.' || p_who));
end $f$;
create function pg_temp.age_of(p_ed text, p_who text) returns text language sql security definer as $f$
  select pg_temp.val(format('select round(extract(epoch from now() - signed_at))::text from %I.book_signatures where user_id = %L',
                            p_ed, current_setting('book.' || p_who)));
$f$;

grant execute on function pg_temp.fails(text, text), pg_temp.val(text), pg_temp.act(text), pg_temp.age(text, text, numeric),
                          pg_temp.age_of(text, text)
  to anon, authenticated;

-- 0. What each role may run and read, in both editions.
do $t$
declare f text; p text;
begin
  foreach f in array array['public', 'live'] loop
    if pg_get_function_result(format('%s.read_book(text)', f)::regprocedure) <> 'jsonb'
       or pg_get_function_result(format('%s.sign_book(text)', f)::regprocedure) <> 'jsonb' then
      raise exception 'FAIL: %''s book functions answer otherwise than jsonb', f;
    end if;
    if not has_function_privilege('anon', format('%s.read_book(text)', f), 'execute')
       or not has_function_privilege('authenticated', format('%s.read_book(text)', f), 'execute')
       or has_function_privilege('anon', format('%s.sign_book(text)', f), 'execute')
       or not has_function_privilege('authenticated', format('%s.sign_book(text)', f), 'execute') then
      raise exception 'FAIL: %''s book functions are granted otherwise', f;
    end if;
    if not (select bool_and(prosecdef) from pg_proc where oid in (format('%s.read_book(text)', f)::regprocedure,
                                                                  format('%s.sign_book(text)', f)::regprocedure)) then
      raise exception 'FAIL: %''s book functions don''t run as their owner', f;
    end if;
    -- no client reads or writes the table: row security on, no policies, nothing granted
    if not (select relrowsecurity from pg_class where oid = format('%s.book_signatures', f)::regclass) then
      raise exception 'FAIL: %.book_signatures has row security off', f;
    end if;
    if exists (select 1 from pg_policies where schemaname = f and tablename = 'book_signatures') then
      raise exception 'FAIL: %.book_signatures has a policy', f;
    end if;
    foreach p in array array['select', 'insert', 'update', 'delete'] loop
      if has_table_privilege('anon', format('%s.book_signatures', f), p)
         or has_table_privilege('authenticated', format('%s.book_signatures', f), p) then
        raise exception 'FAIL: a client may % in %.book_signatures', p, f;
      end if;
      -- service_role (the dashboard's and scripts' key) reaches everything in both editions
      if not has_table_privilege('service_role', format('%s.book_signatures', f), p) then
        raise exception 'FAIL: service_role may not % in %.book_signatures', p, f;
      end if;
    end loop;
    if not has_function_privilege('service_role', format('%s.read_book(text)', f), 'execute')
       or not has_function_privilege('service_role', format('%s.sign_book(text)', f), 'execute') then
      raise exception 'FAIL: service_role may not run %''s book functions', f;
    end if;
  end loop;
  -- and nothing is granted to PUBLIC, in either edition
  if exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
             where p.proname in ('read_book', 'sign_book') and a.grantee = 0) then
    raise exception 'FAIL: PUBLIC may run a book function';
  end if;
end $t$;

-- 1. Signed out: the empty books read in both editions, with no names; no signing, no reading the tables.
set local role anon;
do $t$
declare j jsonb;
begin
  perform pg_temp.act(null);
  perform pg_temp.fails($q$select public.sign_book('sky-bath')$q$, '42501');
  perform pg_temp.fails($q$select live.sign_book('sky-bath')$q$, '42501');
  perform pg_temp.fails($q$select 1 from public.book_signatures$q$, '42501');
  perform pg_temp.fails($q$select 1 from live.book_signatures$q$, '42501');
  j := public.read_book('sky-bath');
  if j <> '{"today": 0, "total": 0, "mine": false, "recent": []}'::jsonb then raise exception 'FAIL: the empty beta book reads %', j; end if;
  j := live.read_book('sky-bath');
  if j <> '{"today": 0, "total": 0, "mine": false, "recent": []}'::jsonb then raise exception 'FAIL: the empty live book reads %', j; end if;
  perform pg_temp.fails($q$select public.read_book('nowhere')$q$, 'NOT_FOUND');
  perform pg_temp.fails($q$select live.read_book(null)$q$, 'NOT_FOUND');
end $t$;
reset role;

-- 2. Signed in, each refusal in its turn: no user, an unknown book, no profile, and the real event before its Day 1.
set local role authenticated;
do $t$
begin
  perform pg_temp.act(null);
  perform pg_temp.fails($q$select public.sign_book('sky-bath')$q$, 'NOT_SIGNED_IN');
  perform pg_temp.fails($q$select live.sign_book('sky-bath')$q$, 'NOT_SIGNED_IN');
  perform pg_temp.act('p3');
  perform pg_temp.fails($q$select public.sign_book('nowhere')$q$, 'NOT_FOUND');
  perform pg_temp.fails($q$select public.sign_book(null)$q$, 'NOT_FOUND');
  perform pg_temp.fails($q$select public.sign_book('sky-bath')$q$, 'NO_PROFILE');
  perform pg_temp.act('t1');
  if live.current_day() < 1 then
    perform pg_temp.fails($q$select live.sign_book('sky-bath')$q$, 'NOT_RELEASED');
  end if;
  if pg_temp.val('select count(*) from public.book_signatures') <> '0'
     or pg_temp.val('select count(*) from live.book_signatures') <> '0' then
    raise exception 'FAIL: a refused signature was kept';
  end if;
end $t$;

-- 3. tester1 signs the beta's book: they see it as theirs, tester2 and player3 see the name, the live book stays empty.
do $t$
declare j jsonb;
begin
  perform pg_temp.act('t1');
  j := public.sign_book('sky-bath');
  if j <> '{"today": 1, "total": 1, "mine": true, "recent": ["tester1"]}'::jsonb then
    raise exception 'FAIL: tester1''s signature answered %', j;
  end if;
  if public.read_book('sky-bath') <> j then raise exception 'FAIL: read_book differs from sign_book''s answer'; end if;
  perform pg_temp.act('t2');
  j := public.read_book('sky-bath');
  if j <> '{"today": 1, "total": 1, "mine": false, "recent": ["tester1"]}'::jsonb then raise exception 'FAIL: tester2 reads %', j; end if;
  perform pg_temp.act('p3');
  j := public.read_book('sky-bath');
  if j <> '{"today": 1, "total": 1, "mine": false, "recent": ["tester1"]}'::jsonb then raise exception 'FAIL: player3 reads %', j; end if;
  j := live.read_book('sky-bath');
  if j <> '{"today": 0, "total": 0, "mine": false, "recent": []}'::jsonb then raise exception 'FAIL: the beta''s signature reached live: %', j; end if;
end $t$;
reset role;

-- 4. Signed out, the same book: the counts, no names.
set local role anon;
do $t$
declare j jsonb;
begin
  perform pg_temp.act(null);
  j := public.read_book('sky-bath');
  if j <> '{"today": 1, "total": 1, "mine": false, "recent": []}'::jsonb then raise exception 'FAIL: a visitor reads %', j; end if;
end $t$;
reset role;

-- 5. Signing again: one row per player, moved to now at most once a minute.
set local role authenticated;
do $t$
begin
  perform pg_temp.act('t1');
  perform pg_temp.age('public', 't1', 30);
  perform public.sign_book('sky-bath');
  if pg_temp.age_of('public', 't1') <> '30' then raise exception 'FAIL: a signature 30 s old was moved (now % s old)', pg_temp.age_of('public', 't1'); end if;
  perform pg_temp.age('public', 't1', 120);
  perform public.sign_book('sky-bath');
  if pg_temp.age_of('public', 't1') <> '0' then raise exception 'FAIL: a signature 2 minutes old wasn''t moved to now'; end if;
  if pg_temp.val('select count(*) from public.book_signatures') <> '1' then raise exception 'FAIL: signing again added a row'; end if;
end $t$;
reset role;

-- 6. Nine bathers who signed an hour apart (as the owner; rolled back with the rest).
do $t$
declare u uuid;
begin
  for i in 1..9 loop
    u := gen_random_uuid();
    insert into auth.users (id, aud, role) values (u, 'authenticated', 'authenticated');
    insert into public.profiles (id, full_name, username) values (u, 'Bather ' || i, 'bather_' || i);
    insert into public.book_signatures (book, user_id, signed_at) values ('sky-bath', u, now() - i * interval '1 hour');
    perform set_config('book.b' || i, u::text, true);
  end loop;
  perform pg_temp.age('public', 't1', 90);
end $t$;

-- 7. The recent list holds the 8 latest, newest first, under the names the profiles have now; today is the last 24
-- hours; a deleted profile takes its signature with it.
set local role authenticated;
do $t$
declare j jsonb;
begin
  perform pg_temp.act('t2');
  j := public.sign_book('sky-bath');
  if j <> '{"today": 11, "total": 11, "mine": true,
            "recent": ["tester2", "tester1", "bather_1", "bather_2", "bather_3", "bather_4", "bather_5", "bather_6"]}'::jsonb then
    raise exception 'FAIL: the book with 11 signatures reads %', j;
  end if;
  perform pg_temp.age('public', 'b9', 25 * 3600);
  perform pg_temp.age('public', 'b8', 24 * 3600 - 1);
  j := public.read_book('sky-bath');
  if (j ->> 'today')::int <> 10 or (j ->> 'total')::int <> 11 then raise exception 'FAIL: 25 h and just under 24 h old count as %', j; end if;
  -- exactly 24 hours old is yesterday's
  perform pg_temp.age('public', 'b8', 24 * 3600);
  j := public.read_book('sky-bath');
  if (j ->> 'today')::int <> 9 or (j ->> 'total')::int <> 11 then raise exception 'FAIL: exactly 24 h old counts as %', j; end if;
  perform pg_temp.val(format('update public.profiles set username = %L where id = %L returning 1', 'bather_one', current_setting('book.b1')));
  perform pg_temp.val(format('delete from public.profiles where id = %L returning 1', current_setting('book.b2')));
  j := public.read_book('sky-bath');
  if j <> '{"today": 8, "total": 10, "mine": true,
            "recent": ["tester2", "tester1", "bather_one", "bather_3", "bather_4", "bather_5", "bather_6", "bather_7"]}'::jsonb then
    raise exception 'FAIL: after a rename and a deleted profile the book reads %', j;
  end if;
  -- a bather reads it as theirs
  perform pg_temp.act('b5');
  if (public.read_book('sky-bath') ->> 'mine')::boolean is not true then raise exception 'FAIL: bather_5 doesn''t find their signature'; end if;
end $t$;
reset role;

-- 8. The real event's book: refused before its Day 1 (above); from then on it signs on its own, apart from the beta's.
set local role authenticated;
do $t$
declare j jsonb;
begin
  if live.current_day() >= 1 then
    perform pg_temp.act('t1');
    j := live.sign_book('sky-bath');
    if j <> '{"today": 1, "total": 1, "mine": true, "recent": ["tester1"]}'::jsonb then raise exception 'FAIL: live''s first signature answered %', j; end if;
    if (public.read_book('sky-bath') ->> 'total')::int <> 10 then raise exception 'FAIL: the live signature reached the beta'; end if;
  end if;
end $t$;
reset role;

select 'springs db.sql: all checks passed' as result;
