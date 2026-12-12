-- Codemas 0011: a day's answer may list several accepted answers separated by '|' (the real Day 11 takes its two
-- keywords in either order). Only the comparison in submit_answer changes, the same way in both editions; an answer
-- without a '|' is checked exactly as before. Both functions are otherwise 0001's and 0003's, line for line.

create or replace function public.submit_answer(p_day int, p_guess text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  q public.questions;
  s public.solves;
  correct_answer text;
  recent int;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  -- one submission per player at a time: two right answers at once can't both solve, and the rate limit is exact
  perform pg_advisory_xact_lock(hashtextextended('submit_answer:' || uid, 0));
  if not exists (select 1 from profiles where id = uid) then raise exception 'NO_PROFILE'; end if;

  select * into q from questions where day = p_day and release_at <= now();
  if not found then raise exception 'NOT_RELEASED'; end if;
  if not exists (select 1 from finds where user_id = uid and day = p_day) then raise exception 'NOT_FOUND'; end if;

  select * into s from solves where user_id = uid and day = p_day;
  if found then
    return jsonb_build_object('correct', true, 'already', true, 'score', codemas_score(q.release_at, s.solved_at));
  end if;

  select count(*) into recent from attempts where user_id = uid and at > now() - interval '1 minute';
  if recent >= 10 then raise exception 'RATE_LIMITED'; end if;

  select answer into correct_answer from answers where day = p_day;
  if correct_answer is null then raise exception 'NO_ANSWER_SET'; end if;

  -- only letters and digits count, ignoring case and accents. A '|' separates answers that all count; a part with
  -- no letter or digit is skipped, so a guess of nothing but punctuation can never match it
  if upper(regexp_replace(extensions.unaccent(coalesce(p_guess, '')), '[^A-Za-z0-9]', '', 'g'))
     = any (select upper(regexp_replace(extensions.unaccent(a), '[^A-Za-z0-9]', '', 'g'))
            from unnest(string_to_array(correct_answer, '|')) as a where a ~ '[A-Za-z0-9]') then
    insert into attempts (user_id, day, guess, correct) values (uid, p_day, left(coalesce(p_guess, ''), 500), true);
    insert into solves (user_id, day) values (uid, p_day) on conflict (user_id, day) do nothing returning * into s;
    if not found then  -- solved meanwhile: report it like any other repeat, never as a duplicate-key error
      select * into s from solves where user_id = uid and day = p_day;
      return jsonb_build_object('correct', true, 'already', true, 'score', codemas_score(q.release_at, s.solved_at));
    end if;
    return jsonb_build_object('correct', true, 'score', codemas_score(q.release_at, s.solved_at));
  end if;

  insert into attempts (user_id, day, guess, correct) values (uid, p_day, left(coalesce(p_guess, ''), 500), false);
  -- keep the latest 100 wrong guesses per player and day, so the log stays bounded however long someone guesses;
  -- the rate limit above counts only the last minute (at most 10 rows)
  delete from attempts where id in (select id from attempts where user_id = uid and day = p_day and not correct
                                    order by id desc offset 100);
  return jsonb_build_object('correct', false);
end $$;

create or replace function live.submit_answer(p_day int, p_guess text) returns jsonb
language plpgsql security definer set search_path = live, pg_temp as $$
declare
  uid uuid := auth.uid();
  q live.questions;
  s live.solves;
  correct_answer text;
  recent int;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  -- one submission per player at a time: two right answers at once can't both solve, and the rate limit is exact
  perform pg_advisory_xact_lock(hashtextextended('submit_answer:' || uid, 0));
  if not exists (select 1 from public.profiles where id = uid) then raise exception 'NO_PROFILE'; end if;

  select * into q from questions where day = p_day and release_at <= now();
  if not found then raise exception 'NOT_RELEASED'; end if;
  if not exists (select 1 from finds where user_id = uid and day = p_day) then raise exception 'NOT_FOUND'; end if;

  select * into s from solves where user_id = uid and day = p_day;
  if found then
    return jsonb_build_object('correct', true, 'already', true, 'score', public.codemas_score(q.release_at, s.solved_at));
  end if;

  select count(*) into recent from attempts where user_id = uid and at > now() - interval '1 minute';
  if recent >= 10 then raise exception 'RATE_LIMITED'; end if;

  select answer into correct_answer from answers where day = p_day;
  if correct_answer is null then raise exception 'NO_ANSWER_SET'; end if;

  -- only letters and digits count, ignoring case and accents. A '|' separates answers that all count; a part with
  -- no letter or digit is skipped, so a guess of nothing but punctuation can never match it
  if upper(regexp_replace(extensions.unaccent(coalesce(p_guess, '')), '[^A-Za-z0-9]', '', 'g'))
     = any (select upper(regexp_replace(extensions.unaccent(a), '[^A-Za-z0-9]', '', 'g'))
            from unnest(string_to_array(correct_answer, '|')) as a where a ~ '[A-Za-z0-9]') then
    insert into attempts (user_id, day, guess, correct) values (uid, p_day, left(coalesce(p_guess, ''), 500), true);
    insert into solves (user_id, day) values (uid, p_day) on conflict (user_id, day) do nothing returning * into s;
    if not found then  -- solved meanwhile: report it like any other repeat, never as a duplicate-key error
      select * into s from solves where user_id = uid and day = p_day;
      return jsonb_build_object('correct', true, 'already', true, 'score', public.codemas_score(q.release_at, s.solved_at));
    end if;
    return jsonb_build_object('correct', true, 'score', public.codemas_score(q.release_at, s.solved_at));
  end if;

  insert into attempts (user_id, day, guess, correct) values (uid, p_day, left(coalesce(p_guess, ''), 500), false);
  -- keep the latest 100 wrong guesses per player and day, so the log stays bounded however long someone guesses;
  -- the rate limit above counts only the last minute (at most 10 rows)
  delete from attempts where id in (select id from attempts where user_id = uid and day = p_day and not correct
                                    order by id desc offset 100);
  return jsonb_build_object('correct', false);
end $$;
