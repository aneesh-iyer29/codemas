-- Checks that the two editions (0003_live_edition.sql) stay apart and alike. Run as the database owner against a
-- database with every migration applied, for example the local stack:
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/editions.sql
-- It changes nothing (everything runs in one transaction that rolls back) and stops at the first failed check.
begin;

-- Twins: every public function but the shared ones has a live twin and nothing else is in live; each twin is its
-- public original line for line once "public." and "live." are dropped. Dropping them hides a schema swap, so live
-- bodies may name only the shared helpers in public, and no public body may name live at all.
do $$
declare
  shared constant text[] := array['server_time', 'profile_names',                     -- RPCs both editions call (SHARED_RPCS)
                                  'normalize_handle', 'enforce_clean_username',       -- the username check
                                  'codemas_score', 'json_bytes', 'beta_puzzles_locked'];
  f text;
  pub text;
  liv text;
  bad text;
  norm constant text := '\m(public|live)\.';
begin
  select string_agg(coalesce(p.proname, l.proname), ', ') into bad
  from (select proname from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f' and proname <> all (shared)
          and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = pg_proc.oid and d.deptype = 'e')) p
  full join (select proname from pg_proc where pronamespace = 'live'::regnamespace) l using (proname)
  where p.proname is null or l.proname is null;
  if bad is not null then raise exception 'functions without a twin in the other edition: %', bad; end if;

  for f in select proname from pg_proc where pronamespace = 'live'::regnamespace order by 1 loop
    select regexp_replace(regexp_replace(pg_get_functiondef(p.oid), norm, '', 'g'), 'search_path TO ''public''', 'search_path TO ''E''')
      into pub from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f;
    select regexp_replace(regexp_replace(pg_get_functiondef(p.oid), norm, '', 'g'), 'search_path TO ''live''', 'search_path TO ''E''')
      into liv from pg_proc p where p.pronamespace = 'live'::regnamespace and p.proname = f;
    if pub <> liv then raise exception E'live.% differs from public.%:\n--- public\n%\n--- live\n%', f, f, pub, liv; end if;
  end loop;

  select string_agg(distinct p.proname || ' -> public.' || m[1], ', ') into bad
  from pg_proc p, regexp_matches(p.prosrc, '\mpublic\.([A-Za-z_]+)', 'g') m
  where p.pronamespace = 'live'::regnamespace and m[1] not in ('profiles', 'codemas_score', 'json_bytes');
  if bad is not null then raise exception 'live functions reach into public beyond the shared helpers: %', bad; end if;

  -- (beta_puzzles_locked names live only in its message, which says where real puzzles go)
  select string_agg(p.proname, ', ') into bad
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.proname <> 'beta_puzzles_locked' and p.prosrc ~ '\mlive\.';
  if bad is not null then raise exception 'public functions name live: %', bad; end if;
end $$;

-- Table twins: each live table has its public original's columns and row policies, schema names aside. Constraints
-- may be stricter in live (the calendar check, on delete restrict), so they aren't compared.
do $$
declare bad text;
begin
  with cols as (
    select n.nspname as s, c.relname as t, a.attname as col,
           format_type(a.atttypid, a.atttypmod) || case when a.attnotnull then ' not null' else '' end
             || coalesce(' default ' || regexp_replace(pg_get_expr(d.adbin, d.adrelid), '\m(public|live)\.', '', 'g'), '')
             || case when a.attidentity <> '' then ' identity ' || a.attidentity::text else '' end as def
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where n.nspname in ('public', 'live') and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
      and c.relname in (select relname from pg_class where relnamespace = 'live'::regnamespace and relkind = 'r')
  )
  select string_agg(distinct coalesce(p.t, l.t) || '.' || coalesce(p.col, l.col), ', ') into bad
  from (select * from cols where s = 'public') p
  full join (select * from cols where s = 'live') l on l.t = p.t and l.col = p.col
  where p.def is distinct from l.def;
  if bad is not null then raise exception 'live and public columns differ: %', bad; end if;

  with pol as (
    select schemaname as s, tablename as t, policyname as name,
           concat_ws(' | ', cmd, permissive, roles::text,
                     regexp_replace(coalesce(qual, ''), '\m(public|live)\.', '', 'g'),
                     regexp_replace(coalesce(with_check, ''), '\m(public|live)\.', '', 'g')) as def
    from pg_policies
    where schemaname in ('public', 'live')
      and tablename in (select relname from pg_class where relnamespace = 'live'::regnamespace and relkind = 'r')
  )
  select string_agg(coalesce(p.t, l.t) || ' "' || coalesce(p.name, l.name) || '"', ', ') into bad
  from (select * from pol where s = 'public') p
  full join (select * from pol where s = 'live') l on l.t = p.t and l.name = p.name
  where p.def is distinct from l.def;
  if bad is not null then raise exception 'live and public row policies differ: %', bad; end if;
