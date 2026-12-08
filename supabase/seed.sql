-- Placeholder questions: one per day, released at noon US Eastern, Dec 14 to Dec 25 2026.
-- Edit the rows in the Supabase dashboard (Table editor -> questions / answers) as each puzzle is written.
--   clue     : what the present under the tree says. It should point players to where the envelope is hidden
--   hide     : where the envelope lies, {"poi": "poi-3", "x": 2.5, "y": 0, "z": -4} in metres in that POI's
--              frame (+z toward the tree, +x to its right; y is height above the ground). poi can be any id in
--              src/lib/config.ts, "spawn", or "tree" (the tree's centre, unrotated)
--   prompt   : the question, shown in the pop-up once the envelope is found
--   pdf_path : optional printable version, uploaded to the private `questions` storage bucket
--              (Storage -> questions -> upload 'day-01.pdf', then put 'day-01.pdf' here)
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

insert into public.answers (day, answer)
select d, 'PLACEHOLDER' || d from generate_series(1, 12) as d
on conflict (day) do nothing;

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
