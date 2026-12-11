-- 0007_gingerbread.sql: gingerbread houses, one per player, baked at the bakery's Decorating Tent and shown on
-- Gingerbread Lane and in the gallery (gingerbread.md §6.3, build-gingerbread.md change 2, FEATURES §2.12).
-- The beta's objects in public, then the same again in live (0003): function bodies match line for line.
--
-- gingerbread_houses: one row per player, keyed by the owner's id: the name, and the body as format.ts's
--   serializeHouse writes it (the name is never in the body). hearts and reports are counts the RPCs keep; reports (or
--   an admin) set hidden, and only an admin clears it.
-- gingerbread_hearts: who gave which house a heart. They go with the house.
-- gingerbread_reports: who reported whose house, why, at which rev, and whether it counts toward hiding it. Reports
--   are on the owner, not the row, so they stay when a house is removed.
-- gingerbread_bakers: each player's first bake's time and, while their house is removed, whether it was hidden. A house
--   removed and baked again keeps its place in Newest, and comes back hidden if it was, however it was hidden.
-- gingerbread_log: each player's bakes and reports of the last day and hearts of the last minute, for the rate limits.
-- gingerbread_hidden_log: every auto-hide, with the house's name and rev then and the counted reporters and reasons.
-- No client reads a table: every path is an RPC below, for signed-in players only (signed out, the lane shows the
-- bakery's samples, which live in the client). Answers name each house by its owner's id, which is how the client
-- asks for it, hearts it or reports it; presence already shares those ids with every player in the world.
--
-- What a direct call can do, even in a loop:
--   - Bake once per 10 s and 60 times a day (RATE_LIMITED), only a body gingerbread_valid accepts (BAD_HOUSE), with a
--     name the client would allow (BAD_NAME, NAME_NOT_ALLOWED).
--   - Change hearts 30 times a minute, never on your own house (OWN_HOUSE); give none to a hidden one (NOT_FOUND).
--     Each change recounts the house's hearts, so the count can't drift. Taking a heart back answers 0 for a hidden or
--     missing house, so it can't tell you a house is hidden.
--   - Report a house once (again changes nothing and costs nothing), and 10 houses a day. Three counted reports hide a
--     house. Reports from accounts made in the last 24 h are kept but count only once the account has solved a day of
--     the edition, so sock puppets need a day's wait or a known answer.
--   - Nothing before the edition's Day 1 (NOT_RELEASED: current_day() is 0 until then), so the real event takes no
--     bakes, hearts or reports before noon ET on Dec 14. Reads work, and find nothing until then.
-- House names get the usernames' word list as well (public.banned_terms, shared by both editions): no word of the name
-- may begin with one of its terms (NAME_NOT_ALLOWED), with accents, leetspeak and lookalike letters folded, spaced-out
-- and split words joined, and a short list of innocent words ('Dickens', 'Penistone') let through. Only a word's start
-- counts, so a term inside a word ('Scunthorpe', 'Essex') never does. The client's obscenity matcher (moderation.ts) also
-- catches words that list leaves out.
--
-- Admins, in the dashboard: name the schema, since its search_path is public (the beta). live.gingerbread_hidden_review
-- lists the real event's hidden houses (public.gingerbread_hidden_review the beta's). To clear one in live:
--   update live.gingerbread_reports set counted = false where house = '<owner id>';
--   update live.gingerbread_houses set hidden = false where user_id = '<owner id>';
--   update live.gingerbread_bakers set held = false where user_id = '<owner id>';
-- and the same with public. for the beta. The reports stay, uncounted, so the same players can't hide it again. To hide
-- one by hand: update live.gingerbread_houses set hidden = true where user_id = '<owner id>'; and one its owner has
-- removed, so it comes back hidden at the next bake: update live.gingerbread_bakers set held = true where user_id =
-- '<owner id>';
-- A season reset: truncate live.gingerbread_houses, live.gingerbread_hearts, live.gingerbread_reports,
-- live.gingerbread_log, live.gingerbread_hidden_log, live.gingerbread_bakers (or the public. ones).

-- Testers may be playing the beta while this applies, and the foreign keys hold profiles briefly, so give up after
-- 5 s of waiting for a lock instead of queueing behind another session (as 0003, 0008 and 0009 do). Nothing is
-- applied then, and it can simply run again.
set local lock_timeout = '5s';

-- ---------------------------------------------------------------------------
-- The beta (public)
-- ---------------------------------------------------------------------------
create table public.gingerbread_houses (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 32),
  body       jsonb not null,
  hearts     int not null default 0,
  reports    int not null default 0,
  hidden     boolean not null default false,
  rev        int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index gingerbread_houses_new on public.gingerbread_houses (created_at desc) where not hidden;
create index gingerbread_houses_loved on public.gingerbread_houses (hearts desc, created_at) where not hidden;
alter table public.gingerbread_houses enable row level security;
revoke all on public.gingerbread_houses from anon, authenticated;

create table public.gingerbread_hearts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  house   uuid not null references public.gingerbread_houses (user_id) on delete cascade,
  at      timestamptz not null default now(),
  primary key (user_id, house),
  check (user_id <> house)
);
create index gingerbread_hearts_house on public.gingerbread_hearts (house);
alter table public.gingerbread_hearts enable row level security;
revoke all on public.gingerbread_hearts from anon, authenticated;

create table public.gingerbread_reports (
  user_id uuid not null references public.profiles (id) on delete cascade,
  house   uuid not null references public.profiles (id) on delete cascade,
  reason  text not null check (reason in ('name', 'design', 'other')),
  rev     int not null,
  -- whether it counts toward hiding the house: the reporter's account was 24 h old then, or had solved a day
  counted boolean not null,
  at      timestamptz not null default now(),
  primary key (user_id, house),
  check (user_id <> house)
);
create index gingerbread_reports_house on public.gingerbread_reports (house);
alter table public.gingerbread_reports enable row level security;
revoke all on public.gingerbread_reports from anon, authenticated;

create table public.gingerbread_log (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind    text not null check (kind in ('bake', 'heart', 'report')),
  at      timestamptz not null default now()
);
create index gingerbread_log_recent on public.gingerbread_log (user_id, kind, at);
alter table public.gingerbread_log enable row level security;
revoke all on public.gingerbread_log from anon, authenticated;

create table public.gingerbread_hidden_log (
  house     uuid not null references public.profiles (id) on delete cascade,
  at        timestamptz not null default now(),
  -- the house as it was hidden, and the reports that counted, oldest first
  name      text not null,
  rev       int not null,
  reporters uuid[] not null,
  reasons   text[] not null,
  primary key (house, at)
);
alter table public.gingerbread_hidden_log enable row level security;
revoke all on public.gingerbread_hidden_log from anon, authenticated;

