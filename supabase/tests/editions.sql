-- Checks that the two editions (0003_live_edition.sql) stay apart and alike. Run as the database owner against a
-- database with every migration applied, for example the local stack:
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/editions.sql
-- It changes nothing (everything runs in one transaction that rolls back) and stops at the first failed check.
begin;

-- A player to act as where a check needs one, so a fresh database runs every check (rolled back with the rest).
insert into auth.users (id, aud, role) values ('00000000-0000-4000-8000-0000000ed171', 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, username) values ('00000000-0000-4000-8000-0000000ed171', 'Editions Check', 'editions_check');

-- Twins: every public function but the shared ones has a live twin and nothing else is in live; each twin is its
-- public original line for line once "public." and "live." are dropped. Dropping them hides a schema swap, so live
-- bodies may name only the shared helpers in public, and no public body may name live at all.
do $$
declare
  shared constant text[] := array['server_time', 'profile_names',                     -- RPCs both editions call (SHARED_RPCS)
                                  'normalize_handle', 'enforce_clean_username',       -- the username check
                                  'codemas_score', 'codemas_first_bonus', 'json_bytes', 'beta_puzzles_locked'];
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
  where p.pronamespace = 'live'::regnamespace
    and m[1] not in ('profiles', 'codemas_score', 'codemas_first_bonus', 'json_bytes', 'normalize_handle', 'banned_terms');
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
-- A live policy (on a live table, naming anything in live, or a 'live:' channel or 'live-' bucket) names nothing in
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
           p.tbl_schema = 'live' or p.expr ~ '''live[:-]'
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

-- Relations come in twins of the same name and kind (table, view, sequence...): each in live has one in public, and
-- each in public has one in live but the shared tables (profiles, banned_terms) and what they own. Every live
-- function pins search_path = live, pg_temp.
do $$
declare bad text;
begin
  with rel as (
    select c.relnamespace::regnamespace::text as s, c.relname, c.relkind from pg_class c
    where c.relnamespace in ('public'::regnamespace, 'live'::regnamespace) and c.relkind in ('r', 'v', 'm', 'p', 'f', 'S')
      and not (c.relnamespace = 'public'::regnamespace
               and (c.relname in ('profiles', 'banned_terms')
                    or exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass and d.objid = c.oid
                               and d.refclassid = 'pg_class'::regclass and d.deptype in ('a', 'i')
                               and d.refobjid in ('public.profiles'::regclass, 'public.banned_terms'::regclass))))
  )
  select string_agg(a.s || '.' || a.relname, ', ') into bad
  from rel a
  where not exists (select 1 from rel b where b.s <> a.s and b.relname = a.relname and b.relkind = a.relkind);
  if bad is not null then raise exception 'relations without a twin in the other edition: %', bad; end if;
  if exists (select 1 from pg_proc where pronamespace = 'live'::regnamespace
             and (not prosecdef or proconfig is distinct from array['search_path=live, pg_temp'])) then
    raise exception 'a live function is not security definer with search_path = live, pg_temp';
  end if;
  if exists (select 1 from pg_class where relnamespace = 'live'::regnamespace and relkind = 'r' and not relrowsecurity) then
    raise exception 'a live table has RLS off';
  end if;
end $$;

-- Privileges: each live table, sequence, column and function grants anon and authenticated exactly what its public
-- twin does (MAINTAIN aside, which the API can't use). So a grant the beta gets by default can't be missing in live
-- on Dec 14, and live never grants more. The first tables are stricter in live on purpose: `tighter` lists those
-- grants, which live must not have. A new table's migration revokes what the beta doesn't use, then grants live the
-- same. The real puzzles' own columns are also checked outright.
do $$
declare
  tighter constant text[] := array['attempts:anon:SELECT', 'attempts:authenticated:SELECT', 'finds:anon:SELECT',
                                   'solves:anon:SELECT', 'visits:anon:SELECT'];
  bad text;
begin
  with pairs as (
    select l.oid as loid, p.oid as poid, l.relname, l.relkind
    from pg_class l join pg_class p on p.relnamespace = 'public'::regnamespace and p.relname = l.relname and p.relkind = l.relkind
    where l.relnamespace = 'live'::regnamespace and l.relkind in ('r', 'v', 'm', 'S')
  ), privs as (
    select relname, r, pr, relname || ':' || r || ':' || pr as k,
           case when relkind = 'S' then has_sequence_privilege(r, poid, pr) else has_table_privilege(r, poid, pr) end as pub,
           case when relkind = 'S' then has_sequence_privilege(r, loid, pr) else has_table_privilege(r, loid, pr) end as liv
    from pairs, unnest(array['anon', 'authenticated']) r,
         unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'USAGE']) pr
    where (relkind = 'S' and pr in ('SELECT', 'UPDATE', 'USAGE')) or (relkind <> 'S' and pr <> 'USAGE')
    union all
    select relname || '.' || a.attname, r, pr, relname || ':' || r || ':' || pr,
           has_column_privilege(r, poid, a.attname, pr), has_column_privilege(r, loid, a.attname, pr)
    from pairs join pg_attribute a on a.attrelid = loid and a.attnum > 0 and not a.attisdropped,
         unnest(array['anon', 'authenticated']) r, unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) pr
    where relkind <> 'S'
  )
  select string_agg(format('live.%s %s %s (beta %s, live %s)', relname, pr, r, pub, liv), ', ') into bad
  from privs where case when k = any (tighter) then liv else pub is distinct from liv end;
  if bad is not null then raise exception 'live grants differ from the beta''s: %', bad; end if;

  select string_agg(format('live.%s for %s (beta %s, live %s)', l.proname, r,
                           has_function_privilege(r, p.oid, 'EXECUTE'), has_function_privilege(r, l.oid, 'EXECUTE')), ', ') into bad
  from pg_proc l join pg_proc p on p.pronamespace = 'public'::regnamespace and p.proname = l.proname
         and regexp_replace(pg_get_function_identity_arguments(p.oid), '\m(public|live)\.', '', 'g')
           = regexp_replace(pg_get_function_identity_arguments(l.oid), '\m(public|live)\.', '', 'g'),
       unnest(array['anon', 'authenticated']) r
  where l.pronamespace = 'live'::regnamespace
    and has_function_privilege(r, p.oid, 'EXECUTE') <> has_function_privilege(r, l.oid, 'EXECUTE');
  if bad is not null then raise exception 'live execute grants differ from the beta''s: %', bad; end if;

  -- the real puzzles: no answer, prompt or PDF name is readable, whatever the beta does
  if exists (select 1 from unnest(array['anon', 'authenticated']) r, unnest(array['prompt', 'pdf_path']) col
             where has_column_privilege(r, 'live.questions', col, 'SELECT'))
     or exists (select 1 from unnest(array['anon', 'authenticated']) r,
                unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) pr
                where has_table_privilege(r, 'live.answers', pr) or has_table_privilege(r, 'live.questions', pr)) then
    raise exception 'live.questions or live.answers grants more than the question''s public half';
  end if;
  if has_function_privilege('authenticated', 'public.beta_puzzles_locked()', 'EXECUTE') then
    raise exception 'beta_puzzles_locked is executable by authenticated';
  end if;
end $$;

-- Realtime publication and triggers follow the twins too: a live table is published exactly where its beta twin is,
-- carries the beta twin's triggers (but the beta lock), and a trigger on a shared table that runs a beta function
-- has a partner running the live twin (lake's profile-follow trigger, say).
do $$
declare bad text;
begin
  select string_agg('live.' || l.relname, ', ') into bad
  from pg_class l join pg_class p on p.relnamespace = 'public'::regnamespace and p.relname = l.relname and p.relkind = 'r'
  where l.relnamespace = 'live'::regnamespace and l.relkind = 'r'
    and (select string_agg(pb.pubname::text, ',' order by pb.pubname) from pg_publication_rel x join pg_publication pb on pb.oid = x.prpubid where x.prrelid = p.oid)
        is distinct from
        (select string_agg(pb.pubname::text, ',' order by pb.pubname) from pg_publication_rel x join pg_publication pb on pb.oid = x.prpubid where x.prrelid = l.oid);
  if bad is not null then raise exception 'published differently from the beta twin: %', bad; end if;

  select string_agg(t.tgrelid::regclass::text || ' ' || t.tgname, ', ') into bad
  from pg_trigger t join pg_class p on p.oid = t.tgrelid
  where not t.tgisinternal and p.relnamespace = 'public'::regnamespace and t.tgname not like 'beta_puzzles_locked%'
    and exists (select 1 from pg_class l where l.relnamespace = 'live'::regnamespace and l.relname = p.relname and l.relkind = 'r')
    and not exists (select 1 from pg_trigger t2 join pg_class l on l.oid = t2.tgrelid
                    where not t2.tgisinternal and l.relnamespace = 'live'::regnamespace and l.relname = p.relname and t2.tgname = t.tgname);
  if bad is not null then raise exception 'beta triggers missing on the live twin: %', bad; end if;

  select string_agg(t.tgrelid::regclass::text || ' ' || t.tgname, ', ') into bad
  from pg_trigger t join pg_proc f on f.oid = t.tgfoid
  where not t.tgisinternal and t.tgrelid in ('public.profiles'::regclass, 'public.banned_terms'::regclass)
    and f.pronamespace = 'public'::regnamespace
    and exists (select 1 from pg_proc lf where lf.pronamespace = 'live'::regnamespace and lf.proname = f.proname)
    and not exists (select 1 from pg_trigger t2 join pg_proc f2 on f2.oid = t2.tgfoid
                    where not t2.tgisinternal and t2.tgrelid = t.tgrelid and f2.pronamespace = 'live'::regnamespace and f2.proname = f.proname);
  if bad is not null then raise exception 'shared-table triggers run only the beta''s function: %', bad; end if;

  -- Realtime: each policy is for one topic, `realtime.topic() = 'name'`, and a beta topic's policy has a live twin
  -- for 'live:name' that is the same but for the name, and the other way round.
  with rt as (
    select policyname, cmd, permissive, roles::text as roles, coalesce(qual, '') || ' | ' || coalesce(with_check, '') as expr,
           (regexp_match(coalesce(qual, '') || coalesce(with_check, ''), 'realtime\.topic\(\)(?: AS topic\))? = ''([^'']+)''::text'))[1] as topic
    from pg_policies where schemaname = 'realtime' and tablename = 'messages'
  ), pairs as (
    select a.policyname, a.topic,
           exists (select 1 from rt b
                   where b.cmd = a.cmd and b.permissive = a.permissive and b.roles = a.roles
                     and case when a.topic like 'live:%'
                              then b.topic = substr(a.topic, 6)
                                   and replace(a.expr, '''' || a.topic || '''::text', '''' || b.topic || '''::text') = b.expr
                              else b.topic = 'live:' || a.topic
                                   and replace(a.expr, '''' || a.topic || '''::text', '''' || b.topic || '''::text') = b.expr end) as twinned
    from rt a
  )
  select string_agg(format('"%s"%s', policyname, case when topic is null then ' (names no single topic)' else '' end), ', ') into bad
  from pairs where topic is null or not twinned;
  if bad is not null then raise exception 'realtime policies without a twin for the other edition''s topic: %', bad; end if;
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
  perform set_config('codemas.edit_beta', 'on', true);
  insert into public.answers (day, answer) values (1, 'X') on conflict (day) do nothing;  -- something to delete
  perform set_config('codemas.edit_beta', '', true);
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
declare uid constant uuid := '00000000-0000-4000-8000-0000000ed171';
begin
  insert into live.finds (user_id, day) values (uid, 7) on conflict do nothing;
  begin
    delete from live.questions where day = 7;
    raise exception 'a found live day was deleted';
  exception when foreign_key_violation then null;
  end;
  delete from live.finds where user_id = uid and day = 7;
  delete from live.questions where day = 7;  -- nobody's progress: fine (rolled back below)
