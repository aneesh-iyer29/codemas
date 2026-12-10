-- A POI visit counts only once its edition's game has begun: Day 1 released, by the same questions calendar as
-- find_question and current_day(). Until now the insert policy asked only `auth.uid() = user_id`, so anyone who got
-- out of the spawn plaza before launch (devtools, or a direct call through the API) could record visits, and with
-- them the leaderboard's visit count and the every-POI badge, before Day 1, and keep them. The spawn lock now goes by
-- the server's clock; this makes the server refuse such a visit whatever a client sends.
--
-- Both editions get the same rule on their own calendar, so the twins stay alike: the real event's opens at noon ET
-- on Dec 14 (its calendar can't move earlier); the beta's shifted Day 1 has long passed, so its testers see no change.
-- A refused visit is dropped quietly (markVisited ignores the error), and the player records it on a later visit
-- after reloading, since visits load from the server.

-- Testers may be playing the beta while this applies: give up after 5 s of waiting for a lock rather than queue
-- (nothing is applied then, and it can simply run again).
set local lock_timeout = '5s';

alter policy "insert own visits" on public.visits
  with check (auth.uid() = user_id and public.current_day() >= 1);
alter policy "insert own visits" on live.visits
  with check (auth.uid() = user_id and live.current_day() >= 1);
