# Codemas

Twelve Days of Codebusters: a new cipher every day at noon ET, Dec 14–25, in a snowy 3D world.
Lives at **codemas.aneeshiyer.com**.

## Run it

```bash
npm install
npm run dev
```

Without Supabase keys the site runs as a **local demo**: "sign in" is instant, progress is kept in the
browser, other tabs show up as other players, and three sample puzzles are included
(Day 1 `MERRY CODEMAS`, Day 2 at Mount Rushmore `SNOWFLAKE`, Day 3 `HELLO`).
Pretend it's another day with `?asof=2026-12-20T18:00:00Z` (the default is Dec 16, 1pm ET).

```bash
npx tsc -p tsconfig.app.json --noEmit           # type-check
node --import ./tests/setup.mjs --test 'tests/**/*.test.ts'
npx vite build
```

Database tests (`tests/*/db.sql`, `supabase/tests/editions.sql`) run with `psql` against a local Supabase stack
(`supabase start`, then `supabase db reset`); each says how at its top.

The design notes the code comments cite (`FEATURES.md §2.8`, `train.md`, `sled.md` and so on) are in
[`docs/design/`](docs/design/): the feature plans and builder briefs there, and the brief for each area of the map in
[`docs/design/world/`](docs/design/world/). They're the plans the game was built from, so details may have moved since.

## The world

The map is a clock face seen from above, with 12 o'clock to the north (-Z).

| Where | What |
|---|---|
| Centre | The tree, in a clearing about a sixth of the map across. Each day's present (holding that day's clue) sits in the hollow under its lowest branches, and recovered gifts pile up beside them; Day 12 waits on a platform below the star |
| 6 o'clock | Spawn plaza: the town hall (its notice counts down to launch, then to each day), boards for before you start, how it works, scoring, controls and the top players, all inside a fence with a gate toward the tree |
| 12 o'clock | Mount Rushmore (friends' faces: see below) |
| 1–5, 7–11 | Frozen Lake, Elsewhere (the house at the foot of the sled hill), Ski Lodge, Cozy Library, Codemas Central (the station), Hot Springs, Lighthouse, Observatory, Gingerbread Bakery, Ice Castle. Each sector is its own biome, out to the hills |

- Days 1–11 stand alone: each can be solved without the others, in any order. Day 12 is the finale that
  brings them all together.
- Each solve (days 1–11) grows one bough of a spiral walkway around the tree, in a different order for each player.
  When all 11 have grown, the walkway reaches the star and the Day 12 present appears there.
- Walking within 26 units of a POI reveals it on your map (`M`). Until then it shows as `???` under cloud. Click a
  place you've been (or Spawn, or the Tree) on the map to travel there (`src/world/warp.ts`).
- Tree lights turn on as everyone's solve count grows. The star lights up when Day 12 releases.
- Snowfall gets heavier each day.

- Before Day 1 the real site keeps everyone in the spawn plaza: the fence is a 5 m wall, the gate is shut, and it
  opens by itself at noon ET on Dec 14 by the server's clock (`src/lib/spawnLock.ts`). It's on by default in a
  production build that isn't the demo. `VITE_LOCK_SPAWN=0` turns it off for a test build. On a dev server,
  `?lock&demo=0` previews it, and `?lock&asof=2026-12-14T16:58:00Z` shows the gate opening (the dev demo's clock is
  pinned past launch, so `?lock` alone shows it open). Whoever gets out anyway gains nothing on the leaderboard: the
  server refuses a POI visit before the edition's Day 1 (`0009_visits_after_launch.sql`).

Layout constants live in `src/lib/config.ts` (POI names and ids, release times) and `src/world/shape.ts`
(terrain, tree profile, branch spiral).

### Activities

Each site has something to do, built as a feature under `src/features/` on the activity framework in
`src/activity/` (enter, input, camera, transitions, presence; see `src/activity/index.ts` and
[`docs/design/FEATURES.md`](docs/design/FEATURES.md)):

