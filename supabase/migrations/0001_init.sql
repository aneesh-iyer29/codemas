-- CODEMAS schema: profiles, questions, server-side answer checking, scoring, leaderboard.
-- Everything that affects score is decided here, with the server's clock. The browser never sees answers.

create extension if not exists citext;

-- ---------------------------------------------------------------------------
-- Profiles (Google sign-in creates auth.users; the player then picks a name + username)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text   not null check (char_length(full_name) between 1 and 60),
  username    citext not null unique check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  avatar      jsonb  not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "read own profile"   on public.profiles for select using (auth.uid() = id);
create policy "insert own profile" on public.profiles for insert with check (auth.uid() = id);
create policy "update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Username moderation. The client also checks with the `obscenity` library for instant feedback;
-- this trigger is the enforcement that can't be skipped. Leetspeak and repeated letters are folded first.
create table public.banned_terms (term text primary key);
alter table public.banned_terms enable row level security; -- no policies: unreadable from the API

create or replace function public.normalize_handle(s text) returns text
language sql immutable as $$
  select regexp_replace(translate(lower(s), '013457@$!|8', 'oieastasiib'), '[^a-z]', '', 'g')
$$;

create or replace function public.enforce_clean_username() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n text := normalize_handle(new.username);
  squeezed text := regexp_replace(normalize_handle(new.username), '(.)\1+', '\1', 'g');
begin
  if exists (
    select 1 from banned_terms
    where n like '%' || term || '%' or squeezed like '%' || term || '%'
  ) then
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
revoke select on public.questions from anon, authenticated;
grant  select (day, title, clue, hide, release_at) on public.questions to anon, authenticated;

create table public.answers (
  day     int primary key references public.questions (day) on delete cascade,
  answer  text not null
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

create table public.attempts (
  id       bigint generated always as identity primary key,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  day      int  not null,
  guess    text not null,
  correct  boolean not null,
  at       timestamptz not null default now()
);
create index attempts_user_time on public.attempts (user_id, at desc);
alter table public.attempts enable row level security; -- no policies: only visible in the dashboard

create table public.visits (
  user_id   uuid not null references public.profiles (id) on delete cascade,
  poi       text not null,
  first_at  timestamptz not null default now(),
  primary key (user_id, poi)
);
alter table public.visits enable row level security;
create policy "read own visits"   on public.visits for select using (auth.uid() = user_id);
create policy "insert own visits" on public.visits for insert with check (auth.uid() = user_id);

-- A find: the player picked up that day's hidden envelope. Written only through find_question().
create table public.finds (
  user_id   uuid not null references public.profiles (id) on delete cascade,
  day       int  not null references public.questions (day) on delete cascade,
  found_at  timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.finds enable row level security;
create policy "read own finds" on public.finds for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Scoring. PLACEHOLDER decay until the real formula is decided: change only this function and every
-- score on the leaderboard is recalculated, because scores are derived from timestamps, never stored.
--   on time (within 24h of noon release): 1000 base + (1000 - minutes since release), bonus floored at 0
--   late (after the next day's release):  500 base, no time bonus
-- ---------------------------------------------------------------------------
create or replace function public.codemas_score(release_at timestamptz, solved_at timestamptz) returns int
language sql immutable as $$
  select case when solved_at - release_at > interval '24 hours' then 500 else 1000 end
       + greatest(0, 1000 - floor(extract(epoch from (solved_at - release_at)) / 60)::int)
$$;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function public.submit_answer(p_day int, p_guess text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  q public.questions;
  s public.solves;
  correct_answer text;
  recent int;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN'; end if;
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

  if upper(regexp_replace(coalesce(p_guess, ''), '[^A-Za-z0-9]', '', 'g'))
     = upper(regexp_replace(correct_answer, '[^A-Za-z0-9]', '', 'g')) then
    insert into attempts (user_id, day, guess, correct) values (uid, p_day, left(p_guess, 500), true);
    insert into solves (user_id, day) values (uid, p_day) returning * into s;
    return jsonb_build_object('correct', true, 'score', codemas_score(q.release_at, s.solved_at));
  end if;

  insert into attempts (user_id, day, guess, correct) values (uid, p_day, left(coalesce(p_guess, ''), 500), false);
  return jsonb_build_object('correct', false);
end $$;

-- Record that the player picked up a day's envelope. Idempotent.
create or replace function public.find_question(p_day int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'NO_PROFILE'; end if;
  if not exists (select 1 from questions where day = p_day and release_at <= now()) then raise exception 'NOT_RELEASED'; end if;
  insert into finds (user_id, day) values (auth.uid(), p_day) on conflict do nothing;
end $$;

create or replace function public.my_finds() returns setof int
language sql stable security definer set search_path = public as $$
  select day from finds where user_id = auth.uid() order by day
$$;

-- The question itself, once the player has found it.
create or replace function public.get_question(p_day int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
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
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from questions q join finds f on f.day = q.day and f.user_id = auth.uid()
    where q.pdf_path = p_name and q.release_at <= now()
  )
$$;

create policy "found question pdfs" on storage.objects for select to authenticated
  using (bucket_id = 'questions' and public.can_read_question_file(name));

create or replace function public.my_solves() returns table (day int, solved_at timestamptz, score int)
language sql stable security definer set search_path = public as $$
  select s.day, s.solved_at, codemas_score(q.release_at, s.solved_at)
  from solves s join questions q using (day)
  where s.user_id = auth.uid()
  order by s.day
$$;

create or replace function public.leaderboard() returns table (
  user_id uuid, username text, avatar jsonb, scores jsonb, total int, solved int,
  visits int, first_solves int[], early int
)
language sql stable security definer set search_path = public as $$
  with s as (
    select so.user_id, so.day, so.solved_at,
           codemas_score(q.release_at, so.solved_at) as score,
           rank() over (partition by so.day order by so.solved_at) as rnk,
           (so.solved_at - q.release_at) < interval '1 hour' as early
    from solves so join questions q using (day)
  )
  select p.id,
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
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'solves',  (select count(*) from solves),
    'solvers', (select count(distinct user_id) from solves),
    'players', (select count(*) from profiles)
  )
$$;

grant execute on function public.leaderboard()     to anon, authenticated;
grant execute on function public.global_progress() to anon, authenticated;
revoke execute on function public.submit_answer(int, text) from anon;
revoke execute on function public.get_question(int)        from anon;
revoke execute on function public.find_question(int)       from anon;
revoke execute on function public.my_finds()               from anon;
revoke execute on function public.my_solves()              from anon;