end $$;

-- Policies stay in their edition, by what pg_depend records each policy naming (schema and all, however it prints).
-- A live policy (on a live table, or naming anything in live, 'live-questions' or 'live:world') names nothing in
-- public but profiles; a beta policy (on a beta table, or naming 'questions' or 'world') names nothing in live. Each
-- bucket's PDF policy calls its own edition's check, and no storage policy leaves out the bucket.
do $$
declare bad text;
begin
  with p as (
    select pol.oid, pol.polrelid, pol.polrelid::regclass::text || ' "' || pol.polname || '"' as label,
           t.relnamespace::regnamespace::text as tbl_schema,
           coalesce(pg_get_expr(pol.polqual, pol.polrelid), '') || ' ' || coalesce(pg_get_expr(pol.polwithcheck, pol.polrelid), '') as expr
    from pg_policy pol join pg_class t on t.oid = pol.polrelid
  ), refs as (
    select p.oid, n.nspname as ref_schema, n.nspname || '.' || coalesce(c.relname, f.proname) as ref
    from p
    join pg_depend d on d.classid = 'pg_policy'::regclass and d.objid = p.oid
    left join pg_class c on d.refclassid = 'pg_class'::regclass and c.oid = d.refobjid and c.oid <> p.polrelid
    left join pg_proc f on d.refclassid = 'pg_proc'::regclass and f.oid = d.refobjid
    join pg_namespace n on n.oid = coalesce(c.relnamespace, f.pronamespace)
  ), marked as (
    select p.label, p.expr,
           p.polrelid = 'storage.objects'::regclass as storage,
           exists (select 1 from refs r where r.oid = p.oid and r.ref_schema = 'live') as names_live,
           p.tbl_schema = 'live' or p.expr ~ '''live-questions''|''live:world'''
             or exists (select 1 from refs r where r.oid = p.oid and r.ref_schema = 'live') as live,
           p.tbl_schema = 'public' or p.expr ~ '''questions''|''world''' as beta,
           (select array_agg(r.ref) from refs r where r.oid = p.oid and r.ref_schema = 'public') as public_refs,
           (select array_agg(r.ref order by r.ref) from refs r where r.oid = p.oid and r.ref ~ '\.can_read_question_file$') as checks
    from p
  )
  select string_agg(label, ', ') into bad from marked
  where (live and beta)
     or (live and public_refs is not null and not public_refs <@ array['public.profiles'])
     or (beta and names_live)
     or (storage and expr !~ 'bucket_id = ''')
     or (storage and expr ~ '''live-questions''' and checks is distinct from array['live.can_read_question_file'])
     or (storage and expr ~ '''questions''' and checks is distinct from array['public.can_read_question_file']);
  if bad is not null then raise exception 'policies reach past their edition: %', bad; end if;
end $$;

-- Shared RPCs: the public functions players may call that have no live twin. backend.ts's SHARED_RPCS sends exactly
-- these to public from either edition, so the two lists change together.
do $$
declare got text;
begin
  select string_agg(p.proname::text, ',' order by p.proname) into got
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
    and not exists (select 1 from pg_proc l where l.pronamespace = 'live'::regnamespace and l.proname = p.proname)
    and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
    and (has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('authenticated', p.oid, 'EXECUTE'));
  if got is distinct from 'profile_names,server_time' then
    raise exception 'players may call % in public without a live twin; backend.ts SHARED_RPCS has profile_names,server_time', got;
  end if;
end $$;

