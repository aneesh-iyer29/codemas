-- CODEMAS editions: the real event and the beta's rehearsal in one Supabase project.
--
-- The beta (beta.codemas.aneeshiyer.com) plays the calendar 8 days early in `public`, exactly as 0001 and 0002 built
-- it. The real event (codemas.aneeshiyer.com) plays in a schema of its own, `live`, built here: the same tables, RPCs,
-- private PDF bucket and Realtime channel, and nothing of the beta's in them. The editions share only accounts:
-- auth.users, public.profiles (one name and avatar for both) and the username check. Everything a player does
-- (finds, solves, guesses, visits, activity progress) and everything built from it (the leaderboard, the tree lights)
-- belongs to one edition.
--
-- The client picks its edition from the schedule (src/lib/config.ts EDITION): a build with VITE_SCHEDULE_SHIFT_DAYS
-- plays `public`, a build without it plays `live`. PostgREST serves `live` only once it is one of the Data API's
-- exposed schemas (Project Settings -> Data API -> Exposed schemas), so add it before the real site goes live.
--
-- Guards against opening a real puzzle early:
-- - live.questions.release_at can never be earlier than noon New York time on its day's real date
--   (questions_never_early), so no edit, paste or copy from the beta can move a real puzzle forward.
-- - The beta's puzzles open 8 days early to every tester, so public.questions and public.answers refuse every
--   change, truncating included (beta_puzzles_locked): a real puzzle pasted there by mistake is stopped instead of
--   published. To change a beta puzzle on purpose, run in the SQL editor:
--     begin; set local codemas.edit_beta = 'on'; update public.questions set ... where day = 3; commit;
--   The lock also keeps the beta's `questions` bucket shut: its policy serves only files a beta row's pdf_path names,
--   and those can't change either. Real PDFs go in `live-questions`.
-- - The live functions pin search_path = live, pg_temp and name every shared object with its schema (public.profiles,
--   public.codemas_score), so an unqualified name can only ever mean a live table, never the beta's.
--
-- Privileges: Supabase's default grants cover `public`, not a new schema, so nothing in `live` is granted to anon or
-- authenticated until the end of this file says so, table by table and function by function.
--
-- A later migration that adds a table or an RPC a player's progress depends on adds it to both schemas.

-- Testers may be playing the beta while this applies. `create policy` holds realtime.messages and storage.objects
-- until commit (channel joins and PDF links wait), so give up after 5 s of waiting for any lock instead of queueing
-- behind another session; nothing is applied then, and it can simply run again.
set local lock_timeout = '5s';

create schema live;
comment on schema live is
  'The real event (codemas.aneeshiyer.com): its puzzles, answers and every player''s progress. The beta''s practice puzzles are in public.';

-- ---------------------------------------------------------------------------
-- Questions and answers (as in 0001)
-- ---------------------------------------------------------------------------
create table live.questions (
  day         int primary key check (day between 1 and 12),
  title       text not null,
  clue        text not null,  -- shown when the present is opened
  hide        jsonb not null default '{"poi": "tree", "x": 0, "y": 0, "z": 14}',  -- see public.questions
  prompt      text not null default '',  -- the question text shown in the pop-up
  pdf_path    text,           -- optional: file name in the private `live-questions` bucket, e.g. 'day-01.pdf'
  release_at  timestamptz not null,
  -- a real puzzle may open later than planned, never earlier: Day N is noon in New York on Dec 13 + N, 2026
  constraint questions_never_early check (release_at >= make_timestamptz(2026, 12, 13 + day, 12, 0, 0, 'America/New_York'))
);
comment on table live.questions is
  'The real puzzles (codemas.aneeshiyer.com). release_at is noon New York time and can never move earlier.';
alter table live.questions enable row level security;
create policy "released questions are public" on live.questions for select using (release_at <= now());

