-- 0010_springs.sql: the visitors' book in the sky bath on the steam stair's summit, one per edition (springs.md §6.5,
-- build-springs.md 8, FEATURES §9 Q12). The beta's objects in public, then the same again in live (0003): function
-- bodies match line for line.
-- It is numbered after 0009, not 0006 as FEATURES §6 planned: the hosted database already had 0004 and 0007–0009, and
-- a 0006 would sort before them.
--
-- book_signatures: one row per player and book; signing again moves it to now. 'sky-bath' is the only book. No client
-- reads the table: row security is on with no policies and nothing is granted, so read_book and sign_book are the way in.
--
-- read_book(p_book) answers { today, total, mine, recent }:
--   - today: the players who signed in the last 24 hours; total: everyone who ever signed;
--   - mine: whether the caller has signed (false signed out);
--   - recent: the usernames of the 8 latest signers, newest first. Only signed-in callers get them; a visitor signed out
--     gets [] (FEATURES §9 Q12: usernames, signed-in players only). As in leaderboard() (0001), no auth.users id is
--     handed out.
--   Granted to anon and authenticated.
-- sign_book(p_book) signs the book for the caller and answers as read_book does. What a direct call can do, even in a
-- loop:
--   - One signature per player and book. Another call moves it to now, but at most once a minute: within a minute of
--     the last, it writes nothing and answers the book as it stands.
--   - Only signed in (NOT_SIGNED_IN), from the edition's Day 1 (NOT_RELEASED; current_day() is 0 until then), in a
--     known book (NOT_FOUND), with a profile (NO_PROFILE).
--   Signing doesn't prove the climb (springs.md §6.5): a modified client can sign from anywhere, and nothing scores on
--   it. Every code either function raises is the framework's, so springs registers none.
-- A season reset is an admin's `truncate book_signatures` in the edition's schema.

-- Testers may be playing the beta while this applies, and the key on public.profiles waits for their locks: give up
-- after 5 s of waiting instead of queueing behind another session (as 0003, 0008 and 0009 do); nothing is applied then,
-- and it can simply run again.
set local lock_timeout = '5s';

-- ---------------------------------------------------------------------------
-- The beta (public)
-- ---------------------------------------------------------------------------
create table public.book_signatures (
  book      text not null check (book in ('sky-bath')),
  user_id   uuid not null references public.profiles (id) on delete cascade,
  signed_at timestamptz not null default now(),
  primary key (book, user_id)
);
alter table public.book_signatures enable row level security;
revoke all on public.book_signatures from anon, authenticated;

create function public.read_book(p_book text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if p_book is null or p_book not in ('sky-bath') then raise exception 'NOT_FOUND'; end if;
  return jsonb_build_object(
    'today',  (select count(*) from book_signatures where book = p_book and signed_at > now() - interval '24 hours'),
    'total',  (select count(*) from book_signatures where book = p_book),
    'mine',   v_uid is not null and exists (select 1 from book_signatures where book = p_book and user_id = v_uid),
    'recent', case when v_uid is null then '[]'::jsonb else coalesce((
                select jsonb_agg(r.username order by r.signed_at desc, r.username)
                from (select p.username::text as username, s.signed_at
                      from book_signatures s join public.profiles p on p.id = s.user_id
                      where s.book = p_book
                      order by s.signed_at desc, p.username::text
                      limit 8) r), '[]'::jsonb) end);
end $$;
revoke execute on function public.read_book(text) from public;
grant execute on function public.read_book(text) to anon, authenticated;

create function public.sign_book(p_book text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if current_day() < 1 then raise exception 'NOT_RELEASED'; end if;
  if p_book is null or p_book not in ('sky-bath') then raise exception 'NOT_FOUND'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'NO_PROFILE'; end if;
  insert into book_signatures (book, user_id) values (p_book, v_uid)
  on conflict (book, user_id) do update set signed_at = now()
    where book_signatures.signed_at <= now() - interval '1 minute';
  return read_book(p_book);
end $$;
revoke execute on function public.sign_book(text) from public, anon;
grant execute on function public.sign_book(text) to authenticated;

-- ---------------------------------------------------------------------------
-- The real event (live): the same again. Supabase grants nothing in live, so only what the beta keeps is granted.
-- ---------------------------------------------------------------------------
create table live.book_signatures (
  book      text not null check (book in ('sky-bath')),
  user_id   uuid not null references public.profiles (id) on delete cascade,
  signed_at timestamptz not null default now(),
  primary key (book, user_id)
);
alter table live.book_signatures enable row level security;

create function live.read_book(p_book text) returns jsonb
language plpgsql stable security definer set search_path = live, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if p_book is null or p_book not in ('sky-bath') then raise exception 'NOT_FOUND'; end if;
  return jsonb_build_object(
    'today',  (select count(*) from book_signatures where book = p_book and signed_at > now() - interval '24 hours'),
    'total',  (select count(*) from book_signatures where book = p_book),
    'mine',   v_uid is not null and exists (select 1 from book_signatures where book = p_book and user_id = v_uid),
    'recent', case when v_uid is null then '[]'::jsonb else coalesce((
                select jsonb_agg(r.username order by r.signed_at desc, r.username)
                from (select p.username::text as username, s.signed_at
                      from book_signatures s join public.profiles p on p.id = s.user_id
                      where s.book = p_book
                      order by s.signed_at desc, p.username::text
                      limit 8) r), '[]'::jsonb) end);
end $$;
revoke execute on function live.read_book(text) from public;
grant execute on function live.read_book(text) to anon, authenticated;

create function live.sign_book(p_book text) returns jsonb
language plpgsql security definer set search_path = live, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if current_day() < 1 then raise exception 'NOT_RELEASED'; end if;
  if p_book is null or p_book not in ('sky-bath') then raise exception 'NOT_FOUND'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'NO_PROFILE'; end if;
  insert into book_signatures (book, user_id) values (p_book, v_uid)
  on conflict (book, user_id) do update set signed_at = now()
    where book_signatures.signed_at <= now() - interval '1 minute';
  return read_book(p_book);
end $$;
revoke execute on function live.sign_book(text) from public, anon;
grant execute on function live.sign_book(text) to authenticated;

grant all on live.book_signatures to service_role;
grant execute on function live.read_book(text), live.sign_book(text) to service_role;
