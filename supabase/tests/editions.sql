-- Checks that the two editions (0003_live_edition.sql) stay apart and alike. Run as the database owner against a
-- database with every migration applied, for example the local stack:
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/editions.sql
-- It changes nothing (everything runs in one transaction that rolls back) and stops at the first failed check.
begin;

-- Every live RPC is its public twin line for line: only "live." / "public." and the search_path may differ.
do $$
declare
  f text;
  pub text;
  liv text;
  norm constant text := '\m(public|live)\.';
begin
  foreach f in array array['submit_answer', 'find_question', 'my_finds', 'get_question', 'can_read_question_file',
                           'my_solves', 'leaderboard', 'global_progress', 'current_day', 'save_activity', 'load_activity']
  loop
    select regexp_replace(regexp_replace(pg_get_functiondef(p.oid), norm, '', 'g'), 'search_path TO ''public''', 'search_path TO ''E''')
      into pub from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f;
    select regexp_replace(regexp_replace(pg_get_functiondef(p.oid), norm, '', 'g'), 'search_path TO ''live''', 'search_path TO ''E''')
      into liv from pg_proc p where p.pronamespace = 'live'::regnamespace and p.proname = f;
    if pub is null or liv is null then raise exception 'missing twin for %', f; end if;
    if pub <> liv then raise exception E'live.% differs from public.%:\n--- public\n%\n--- live\n%', f, f, pub, liv; end if;
  end loop;
end $$;

-- live holds exactly these objects, and every live function pins search_path = live, pg_temp.
do $$
begin
  if (select array_agg(relname::text order by relname) from pg_class where relnamespace = 'live'::regnamespace and relkind in ('r', 'v', 'm', 'p', 'f'))
     <> array['activity_progress', 'answers', 'attempts', 'finds', 'questions', 'solves', 'visits'] then
    raise exception 'unexpected relations in live';
  end if;
  if (select count(*) from pg_proc where pronamespace = 'live'::regnamespace) <> 11 then
    raise exception 'unexpected functions in live';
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
  perform set_config('codemas.edit_beta', 'on', true);
  update public.questions set title = title where day = 1;
  perform set_config('codemas.edit_beta', '', true);
end $$;

-- Realtime: each edition's channel admits players with a profile, and only its own topic.
do $$
declare
  uid uuid := (select id from public.profiles limit 1);
  t text;
  ok boolean;
begin
  if uid is null then raise notice 'no profile: realtime checks skipped'; return; end if;
  foreach t in array array['world', 'live:world', 'beta:world'] loop
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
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
end $$;

rollback;
\echo editions: all checks passed