-- live holds exactly these objects, and every live function pins search_path = live, pg_temp.
do $$
begin
  if (select array_agg(relname::text order by relname) from pg_class where relnamespace = 'live'::regnamespace and relkind in ('r', 'v', 'm', 'p', 'f'))
     <> array['activity_progress', 'answers', 'attempts', 'finds', 'questions', 'solves', 'visits'] then
    raise exception 'unexpected relations in live';
  end if;
  if exists (select 1 from pg_proc where pronamespace = 'live'::regnamespace
             and (not prosecdef or proconfig is distinct from array['search_path=live, pg_temp'])) then
    raise exception 'a live function is not security definer with search_path = live, pg_temp';
  end if;
  if exists (select 1 from pg_class where relnamespace = 'live'::regnamespace and relkind = 'r' and not relrowsecurity) then
    raise exception 'a live table has RLS off';
  end if;
end $$;

-- Privileges: what the client uses and nothing else.
do $$
declare
  r record;
  want text;
  got text;
begin
  for r in
    select c.relname::text as t, rl as role,
           string_agg(pr, ',' order by pr) filter (where has_table_privilege(rl, c.oid, pr)) as privs
    from pg_class c, unnest(array['anon', 'authenticated']) rl,
         unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN']) pr
    where c.relnamespace = 'live'::regnamespace and c.relkind in ('r', 'S')
    group by 1, 2
  loop
    want := case
      when r.role = 'authenticated' and r.t in ('solves', 'finds') then 'SELECT'
      when r.role = 'authenticated' and r.t = 'visits' then 'SELECT'
      else null end;
    if r.privs is distinct from want then
      raise exception 'live.% grants % to %, expected %', r.t, coalesce(r.privs, 'nothing'), r.role, coalesce(want, 'nothing');
    end if;
  end loop;
  -- column grants: the question's public half only, and a visit's two columns
  for r in select rl as role, col, has_column_privilege(rl, 'live.questions', col, 'SELECT') as ok
           from unnest(array['anon', 'authenticated']) rl, unnest(array['day', 'title', 'clue', 'hide', 'release_at', 'prompt', 'pdf_path']) col
  loop
    if r.ok <> (r.col not in ('prompt', 'pdf_path')) then raise exception 'live.questions.% select for %: %', r.col, r.role, r.ok; end if;
  end loop;
  if not has_column_privilege('authenticated', 'live.visits', 'poi', 'INSERT') or has_column_privilege('authenticated', 'live.visits', 'first_at', 'INSERT')
     or has_column_privilege('anon', 'live.visits', 'poi', 'INSERT') then
    raise exception 'live.visits insert grants are off';
  end if;
  for r in
    select p.proname::text as f,
           has_function_privilege('anon', p.oid, 'EXECUTE') as anon_x,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_x
    from pg_proc p where p.pronamespace = 'live'::regnamespace
  loop
    got := r.anon_x::text || '/' || r.auth_x::text;
    want := case when r.f in ('leaderboard', 'global_progress') then 'true/true' else 'false/true' end;
    if got <> want then raise exception 'live.% execute (anon/authenticated) is %, expected %', r.f, got, want; end if;
  end loop;
  if has_function_privilege('authenticated', 'public.beta_puzzles_locked()', 'EXECUTE') then
    raise exception 'beta_puzzles_locked is executable by authenticated';
  end if;
end $$;

-- The real calendar: twelve days at noon New York time, Dec 14 to 25 2026, and none can move earlier.
do $$
declare d int;
begin
  if (select count(*) from live.questions
      where release_at = make_timestamptz(2026, 12, 13 + day, 12, 0, 0, 'America/New_York')) <> 12 then
    raise exception 'live.questions release_at is not noon New York time, Dec 14 to 25';
  end if;
  for d in 1..12 loop
    begin
      update live.questions set release_at = release_at - interval '1 second' where day = d;
      raise exception 'day % moved earlier', d;
    exception when check_violation then null;
    end;
    begin
      insert into live.questions (day, title, clue, release_at)
      values (d, 'x', 'x', make_timestamptz(2026, 12, 5 + d, 12, 0, 0, 'America/New_York'))
      on conflict (day) do update set release_at = excluded.release_at;
      raise exception 'day % took the beta''s date', d;
    exception when check_violation then null;
    end;
  end loop;
  update live.questions set release_at = release_at + interval '1 day' where day = 12;  -- later is fine