end $$;

-- A visit counts only from its edition's Day 1 (0009): the insert policy asks current_day() >= 1 in both editions.
-- The real event is tried as it stands (refused until noon ET on Dec 14, allowed after); the beta both ways.
do $$
declare
  uid constant uuid := '00000000-0000-4000-8000-0000000ed171';
  ok boolean;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    insert into live.visits (user_id, poi) values (uid, 'lake');
    ok := true;
  exception when insufficient_privilege then ok := false;
  end;
  reset role;
  if ok <> (live.current_day() >= 1) then
    raise exception 'a live visit on day % was %', live.current_day(), case when ok then 'recorded' else 'refused' end;
  end if;

  perform set_config('codemas.edit_beta', 'on', true);
  update public.questions set release_at = now() + day * interval '1 day';  -- before the beta's Day 1
  perform set_config('codemas.edit_beta', '', true);
  set local role authenticated;
  begin
    insert into public.visits (user_id, poi) values (uid, 'mill');
    ok := true;
  exception when insufficient_privilege then ok := false;
  end;
  reset role;
  if ok then raise exception 'a beta visit was recorded before its Day 1'; end if;

  perform set_config('codemas.edit_beta', 'on', true);
  update public.questions set release_at = now() - interval '1 minute' where day = 1;  -- Day 1 out
  perform set_config('codemas.edit_beta', '', true);
  set local role authenticated;
  insert into public.visits (user_id, poi) values (uid, 'mill');  -- fails the check if refused
  reset role;
end $$;

-- Realtime: each edition's channel admits players with a profile, and only its own topic. Sending goes by the INSERT
-- policies; receiving, and joining, which Realtime checks the same way, by the SELECT ones.
do $$
declare
  uid constant uuid := '00000000-0000-4000-8000-0000000ed171';
  t text;
  ok boolean;
  n int;
begin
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
