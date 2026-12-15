-- tests/firstsolve/db.sql: 0014_first_solve_bonus.sql, 500 more points for the first to solve a day, as two beta
-- players. Run right after the migration in one transaction that rolls back, so nothing is kept:
--   ~/.codemas-localdb/check.sh supabase/migrations/0014_first_solve_bonus.sql tests/firstsolve/db.sql
-- editions.sql holds the live bodies to these line for line.
do $t$
declare
  v_a constant uuid := '00000000-0000-4000-8000-00000000f1a1';
  v_b constant uuid := '00000000-0000-4000-8000-00000000f1b2';
  v_day int := (select min(day) from public.questions where release_at <= now());
  v_release timestamptz;
  a1 jsonb; b1 jsonb; a2 jsonb; r jsonb;
  v_score int;
begin
  if v_day is null then raise exception 'FAIL: no beta day is released'; end if;
  select release_at into v_release from public.questions where day = v_day;
  insert into auth.users (id, aud, role) values (v_a, 'authenticated', 'authenticated'), (v_b, 'authenticated', 'authenticated');
  insert into public.profiles (id, full_name, username) values (v_a, 'First Check', 'first_check_a'), (v_b, 'Second Check', 'first_check_b');
  insert into public.testers (user_id) values (v_a), (v_b) on conflict do nothing;
  perform set_config('codemas.edit_beta', 'on', true);
  update public.answers set answer = 'SNOW GLOBE' where day = v_day;
  if not found then insert into public.answers (day, answer) values (v_day, 'SNOW GLOBE'); end if;
  delete from public.solves where day = v_day;
  insert into public.finds (user_id, day) values (v_a, v_day), (v_b, v_day);

  perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
  r := public.submit_answer(v_day, 'snow ball');
  if r <> '{"correct": false}'::jsonb then raise exception 'FAIL: a wrong guess answered %', r; end if;
  a1 := public.submit_answer(v_day, 'snow-globe');
  select public.codemas_score(v_release, solved_at) into v_score from public.solves where user_id = v_a and day = v_day;
  if not (a1->>'correct')::boolean or (a1->>'already')::boolean or not (a1->>'first')::boolean
     or (a1->>'score')::int <> v_score + 500 then
    raise exception 'FAIL: the first solve answered % (speed score %)', a1, v_score;
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_b, 'role', 'authenticated')::text, true);
  b1 := public.submit_answer(v_day, 'Snow Globe');
  select public.codemas_score(v_release, solved_at) into v_score from public.solves where user_id = v_b and day = v_day;
  if not (b1->>'correct')::boolean or (b1->>'already')::boolean or (b1->>'first')::boolean
     or (b1->>'score')::int <> v_score then
    raise exception 'FAIL: the second solve answered % (speed score %)', b1, v_score;
  end if;
  if (select solved_at from public.solves where user_id = v_a and day = v_day)
     >= (select solved_at from public.solves where user_id = v_b and day = v_day) then
    raise exception 'FAIL: the second solve is not recorded after the first';
  end if;
  if (select (score)::int from public.my_solves() where day = v_day) <> (b1->>'score')::int then
    raise exception 'FAIL: my_solves gives the second solver a different score';
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
  a2 := public.submit_answer(v_day, 'anything at all');
  if a2 <> a1 || '{"already": true}'::jsonb then raise exception 'FAIL: asking again answered % after %', a2, a1; end if;
  if (select score from public.my_solves() where day = v_day) <> (a1->>'score')::int then
    raise exception 'FAIL: my_solves leaves out the first solver''s bonus';
  end if;
  if not exists (select 1 from public.leaderboard() l where l.username = 'first_check_a'
                 and (l.scores->>v_day::text)::int = (a1->>'score')::int and v_day = any (l.first_solves))
     or not exists (select 1 from public.leaderboard() l where l.username = 'first_check_b'
                 and (l.scores->>v_day::text)::int = (b1->>'score')::int and not v_day = any (l.first_solves)) then
    raise exception 'FAIL: the leaderboard scores the two solves otherwise';
  end if;
  perform set_config('request.jwt.claims', '{}', true);
end $t$;

-- Every edition's leaderboard: each player's total is the speed scores plus 500 for each ⚡ day they hold
do $t$
declare bad text;
begin
  select string_agg(e || ' ' || l.username, ', ') into bad
  from (select 'public' e, * from public.leaderboard() union all select 'live', * from live.leaderboard()) l
  join public.profiles p on p.username = l.username
  where l.total <> (select coalesce(sum(public.codemas_score(q.release_at, s.solved_at)), 0)
                    from (select * from public.solves where l.e = 'public' union all select * from live.solves where l.e = 'live') s
                    join (select day, release_at from public.questions where l.e = 'public'
                          union all select day, release_at from live.questions where l.e = 'live') q using (day)
                    where s.user_id = p.id) + 500 * cardinality(l.first_solves);
  if bad is not null then raise exception 'FAIL: totals off for %', bad; end if;
end $t$;