| Feature key | What |
|---|---|
| `lake` | Ice fishing, and the gift pile under the tree |
| `sled` | The sled run down to the house at Elsewhere |
| `ski` | The chairlift and three ski runs |
| `rail`, `train` | The ring railway and its halts; trains from Codemas Central to every site |
| `springs` | Geyser rides, hot pools and the visitors' book at the pond shrine |
| `skyview` | The lighthouse spyglass and stargazing at the observatory |
| `tesseract` | The library's secret door and the room beyond it |
| `gingerbread` | Building a gingerbread house, and Gingerbread Lane's gallery |
| `castle` | The ice castle hall and its snow pillars |
| `touch` | Phone and tablet controls |

Dev builds turn every feature on (`?feat=-ski,+train` turns single ones off or on). Production builds turn on only
those listed in `VITE_FEATURES` (`lake,sled,ski,springs,gingerbread,train,skyview,tesseract,castle,touch`), inlined at
build time, so each change is a redeploy. A feature that fails to load switches itself off for the rest of the page.

### Adding a POI

Set `built: true` and a real `name` for it in `POIS` (`src/lib/config.ts`), then render its model in
`src/world/Pois.tsx` in place of the placeholder `Plaza` (see how `rushmore` is handled). Keep the POI id
stable: questions point at it.

### Mount Rushmore faces

Put each friend's head as a GLB in `public/models/rushmore/` (facing +Z, about 1 unit tall) and list the
paths in `RUSHMORE_FACES` in `src/world/Rushmore.tsx`. They're given the snowy granite material automatically.
Image-to-3D tools (Meshy, Tripo, Hunyuan3D) can make a head from a few photos. Get each friend's OK first.

## Look

The loading screen is the photo at `public/loading.jpg` with the title over it (`src/ui/Loading.tsx`).
Replace the file to change it.


Painterly cel shading: `src/world/toon.ts` patches three.js's standard lighting once at startup (two soft
light bands, cool shadows, warm rim light), so every material picks it up. Blue-hour sky and haze are in
`src/world/Sky.tsx` (the fog colour matches the horizon so far mountains melt into the sky). All textures are
painted on canvases at startup (`src/world/textures.ts`), and all sound is synthesized (`src/lib/audio.ts`).

## Backend (Supabase)

One Supabase project runs both editions: the real event (codemas.aneeshiyer.com) and the beta's rehearsal
(beta.codemas.aneeshiyer.com), which plays the calendar 8 days early. They share accounts and nothing else:

|                                             | Real event              | Beta               |
| ------------------------------------------- | ----------------------- | ------------------ |
| Puzzles, answers, progress, the leaderboard | schema `live`           | schema `public`    |
| Printable PDFs                              | bucket `live-questions` | bucket `questions` |
| Realtime channel                            | `live:world`            | `world`            |

A build picks its edition from the schedule (`EDITION` in `src/lib/config.ts`): with `VITE_SCHEDULE_SHIFT_DAYS` set to a
nonzero whole number of days (the beta's `-8`; a build refuses a value it can't read) it plays `public`; unset or `0`,
`live`. Real puzzles go in `live` only. The beta's puzzles open to every tester 8 days early, so `public.questions` and
`public.answers` refuse changes unless you unlock them on purpose (see the top of
`supabase/migrations/0003_live_edition.sql`), and `live.questions.release_at` can never be set earlier than its day's
real noon.

Setting up a project:

1. Create a Supabase project. Apply `supabase/migrations/` in order (`supabase db push`, or each file in the SQL
   editor), then `supabase/seed.sql` (the beta's placeholder puzzles and the banned usernames).
2. Project Settings → Data API → Exposed schemas: add `live`. Only once the migrations are in: while a schema it is
   told to expose is missing, the API serves no schema at all.
3. Authentication → Providers → Google: turn on, paste a Google OAuth client id and secret
   (Google Cloud console → Credentials → OAuth client, type "Web application", authorized redirect URI
   `https://<project>.supabase.co/auth/v1/callback`).
4. Authentication → URL configuration: site URL `https://codemas.aneeshiyer.com`; also allow
   `https://beta.codemas.aneeshiyer.com`, `http://localhost:5199` and `http://127.0.0.1:5199`.
5. Copy the project URL and anon key into `.env.local` (see `.env.example`) and into the beta's Vercel project. The
   public site's project (`codemas`) gets them only at go-live: keys alone switch a build from the demo to Supabase,
   whatever `VITE_DEMO` says.

The rehearsal runs the whole calendar early: the beta's Vercel project sets `VITE_SCHEDULE_SHIFT_DAYS` (`-8`), and the
beta's puzzles have `release_at` moved by the same number of days. The client's countdowns follow the variable; every
server gate follows `release_at`, so the two must agree. Never set it on the public site. While the public site is
still the demo, the site URL (Authentication → URL configuration) points at the beta: an expired or reused Google
sign-in comes back to the site URL, not the page it started from, and only a Supabase-mode site can say what went
wrong. At go-live it points at the public site.

The beta is invite-only: its puzzles (clues, envelopes, questions, PDFs, answers) go only to the accounts listed in
`public.testers` (`insert into public.testers (user_id) values ('<auth user id>')`). An edition with an empty list is
open to everyone, which is how the real event stays: never add rows to `live.testers`
(`0012_invite_only_editions.sql`). Anyone else who signs in on the beta is sent to the real site.

`/questions` is the plain version, for computers that can't run the 3D world (`questions.html`, `src/questions/`): the
puzzles, answer box, leaderboard and how to play, with no 3D code. It is the same game on the same accounts and
tables: answering there calls `find_question` then `submit_answer`, so a solve counts in both, and Day 12 waits for
Days 1 to 11 as the tree top does. Its puzzles come from `released_questions()` (`0013_puzzles_page.sql`), so a day
appears the moment the database releases it, signed in or not, and a released day's PDF is open to anyone the edition
lets in. Google sign-in returns to the site's root, which hands the `?code=` back to `/questions` (the script at the top
of `index.html`).

