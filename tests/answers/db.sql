-- tests/answers/db.sql: 0011_answer_alternatives.sql, a '|' between accepted answers, as a beta player.
--   ~/.codemas-localdb/check.sh supabase/migrations/0011_answer_alternatives.sql tests/answers/db.sql
-- check.sh runs this right after the migration in one transaction that rolls back, so nothing is kept. The live
-- edition answers NOT_RELEASED until noon ET on Dec 14, so this runs the beta's twin: editions.sql holds the two
-- bodies to each other line for line.
do $t$
declare
  v_uid uuid := (select id from public.profiles where username = 'tester1');
  v_day int := 1;
  r jsonb;
  -- each guess and whether it solves, tried in order against the answer set below
  v_case record;
begin
  if v_uid is null then raise exception 'FAIL: the stack has no tester1 (ask the lead to run reset.sh)'; end if;
  if not exists (select 1 from public.questions where day = v_day and release_at <= now()) then
    raise exception 'FAIL: beta day 1 is not released';
  end if;
  perform set_config('codemas.edit_beta', 'on', true);
  update public.answers set answer = 'NORTHERN and LIGHTS|LIGHTS, northern|  |' where day = v_day;
  if not found then insert into public.answers (day, answer) values (v_day, 'NORTHERN and LIGHTS|LIGHTS, northern|  |'); end if;
  insert into public.finds (user_id, day) values (v_uid, v_day) on conflict do nothing;
  delete from public.solves where user_id = v_uid and day = v_day;
  delete from public.attempts where user_id = v_uid;
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);

  for v_case in select * from (values
      ('', false), ('|', false), ('   ', false), ('NORTHERN', false), ('northern lights', false),
      ('NORTHERN LIGHTS AND', false), ('lights northern', true)) as c(guess, ok)
  loop
    r := public.submit_answer(v_day, v_case.guess);
    if (r->>'correct')::boolean is distinct from v_case.ok then
      raise exception 'FAIL: guess "%" gave %, expected correct = %', v_case.guess, r, v_case.ok;
    end if;
  end loop;

  -- the other order solves too, on a fresh start
  delete from public.solves where user_id = v_uid and day = v_day;
  delete from public.attempts where user_id = v_uid;
  r := public.submit_answer(v_day, 'Northern-and-Lights!');
  if not (r->>'correct')::boolean then raise exception 'FAIL: the first alternative did not solve: %', r; end if;

  -- an answer without a '|' is checked exactly as before
  delete from public.solves where user_id = v_uid and day = v_day;
  delete from public.attempts where user_id = v_uid;
  update public.answers set answer = 'Can''t stop, won''t stop.' where day = v_day;
  r := public.submit_answer(v_day, 'CANT STOP WONT STOP');
  if not (r->>'correct')::boolean then raise exception 'FAIL: a plain answer stopped solving: %', r; end if;
  r := public.submit_answer(v_day, 'CANT STOP');
  if not (r->>'already')::boolean then raise exception 'FAIL: a repeat after a solve: %', r; end if;
  raise notice 'answers: all checks passed';
end $t$;