-- One placeholder per day, released at noon New York time, Dec 14 to Dec 25 2026: write each real puzzle over its row.
insert into live.questions (day, title, clue, hide, prompt, release_at)
select d,
       'Day ' || d,
       'This present is still being wrapped. Check back at noon!',
       case when d = 12 then '{"poi": "tree", "x": 0, "y": 0, "z": 2.6, "top": true}'::jsonb
            else jsonb_build_object('poi', 'tree', 'x', 0, 'y', 0, 'z', 14) end,
       '',
       make_timestamptz(2026, 12, 13 + d, 12, 0, 0, 'America/New_York')
from generate_series(1, 12) as d;

create table live.answers (
  day     int primary key references live.questions (day) on delete cascade,
  answer  text not null constraint answers_not_blank check (answer ~ '[A-Za-z0-9]')
);
comment on table live.answers is 'The real answers, one row per day. Never readable from the API.';
alter table live.answers enable row level security;  -- no policies

-- ---------------------------------------------------------------------------
-- Player progress (as in 0001 and 0002), against the shared profiles. Unlike the beta's, a day's finds and solves
-- keep its question from being deleted (on delete restrict): the real puzzles are edited by hand while players play,
-- and a deleted row would take everyone's progress on that day with it.
-- ---------------------------------------------------------------------------
create table live.solves (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  day        int  not null references live.questions (day) on delete restrict,
  solved_at  timestamptz not null default now(),
  primary key (user_id, day)
);
alter table live.solves enable row level security;
create policy "read own solves" on live.solves for select using (auth.uid() = user_id);

create table live.attempts (
  id       bigint generated always as identity primary key,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  day      int  not null,
  guess    text not null,
  correct  boolean not null,
  at       timestamptz not null default now()
);
create index attempts_user_time on live.attempts (user_id, at desc);
alter table live.attempts enable row level security;  -- no policies

create table live.visits (
  user_id   uuid not null references public.profiles (id) on delete cascade,
  -- the POI ids of POIS in src/lib/config.ts, as public.visits
  poi       text not null constraint visits_poi_known
            check (poi in ('lake', 'mill', 'ski', 'library', 'station', 'springs', 'lighthouse', 'observatory', 'bakery', 'castle', 'rushmore')),
  first_at  timestamptz not null default now(),
  primary key (user_id, poi)
);
alter table live.visits enable row level security;
create policy "read own visits"   on live.visits for select using (auth.uid() = user_id);
create policy "insert own visits" on live.visits for insert with check (auth.uid() = user_id);

create table live.finds (
  user_id   uuid not null references public.profiles (id) on delete cascade,
  day       int  not null references live.questions (day) on delete restrict,
  found_at  timestamptz not null default now(),
  primary key (user_id, day)
);
alter table live.finds enable row level security;
create policy "read own finds" on live.finds for select using (auth.uid() = user_id);

create table live.activity_progress (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  -- FeatureKey in src/activity/types.ts, as public.activity_progress
  feature     text not null constraint activity_progress_feature_known
              check (feature in ('lake', 'sled', 'ski', 'springs', 'gingerbread', 'rail', 'train', 'skyview', 'tesseract', 'castle')),
  data        jsonb not null constraint activity_progress_data_small
              check (jsonb_typeof(data) <> 'null' and public.json_bytes(data) <= 2048),
  updated_at  timestamptz not null default now(),
  primary key (user_id, feature)
);
alter table live.activity_progress enable row level security;  -- no policies: only the functions below use it

-- ---------------------------------------------------------------------------
-- RPCs: 0001's and 0002's, line for line, on this schema's tables. Only the schema names differ: compare each with
-- its public twin after dropping "public." and "live.".
-- ---------------------------------------------------------------------------
create function live.submit_answer(p_day int, p_guess text) returns jsonb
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

  -- only letters and digits count, ignoring case and accents
  if upper(regexp_replace(extensions.unaccent(coalesce(p_guess, '')), '[^A-Za-z0-9]', '', 'g'))
     = upper(regexp_replace(extensions.unaccent(correct_answer), '[^A-Za-z0-9]', '', 'g')) then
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

