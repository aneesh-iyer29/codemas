-- CODEMAS framework (FEATURES 2.12): the server clock, the current day, small per-feature progress, usernames for
-- presence name tags, and the private `world` Realtime channel. Applied after 0001_init.sql, whose last statements
-- stop new functions from being executable by PUBLIC or anon by default; every function below still states its
-- grants, so the file means the same whichever role applies it.
--
-- Error codes, raised with SQLSTATE P0001 (PostgREST answers 400 with the code as the message); the client
-- registers the new ones with registerErrorCodes:
--   NOT_SIGNED_IN, NO_PROFILE   as in 0001
--   BAD_FEATURE                 not one of the feature keys below
--   BAD_PROGRESS                progress that is null or larger than 2048 bytes of JSON
--   TOO_MANY_IDS                more than 64 ids for profile_names

-- ---------------------------------------------------------------------------
-- Time
-- ---------------------------------------------------------------------------
-- The server clock in epoch milliseconds, for the client's skew estimate (worldTime.ts). Volatile, with
-- clock_timestamp(): now() would stay at the start of the transaction. Reads nothing, so anon may call it too.
create or replace function public.server_time() returns double precision
language sql volatile set search_path = public, pg_temp as $$
  select (extract(epoch from clock_timestamp()) * 1000)::double precision
$$;

-- The latest released day: never NULL, 0 before Day 1, so callers guard with `if current_day() < 1 then raise
-- exception 'NOT_RELEASED'` (an `is null` check never fires). The questions calendar decides, exactly as for
-- find_question and submit_answer, so the feature boards (0004 sled, 0005 ski) turn over with the puzzle at noon
-- New York time.
create or replace function public.current_day() returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(max(day), 0) from questions where release_at <= now()
$$;

-- ---------------------------------------------------------------------------
-- Activity progress: one small JSON value per player and feature (progress.ts saveProgress / loadProgress)
-- ---------------------------------------------------------------------------
-- The size of a JSON value in UTF-8 bytes as JSON.stringify writes it, so the server counts what the client
-- counts. jsonb's text form puts a space after every key's colon and after every comma between elements, and
-- nowhere else outside strings: blank out every string (escapes included; the pattern is a JSON string literal),
-- count the ', ' and ': ' left, and subtract them. One pass over the text, so nesting costs nothing extra.
create or replace function public.json_bytes(p jsonb) returns int
language sql immutable strict parallel safe set search_path = public, pg_temp as $$
  select octet_length(t) - (octet_length(b) - octet_length(replace(replace(b, ', ', ','), ': ', ':')))
    from (select p::text as t) x,
         lateral (select regexp_replace(x.t, E'"(?:[^"\\\\]|\\\\.)*"', '""', 'g') as b) y
$$;

create table public.activity_progress (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  -- FeatureKey in src/activity/types.ts (FEATURES 2.14); save_activity and load_activity check the same list
  feature     text not null constraint activity_progress_feature_known
              check (feature in ('lake', 'sled', 'ski', 'springs', 'gingerbread', 'rail', 'train', 'skyview', 'tesseract', 'castle')),
  data        jsonb not null constraint activity_progress_data_small
              check (jsonb_typeof(data) <> 'null' and public.json_bytes(data) <= 2048),
  updated_at  timestamptz not null default now(),
  primary key (user_id, feature)
);
alter table public.activity_progress enable row level security;  -- no policies: only the functions below use it
revoke all on public.activity_progress from anon, authenticated;

-- Store the caller's progress for one feature: any JSON value but null, at most 2048 bytes as JSON.stringify
-- writes it. At most one write per player and feature per second: a sooner write is ignored and returns false
-- (progress.ts debounces 2 s, so only a second tab or a loop ever meets the limit). Returns true when stored.
create or replace function public.save_activity(p_feature text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not exists (select 1 from profiles where id = uid) then raise exception 'NO_PROFILE'; end if;
  if p_feature is null
     or p_feature not in ('lake', 'sled', 'ski', 'springs', 'gingerbread', 'rail', 'train', 'skyview', 'tesseract', 'castle') then
    raise exception 'BAD_FEATURE';
  end if;
  -- json_bytes is at least half the jsonb text length, so text longer than 4096 bytes is too big uncounted
  if p_data is null or jsonb_typeof(p_data) = 'null' or octet_length(p_data::text) > 4096 or json_bytes(p_data) > 2048 then
    raise exception 'BAD_PROGRESS';
  end if;
  insert into activity_progress as a (user_id, feature, data) values (uid, p_feature, p_data)
  on conflict (user_id, feature) do update set data = excluded.data, updated_at = now()
    where a.updated_at <= now() - interval '1 second';
  return found;
end $$;

-- The caller's saved progress for one feature, or NULL when there is none (progress.ts then uses its default).
create or replace function public.load_activity(p_feature text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if p_feature is null
     or p_feature not in ('lake', 'sled', 'ski', 'springs', 'gingerbread', 'rail', 'train', 'skyview', 'tesseract', 'castle') then
    raise exception 'BAD_FEATURE';
  end if;
  return (select data from activity_progress where user_id = auth.uid() and feature = p_feature);
end $$;

-- ---------------------------------------------------------------------------
-- Names for presence: remote name tags come from here, never from packets
-- ---------------------------------------------------------------------------
-- id and username of each given player that has a profile; unknown ids are left out. At most 64 ids a call.
create or replace function public.profile_names(p_ids uuid[]) returns table (id uuid, username text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if cardinality(p_ids) > 64 then raise exception 'TOO_MANY_IDS'; end if;
  return query select p.id, p.username::text from profiles p where p.id = any (p_ids) order by p.username;
end $$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke execute on function public.server_time(), public.current_day(), public.json_bytes(jsonb),
                           public.save_activity(text, jsonb), public.load_activity(text), public.profile_names(uuid[])
  from public, anon;
grant execute on function public.server_time() to anon, authenticated;
grant execute on function public.current_day(), public.save_activity(text, jsonb), public.load_activity(text),
                          public.profile_names(uuid[])
  to authenticated;
-- json_bytes is no RPC: the table check and save_activity (as its owner) use it. service_role keeps it, because a
-- check runs as the writing role and direct writes with the service key must still pass it.
revoke execute on function public.json_bytes(jsonb) from authenticated;

-- ---------------------------------------------------------------------------
-- The private `world` channel (Realtime Authorization)
-- ---------------------------------------------------------------------------
-- Presence and activity events travel on one channel, `world`, joined with config: { private: true }. Realtime
-- decides what a client may do on a private channel when it joins (and again when the client sends a new access
-- token): as the client's role, with realtime.topic() returning the channel name, it SELECTs probe rows of
-- realtime.messages (may receive) and INSERTs one (may send), then rolls back. `extension` tells broadcast rows
-- from presence rows. Players with a profile may receive and send both on `world`. Anon, signed-in users without
-- a profile and every other topic match no policy, so they get nothing. Go-live turns off "Allow public access"
-- in the Realtime settings, so no client can sidestep this with a public channel.
create policy "world: players receive broadcast and presence" on realtime.messages
  for select to authenticated
  using (
    (select realtime.topic()) = 'world'
    and realtime.messages.extension in ('broadcast', 'presence')
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()))
  );

create policy "world: players send broadcast and presence" on realtime.messages
  for insert to authenticated
  with check (
    (select realtime.topic()) = 'world'
    and realtime.messages.extension in ('broadcast', 'presence')
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()))
  );
