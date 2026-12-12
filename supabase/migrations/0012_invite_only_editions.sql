-- Codemas 0012: an edition can be invite-only. Each edition gets a `testers` list and `invited()`: true when the
-- list is empty (the edition is open to everyone) or the signed-in player is on it. The beta lists its testers, so
-- only they can read its clues, pick up its envelopes, open its questions and PDFs, or answer; the real event's list
-- stays empty, so it plays exactly as before. Never add rows to live.testers.
-- The four question functions are their current definitions with one gate added, the same line in both editions,
-- and the questions read policy gains `and invited()`. Testers are added by hand (insert into public.testers), not
-- here, so the list of accounts stays out of the repository.

-- ---------------------------------------------------------------------------
-- public
-- ---------------------------------------------------------------------------
create table public.testers (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.testers enable row level security;
revoke all on public.testers from anon, authenticated;

create function public.invited() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select not exists (select 1 from testers) or exists (select 1 from testers where user_id = auth.uid())
$$;
revoke execute on function public.invited() from public;
-- the questions read policy runs it as the reader, signed in or not
grant execute on function public.invited() to anon, authenticated;

drop policy "released questions are public" on public.questions;
create policy "released questions are public" on public.questions for select using (release_at <= now() and public.invited());

CREATE OR REPLACE FUNCTION public.find_question(p_day integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'NO_PROFILE'; end if;
  if not invited() then raise exception 'NOT_INVITED'; end if;
  if not exists (select 1 from questions where day = p_day and release_at <= now()) then raise exception 'NOT_RELEASED'; end if;
  insert into finds (user_id, day) values (auth.uid(), p_day) on conflict do nothing;
end $function$;

CREATE OR REPLACE FUNCTION public.get_question(p_day integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare q public.questions;
begin
  if not invited() then raise exception 'NOT_INVITED'; end if;
  select * into q from questions where day = p_day and release_at <= now();
  if not found then raise exception 'NOT_RELEASED'; end if;
  if not exists (select 1 from finds where user_id = auth.uid() and day = p_day) then
    raise exception 'NOT_FOUND';
  end if;
  return jsonb_build_object('day', q.day, 'title', q.title, 'prompt', q.prompt, 'pdf_path', q.pdf_path);
end $function$;

CREATE OR REPLACE FUNCTION public.submit_answer(p_day integer, p_guess text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  if not invited() then raise exception 'NOT_INVITED'; end if;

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
end $function$;

CREATE OR REPLACE FUNCTION public.can_read_question_file(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (
    select 1 from questions q join finds f on f.day = q.day and f.user_id = auth.uid()
    where q.pdf_path = p_name and q.release_at <= now() and invited()
  )
$function$;

-- ---------------------------------------------------------------------------
-- live
-- ---------------------------------------------------------------------------
create table live.testers (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table live.testers enable row level security;
revoke all on live.testers from anon, authenticated;

create function live.invited() returns boolean
language sql stable security definer set search_path = live, pg_temp as $$
  select not exists (select 1 from testers) or exists (select 1 from testers where user_id = auth.uid())
$$;
revoke execute on function live.invited() from public;
-- the questions read policy runs it as the reader, signed in or not
grant execute on function live.invited() to anon, authenticated;

drop policy "released questions are public" on live.questions;
create policy "released questions are public" on live.questions for select using (release_at <= now() and live.invited());

CREATE OR REPLACE FUNCTION live.find_question(p_day integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'live', 'pg_temp'
AS $function$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'NO_PROFILE'; end if;
  if not invited() then raise exception 'NOT_INVITED'; end if;
  if not exists (select 1 from questions where day = p_day and release_at <= now()) then raise exception 'NOT_RELEASED'; end if;
  insert into finds (user_id, day) values (auth.uid(), p_day) on conflict do nothing;
end $function$;

CREATE OR REPLACE FUNCTION live.get_question(p_day integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'live', 'pg_temp'
AS $function$
declare q live.questions;
begin
  if not invited() then raise exception 'NOT_INVITED'; end if;
  select * into q from questions where day = p_day and release_at <= now();
  if not found then raise exception 'NOT_RELEASED'; end if;
  if not exists (select 1 from finds where user_id = auth.uid() and day = p_day) then
    raise exception 'NOT_FOUND';
  end if;
  return jsonb_build_object('day', q.day, 'title', q.title, 'prompt', q.prompt, 'pdf_path', q.pdf_path);
end $function$;

CREATE OR REPLACE FUNCTION live.submit_answer(p_day integer, p_guess text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'live', 'pg_temp'
AS $function$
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
  if not invited() then raise exception 'NOT_INVITED'; end if;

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
end $function$;

CREATE OR REPLACE FUNCTION live.can_read_question_file(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'live', 'pg_temp'
AS $function$
  select exists (
    select 1 from questions q join finds f on f.day = q.day and f.user_id = auth.uid()
    where q.pdf_path = p_name and q.release_at <= now() and invited()
  )
$function$;