`supabase/tests/editions.sql` checks that the editions stay apart and alike: every beta RPC has a live twin that matches
it line for line and reaches nothing in `public` but the shared helpers, every table, view and sequence has a twin with
the same columns, row policies and grants (the first tables' player reads are tighter in live), published and
triggered alike, every Realtime topic `x` has a `live:x` twin, and the calendar, the beta lock and each edition's
channel are as described here. It works its expectations out from the beta, so a feature's migration, which adds its
tables and functions to both schemas (see `src/activity/index.ts`), passes once its live twins match. Run it with
`psql` against a local stack after `supabase db reset`.

### How a day plays

1. At noon ET the day's present under the tree opens. It holds only a **clue**.
2. The clue leads to a **locked gift** hidden somewhere in the world (a POI, the spawn plaza, or around the
   tree). It only glints once you're within a few metres, so players have to actually search.
3. Picking it up opens the **question** pop-up: the cipher, a PDF to download or print, and the answer box.
   The question can be reopened later from the day's present.
4. Solving it unlocks the gift; it flies home and lands under the tree (then a branch grows). After all 12
   days, every recovered gift is piled under the tree.

### Writing a day's puzzle

In the Table editor, schema **`live`** (the schema menu above the table list; `public` holds the beta's practice
puzzles, and refuses changes):

- `questions`
  - `title`, and `clue`: what the present says. Point players at the hiding place.
  - `hide`: where the gift lies. Use a named spot: `{"poi": "library", "spot": "armchair"}`. Optional
    `x`/`y`/`z` nudge it in metres (+z toward the tree, +x to its right, y up). Without `spot`, x/y/z are
    positions in that place's frame. `poi` can also be `"spawn"` or `"tree"` (the tree's centre,
    unrotated); Day 12 uses `{"poi": "tree", "x": 0, "y": 0, "z": 2.6, "top": true}` for the star platform.
  - `prompt`: the question text shown in the pop-up. Days 1–11 should each work on their own, with no answer
    from another day needed; Day 12 is where the other eleven come together. For a typing grid under the
    ciphertext, start the prompt with a line `#grid aristocrat` (or `checkerboard`, `hill`, `nihilist`), then the
    question's words, a blank line, and the ciphertext. The grid's letters fill the answer box; add `keywords`
    (`#grid aristocrat keywords`) when the answer is something else, such as the keywords. The directive line is
    never shown (`src/ui/prompt.ts`, `src/ui/CipherGrid.tsx`).
  - `pdf_path` (optional): upload the printable version to the private `live-questions` storage bucket
    (Storage → live-questions; never `questions`, the beta's), then put its file name here, e.g. `day-01.pdf`.
    Without one, the pop-up offers a clean print view of `prompt` instead (which can also be saved as a PDF).
  - `release_at` is already noon ET. It can move later, never earlier. A day that players have found can't be
    deleted.
- `answers`: the answer. Matching ignores case, spaces and punctuation. Separate several accepted answers with `|`
  (`CANDY CANE|CANE CANDY` takes either order).

Answers never reach the browser: `submit_answer()` checks them in the database, with a limit of 10 guesses
a minute. The question and its PDF are only handed out to players who have found that day's gift, and you
can't submit an answer before finding it. To try a hiding spot locally, edit `DEMO_QUESTIONS` in
`src/lib/backend.ts` and run the demo.

### Hiding spots

Each place lives in `src/world/places/` and lists its spots in `SPOTS`.

| Clock | `poi` | `spot` ids |
|---|---|---|
| 1 | `lake` (Frozen Lake) | `fishing-hole`, `hut-bench`, `skate-rack` |
| 2 | `mill` (Elsewhere) | `wheel`, `sacks`, `cart` |
| 3 | `ski` (Ski Lodge) | `chair`, `ski-rack`, `deck` |
| 4 | `library` (Cozy Library) | `shelf`, `armchair`, `book-return` |
| 5 | `station` (Codemas Central) | `luggage-cart`, `cab` |
| 7 | `springs` (Hot Springs) | `waterfall`, `boulder-crack`, `towel-rack` |
| 8 | `lighthouse` (Lighthouse) | `lamp-room`, `lobster-trap`, `rowboat` |
| 9 | `observatory` (Observatory) | `telescope`, `map-drawer`, `tripod` |
| 10 | `bakery` (Gingerbread Bakery) | `oven`, `flour-barrel`, `counter` |
| 11 | `castle` (Ice Castle) | `throne`, `fountain`, `gate` |
| 12 | `rushmore` (Mount Rushmore) | `plaque`, `crack`, `boulder` |

In dev, `__codemas.spot('bakery', 'oven')` in the console gives a spot's world position.

### Sound

Sound is switched off for now. Set `SOUND_ENABLED = true` in `src/lib/audio.ts` to bring it back (the mute
button returns with it).

### Scoring

`codemas_score()` in the migration is the single place the formula lives: a solve is worth 1000 points, plus
a speed bonus of 1500 at the noon release that drops 1 point a minute and runs out after 25 hours (so up to 2500
on the first day, and 1000 for any later solve). The first player to solve a day gets 500 more
(`codemas_first_bonus()`): whoever holds that day's ⚡ badge, worked out from the solve times like the rest.
`scoreFor()` in `src/lib/backend.ts` mirrors it for the local demo and for the "worth N points now" line in the
question window. Scores are calculated from timestamps, never stored, so changing the function recalculates the
whole leaderboard.

### Usernames

Checked as you type with the `obscenity` library, and enforced in the database by a trigger against
`banned_terms` (leetspeak and repeated letters are folded first). Add rows to `banned_terms` to block more.

## Other players

Players see each other over a private Supabase Realtime channel, one per edition (`world` in the beta, `live:world`
in the real event), at most 5 position updates a second while moving and a heartbeat every 2 s, slowed down to keep
each edition under its share of the project's `PRESENCE_BUDGET`. `SHOW_OTHER_PLAYERS` in `src/lib/config.ts` switches
it off for everyone (the code stays). Flip it only together with the copy described at `SHOW_OTHER_PLAYERS`, and check
it with two accounts in two browsers.

## Deploy

Two Vercel projects build from `main`, and pushing to `main` deploys both:

| Project | Domain | Edition | Env |
|---|---|---|---|
| `codemas` | `codemas.aneeshiyer.com` | the real event (`live`) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_FEATURES` |
| `codemas-beta` | `beta.codemas.aneeshiyer.com` | the rehearsal (`public`) | the same, plus `VITE_SCHEDULE_SHIFT_DAYS=-8` |

DNS is at Porkbun: `CNAME codemas → cname.vercel-dns.com`, and the same for `beta.codemas`.
