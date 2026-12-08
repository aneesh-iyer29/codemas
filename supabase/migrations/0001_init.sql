-- CODEMAS schema: profiles, questions, server-side answer checking, scoring, leaderboard.
-- Everything that affects score is decided here, with the server's clock. The browser never sees answers.
--
-- Privileges. Supabase grants every new table, sequence and function in public to anon and authenticated, and
-- Postgres lets PUBLIC (every role, anon included) execute every new function. So each table below drops the
-- privileges no policy uses (clients may write only the columns they send), every function is revoked from public
-- and anon and granted only to the roles that call it (end of file), and the last statements stop later functions
-- from being executable by PUBLIC or anon by default. Security definer functions pin search_path = public, pg_temp,
-- so a session's temporary tables can never stand in for these tables.

create extension if not exists citext;
create extension if not exists unaccent with schema extensions;  -- answers and guesses lose their accents (NOËL = Noel)

-- ---------------------------------------------------------------------------
-- Profiles (Google sign-in creates auth.users; the player then picks a name + username)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text   not null check (char_length(full_name) between 1 and 60),
  username    citext not null unique check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  -- The client's Avatar (src/lib/types.ts), and nothing else: any of its five fields, four 6-digit hex colours and
  -- a hat style. leaderboard() hands every listed avatar to every visitor, and the client puts the coat colour in
  -- CSS. Keep the fields and hat styles in step with Avatar and HatStyle.
  avatar      jsonb  not null default '{}'::jsonb
              constraint profiles_avatar_valid check (case when jsonb_typeof(avatar) = 'object' then
                    avatar - array['coat', 'hat', 'scarf', 'skin', 'hatStyle'] = '{}'::jsonb  -- no other field
                and jsonb_strip_nulls(avatar) = avatar                                          -- none of them null
                and coalesce(avatar ->> 'coat',  '#000000') ~ '^#[0-9A-Fa-f]{6}$'
                and coalesce(avatar ->> 'hat',   '#000000') ~ '^#[0-9A-Fa-f]{6}$'
                and coalesce(avatar ->> 'scarf', '#000000') ~ '^#[0-9A-Fa-f]{6}$'
                and coalesce(avatar ->> 'skin',  '#000000') ~ '^#[0-9A-Fa-f]{6}$'
                and coalesce(avatar ->> 'hatStyle', 'beanie') in ('beanie', 'santa', 'earmuffs')
              else false end),
  created_at  timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "read own profile"   on public.profiles for select using (auth.uid() = id);
create policy "insert own profile" on public.profiles for insert with check (auth.uid() = id);
create policy "update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
revoke insert, update, delete, truncate, references, trigger on public.profiles from anon, authenticated;
-- Players write only what saveProfile sends. created_at is the server's: 0007 trusts it as the account's age. id is
-- in the update list because PostgREST's upsert sets every column it sends; the policies pin it to the caller.
grant insert (id, full_name, username, avatar), update (id, full_name, username, avatar) on public.profiles to authenticated;

-- Username moderation. The client also checks with the `obscenity` library for instant feedback;
-- this trigger is the enforcement that can't be skipped. Leetspeak is folded first, and every letter of a term
-- may repeat ('boob' also catches 'boooobs'). Terms are plain lowercase letters: the check turns each one into
-- a regular expression.
create table public.banned_terms (
  term text primary key constraint banned_terms_letters_only check (term ~ '^[a-z]+$')
);
alter table public.banned_terms enable row level security; -- no policies: unreadable from the API
revoke insert, update, delete, truncate, references, trigger on public.banned_terms from anon, authenticated;

create or replace function public.normalize_handle(s text) returns text
language sql immutable as $$
  select regexp_replace(translate(lower(s), '013457@$!|8', 'oieastasiib'), '[^a-z]', '', 'g')
$$;

create or replace function public.enforce_clean_username() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n text := normalize_handle(new.username);
begin
  if exists (select 1 from banned_terms where n ~ regexp_replace(term, '(.)', '\1+', 'g')) then  -- 'boob' -> 'b+o+o+b+'
    raise exception 'USERNAME_NOT_ALLOWED' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger profiles_clean_username
  before insert or update of username on public.profiles
  for each row execute function public.enforce_clean_username();