create function live.find_question(p_day int) returns void
language plpgsql security definer set search_path = live, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'NO_PROFILE'; end if;
  if not exists (select 1 from questions where day = p_day and release_at <= now()) then raise exception 'NOT_RELEASED'; end if;
  insert into finds (user_id, day) values (auth.uid(), p_day) on conflict do nothing;
end $$;

create function live.my_finds() returns setof int
language sql stable security definer set search_path = live, pg_temp as $$
  select day from finds where user_id = auth.uid() order by day
$$;

create function live.get_question(p_day int) returns jsonb
language plpgsql stable security definer set search_path = live, pg_temp as $$
declare q live.questions;
begin
  select * into q from questions where day = p_day and release_at <= now();
  if not found then raise exception 'NOT_RELEASED'; end if;
  if not exists (select 1 from finds where user_id = auth.uid() and day = p_day) then
    raise exception 'NOT_FOUND';
  end if;
  return jsonb_build_object('day', q.day, 'title', q.title, 'prompt', q.prompt, 'pdf_path', q.pdf_path);
end $$;

create function live.can_read_question_file(p_name text) returns boolean
language sql stable security definer set search_path = live, pg_temp as $$
  select exists (
    select 1 from questions q join finds f on f.day = q.day and f.user_id = auth.uid()
    where q.pdf_path = p_name and q.release_at <= now()
  )
$$;

create function live.my_solves() returns table (day int, solved_at timestamptz, score int)
language sql stable security definer set search_path = live, pg_temp as $$
  select s.day, s.solved_at, public.codemas_score(q.release_at, s.solved_at)
  from solves s join questions q using (day)
  where s.user_id = auth.uid()
  order by s.day
$$;

create function live.leaderboard() returns table (
  user_id uuid, username text, avatar jsonb, scores jsonb, total int, solved int,
  visits int, first_solves int[], early int
)
language sql stable security definer set search_path = live, pg_temp as $$
  with s as (
    select so.user_id, so.day, so.solved_at,
           public.codemas_score(q.release_at, so.solved_at) as score,
           rank() over (partition by so.day order by so.solved_at) as rnk,
           (so.solved_at - q.release_at) < interval '1 hour' as early
    from solves so join questions q using (day)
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

create function live.global_progress() returns jsonb
language sql stable security definer set search_path = live, pg_temp as $$
  select jsonb_build_object(
    'solves',  (select count(*) from solves),
    'solvers', (select count(distinct user_id) from solves),
    'players', (select count(*) from public.profiles)
  )
$$;

create function live.current_day() returns int
language sql stable security definer set search_path = live, pg_temp as $$
  select coalesce(max(day), 0) from questions where release_at <= now()
$$;

create function live.save_activity(p_feature text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = live, pg_temp as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not exists (select 1 from public.profiles where id = uid) then raise exception 'NO_PROFILE'; end if;
  if p_feature is null
     or p_feature not in ('lake', 'sled', 'ski', 'springs', 'gingerbread', 'rail', 'train', 'skyview', 'tesseract', 'castle') then
    raise exception 'BAD_FEATURE';
  end if;
  -- json_bytes is at least half the jsonb text length, so text longer than 4096 bytes is too big uncounted
  if p_data is null or jsonb_typeof(p_data) = 'null' or octet_length(p_data::text) > 4096 or public.json_bytes(p_data) > 2048 then
    raise exception 'BAD_PROGRESS';
  end if;
  insert into activity_progress as a (user_id, feature, data) values (uid, p_feature, p_data)
  on conflict (user_id, feature) do update set data = excluded.data, updated_at = now()
    where a.updated_at <= now() - interval '1 second';
  return found;
end $$;

create function live.load_activity(p_feature text) returns jsonb
language plpgsql stable security definer set search_path = live, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if p_feature is null
     or p_feature not in ('lake', 'sled', 'ski', 'springs', 'gingerbread', 'rail', 'train', 'skyview', 'tesseract', 'castle') then
    raise exception 'BAD_FEATURE';
  end if;
  return (select data from activity_progress where user_id = auth.uid() and feature = p_feature);
end $$;

-- ---------------------------------------------------------------------------
-- The real puzzles' PDFs: a private bucket of their own, readable only after a find (as 0001's `questions`)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('live-questions', 'live-questions', false) on conflict (id) do nothing;

create policy "live: found question pdfs" on storage.objects for select to authenticated
  using (bucket_id = 'live-questions' and live.can_read_question_file(name));

-- ---------------------------------------------------------------------------
-- The real event's private Realtime channel, `live:world`, on 0002's terms for `world`: players with a profile may
-- receive and send broadcast and presence, so the two editions never see each other in the world
-- ---------------------------------------------------------------------------
create policy "live:world: players receive broadcast and presence" on realtime.messages
  for select to authenticated
  using (
    (select realtime.topic()) = 'live:world'
    and realtime.messages.extension in ('broadcast', 'presence')
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()))
  );