-- One row per player who has baked, kept when they remove their house: the first bake's time, which a house baked again
-- after a removal keeps (its place in Newest), and whether the house was hidden when they removed it (by reports or by
-- an admin's hand), which their next bake carries over to the new house.
create table public.gingerbread_bakers (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  first_baked_at timestamptz not null default now(),
  held           boolean not null default false
);
alter table public.gingerbread_bakers enable row level security;
revoke all on public.gingerbread_bakers from anon, authenticated;

-- Whether a body is one that format.ts's serializeHouse writes from parseHouse's output: all 16 shell fields, each in
-- range (the roof one of its plan's, a 9 by 9 house on the square board); at most 140 pieces, each 6 or 7 small
-- integers [kind, surface, u, v, rot, colour, extra] that fit their kind and the shell's surfaces, a door on the bottom
-- of its wall, extra exactly where the kind has one, in its range, and (u, v) on the surface, a line's far end too (see
-- the boxes below); at most 2 doors, 12 windows, 2 chimneys and 120 sugar. cost, extra and fits are format.ts's COST,
-- EXTRA_MAX and KIND_SURFACES (bit masks over surface ids); tests/gingerbread/sql.test.ts keeps them in step.
create function public.gingerbread_valid(b jsonb) returns boolean
language plpgsql immutable security definer set search_path = public, pg_temp as $$
declare
  v_cost     constant int[] := array[0, 1, 2, 1, 1, 1, 2, 0, 0, 1, 1, 1, 2, 1, 2, 1, 2, 2];
  v_extra    constant int[] := array[2, 3, 2, 2, -1, -1, 1, 16, 16, -1, -1, -1, -1, 2, 1, -1, -1, -1];
  v_fits     constant int[] := array[30, 30, 992, 1023, 511, 511, 513, 511, 511, 1023, 511, 510, 543, 993, 513, 30, 513, 513];
  v_s        jsonb;
  v_e        jsonb;
  v_round    boolean;
  v_roof     text;
  v_k        int;
  v_f        int;
  v_n        int;
  v_sugar    int := 0;
  v_doors    int := 0;
  v_windows  int := 0;
  v_chimneys int := 0;
  v_u        int;
  v_v        int;
  v_len      int;
  v_box      int[];
  v_eu       numeric;
  v_ev       numeric;
begin
  if jsonb_typeof(b) is distinct from 'object' or octet_length(b::text) > 16384 then return false; end if;
  if public.json_bytes(b) > 8192
     or exists (select 1 from jsonb_object_keys(b) key where key not in ('v', 'shell', 'pieces', 'name'))
     or b -> 'v' is distinct from '1'::jsonb
     or jsonb_typeof(b -> 'shell') is distinct from 'object'
     or jsonb_typeof(b -> 'pieces') is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(b -> 'pieces') > 140 then return false; end if;

  v_s := b -> 'shell';
  if exists (select 1 from jsonb_object_keys(v_s) key
             where key not in ('plan', 'w', 'd', 'st', 'roof', 'gf', 'wall', 'wp', 'rt', 'rp', 'ic', 'icc', 'snow', 'board', 'bc', 'lights'))
     or (select count(*) from jsonb_object_keys(v_s)) <> 16
     or exists (select 1
                from (values ('w', 5, 9), ('d', 5, 9), ('st', 1, 2), ('gf', 0, 1), ('wall', 0, 5), ('rt', 0, 7),
                             ('icc', 0, 15), ('snow', 0, 2), ('bc', 0, 3), ('lights', 0, 1)) n (key, lo, hi)
                where case when jsonb_typeof(v_s -> n.key) = 'number' and (v_s ->> n.key) ~ '^[0-9]{1,2}$'
                           then (v_s ->> n.key)::int not between n.lo and n.hi
                           else true end)
     or not coalesce(case v_s ->> 'plan' when 'rect' then v_s ->> 'roof' in ('gable', 'steep', 'hip', 'flat')
                                         when 'round' then v_s ->> 'roof' in ('cone', 'dome') end, false)
     or not coalesce(v_s ->> 'wp' in ('plain', 'bricks', 'timber', 'dots'), false)
     or not coalesce(v_s ->> 'rp' in ('smooth', 'shingles', 'wafers', 'buttons'), false)
     or not coalesce(v_s ->> 'ic' in ('drips', 'scallops', 'beads', 'none'), false)
     or not coalesce(v_s ->> 'board' in ('round', 'square'), false) then
    return false;
  end if;
  v_round := v_s ->> 'plan' = 'round';
  v_roof := v_s ->> 'roof';
  -- a 9 by 9 house reaches past the round board's edge, so it stands on the square one (format.ts needsSquareBoard)
  if not v_round and (v_s ->> 'w')::int = 9 and (v_s ->> 'd')::int = 9 and v_s ->> 'board' = 'round' then return false; end if;

  for v_e in select value from jsonb_array_elements(b -> 'pieces') loop
    if jsonb_typeof(v_e) is distinct from 'array' then return false; end if;
    if jsonb_array_length(v_e) not between 6 and 7
       or exists (select 1 from jsonb_array_elements(v_e) x where jsonb_typeof(x) <> 'number' or x::text !~ '^-?[0-9]{1,3}$') then
      return false;
    end if;
    v_k := (v_e ->> 0)::int;
    v_f := (v_e ->> 1)::int;
    if v_k not between 0 and 17 or v_f not between 0 and 9 then return false; end if;
    -- the kind's surfaces, and the surface on this shell (format.ts kindFits, surfaceExists)
    if v_fits[v_k + 1] & (1 << v_f) = 0
       or not (case when v_f in (0, 1) then true
                    when v_round then v_f = 5
                    when v_f between 2 and 4 then true
                    when v_f = 5 then v_roof <> 'flat'
                    when v_f = 6 then v_roof in ('gable', 'steep', 'hip')
                    when v_f in (7, 8) then v_roof = 'hip'
                    else v_roof = 'flat' end)
       or (v_e ->> 4)::int not between 0 and 7 or (v_e ->> 5)::int not between 0 and 15
       or (v_k = 0 and (v_e ->> 3)::int <> 0) then
      return false;
    end if;
    -- extra: none, or 0 (lines 1) up to the kind's largest (cases in parentheses: an if's condition otherwise ends at
    -- a case's first then)
    v_n := v_extra[v_k + 1];
    if (case when v_n < 0 then jsonb_array_length(v_e) <> 6
             else jsonb_array_length(v_e) <> 7
                  or (v_e ->> 6)::int not between (case when v_k in (7, 8) then 1 else 0 end) and v_n end) then
      return false;
    end if;
    -- (u, v) in eighths, within a box round each surface: every anchor surfaces.ts keepOnShell keeps on any shell (on
    -- the board, and within REMAP_REACH, 2 eighths, of the other surfaces), which tests/gingerbread/sql.test.ts checks.
    -- [|u|, least v, most v]: the board and the flat roof's top from their centre, walls and roofs from their foot, u
    -- round a round house. That holds for anchors, which are whole eighths; a line's far end needn't be (a diagonal
    -- one ends between eighths, on a round house up to its back seam), so below it may go up to, not onto, the next
    -- eighth past the box on every side.
    v_u := (v_e ->> 2)::int;
    v_v := (v_e ->> 3)::int;
    v_box := case when v_f = 0 then array[28, -28, 28]
                  when v_f = 9 then array[21, -21, 21]
                  when v_round and v_f = 1 then array[56, -2, 37]
                  when v_round then array[62, -2, 36]
                  when v_f <= 4 then array[20, -2, 67]
                  else array[24, -2, 39] end;
    if abs(v_u) > v_box[1] or v_v not between v_box[2] and v_box[3] then return false; end if;
    -- a line's far end (surfaces.ts lineEnd): 2 eighths a quarter-metre, turned rot eighths of a full turn, toward -v
    -- on the board and the top
    if v_k in (7, 8) then
      v_len := 2 * (v_e ->> 6)::int;
      v_eu := v_u + v_len * (array[1, 0.7071067811865476, 0, -0.7071067811865476, -1, -0.7071067811865476, 0, 0.7071067811865476])[(v_e ->> 4)::int + 1];
      v_ev := v_v + v_len * (array[0, 0.7071067811865476, 1, 0.7071067811865476, 0, -0.7071067811865476, -1, -0.7071067811865476])[(v_e ->> 4)::int + 1]
                  * case when v_f in (0, 9) then -1 else 1 end;
      if abs(v_eu) >= v_box[1] + 1 or v_ev <= v_box[2] - 1 or v_ev >= v_box[3] + 1 then return false; end if;
    end if;
    -- lines (piping, licorice) cost 1 per started metre of their quarter-metres
    v_sugar := v_sugar + case when v_k in (7, 8) then ((v_e ->> 6)::int + 3) / 4 else v_cost[v_k + 1] end;
    v_doors := v_doors + (v_k = 0)::int;
    v_windows := v_windows + (v_k = 1)::int;
    v_chimneys := v_chimneys + (v_k = 2)::int;
  end loop;
  return v_sugar <= 120 and v_doors <= 2 and v_windows <= 12 and v_chimneys <= 2;
end $$;
revoke execute on function public.gingerbread_valid(jsonb) from public, anon, authenticated;

-- Bakes the caller's house, new or over their last. The name is checked as format.ts cleanName and moderation.ts
-- houseNameProblem check it, pattern for pattern (tests/gingerbread/db.sql runs a corpus of names through both): at
-- most 256 characters as sent (BAD_NAME); NFKC, each run of spaces one, trimmed; 1 to 32 characters (BAD_NAME); nothing
-- like a link (NAME_NOT_ALLOWED); only Latin letters (Latin-1's and Latin Extended-A's accented ones too), digits,
-- spaces and ' - . , ! & ?, with at least one letter (BAD_NAME); no word that begins with a term of public.banned_terms
-- (NAME_NOT_ALLOWED). A new house (the first, or after a removal) takes the first bake's time, and comes back hidden
-- while counted reports stand or if it was hidden when removed.
create function public.save_gingerbread(p_name text, p_body jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_name  text;
  v_fold  text;
  v_read  text;
  v_words text[];
  v_run   text;
  v_tok   text;
  v_toks  text[];
  v_terms text;
  v_whole text;
  v_first timestamptz;
  v_held  boolean;
  v_row   gingerbread_houses;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if current_day() < 1 then raise exception 'NOT_RELEASED'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'NO_PROFILE'; end if;
  -- a name too long to be one is refused before normalize and the patterns spend time on it
  if char_length(p_name) > 256 then raise exception 'BAD_NAME'; end if;
  -- JavaScript's trim() also takes these four, the only spaces NFKC and the collapse leave
  v_name := btrim(regexp_replace(normalize(coalesce(p_name, ''), NFKC), '[\t\n\v\f\r ]+', ' ', 'g'), U&' \1680\2028\2029\FEFF');
  if char_length(v_name) not between 1 and 32 then raise exception 'BAD_NAME'; end if;
  if v_name ~* 'https?:|www\.|@|[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F0-9]\.[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F]|(^| )\. *[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F]|\. +(com|net|org|io|gg|xyz|co|me|tv|app|dev|site|club|ru|ly|uk|us|info|biz|link|shop|store|online|live|xxx)(?![A-Za-z0-9_])|(?<![A-Za-z0-9_])dot *(com|net|org|io|gg|xyz|co|me|tv|app|dev|site|club|ru|ly|uk|us|info|biz|link|shop|store|online|live|xxx)(?![A-Za-z0-9_])' then
    raise exception 'NAME_NOT_ALLOWED';
  end if;
  if v_name !~ '^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F0-9 ''\-.,!&?]+$' or v_name !~ '[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F]' then raise exception 'BAD_NAME'; end if;
  -- words (moderation.ts nameWords): the name folded (NFKD, the letters NFKD leaves whole read as plain ones, accents
  -- off, lower case), keeping sharp s, thorn and ae (capitals made small), which read two ways: each reading takes ss or
  -- b for sharp s, t or p for thorn, and a or ae for ae, then ! as a space and as i after a letter or digit. Each reading
  -- on its own is split on everything but a to z and 0 to 9, each run of one- and two-character words joined into one, no
  -- empty ones, and each word also joined with the next ('f uck', 'fuc k'); and each run of the split's pieces is joined
  -- ('g rin c hy', 'ye gr in ch y inn'). No word or pair may begin with a term of public.banned_terms, each letter as
  -- often as you like (m and w also as below) and a last y maybe ie, and no run of pieces may be one, one with an ending
  -- (ing, ed, ers, head, heads or y; not er, so 'A T Water' passes), or one with s, es, ies or ied after its last letter
  -- written once ('A T Watson' and 'A T Watts' pass). Each is tested read with its leetspeak (normalize_handle, with 9
  -- and 6 as g) as it is, and again once the innocent words below and digits it begins with are taken off as written,
  -- each of the words' letters also as its leetspeak digit ('D1ckens1' + a term); either way once a run of the innocent
  -- words is taken off its start (moderation.ts ALLOW: 'Dickens' passes, a term glued on after it doesn't), and in a word
  -- or run no match may begin inside that run where none begun there fits inside it ('Dickens' + 'hit'; a pair's second
  -- word is a word of its own, so 'Penistone Grove' passes). Only the start counts, so 'Scunthorpe', 'Essex' and
  -- 'therapist' pass.
  v_fold := lower(regexp_replace(translate(normalize(v_name, NFKD),
                                           U&'\00C6\00D0\00D8\00DE\00F0\00F8\0110\0111\0126\0127\0131\0138\0141\0142\014A\014B\0152\0153\0166\0167',
                                           U&'\00E6do\00FEdoddhhikllnnoott'),
                                 '[\u0300-\u036f]', '', 'g'));
  -- one pattern for all the terms (each is a to z only) that a word or pair may not begin with, and one a run of pieces
  -- may not be, each compiled once. Their m and w also match rn and vv (moderation.ts SWAPS), marked in capitals first
  -- so that no swap rewrites another's.
  select string_agg(regexp_replace(s.r, 'y\+$', '(y+|ie)'), '|' order by s.term),
         string_agg(regexp_replace(regexp_replace(s.r, '\+$', ''), 'y$', '(y|ie)'), '|' order by s.term)
    into v_terms, v_whole
    from (select t.term, replace(replace(regexp_replace(translate(t.term, 'mw', 'MW'), '(.)', '\1+', 'g'),
                                         'M+', '(m|rn)+'), 'W+', '(w|vv)+') r
            from public.banned_terms t) s;
  v_whole := '^((' || v_terms || ')(ing|ed|ers|head|heads|y)?|(' || v_whole || ')(s|es|ies|ied))$';
  v_terms := '^(' || v_terms || ')';
  foreach v_read in array array(select distinct z.r
                                  from (values ('ss'), ('b')) sz (w), (values ('t'), ('p')) th (w), (values ('a'), ('ae')) ae (w),
                                       lateral (values (replace(replace(replace(v_fold, U&'\00DF', sz.w), U&'\00FE', th.w), U&'\00E6', ae.w))) y (r),
                                       lateral (values (y.r), (regexp_replace(y.r, '([a-z0-9])!', '\1i', 'g'))) z (r)) loop
    v_words := '{}';
    v_run := '';
    foreach v_tok in array regexp_split_to_array(v_read, '[^a-z0-9]+') || ''::text loop
      if char_length(v_tok) between 1 and 2 then
        v_run := v_run || v_tok;
        continue;
      end if;
      -- a longer word (or the end) closes the run of short ones
      if v_run <> '' then v_words := v_words || v_run; end if;
      if v_tok <> '' then v_words := v_words || v_tok; end if;
      v_run := '';
    end loop;
    v_toks := array_remove(regexp_split_to_array(v_read, '[^a-z0-9]+'), '');
    -- (moderation.ts meetsWord) each word and pair against v_terms and each run of pieces against v_whole, each read
    -- both ways (n.h), with the run of innocent words it begins with (a.k letters) taken off; c.o: also the matches
    -- begun inside that run (not for a pair, whose second word is a word of its own)
    if exists (select 1
                 from (select w, v_terms, true from unnest(v_words) w
                       union all
                       select v_words[i] || v_words[i + 1], v_terms, false from generate_series(1, cardinality(v_words) - 1) i
                       union all
                       select array_to_string(v_toks[i:j], ''), v_whole, true from generate_series(1, cardinality(v_toks)) i, generate_series(i, cardinality(v_toks)) j) c (w, re, o),
                      lateral (values (public.normalize_handle(translate(c.w, '96', 'gg'))),
                                      (public.normalize_handle(translate(regexp_replace(c.w, '^([b8][e3][a4]n[e3]ry|ch[i1]nk[i1]n[g69]|d[i1]ck[e3]n[s5]|d[i1]ck[i1]n[s5]|d[i1]ck[o0]ry|p[e3]n[i1][s5][t7][o0]n[e3]|[s5]h[i1][i1][t7][a4]k[e3]|[s5]h[i1][t7][a4]k[e3]|[0-9])+', ''), '96', 'gg')))) n (h),
                      lateral (values (char_length(n.h) - char_length(regexp_replace(n.h, '^(beanery|chinking|dickens|dickins|dickory|penistone|shiitake|shitake)+', '')))) a (k)
                where c.w ~ '[a-z]'
                  and (substr(n.h, a.k + 1) ~ c.re
                       or (c.o and exists (select 1 from generate_series(1, a.k) p where substr(n.h, p) ~ c.re and substr(n.h, p, a.k - p + 1) !~ c.re)))) then
      raise exception 'NAME_NOT_ALLOWED';
    end if;
  end loop;
  if not gingerbread_valid(p_body) then raise exception 'BAD_HOUSE'; end if;

  -- the caller's bakes, hearts and reports one at a time, so parallel calls queue here and then meet the limits
  perform pg_advisory_xact_lock(hashtext(current_schema() || '.gingerbread:' || v_uid::text));
  if exists (select 1 from gingerbread_log where user_id = v_uid and kind = 'bake' and at > now() - interval '10 seconds')
     or (select count(*) from gingerbread_log where user_id = v_uid and kind = 'bake' and at > now() - interval '1 day') >= 60 then
    raise exception 'RATE_LIMITED';
  end if;
  -- (hearts count for a minute, the rest for a day)
  delete from gingerbread_log
   where user_id = v_uid and (at <= now() - interval '1 day' or (kind = 'heart' and at <= now() - interval '1 minute'));
  insert into gingerbread_log (user_id, kind) values (v_uid, 'bake');

  insert into gingerbread_bakers (user_id) values (v_uid) on conflict do nothing;
  select b.first_baked_at, b.held into v_first, v_held from gingerbread_bakers b where b.user_id = v_uid;
  insert into gingerbread_houses as h (user_id, name, body, reports, hidden, created_at)
  values (v_uid, v_name, p_body - 'name',
          (select count(*) from gingerbread_reports r where r.house = v_uid),
          v_held or (select count(*) from gingerbread_reports r where r.house = v_uid and r.counted) >= 3,
          v_first)
  on conflict (user_id) do update set name = excluded.name, body = excluded.body, rev = h.rev + 1, updated_at = now()
  returning * into v_row;
  -- the hide is the house's now; removing it carries it over again
  if v_held then update gingerbread_bakers set held = false where user_id = v_uid; end if;
  return jsonb_build_object('rev', v_row.rev, 'created_at', v_row.created_at, 'hidden', v_row.hidden);
end $$;

-- Takes the caller's house off the lane and out of the gallery. Its hearts go with it. Reports on it stay, and
-- gingerbread_bakers keeps its first bake's time and whether it was hidden, for the next bake.
create function public.delete_gingerbread() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_row gingerbread_houses;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  -- in turn with the caller's bakes (which read held, then write the house), hearts and reports
  perform pg_advisory_xact_lock(hashtext(current_schema() || '.gingerbread:' || v_uid::text));
  -- the house as it stands once nothing else holds it, so an admin's hide that commits meanwhile is carried over
  select * into v_row from gingerbread_houses h where h.user_id = v_uid for update;
  if not found then return; end if;
  insert into gingerbread_bakers as b (user_id, first_baked_at, held)
  values (v_uid, v_row.created_at, v_row.hidden)
  on conflict (user_id) do update set held = b.held or excluded.held;
  delete from gingerbread_houses where user_id = v_uid;
end $$;

-- One house: nothing if it's hidden, unless it's the caller's.
create function public.gingerbread_house(p_user uuid)
returns table (user_id uuid, username text, name text, hearts int, rev int, created_at timestamptz, body jsonb,
               mine boolean, hearted boolean, hidden boolean)
language sql stable security definer set search_path = public, pg_temp as $$
  select h.user_id, p.username::text, h.name, h.hearts, h.rev, h.created_at, h.body, h.user_id = auth.uid(),
         exists (select 1 from gingerbread_hearts g where g.user_id = auth.uid() and g.house = h.user_id), h.hidden
    from gingerbread_houses h join public.profiles p on p.id = h.user_id
   where h.user_id = p_user and (not h.hidden or h.user_id = auth.uid())
$$;

-- The gallery: newest first, most loved first ('loved'), or the caller's hearts ('hearted'), with an optional search
-- on the house's name or its baker's; total is the count before the page.
create function public.gingerbread_gallery(p_sort text default 'new', p_query text default null,
                                           p_limit int default 24, p_offset int default 0)
returns table (user_id uuid, username text, name text, hearts int, rev int, created_at timestamptz, body jsonb,
               mine boolean, hearted boolean, hidden boolean, total bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  with q as (select nullif(lower(btrim(left(coalesce(p_query, ''), 40))), '') as s)
  select h.user_id, p.username::text, h.name, h.hearts, h.rev, h.created_at, h.body, h.user_id = auth.uid(),
         exists (select 1 from gingerbread_hearts g where g.user_id = auth.uid() and g.house = h.user_id), h.hidden,
         count(*) over ()
    from gingerbread_houses h join public.profiles p on p.id = h.user_id cross join q
   where (not h.hidden or h.user_id = auth.uid())
     and (p_sort is distinct from 'hearted'
          or exists (select 1 from gingerbread_hearts g where g.user_id = auth.uid() and g.house = h.user_id))
     and (q.s is null or strpos(lower(h.name), q.s) > 0 or strpos(lower(p.username::text), q.s) > 0)
   order by case when p_sort = 'loved' then h.hearts end desc nulls last, h.created_at desc, h.user_id
   limit least(greatest(coalesce(p_limit, 24), 1), 48) offset greatest(coalesce(p_offset, 0), 0)
$$;

-- Gingerbread Lane now, in order: up to 4 most loved (then oldest), 3 newest, and 4 spotlights that change on the UTC
-- hour, no house twice and none hidden. That is one more than the lane's plots, so a client can put its own house on
-- the first plot and still fill the rest (lane.ts composeLane).
create function public.gingerbread_lane()
returns table (user_id uuid, username text, name text, hearts int, rev int, created_at timestamptz, body jsonb,
               hearted boolean, reason text)
language sql stable security definer set search_path = public, pg_temp as $$
  with v as (
    select h.user_id, p.username::text as uname, h.name, h.hearts, h.rev, h.created_at, h.body,
           md5(h.user_id::text || to_char(now() at time zone 'UTC', 'YYYYMMDDHH24')) as spin
      from gingerbread_houses h join public.profiles p on p.id = h.user_id
     where not h.hidden
  ),
  loved as (
    select v.*, 'loved'::text as reason, 1 as grp, row_number() over (order by v.hearts desc, v.created_at, v.user_id) as ord
      from v where v.hearts > 0 order by ord limit 4
  ),
  newest as (
    select v.*, 'new'::text as reason, 2 as grp, row_number() over (order by v.created_at desc, v.user_id) as ord
      from v where v.user_id not in (select l.user_id from loved l) order by ord limit 3
  ),
  spot as (
    select v.*, 'spotlight'::text as reason, 3 as grp, row_number() over (order by v.spin, v.user_id) as ord
      from v where v.user_id not in (select l.user_id from loved l union all select n.user_id from newest n)
     order by ord limit 4
  ),
  picked as (select * from loved union all select * from newest union all select * from spot)
  select x.user_id, x.uname, x.name, x.hearts, x.rev, x.created_at, x.body,
         exists (select 1 from gingerbread_hearts g where g.user_id = auth.uid() and g.house = x.user_id), x.reason
    from picked x
   order by x.grp, x.ord
$$;

-- Gives or takes back a heart, at most 30 changes a minute, and answers the house's hearts, counted afresh. Taking one
-- back works on any house and answers 0 for a hidden or missing one, so it tells nothing about a hidden house.
create function public.heart_gingerbread(p_house uuid, p_on boolean) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid    uuid := auth.uid();
  v_hidden boolean;
  v_n      int;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if current_day() < 1 then raise exception 'NOT_RELEASED'; end if;
  if p_house is null or p_on is null then raise exception 'NOT_FOUND'; end if;
  if p_house = v_uid then raise exception 'OWN_HOUSE'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'NO_PROFILE'; end if;
  perform pg_advisory_xact_lock(hashtext(current_schema() || '.gingerbread:' || v_uid::text));
  -- the house's row, locked so the count below includes every heart before this one
  select h.hidden into v_hidden from gingerbread_houses h where h.user_id = p_house for update;
  if p_on and (not found or v_hidden) then raise exception 'NOT_FOUND'; end if;
  if (select count(*) from gingerbread_log where user_id = v_uid and kind = 'heart' and at > now() - interval '1 minute') >= 30 then
    raise exception 'RATE_LIMITED';
  end if;
  delete from gingerbread_log
   where user_id = v_uid and (at <= now() - interval '1 day' or (kind = 'heart' and at <= now() - interval '1 minute'));
  insert into gingerbread_log (user_id, kind) values (v_uid, 'heart');
  if p_on then
    insert into gingerbread_hearts (user_id, house) values (v_uid, p_house) on conflict do nothing;
  else
    delete from gingerbread_hearts where user_id = v_uid and house = p_house;
  end if;
  update gingerbread_houses set hearts = (select count(*) from gingerbread_hearts where house = p_house)
   where user_id = p_house
  returning hearts into v_n;
  return case when v_hidden is not false then 0 else v_n end;
end $$;

-- Reports a house, once per player and house (a repeat changes nothing and isn't one of the day's), at most 10 a day.
-- Every report is kept; it counts toward hiding the house only if the reporter's account is at least 24 h old
-- (profiles.created_at) or has solved a day of this edition. The third counted report hides it and writes a
-- gingerbread_hidden_log row.
create function public.report_gingerbread(p_house uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid       uuid := auth.uid();
  v_counted   boolean;
  v_row       gingerbread_houses;
  v_reporters uuid[];
  v_reasons   text[];
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if current_day() < 1 then raise exception 'NOT_RELEASED'; end if;
  if p_reason is null or p_reason not in ('name', 'design', 'other') then raise exception 'BAD_REPORT'; end if;
  if p_house is null then raise exception 'NOT_FOUND'; end if;
  if p_house = v_uid then raise exception 'OWN_HOUSE'; end if;
  select p.created_at <= now() - interval '24 hours' or exists (select 1 from solves s where s.user_id = v_uid)
    into v_counted
    from public.profiles p where p.id = v_uid;
  if not found then raise exception 'NO_PROFILE'; end if;
  perform pg_advisory_xact_lock(hashtext(current_schema() || '.gingerbread:' || v_uid::text));
  -- the house's row, locked so reports on it are counted one at a time
  select * into v_row from gingerbread_houses h where h.user_id = p_house for update;
  if not found or v_row.hidden then raise exception 'NOT_FOUND'; end if;
  if exists (select 1 from gingerbread_reports r where r.user_id = v_uid and r.house = p_house) then return; end if;
  if (select count(*) from gingerbread_log where user_id = v_uid and kind = 'report' and at > now() - interval '1 day') >= 10 then
    raise exception 'RATE_LIMITED';
  end if;
  delete from gingerbread_log
   where user_id = v_uid and (at <= now() - interval '1 day' or (kind = 'heart' and at <= now() - interval '1 minute'));
  insert into gingerbread_log (user_id, kind) values (v_uid, 'report');
  insert into gingerbread_reports (user_id, house, reason, rev, counted)
  values (v_uid, p_house, p_reason, v_row.rev, v_counted)
  on conflict (user_id, house) do nothing;

  select coalesce(array_agg(r.user_id order by r.at, r.user_id), '{}'), coalesce(array_agg(r.reason order by r.at, r.user_id), '{}')
    into v_reporters, v_reasons
    from gingerbread_reports r where r.house = p_house and r.counted;
  update gingerbread_houses set reports = (select count(*) from gingerbread_reports where house = p_house),
                                hidden = cardinality(v_reporters) >= 3
   where user_id = p_house;
  if cardinality(v_reporters) >= 3 then
    insert into gingerbread_hidden_log (house, name, rev, reporters, reasons)
    values (p_house, v_row.name, v_row.rev, v_reporters, v_reasons);
  end if;
end $$;

revoke execute on function public.save_gingerbread(text, jsonb), public.delete_gingerbread(), public.gingerbread_house(uuid),
                           public.gingerbread_gallery(text, text, int, int), public.gingerbread_lane(),
                           public.heart_gingerbread(uuid, boolean), public.report_gingerbread(uuid, text) from public, anon;
grant execute on function public.save_gingerbread(text, jsonb), public.delete_gingerbread(), public.gingerbread_house(uuid),
                          public.gingerbread_gallery(text, text, int, int), public.gingerbread_lane(),
                          public.heart_gingerbread(uuid, boolean), public.report_gingerbread(uuid, text) to authenticated;

-- For admins, in the dashboard: each hidden house, its owner, its reports, those that count now, and while that many
-- stand (an auto-hide), when it was hidden and their reasons; a house hidden by hand shows neither (null).
create view public.gingerbread_hidden_review with (security_invoker = true) as
  select h.user_id as house, h.name, p.username::text as owner, case when c.n >= 3 then l.at end as hidden_since,
         h.reports, c.n as counted, case when c.n >= 3 then l.reasons end as reasons, h.rev, h.updated_at
    from public.gingerbread_houses h
    join public.profiles p on p.id = h.user_id
    cross join lateral (select count(*)::int as n from public.gingerbread_reports r where r.house = h.user_id and r.counted) c
    left join lateral (select g.at, g.reasons from public.gingerbread_hidden_log g
                        where g.house = h.user_id order by g.at desc limit 1) l on true
   where h.hidden;
revoke all on public.gingerbread_hidden_review from anon, authenticated;

-- ---------------------------------------------------------------------------
-- The real event (live): the same again. Supabase grants nothing in live, so only what the beta keeps is granted, and
-- everything to service_role at the end, as 0003 does.
-- ---------------------------------------------------------------------------
create table live.gingerbread_houses (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 32),
  body       jsonb not null,
  hearts     int not null default 0,
  reports    int not null default 0,
  hidden     boolean not null default false,
  rev        int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index gingerbread_houses_new on live.gingerbread_houses (created_at desc) where not hidden;
create index gingerbread_houses_loved on live.gingerbread_houses (hearts desc, created_at) where not hidden;
alter table live.gingerbread_houses enable row level security;

create table live.gingerbread_hearts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  house   uuid not null references live.gingerbread_houses (user_id) on delete cascade,
  at      timestamptz not null default now(),
  primary key (user_id, house),
  check (user_id <> house)
);
create index gingerbread_hearts_house on live.gingerbread_hearts (house);
alter table live.gingerbread_hearts enable row level security;

create table live.gingerbread_reports (
  user_id uuid not null references public.profiles (id) on delete cascade,
  house   uuid not null references public.profiles (id) on delete cascade,
  reason  text not null check (reason in ('name', 'design', 'other')),
  rev     int not null,
  -- whether it counts toward hiding the house: the reporter's account was 24 h old then, or had solved a day
  counted boolean not null,
  at      timestamptz not null default now(),
  primary key (user_id, house),
  check (user_id <> house)
);
create index gingerbread_reports_house on live.gingerbread_reports (house);
alter table live.gingerbread_reports enable row level security;

create table live.gingerbread_log (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind    text not null check (kind in ('bake', 'heart', 'report')),
  at      timestamptz not null default now()
);
create index gingerbread_log_recent on live.gingerbread_log (user_id, kind, at);
alter table live.gingerbread_log enable row level security;

create table live.gingerbread_hidden_log (
  house     uuid not null references public.profiles (id) on delete cascade,
  at        timestamptz not null default now(),
  -- the house as it was hidden, and the reports that counted, oldest first
  name      text not null,
  rev       int not null,
  reporters uuid[] not null,
  reasons   text[] not null,
  primary key (house, at)
);
alter table live.gingerbread_hidden_log enable row level security;

create table live.gingerbread_bakers (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  first_baked_at timestamptz not null default now(),
  held           boolean not null default false
);
alter table live.gingerbread_bakers enable row level security;

create function live.gingerbread_valid(b jsonb) returns boolean
language plpgsql immutable security definer set search_path = live, pg_temp as $$
declare
  v_cost     constant int[] := array[0, 1, 2, 1, 1, 1, 2, 0, 0, 1, 1, 1, 2, 1, 2, 1, 2, 2];
  v_extra    constant int[] := array[2, 3, 2, 2, -1, -1, 1, 16, 16, -1, -1, -1, -1, 2, 1, -1, -1, -1];
  v_fits     constant int[] := array[30, 30, 992, 1023, 511, 511, 513, 511, 511, 1023, 511, 510, 543, 993, 513, 30, 513, 513];
  v_s        jsonb;
  v_e        jsonb;
  v_round    boolean;
  v_roof     text;
  v_k        int;
  v_f        int;
  v_n        int;
  v_sugar    int := 0;
  v_doors    int := 0;
  v_windows  int := 0;
  v_chimneys int := 0;
  v_u        int;
  v_v        int;
  v_len      int;
  v_box      int[];
  v_eu       numeric;
  v_ev       numeric;
begin
  if jsonb_typeof(b) is distinct from 'object' or octet_length(b::text) > 16384 then return false; end if;
  if public.json_bytes(b) > 8192
     or exists (select 1 from jsonb_object_keys(b) key where key not in ('v', 'shell', 'pieces', 'name'))
     or b -> 'v' is distinct from '1'::jsonb
     or jsonb_typeof(b -> 'shell') is distinct from 'object'
     or jsonb_typeof(b -> 'pieces') is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(b -> 'pieces') > 140 then return false; end if;

  v_s := b -> 'shell';
  if exists (select 1 from jsonb_object_keys(v_s) key
             where key not in ('plan', 'w', 'd', 'st', 'roof', 'gf', 'wall', 'wp', 'rt', 'rp', 'ic', 'icc', 'snow', 'board', 'bc', 'lights'))
     or (select count(*) from jsonb_object_keys(v_s)) <> 16
     or exists (select 1
                from (values ('w', 5, 9), ('d', 5, 9), ('st', 1, 2), ('gf', 0, 1), ('wall', 0, 5), ('rt', 0, 7),
                             ('icc', 0, 15), ('snow', 0, 2), ('bc', 0, 3), ('lights', 0, 1)) n (key, lo, hi)
                where case when jsonb_typeof(v_s -> n.key) = 'number' and (v_s ->> n.key) ~ '^[0-9]{1,2}$'
                           then (v_s ->> n.key)::int not between n.lo and n.hi
                           else true end)
     or not coalesce(case v_s ->> 'plan' when 'rect' then v_s ->> 'roof' in ('gable', 'steep', 'hip', 'flat')
                                         when 'round' then v_s ->> 'roof' in ('cone', 'dome') end, false)
     or not coalesce(v_s ->> 'wp' in ('plain', 'bricks', 'timber', 'dots'), false)
     or not coalesce(v_s ->> 'rp' in ('smooth', 'shingles', 'wafers', 'buttons'), false)
     or not coalesce(v_s ->> 'ic' in ('drips', 'scallops', 'beads', 'none'), false)
     or not coalesce(v_s ->> 'board' in ('round', 'square'), false) then
    return false;
  end if;
  v_round := v_s ->> 'plan' = 'round';
  v_roof := v_s ->> 'roof';
  -- a 9 by 9 house reaches past the round board's edge, so it stands on the square one (format.ts needsSquareBoard)
  if not v_round and (v_s ->> 'w')::int = 9 and (v_s ->> 'd')::int = 9 and v_s ->> 'board' = 'round' then return false; end if;

  for v_e in select value from jsonb_array_elements(b -> 'pieces') loop
    if jsonb_typeof(v_e) is distinct from 'array' then return false; end if;
    if jsonb_array_length(v_e) not between 6 and 7
       or exists (select 1 from jsonb_array_elements(v_e) x where jsonb_typeof(x) <> 'number' or x::text !~ '^-?[0-9]{1,3}$') then
      return false;
    end if;
    v_k := (v_e ->> 0)::int;
    v_f := (v_e ->> 1)::int;
    if v_k not between 0 and 17 or v_f not between 0 and 9 then return false; end if;
    -- the kind's surfaces, and the surface on this shell (format.ts kindFits, surfaceExists)
    if v_fits[v_k + 1] & (1 << v_f) = 0
       or not (case when v_f in (0, 1) then true
                    when v_round then v_f = 5
                    when v_f between 2 and 4 then true
                    when v_f = 5 then v_roof <> 'flat'
                    when v_f = 6 then v_roof in ('gable', 'steep', 'hip')
                    when v_f in (7, 8) then v_roof = 'hip'
                    else v_roof = 'flat' end)
       or (v_e ->> 4)::int not between 0 and 7 or (v_e ->> 5)::int not between 0 and 15
       or (v_k = 0 and (v_e ->> 3)::int <> 0) then
      return false;
    end if;
    -- extra: none, or 0 (lines 1) up to the kind's largest (cases in parentheses: an if's condition otherwise ends at
    -- a case's first then)
    v_n := v_extra[v_k + 1];
    if (case when v_n < 0 then jsonb_array_length(v_e) <> 6
             else jsonb_array_length(v_e) <> 7
                  or (v_e ->> 6)::int not between (case when v_k in (7, 8) then 1 else 0 end) and v_n end) then
      return false;
    end if;
    -- (u, v) in eighths, within a box round each surface: every anchor surfaces.ts keepOnShell keeps on any shell (on
    -- the board, and within REMAP_REACH, 2 eighths, of the other surfaces), which tests/gingerbread/sql.test.ts checks.
    -- [|u|, least v, most v]: the board and the flat roof's top from their centre, walls and roofs from their foot, u
    -- round a round house. That holds for anchors, which are whole eighths; a line's far end needn't be (a diagonal
    -- one ends between eighths, on a round house up to its back seam), so below it may go up to, not onto, the next
    -- eighth past the box on every side.
    v_u := (v_e ->> 2)::int;
    v_v := (v_e ->> 3)::int;
    v_box := case when v_f = 0 then array[28, -28, 28]
                  when v_f = 9 then array[21, -21, 21]
                  when v_round and v_f = 1 then array[56, -2, 37]
                  when v_round then array[62, -2, 36]
                  when v_f <= 4 then array[20, -2, 67]
                  else array[24, -2, 39] end;
    if abs(v_u) > v_box[1] or v_v not between v_box[2] and v_box[3] then return false; end if;
    -- a line's far end (surfaces.ts lineEnd): 2 eighths a quarter-metre, turned rot eighths of a full turn, toward -v
    -- on the board and the top
    if v_k in (7, 8) then
      v_len := 2 * (v_e ->> 6)::int;
      v_eu := v_u + v_len * (array[1, 0.7071067811865476, 0, -0.7071067811865476, -1, -0.7071067811865476, 0, 0.7071067811865476])[(v_e ->> 4)::int + 1];
      v_ev := v_v + v_len * (array[0, 0.7071067811865476, 1, 0.7071067811865476, 0, -0.7071067811865476, -1, -0.7071067811865476])[(v_e ->> 4)::int + 1]
                  * case when v_f in (0, 9) then -1 else 1 end;
      if abs(v_eu) >= v_box[1] + 1 or v_ev <= v_box[2] - 1 or v_ev >= v_box[3] + 1 then return false; end if;
    end if;
    -- lines (piping, licorice) cost 1 per started metre of their quarter-metres
    v_sugar := v_sugar + case when v_k in (7, 8) then ((v_e ->> 6)::int + 3) / 4 else v_cost[v_k + 1] end;
    v_doors := v_doors + (v_k = 0)::int;
    v_windows := v_windows + (v_k = 1)::int;
    v_chimneys := v_chimneys + (v_k = 2)::int;
  end loop;
  return v_sugar <= 120 and v_doors <= 2 and v_windows <= 12 and v_chimneys <= 2;
end $$;
revoke execute on function live.gingerbread_valid(jsonb) from public, anon, authenticated;

create function live.save_gingerbread(p_name text, p_body jsonb) returns jsonb
language plpgsql security definer set search_path = live, pg_temp as $$
declare
  v_uid   uuid := auth.uid();
  v_name  text;
  v_fold  text;
  v_read  text;
  v_words text[];
  v_run   text;
  v_tok   text;
  v_toks  text[];
  v_terms text;
  v_whole text;
  v_first timestamptz;
  v_held  boolean;
  v_row   gingerbread_houses;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if current_day() < 1 then raise exception 'NOT_RELEASED'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'NO_PROFILE'; end if;
  -- a name too long to be one is refused before normalize and the patterns spend time on it
  if char_length(p_name) > 256 then raise exception 'BAD_NAME'; end if;
  -- JavaScript's trim() also takes these four, the only spaces NFKC and the collapse leave
  v_name := btrim(regexp_replace(normalize(coalesce(p_name, ''), NFKC), '[\t\n\v\f\r ]+', ' ', 'g'), U&' \1680\2028\2029\FEFF');
  if char_length(v_name) not between 1 and 32 then raise exception 'BAD_NAME'; end if;
  if v_name ~* 'https?:|www\.|@|[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F0-9]\.[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F]|(^| )\. *[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F]|\. +(com|net|org|io|gg|xyz|co|me|tv|app|dev|site|club|ru|ly|uk|us|info|biz|link|shop|store|online|live|xxx)(?![A-Za-z0-9_])|(?<![A-Za-z0-9_])dot *(com|net|org|io|gg|xyz|co|me|tv|app|dev|site|club|ru|ly|uk|us|info|biz|link|shop|store|online|live|xxx)(?![A-Za-z0-9_])' then
    raise exception 'NAME_NOT_ALLOWED';
  end if;
  if v_name !~ '^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F0-9 ''\-.,!&?]+$' or v_name !~ '[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017F]' then raise exception 'BAD_NAME'; end if;
  -- words (moderation.ts nameWords): the name folded (NFKD, the letters NFKD leaves whole read as plain ones, accents
  -- off, lower case), keeping sharp s, thorn and ae (capitals made small), which read two ways: each reading takes ss or
  -- b for sharp s, t or p for thorn, and a or ae for ae, then ! as a space and as i after a letter or digit. Each reading
  -- on its own is split on everything but a to z and 0 to 9, each run of one- and two-character words joined into one, no
  -- empty ones, and each word also joined with the next ('f uck', 'fuc k'); and each run of the split's pieces is joined
  -- ('g rin c hy', 'ye gr in ch y inn'). No word or pair may begin with a term of public.banned_terms, each letter as
  -- often as you like (m and w also as below) and a last y maybe ie, and no run of pieces may be one, one with an ending
  -- (ing, ed, ers, head, heads or y; not er, so 'A T Water' passes), or one with s, es, ies or ied after its last letter
  -- written once ('A T Watson' and 'A T Watts' pass). Each is tested read with its leetspeak (normalize_handle, with 9
  -- and 6 as g) as it is, and again once the innocent words below and digits it begins with are taken off as written,
  -- each of the words' letters also as its leetspeak digit ('D1ckens1' + a term); either way once a run of the innocent
  -- words is taken off its start (moderation.ts ALLOW: 'Dickens' passes, a term glued on after it doesn't), and in a word
  -- or run no match may begin inside that run where none begun there fits inside it ('Dickens' + 'hit'; a pair's second
  -- word is a word of its own, so 'Penistone Grove' passes). Only the start counts, so 'Scunthorpe', 'Essex' and
  -- 'therapist' pass.
  v_fold := lower(regexp_replace(translate(normalize(v_name, NFKD),
                                           U&'\00C6\00D0\00D8\00DE\00F0\00F8\0110\0111\0126\0127\0131\0138\0141\0142\014A\014B\0152\0153\0166\0167',
                                           U&'\00E6do\00FEdoddhhikllnnoott'),
                                 '[\u0300-\u036f]', '', 'g'));
  -- one pattern for all the terms (each is a to z only) that a word or pair may not begin with, and one a run of pieces
  -- may not be, each compiled once. Their m and w also match rn and vv (moderation.ts SWAPS), marked in capitals first
  -- so that no swap rewrites another's.
  select string_agg(regexp_replace(s.r, 'y\+$', '(y+|ie)'), '|' order by s.term),
         string_agg(regexp_replace(regexp_replace(s.r, '\+$', ''), 'y$', '(y|ie)'), '|' order by s.term)
    into v_terms, v_whole
    from (select t.term, replace(replace(regexp_replace(translate(t.term, 'mw', 'MW'), '(.)', '\1+', 'g'),
                                         'M+', '(m|rn)+'), 'W+', '(w|vv)+') r
            from public.banned_terms t) s;
  v_whole := '^((' || v_terms || ')(ing|ed|ers|head|heads|y)?|(' || v_whole || ')(s|es|ies|ied))$';
  v_terms := '^(' || v_terms || ')';
  foreach v_read in array array(select distinct z.r
                                  from (values ('ss'), ('b')) sz (w), (values ('t'), ('p')) th (w), (values ('a'), ('ae')) ae (w),
                                       lateral (values (replace(replace(replace(v_fold, U&'\00DF', sz.w), U&'\00FE', th.w), U&'\00E6', ae.w))) y (r),
                                       lateral (values (y.r), (regexp_replace(y.r, '([a-z0-9])!', '\1i', 'g'))) z (r)) loop
    v_words := '{}';
    v_run := '';
    foreach v_tok in array regexp_split_to_array(v_read, '[^a-z0-9]+') || ''::text loop
      if char_length(v_tok) between 1 and 2 then
        v_run := v_run || v_tok;
        continue;
      end if;
      -- a longer word (or the end) closes the run of short ones
      if v_run <> '' then v_words := v_words || v_run; end if;
      if v_tok <> '' then v_words := v_words || v_tok; end if;
      v_run := '';
    end loop;
    v_toks := array_remove(regexp_split_to_array(v_read, '[^a-z0-9]+'), '');
    -- (moderation.ts meetsWord) each word and pair against v_terms and each run of pieces against v_whole, each read
    -- both ways (n.h), with the run of innocent words it begins with (a.k letters) taken off; c.o: also the matches
    -- begun inside that run (not for a pair, whose second word is a word of its own)
    if exists (select 1
                 from (select w, v_terms, true from unnest(v_words) w
                       union all
                       select v_words[i] || v_words[i + 1], v_terms, false from generate_series(1, cardinality(v_words) - 1) i
                       union all
                       select array_to_string(v_toks[i:j], ''), v_whole, true from generate_series(1, cardinality(v_toks)) i, generate_series(i, cardinality(v_toks)) j) c (w, re, o),
                      lateral (values (public.normalize_handle(translate(c.w, '96', 'gg'))),
                                      (public.normalize_handle(translate(regexp_replace(c.w, '^([b8][e3][a4]n[e3]ry|ch[i1]nk[i1]n[g69]|d[i1]ck[e3]n[s5]|d[i1]ck[i1]n[s5]|d[i1]ck[o0]ry|p[e3]n[i1][s5][t7][o0]n[e3]|[s5]h[i1][i1][t7][a4]k[e3]|[s5]h[i1][t7][a4]k[e3]|[0-9])+', ''), '96', 'gg')))) n (h),
                      lateral (values (char_length(n.h) - char_length(regexp_replace(n.h, '^(beanery|chinking|dickens|dickins|dickory|penistone|shiitake|shitake)+', '')))) a (k)
                where c.w ~ '[a-z]'
                  and (substr(n.h, a.k + 1) ~ c.re
                       or (c.o and exists (select 1 from generate_series(1, a.k) p where substr(n.h, p) ~ c.re and substr(n.h, p, a.k - p + 1) !~ c.re)))) then
      raise exception 'NAME_NOT_ALLOWED';
    end if;
  end loop;
  if not gingerbread_valid(p_body) then raise exception 'BAD_HOUSE'; end if;

  -- the caller's bakes, hearts and reports one at a time, so parallel calls queue here and then meet the limits
  perform pg_advisory_xact_lock(hashtext(current_schema() || '.gingerbread:' || v_uid::text));
  if exists (select 1 from gingerbread_log where user_id = v_uid and kind = 'bake' and at > now() - interval '10 seconds')
     or (select count(*) from gingerbread_log where user_id = v_uid and kind = 'bake' and at > now() - interval '1 day') >= 60 then
    raise exception 'RATE_LIMITED';
  end if;
  -- (hearts count for a minute, the rest for a day)
  delete from gingerbread_log
   where user_id = v_uid and (at <= now() - interval '1 day' or (kind = 'heart' and at <= now() - interval '1 minute'));
  insert into gingerbread_log (user_id, kind) values (v_uid, 'bake');

  insert into gingerbread_bakers (user_id) values (v_uid) on conflict do nothing;
  select b.first_baked_at, b.held into v_first, v_held from gingerbread_bakers b where b.user_id = v_uid;
  insert into gingerbread_houses as h (user_id, name, body, reports, hidden, created_at)
  values (v_uid, v_name, p_body - 'name',
          (select count(*) from gingerbread_reports r where r.house = v_uid),
          v_held or (select count(*) from gingerbread_reports r where r.house = v_uid and r.counted) >= 3,
          v_first)
  on conflict (user_id) do update set name = excluded.name, body = excluded.body, rev = h.rev + 1, updated_at = now()
  returning * into v_row;
  -- the hide is the house's now; removing it carries it over again
  if v_held then update gingerbread_bakers set held = false where user_id = v_uid; end if;
  return jsonb_build_object('rev', v_row.rev, 'created_at', v_row.created_at, 'hidden', v_row.hidden);
end $$;

create function live.delete_gingerbread() returns void
language plpgsql security definer set search_path = live, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_row gingerbread_houses;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  -- in turn with the caller's bakes (which read held, then write the house), hearts and reports
  perform pg_advisory_xact_lock(hashtext(current_schema() || '.gingerbread:' || v_uid::text));
  -- the house as it stands once nothing else holds it, so an admin's hide that commits meanwhile is carried over
  select * into v_row from gingerbread_houses h where h.user_id = v_uid for update;
  if not found then return; end if;
  insert into gingerbread_bakers as b (user_id, first_baked_at, held)
  values (v_uid, v_row.created_at, v_row.hidden)
  on conflict (user_id) do update set held = b.held or excluded.held;
  delete from gingerbread_houses where user_id = v_uid;
end $$;

create function live.gingerbread_house(p_user uuid)
returns table (user_id uuid, username text, name text, hearts int, rev int, created_at timestamptz, body jsonb,
               mine boolean, hearted boolean, hidden boolean)
language sql stable security definer set search_path = live, pg_temp as $$
  select h.user_id, p.username::text, h.name, h.hearts, h.rev, h.created_at, h.body, h.user_id = auth.uid(),
         exists (select 1 from gingerbread_hearts g where g.user_id = auth.uid() and g.house = h.user_id), h.hidden
    from gingerbread_houses h join public.profiles p on p.id = h.user_id
   where h.user_id = p_user and (not h.hidden or h.user_id = auth.uid())
$$;

create function live.gingerbread_gallery(p_sort text default 'new', p_query text default null,
                                           p_limit int default 24, p_offset int default 0)
returns table (user_id uuid, username text, name text, hearts int, rev int, created_at timestamptz, body jsonb,
               mine boolean, hearted boolean, hidden boolean, total bigint)
language sql stable security definer set search_path = live, pg_temp as $$
  with q as (select nullif(lower(btrim(left(coalesce(p_query, ''), 40))), '') as s)
  select h.user_id, p.username::text, h.name, h.hearts, h.rev, h.created_at, h.body, h.user_id = auth.uid(),
         exists (select 1 from gingerbread_hearts g where g.user_id = auth.uid() and g.house = h.user_id), h.hidden,
         count(*) over ()
    from gingerbread_houses h join public.profiles p on p.id = h.user_id cross join q
   where (not h.hidden or h.user_id = auth.uid())
     and (p_sort is distinct from 'hearted'
          or exists (select 1 from gingerbread_hearts g where g.user_id = auth.uid() and g.house = h.user_id))
     and (q.s is null or strpos(lower(h.name), q.s) > 0 or strpos(lower(p.username::text), q.s) > 0)
   order by case when p_sort = 'loved' then h.hearts end desc nulls last, h.created_at desc, h.user_id
   limit least(greatest(coalesce(p_limit, 24), 1), 48) offset greatest(coalesce(p_offset, 0), 0)
$$;

create function live.gingerbread_lane()
returns table (user_id uuid, username text, name text, hearts int, rev int, created_at timestamptz, body jsonb,
               hearted boolean, reason text)
language sql stable security definer set search_path = live, pg_temp as $$
  with v as (
    select h.user_id, p.username::text as uname, h.name, h.hearts, h.rev, h.created_at, h.body,
           md5(h.user_id::text || to_char(now() at time zone 'UTC', 'YYYYMMDDHH24')) as spin
      from gingerbread_houses h join public.profiles p on p.id = h.user_id
     where not h.hidden
  ),
  loved as (
    select v.*, 'loved'::text as reason, 1 as grp, row_number() over (order by v.hearts desc, v.created_at, v.user_id) as ord
      from v where v.hearts > 0 order by ord limit 4
  ),
  newest as (
    select v.*, 'new'::text as reason, 2 as grp, row_number() over (order by v.created_at desc, v.user_id) as ord
      from v where v.user_id not in (select l.user_id from loved l) order by ord limit 3
  ),
  spot as (
    select v.*, 'spotlight'::text as reason, 3 as grp, row_number() over (order by v.spin, v.user_id) as ord
      from v where v.user_id not in (select l.user_id from loved l union all select n.user_id from newest n)
     order by ord limit 4
  ),
  picked as (select * from loved union all select * from newest union all select * from spot)
  select x.user_id, x.uname, x.name, x.hearts, x.rev, x.created_at, x.body,
         exists (select 1 from gingerbread_hearts g where g.user_id = auth.uid() and g.house = x.user_id), x.reason
    from picked x
   order by x.grp, x.ord
$$;

create function live.heart_gingerbread(p_house uuid, p_on boolean) returns int
language plpgsql security definer set search_path = live, pg_temp as $$
declare
  v_uid    uuid := auth.uid();
  v_hidden boolean;
  v_n      int;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if current_day() < 1 then raise exception 'NOT_RELEASED'; end if;
  if p_house is null or p_on is null then raise exception 'NOT_FOUND'; end if;
  if p_house = v_uid then raise exception 'OWN_HOUSE'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'NO_PROFILE'; end if;
  perform pg_advisory_xact_lock(hashtext(current_schema() || '.gingerbread:' || v_uid::text));
  -- the house's row, locked so the count below includes every heart before this one
  select h.hidden into v_hidden from gingerbread_houses h where h.user_id = p_house for update;
  if p_on and (not found or v_hidden) then raise exception 'NOT_FOUND'; end if;
  if (select count(*) from gingerbread_log where user_id = v_uid and kind = 'heart' and at > now() - interval '1 minute') >= 30 then
    raise exception 'RATE_LIMITED';
  end if;
  delete from gingerbread_log
   where user_id = v_uid and (at <= now() - interval '1 day' or (kind = 'heart' and at <= now() - interval '1 minute'));
  insert into gingerbread_log (user_id, kind) values (v_uid, 'heart');
  if p_on then
    insert into gingerbread_hearts (user_id, house) values (v_uid, p_house) on conflict do nothing;
  else
    delete from gingerbread_hearts where user_id = v_uid and house = p_house;
  end if;
  update gingerbread_houses set hearts = (select count(*) from gingerbread_hearts where house = p_house)
   where user_id = p_house
  returning hearts into v_n;
  return case when v_hidden is not false then 0 else v_n end;
end $$;

create function live.report_gingerbread(p_house uuid, p_reason text) returns void
language plpgsql security definer set search_path = live, pg_temp as $$
declare
  v_uid       uuid := auth.uid();
  v_counted   boolean;
  v_row       gingerbread_houses;
  v_reporters uuid[];
  v_reasons   text[];
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if current_day() < 1 then raise exception 'NOT_RELEASED'; end if;
  if p_reason is null or p_reason not in ('name', 'design', 'other') then raise exception 'BAD_REPORT'; end if;
  if p_house is null then raise exception 'NOT_FOUND'; end if;
  if p_house = v_uid then raise exception 'OWN_HOUSE'; end if;
  select p.created_at <= now() - interval '24 hours' or exists (select 1 from solves s where s.user_id = v_uid)
    into v_counted
    from public.profiles p where p.id = v_uid;
  if not found then raise exception 'NO_PROFILE'; end if;
  perform pg_advisory_xact_lock(hashtext(current_schema() || '.gingerbread:' || v_uid::text));
  -- the house's row, locked so reports on it are counted one at a time
  select * into v_row from gingerbread_houses h where h.user_id = p_house for update;
  if not found or v_row.hidden then raise exception 'NOT_FOUND'; end if;
  if exists (select 1 from gingerbread_reports r where r.user_id = v_uid and r.house = p_house) then return; end if;
  if (select count(*) from gingerbread_log where user_id = v_uid and kind = 'report' and at > now() - interval '1 day') >= 10 then
    raise exception 'RATE_LIMITED';
  end if;
  delete from gingerbread_log
   where user_id = v_uid and (at <= now() - interval '1 day' or (kind = 'heart' and at <= now() - interval '1 minute'));
  insert into gingerbread_log (user_id, kind) values (v_uid, 'report');
  insert into gingerbread_reports (user_id, house, reason, rev, counted)
  values (v_uid, p_house, p_reason, v_row.rev, v_counted)
  on conflict (user_id, house) do nothing;

  select coalesce(array_agg(r.user_id order by r.at, r.user_id), '{}'), coalesce(array_agg(r.reason order by r.at, r.user_id), '{}')
    into v_reporters, v_reasons
    from gingerbread_reports r where r.house = p_house and r.counted;
  update gingerbread_houses set reports = (select count(*) from gingerbread_reports where house = p_house),
                                hidden = cardinality(v_reporters) >= 3
   where user_id = p_house;
  if cardinality(v_reporters) >= 3 then
    insert into gingerbread_hidden_log (house, name, rev, reporters, reasons)
    values (p_house, v_row.name, v_row.rev, v_reporters, v_reasons);
  end if;
end $$;

revoke execute on function live.save_gingerbread(text, jsonb), live.delete_gingerbread(), live.gingerbread_house(uuid),
                           live.gingerbread_gallery(text, text, int, int), live.gingerbread_lane(),
                           live.heart_gingerbread(uuid, boolean), live.report_gingerbread(uuid, text) from public, anon;
grant execute on function live.save_gingerbread(text, jsonb), live.delete_gingerbread(), live.gingerbread_house(uuid),
                          live.gingerbread_gallery(text, text, int, int), live.gingerbread_lane(),
                          live.heart_gingerbread(uuid, boolean), live.report_gingerbread(uuid, text) to authenticated;

create view live.gingerbread_hidden_review with (security_invoker = true) as
  select h.user_id as house, h.name, p.username::text as owner, case when c.n >= 3 then l.at end as hidden_since,
         h.reports, c.n as counted, case when c.n >= 3 then l.reasons end as reasons, h.rev, h.updated_at
    from live.gingerbread_houses h
    join public.profiles p on p.id = h.user_id
    cross join lateral (select count(*)::int as n from live.gingerbread_reports r where r.house = h.user_id and r.counted) c
    left join lateral (select g.at, g.reasons from live.gingerbread_hidden_log g
                        where g.house = h.user_id order by g.at desc limit 1) l on true
   where h.hidden;

-- nothing of these for anyone else, whatever a default privilege in live might one day grant (there is none today)
revoke all on live.gingerbread_houses, live.gingerbread_hearts, live.gingerbread_reports, live.gingerbread_log,
              live.gingerbread_hidden_log, live.gingerbread_bakers, live.gingerbread_hidden_review
  from public, anon, authenticated;
grant all on live.gingerbread_houses, live.gingerbread_hearts, live.gingerbread_reports, live.gingerbread_log,
             live.gingerbread_hidden_log, live.gingerbread_bakers, live.gingerbread_hidden_review to service_role;
grant execute on function live.gingerbread_valid(jsonb), live.save_gingerbread(text, jsonb), live.delete_gingerbread(),
                          live.gingerbread_house(uuid), live.gingerbread_gallery(text, text, int, int), live.gingerbread_lane(),
                          live.heart_gingerbread(uuid, boolean), live.report_gingerbread(uuid, text) to service_role;
