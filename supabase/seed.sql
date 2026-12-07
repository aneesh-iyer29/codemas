-- Placeholder questions: one per day, released at noon US Eastern, Dec 14 to Dec 25 2026.
-- Edit the rows in the Supabase dashboard (Table editor -> questions / answers) as each puzzle is written.
--   present_text : shown when the present under the tree is opened (the question, or a hint)
--   poi          : null = the question is in the present; otherwise the POI id from src/lib/config.ts
--                  (e.g. 'rushmore', 'poi-1' ... 'poi-11') where the question is hidden
--   prompt       : the hidden question, when poi is set
insert into public.questions (day, title, present_text, poi, prompt, release_at)
select d,
       'Day ' || d,
       'This present is still being wrapped. Check back at noon!',
       null,
       null,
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