create policy "live:world: players send broadcast and presence" on realtime.messages
  for insert to authenticated
  with check (
    (select realtime.topic()) = 'live:world'
    and realtime.messages.extension in ('broadcast', 'presence')
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- The beta's puzzles stay put
-- ---------------------------------------------------------------------------
comment on table public.questions is
  'The beta''s practice puzzles (beta.codemas.aneeshiyer.com): each opens 8 days early to every tester. Locked; real puzzles go in live.questions.';
comment on table public.answers is
  'The beta''s practice answers. Locked; real answers go in live.answers.';

create function public.beta_puzzles_locked() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if coalesce(current_setting('codemas.edit_beta', true), '') <> 'on' then
    raise exception 'BETA_PUZZLE_LOCKED: public.% holds the beta''s practice puzzles, which open 8 days early to every tester. Real puzzles go in live.%. To change a beta puzzle on purpose: begin; set local codemas.edit_beta = ''on''; <your change>; commit;',
      tg_table_name, tg_table_name
      using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;

create trigger beta_puzzles_locked before insert or update or delete on public.questions
  for each row execute function public.beta_puzzles_locked();
create trigger beta_puzzles_locked before insert or update or delete on public.answers
  for each row execute function public.beta_puzzles_locked();
-- row triggers never see TRUNCATE (nor `truncate public.questions cascade`, which would empty finds and solves too)
create trigger beta_puzzles_locked_truncate before truncate on public.questions
  for each statement execute function public.beta_puzzles_locked();
create trigger beta_puzzles_locked_truncate before truncate on public.answers
  for each statement execute function public.beta_puzzles_locked();

-- ---------------------------------------------------------------------------
-- Who may do what in `live`: first nothing, whoever applies this file, then what the client uses
-- ---------------------------------------------------------------------------
revoke all on all tables    in schema live from public, anon, authenticated;
revoke all on all sequences in schema live from public, anon, authenticated;
revoke all on all functions in schema live from public, anon, authenticated;
grant usage on schema live to anon, authenticated, service_role;

-- `prompt` and `pdf_path` are never readable directly; get_question() hands them out after a find
grant select (day, title, clue, hide, release_at) on live.questions to anon, authenticated;
grant select on live.solves, live.finds, live.visits to authenticated;  -- each player's own rows, by the policies
grant insert (user_id, poi) on live.visits to authenticated;            -- what markVisited sends; first_at is the server's

grant execute on function live.submit_answer(int, text), live.get_question(int), live.find_question(int),
                          live.my_finds(), live.my_solves(), live.can_read_question_file(text),
                          live.current_day(), live.save_activity(text, jsonb), live.load_activity(text)
  to authenticated;  -- can_read_question_file: the storage policy above runs it as authenticated
grant execute on function live.leaderboard(), live.global_progress() to anon, authenticated;

-- service_role, the dashboard's and scripts' key, keeps what Supabase gives it in public
grant all on all tables    in schema live to service_role;
grant all on all sequences in schema live to service_role;
grant execute on all functions in schema live to service_role;

-- the trigger function is no RPC: firing a trigger checks no EXECUTE privilege
revoke execute on function public.beta_puzzles_locked() from public, anon, authenticated;