end $$;

-- The beta's puzzles refuse every change unless the session unlocks them.
do $$
begin
  begin
    update public.questions set title = title where day = 1;
    raise exception 'beta question changed while locked';
  exception when raise_exception then
    if sqlerrm not like 'BETA_PUZZLE_LOCKED%' then raise; end if;
  end;
  begin
    insert into public.answers (day, answer) values (1, 'X') on conflict (day) do update set answer = excluded.answer;
    raise exception 'beta answer changed while locked';
  exception when raise_exception then
    if sqlerrm not like 'BETA_PUZZLE_LOCKED%' then raise; end if;
  end;
  begin
    delete from public.answers where day = 1;
    raise exception 'beta answer deleted while locked';
  exception when raise_exception then
    if sqlerrm not like 'BETA_PUZZLE_LOCKED%' then raise; end if;
  end;
  begin
    truncate public.answers;
    raise exception 'beta answers truncated while locked';
  exception when raise_exception then
    if sqlerrm not like 'BETA_PUZZLE_LOCKED%' then raise; end if;
  end;
  begin
    truncate public.questions cascade;
    raise exception 'beta questions truncated while locked';
  exception when raise_exception then
    if sqlerrm not like 'BETA_PUZZLE_LOCKED%' then raise; end if;
  end;
  perform set_config('codemas.edit_beta', 'on', true);
  update public.questions set title = title where day = 1;
  perform set_config('codemas.edit_beta', '', true);
end $$;

-- A real day that players have found or solved can't be deleted out from under them.
do $$
declare uid uuid := (select id from public.profiles limit 1);
begin
  if uid is null then raise notice 'no profile: delete check skipped'; return; end if;
  insert into live.finds (user_id, day) values (uid, 7) on conflict do nothing;
  begin
    delete from live.questions where day = 7;
    raise exception 'a found live day was deleted';
  exception when foreign_key_violation then null;
  end;
  delete from live.finds where user_id = uid and day = 7;
  delete from live.questions where day = 7;  -- nobody's progress: fine (rolled back below)
end $$;

-- Realtime: each edition's channel admits players with a profile, and only its own topic. Sending goes by the INSERT
-- policies; receiving, and joining, which Realtime checks the same way, by the SELECT ones.
do $$
declare
  uid uuid := (select id from public.profiles limit 1);
  t text;
  ok boolean;
  n int;
begin
  if uid is null then raise notice 'no profile: realtime checks skipped'; return; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  foreach t in array array['world', 'live:world', 'beta:world'] loop
    perform set_config('realtime.topic', t, true);
    set local role authenticated;
    begin
      insert into realtime.messages (topic, extension, payload, event, private) values (t, 'broadcast', '{}', 'probe', true);
      ok := true;
    exception when insufficient_privilege then ok := false;
    end;
    reset role;
    if ok <> (t in ('world', 'live:world')) then raise exception 'realtime send on % allowed: %', t, ok; end if;
  end loop;
  foreach t in array array['world', 'live:world', 'beta:world'] loop
    perform set_config('realtime.topic', t, true);
    set local role authenticated;
    select count(*) into n from realtime.messages where event = 'probe';
    reset role;
    if (n > 0) <> (t in ('world', 'live:world')) then raise exception 'realtime receive on % allowed: %', t, n > 0; end if;
  end loop;
  -- signed in without a profile: neither edition
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  foreach t in array array['world', 'live:world'] loop
    perform set_config('realtime.topic', t, true);
    set local role authenticated;
    begin
      insert into realtime.messages (topic, extension, payload, event, private) values (t, 'broadcast', '{}', 'probe', true);
      ok := true;
    exception when insufficient_privilege then ok := false;
    end;
    select count(*) into n from realtime.messages where event = 'probe';
    reset role;
    if ok or n > 0 then raise exception 'realtime % open to an account without a profile', t; end if;
  end loop;
end $$;

rollback;
\echo editions: all checks passed