-- ---------------------------------------------------------------------------
-- Questions and answers
-- ---------------------------------------------------------------------------
-- Every day has two halves: the present under the tree gives a CLUE, which leads to an envelope hidden
-- somewhere in the world (HIDE). Picking it up records a find; only then is the question (PROMPT, plus an
-- optional printable PDF in the private `questions` storage bucket) handed out.
create table public.questions (
  day         int primary key check (day between 1 and 12),
  title       text not null,
  clue        text not null,  -- shown when the present is opened
  hide        jsonb not null default '{"poi": "tree", "x": 0, "y": 0, "z": 14}',
                              -- where the envelope lies: {"poi": id, "x", "y", "z"} in metres, in the POI's
                              -- own frame (+z points at the tree, +x to its right). poi is a POI id from
                              -- src/lib/config.ts, or "spawn", or "tree" (the origin, unrotated)
  prompt      text not null default '',  -- the question text shown in the pop-up
  pdf_path    text,           -- optional: file name in the private `questions` bucket, e.g. 'day-01.pdf'
  release_at  timestamptz not null
);
alter table public.questions enable row level security;
create policy "released questions are public" on public.questions for select using (release_at <= now());
-- `prompt` and `pdf_path` are never readable directly; get_question() hands them out after a find.
revoke select, insert, update, delete, truncate, references, trigger on public.questions from anon, authenticated;
grant  select (day, title, clue, hide, release_at) on public.questions to anon, authenticated;

