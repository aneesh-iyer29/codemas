-- Codemas 0014: the first player to solve a day gets 500 bonus points, on top of codemas_score(). Like the rest of
-- the scoring it is worked out from the solve times, never stored: whoever holds a day's ⚡ first-solve badge on the
-- leaderboard (rank 1 by solved_at, ties sharing it) gets the bonus, so days solved before this migration count too.
-- submit_answer now records correct answers to a day one at a time, each at the moment it is recorded, so the
-- player it tells "first" is the one the leaderboard ranks first. Both editions, twinned line for line.

create function public.codemas_first_bonus() returns int
language sql immutable as $$ select 500 $$;
-- a helper like codemas_score: only the functions below (as their owner) call it
revoke execute on function public.codemas_first_bonus() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- public (the beta)
-- ---------------------------------------------------------------------------
create or replace function public.submit_answer(p_day int, p_guess text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  q public.questions;
  s public.solves;
  correct_answer text;
  recent int;
  already boolean;
  first_solve boolean;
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
  already := found;
  if not already then
    select count(*) into recent from attempts where user_id = uid and at > now() - interval '1 minute';
    if recent >= 10 then raise exception 'RATE_LIMITED'; end if;

    select answer into correct_answer from answers where day = p_day;
    if correct_answer is null then raise exception 'NO_ANSWER_SET'; end if;

    -- only letters and digits count, ignoring case and accents. A '|' separates answers that all count; a part with
    -- no letter or digit is skipped, so a guess of nothing but punctuation can never match it
    if upper(regexp_replace(extensions.unaccent(coalesce(p_guess, '')), '[^A-Za-z0-9]', '', 'g'))
       <> all (select upper(regexp_replace(extensions.unaccent(a), '[^A-Za-z0-9]', '', 'g'))
               from unnest(string_to_array(correct_answer, '|')) as a where a ~ '[A-Za-z0-9]') then
      insert into attempts (user_id, day, guess, correct) values (uid, p_day, left(coalesce(p_guess, ''), 500), false);
      -- keep the latest 100 wrong guesses per player and day, so the log stays bounded however long someone
      -- guesses; the rate limit above counts only the last minute (at most 10 rows)
      delete from attempts where id in (select id from attempts where user_id = uid and day = p_day and not correct
                                        order by id desc offset 100);
      return jsonb_build_object('correct', false);
    end if;

    insert into attempts (user_id, day, guess, correct) values (uid, p_day, left(coalesce(p_guess, ''), 500), true);
    -- right answers to a day are recorded one at a time (until this one commits), each at the moment it is
    -- recorded, so every solve sees all the earlier ones and the order of solved_at is the order they arrived
    perform pg_advisory_xact_lock(hashtextextended('first_solve:' || p_day, 0));
    insert into solves (user_id, day, solved_at) values (uid, p_day, clock_timestamp())
      on conflict (user_id, day) do nothing returning * into s;
    if not found then  -- solved meanwhile: report it like any other repeat, never as a duplicate-key error
      already := true;
      select * into s from solves where user_id = uid and day = p_day;
    end if;
  end if;

  -- first: no one solved this day before (a tie shares it), the same test as rank 1 in leaderboard()
  first_solve := not exists (select 1 from solves e where e.day = p_day and e.solved_at < s.solved_at);
  return jsonb_build_object('correct', true, 'already', already, 'first', first_solve,
                            'score', codemas_score(q.release_at, s.solved_at)
                                     + case when first_solve then codemas_first_bonus() else 0 end);
end $$;

create or replace function public.my_solves() returns table (day int, solved_at timestamptz, score int)
language sql stable security definer set search_path = public, pg_temp as $$
  select s.day, s.solved_at,
         codemas_score(q.release_at, s.solved_at)
         + case when not exists (select 1 from solves e where e.day = s.day and e.solved_at < s.solved_at)
                then codemas_first_bonus() else 0 end
  from solves s join questions q using (day)
  where s.user_id = auth.uid()
  order by s.day
$$;

create or replace function public.leaderboard() returns table (
  user_id uuid, username text, avatar jsonb, scores jsonb, total int, solved int,
  visits int, first_solves int[], early int
)
language sql stable security definer set search_path = public, pg_temp as $$
  with r as (
    select so.user_id, so.day, so.solved_at, q.release_at,
           rank() over (partition by so.day order by so.solved_at) as rnk
    from solves so join questions q using (day)
  ), s as (
    select r.user_id, r.day, r.solved_at, r.rnk,
           codemas_score(r.release_at, r.solved_at) + case when r.rnk = 1 then codemas_first_bonus() else 0 end as score,
           (r.solved_at - r.release_at) < interval '1 hour' as early
    from r
  )
  select case when p.id = auth.uid() then p.id end,
         p.username::text,
         p.avatar,
         coalesce(jsonb_object_agg(s.day::text, s.score) filter (where s.day is not null), '{}'::jsonb),
         coalesce(sum(s.score), 0)::int,
         count(s.day)::int,
         (select count(*) from visits v where v.user_id = p.id)::int,
         coalesce(array_agg(s.day order by s.day) filter (where s.rnk = 1), '{}'::int[]),
         (count(*) filter (where s.early))::int
  from profiles p
  left join s on s.user_id = p.id
  group by p.id
  having count(s.day) > 0 or p.id = auth.uid()
  order by 5 desc, max(s.solved_at) asc nulls last
  limit 500
$$;

-- ---------------------------------------------------------------------------
-- live
-- ---------------------------------------------------------------------------
create or replace function live.submit_answer(p_day int, p_guess text) returns jsonb
language plpgsql security definer set search_path = live, pg_temp as $$
declare
  uid uuid := auth.uid();
  q live.questions;
  s live.solves;
  correct_answer text;
  recent int;
  already boolean;
  first_solve boolean;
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
  already := found;
  if not already then
    select count(*) into recent from attempts where user_id = uid and at > now() - interval '1 minute';
    if recent >= 10 then raise exception 'RATE_LIMITED'; end if;

    select answer into correct_answer from answers where day = p_day;
    if correct_answer is null then raise exception 'NO_ANSWER_SET'; end if;

    -- only letters and digits count, ignoring case and accents. A '|' separates answers that all count; a part with
    -- no letter or digit is skipped, so a guess of nothing but punctuation can never match it
    if upper(regexp_replace(extensions.unaccent(coalesce(p_guess, '')), '[^A-Za-z0-9]', '', 'g'))
       <> all (select upper(regexp_replace(extensions.unaccent(a), '[^A-Za-z0-9]', '', 'g'))
               from unnest(string_to_array(correct_answer, '|')) as a where a ~ '[A-Za-z0-9]') then
      insert into attempts (user_id, day, guess, correct) values (uid, p_day, left(coalesce(p_guess, ''), 500), false);
      -- keep the latest 100 wrong guesses per player and day, so the log stays bounded however long someone
      -- guesses; the rate limit above counts only the last minute (at most 10 rows)
      delete from attempts where id in (select id from attempts where user_id = uid and day = p_day and not correct
                                        order by id desc offset 100);
      return jsonb_build_object('correct', false);
    end if;

    insert into attempts (user_id, day, guess, correct) values (uid, p_day, left(coalesce(p_guess, ''), 500), true);
    -- right answers to a day are recorded one at a time (until this one commits), each at the moment it is
    -- recorded, so every solve sees all the earlier ones and the order of solved_at is the order they arrived
    perform pg_advisory_xact_lock(hashtextextended('first_solve:' || p_day, 0));
    insert into solves (user_id, day, solved_at) values (uid, p_day, clock_timestamp())
      on conflict (user_id, day) do nothing returning * into s;
    if not found then  -- solved meanwhile: report it like any other repeat, never as a duplicate-key error
      already := true;
      select * into s from solves where user_id = uid and day = p_day;
    end if;
  end if;

  -- first: no one solved this day before (a tie shares it), the same test as rank 1 in leaderboard()
  first_solve := not exists (select 1 from solves e where e.day = p_day and e.solved_at < s.solved_at);
  return jsonb_build_object('correct', true, 'already', already, 'first', first_solve,
                            'score', public.codemas_score(q.release_at, s.solved_at)
                                     + case when first_solve then public.codemas_first_bonus() else 0 end);
end $$;

create or replace function live.my_solves() returns table (day int, solved_at timestamptz, score int)
language sql stable security definer set search_path = live, pg_temp as $$
  select s.day, s.solved_at,
         public.codemas_score(q.release_at, s.solved_at)
         + case when not exists (select 1 from solves e where e.day = s.day and e.solved_at < s.solved_at)
                then public.codemas_first_bonus() else 0 end
  from solves s join questions q using (day)
  where s.user_id = auth.uid()
  order by s.day
$$;

create or replace function live.leaderboard() returns table (
  user_id uuid, username text, avatar jsonb, scores jsonb, total int, solved int,
  visits int, first_solves int[], early int
)
language sql stable security definer set search_path = live, pg_temp as $$
  with r as (
    select so.user_id, so.day, so.solved_at, q.release_at,
           rank() over (partition by so.day order by so.solved_at) as rnk
    from solves so join questions q using (day)
  ), s as (
    select r.user_id, r.day, r.solved_at, r.rnk,
           public.codemas_score(r.release_at, r.solved_at) + case when r.rnk = 1 then public.codemas_first_bonus() else 0 end as score,
           (r.solved_at - r.release_at) < interval '1 hour' as early
    from r
  )
  select case when p.id = auth.uid() then p.id end,
         p.username::text,
         p.avatar,
         coalesce(jsonb_object_agg(s.day::text, s.score) filter (where s.day is not null), '{}'::jsonb),
         coalesce(sum(s.score), 0)::int,
         count(s.day)::int,
         (select count(*) from visits v where v.user_id = p.id)::int,
         coalesce(array_agg(s.day order by s.day) filter (where s.rnk = 1), '{}'::int[]),
         (count(*) filter (where s.early))::int
  from public.profiles p
  left join s on s.user_id = p.id
  group by p.id
  having count(s.day) > 0 or p.id = auth.uid()
  order by 5 desc, max(s.solved_at) asc nulls last
  limit 500
$$;
