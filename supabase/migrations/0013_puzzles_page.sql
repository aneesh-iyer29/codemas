-- Codemas 0013: the puzzles page (/questions), for players whose computers can't run the 3D world. A day's puzzle and
-- its PDF can be read there from the moment it is released, signed in or not, by anyone the edition lets in
-- (invited(), 0012: everyone in the real event, the testers in the beta). Nothing about answering changes: the game
-- still opens a question and takes an answer only after its gift is found (get_question and submit_answer as before).
--   released_questions(): every released day's title, prompt and PDF path, in day order.
--   can_read_question_file(): a released day's PDF no longer waits for a find, and anon may sign it too.
-- The same lines in both editions.

-- ---------------------------------------------------------------------------
-- public
-- ---------------------------------------------------------------------------
create function public.released_questions() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', day, 'title', title, 'prompt', prompt, 'pdf_path', pdf_path) order by day),
                  '[]'::jsonb)
  from questions where release_at <= now() and invited()
$$;
revoke execute on function public.released_questions() from public, anon, authenticated;
grant execute on function public.released_questions() to anon, authenticated;

CREATE OR REPLACE FUNCTION public.can_read_question_file(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (
    select 1 from questions q
    where q.pdf_path = p_name and q.release_at <= now() and invited()
  )
$function$;
-- the storage policy below runs it as the reader, signed in or not
grant execute on function public.can_read_question_file(text) to anon, authenticated;

drop policy "found question pdfs" on storage.objects;
create policy "released question pdfs" on storage.objects for select to anon, authenticated
  using (bucket_id = 'questions' and public.can_read_question_file(name));

-- ---------------------------------------------------------------------------
-- live
-- ---------------------------------------------------------------------------
create function live.released_questions() returns jsonb
language sql stable security definer set search_path = live, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', day, 'title', title, 'prompt', prompt, 'pdf_path', pdf_path) order by day),
                  '[]'::jsonb)
  from questions where release_at <= now() and invited()
$$;
revoke execute on function live.released_questions() from public, anon, authenticated;
grant execute on function live.released_questions() to anon, authenticated;

CREATE OR REPLACE FUNCTION live.can_read_question_file(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'live', 'pg_temp'
AS $function$
  select exists (
    select 1 from questions q
    where q.pdf_path = p_name and q.release_at <= now() and invited()
  )
$function$;
grant execute on function live.can_read_question_file(text) to anon, authenticated;

drop policy "live: found question pdfs" on storage.objects;
create policy "live: released question pdfs" on storage.objects for select to anon, authenticated
  using (bucket_id = 'live-questions' and live.can_read_question_file(name));