create table public.answers (
  day     int primary key references public.questions (day) on delete cascade,
  -- at least one letter or digit survives normalisation, or a guess of nothing but punctuation would solve it
  answer  text not null constraint answers_not_blank check (answer ~ '[A-Za-z0-9]')
);
alter table public.answers enable row level security; -- no policies
revoke all on public.answers from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Player progress
-- ---------------------------------------------------------------------------
create table public.solves (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  day        int  not null references public.questions (day) on delete cascade,
  solved_at  timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.solves enable row level security;
create policy "read own solves" on public.solves for select using (auth.uid() = user_id);
revoke insert, update, delete, truncate, references, trigger on public.solves from anon, authenticated;

create table public.attempts (
  id       bigint generated always as identity primary key,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  day      int  not null,
  guess    text not null,
  correct  boolean not null,
  at       timestamptz not null default now()
);
create index attempts_user_time on public.attempts (user_id, at desc);
-- no policies: only visible in the dashboard. submit_answer keeps the latest 100 wrong guesses per player and day.
alter table public.attempts enable row level security;
revoke insert, update, delete, truncate, references, trigger on public.attempts from anon, authenticated;
-- The identity's sequence is an object of its own, with Supabase's default grants: setval() on it would stop every
-- submit_answer. Inserting into an identity column needs no privilege on its sequence.
revoke all on sequence public.attempts_id_seq from anon, authenticated;

create table public.visits (
  user_id   uuid not null references public.profiles (id) on delete cascade,
  -- the POI ids of POIS in src/lib/config.ts: keep the two lists in step. leaderboard() counts these rows, and
  -- visiting every POI earns a badge, so made-up ids are refused
  poi       text not null constraint visits_poi_known
            check (poi in ('lake', 'mill', 'ski', 'library', 'station', 'springs', 'lighthouse', 'observatory', 'bakery', 'castle', 'rushmore')),
  first_at  timestamptz not null default now(),
  primary key (user_id, poi)
);
alter table public.visits enable row level security;
create policy "read own visits"   on public.visits for select using (auth.uid() = user_id);
create policy "insert own visits" on public.visits for insert with check (auth.uid() = user_id);
revoke insert, update, delete, truncate, references, trigger on public.visits from anon, authenticated;
grant insert (user_id, poi) on public.visits to authenticated;  -- what markVisited sends; first_at is the server's

-- A find: the player picked up that day's hidden envelope. Written only through find_question().
create table public.finds (
  user_id   uuid not null references public.profiles (id) on delete cascade,
  day       int  not null references public.questions (day) on delete cascade,
  found_at  timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.finds enable row level security;
create policy "read own finds" on public.finds for select using (auth.uid() = user_id);
revoke insert, update, delete, truncate, references, trigger on public.finds from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Scoring: a solve is worth 1000 points, plus a speed bonus of 1500 at the noon release that drops 1 point a
-- minute and runs out after 25 hours (so up to 2500 on the first day, 1000 after that). Change only this
-- function and every score on the leaderboard is recalculated, because scores are derived from timestamps,
-- never stored.
-- ---------------------------------------------------------------------------
create or replace function public.codemas_score(release_at timestamptz, solved_at timestamptz) returns int
language sql immutable as $$
  select 1000 + greatest(0, 1500 - floor(greatest(0, extract(epoch from (solved_at - release_at))) / 60)::int)
$$;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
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

  -- only letters and digits count, ignoring case and accents
  if upper(regexp_replace(extensions.unaccent(coalesce(p_guess, '')), '[^A-Za-z0-9]', '', 'g'))
     = upper(regexp_replace(extensions.unaccent(correct_answer), '[^A-Za-z0-9]', '', 'g')) then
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

-- Record that the player picked up a day's envelope. Idempotent.
create or replace function public.find_question(p_day int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'NO_PROFILE'; end if;
  if not exists (select 1 from questions where day = p_day and release_at <= now()) then raise exception 'NOT_RELEASED'; end if;
  insert into finds (user_id, day) values (auth.uid(), p_day) on conflict do nothing;
end $$;

create or replace function public.my_finds() returns setof int
language sql stable security definer set search_path = public, pg_temp as $$
  select day from finds where user_id = auth.uid() order by day
$$;

-- The question itself, once the player has found it.
create or replace function public.get_question(p_day int) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare q public.questions;
begin
  select * into q from questions where day = p_day and release_at <= now();
  if not found then raise exception 'NOT_RELEASED'; end if;
  if not exists (select 1 from finds where user_id = auth.uid() and day = p_day) then
    raise exception 'NOT_FOUND';
  end if;
  return jsonb_build_object('day', q.day, 'title', q.title, 'prompt', q.prompt, 'pdf_path', q.pdf_path);
end $$;

-- Printable PDFs live in a private bucket. A player can read one only after finding that day's envelope.
insert into storage.buckets (id, name, public) values ('questions', 'questions', false) on conflict (id) do nothing;

create or replace function public.can_read_question_file(p_name text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from questions q join finds f on f.day = q.day and f.user_id = auth.uid()
    where q.pdf_path = p_name and q.release_at <= now()
  )
$$;

create policy "found question pdfs" on storage.objects for select to authenticated
  using (bucket_id = 'questions' and public.can_read_question_file(name));

create or replace function public.my_solves() returns table (day int, solved_at timestamptz, score int)
language sql stable security definer set search_path = public, pg_temp as $$
  select s.day, s.solved_at, codemas_score(q.release_at, s.solved_at)
  from solves s join questions q using (day)
  where s.user_id = auth.uid()
  order by s.day
$$;

-- Public: anon sees it too. user_id is filled only on the caller's own row (to mark "me"); other rows carry
-- NULL, so no player's auth.users id is handed out. Clients key rows by username, which is unique.
create or replace function public.leaderboard() returns table (
  user_id uuid, username text, avatar jsonb, scores jsonb, total int, solved int,
  visits int, first_solves int[], early int
)
language sql stable security definer set search_path = public, pg_temp as $$
  with s as (
    select so.user_id, so.day, so.solved_at,
           codemas_score(q.release_at, so.solved_at) as score,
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
  from profiles p
  left join s on s.user_id = p.id
  group by p.id
  having count(s.day) > 0 or p.id = auth.uid()
  order by 5 desc, max(s.solved_at) asc nulls last
  limit 500
$$;

-- Drives the tree lights: how much everyone has solved together.
create or replace function public.global_progress() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'solves',  (select count(*) from solves),
    'solvers', (select count(distinct user_id) from solves),
    'players', (select count(*) from profiles)
  )
$$;

-- ---------------------------------------------------------------------------
-- Who may call what. Revoking from anon alone is not enough: anon also executes through PUBLIC.
-- ---------------------------------------------------------------------------
revoke execute on function public.submit_answer(int, text), public.get_question(int), public.find_question(int),
                           public.my_finds(), public.my_solves(), public.can_read_question_file(text)
  from public, anon;
-- can_read_question_file: the storage policy above runs it as authenticated
grant execute on function public.submit_answer(int, text), public.get_question(int), public.find_question(int),
                          public.my_finds(), public.my_solves(), public.can_read_question_file(text)
  to authenticated;
grant execute on function public.leaderboard()     to anon, authenticated;
grant execute on function public.global_progress() to anon, authenticated;
-- Helpers, not RPCs: only the functions above (as their owner) and the username trigger use them, and firing a
-- trigger checks no EXECUTE privilege. service_role keeps Supabase's default.
revoke execute on function public.normalize_handle(text), public.codemas_score(timestamptz, timestamptz),
                           public.enforce_clean_username()
  from public, anon, authenticated;

-- Functions created from here on (0002 and every later migration) are executable by authenticated and
-- service_role (Supabase's default privileges for public) but no longer by PUBLIC or anon: each migration grants
-- anon explicitly where a design wants it. The PUBLIC default is global, so it is revoked without "in schema".
-- Tables, views and sequences are not covered: Supabase's defaults still grant them ALL to anon and authenticated,
-- RLS or not, so each later migration revokes what it does not mean to give, as the tables above do. An admin view
-- that only the dashboard reads (0007's gingerbread_hidden_review) needs `revoke all on ... from anon,
-- authenticated`, and `with (security_invoker = true)` so that it applies RLS as its caller: a plain view reads its
-- tables as its owner. An identity column's sequence needs `revoke all on sequence ... from anon, authenticated`.
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon;
