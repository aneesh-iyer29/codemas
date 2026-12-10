-- The beta's placeholder questions (schema public): one per day, released at noon US Eastern, Dec 14 to Dec 25 2026.
-- The real event's own placeholders are in live.questions (0003_live_edition.sql); real puzzles are written there, as
-- README.md "Writing a day's puzzle" says. A rehearsal moves these rows' release_at by its VITE_SCHEDULE_SHIFT_DAYS.
--   clue     : what the present under the tree says. It should point players to where the gift is hidden
--   hide     : where the locked gift lies, as a named spot: {"poi": "library", "spot": "armchair"}. See the
--              "Hiding spots" table in README.md. Optional x/y/z nudge it in metres (+z toward the tree)
--   prompt   : the question, shown in the pop-up once the gift is found
--   pdf_path : optional printable version, uploaded to the private `questions` storage bucket
-- 0003 locks the beta's questions and answers against edits (beta_puzzles_locked); this transaction unlocks them.
begin;
set local codemas.edit_beta = 'on';
insert into public.questions (day, title, clue, hide, prompt, release_at)
select d,
       'Day ' || d,
       'This present is still being wrapped. Check back at noon!',
       case when d = 12 then '{"poi": "tree", "x": 0, "y": 0, "z": 2.6, "top": true}'::jsonb
            else jsonb_build_object('poi', 'tree', 'x', 0, 'y', 0, 'z', 14) end,
       '',
       make_timestamptz(2026, 12, 13 + d, 12, 0, 0, 'America/New_York')
from generate_series(1, 12) as d
on conflict (day) do nothing;
commit;

-- No answers here: submit_answer() says NO_ANSWER_SET until the real answer is set in the dashboard.

-- Usernames containing any of these (after leetspeak folding) are refused. Short words that hide inside
-- normal ones ("ass" in "class") are left out on purpose; the client-side `obscenity` check covers them.
insert into public.banned_terms (term) values
  ('fuck'), ('fuk'), ('fck'), ('shit'), ('bitch'), ('cunt'), ('dick'), ('pussy'), ('penis'), ('vagina'),
  ('porn'), ('sexy'), ('slut'), ('whore'), ('nigg'), ('niga'), ('faggot'), ('fagg'), ('retard'),
  ('rapist'), ('nazi'), ('hitler'), ('heil'), ('kike'), ('chink'), ('tranny'), ('dyke'), ('wank'),
  ('twat'), ('bollock'), ('asshole'), ('jizz'), ('dildo'), ('horny'), ('molest'), ('pedophile'),
  ('paedo'), ('killyourself'), ('kys'), ('wetback'), ('beaner'), ('gook'), ('kkk'), ('negro'),
  ('boob'), ('tits'), ('semen')
on conflict do nothing;
