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

## The world

The map is a clock face seen from above, with 12 o'clock to the north (-Z).

| Where | What |
|---|---|
| Centre | The tree, in a clearing about a sixth of the map across. Presents for days 1–11 sit in the hollow under its lowest branches; Day 12 waits on a platform below the star |
| 6 o'clock | Spawn plaza: the town hall (its notice counts down to launch, then to each day), boards for how it works, scoring, controls and the top players, all inside a fence with a gate toward the tree |
| 12 o'clock | Mount Rushmore (friends' faces: see below) |
| 1–5, 7–11 | Placeholder plazas for the other POIs |

- Each solve (days 1–11) grows one bough of a spiral walkway around the tree, in a different order for each player.
  When all 11 have grown, the walkway reaches the star and the Day 12 present appears there.
- Walking within 26 units of a POI reveals it on your map (`M`). Until then it shows as `???` under cloud.
- Tree lights turn on as everyone's solve count grows. The star lights up when Day 12 releases.
- Snowfall gets heavier each day.

- Before Day 1, the spawn fence can keep everyone in the plaza: set `VITE_LOCK_SPAWN=1` in Vercel when you're
  ready to lock it (leave it unset while testing). `?lock=1` previews the locked gate locally.

Layout constants live in `src/lib/config.ts` (POI names and ids, release times) and `src/world/shape.ts`
(terrain, tree profile, branch spiral).

### Adding a POI

Set `built: true` and a real `name` for it in `POIS` (`src/lib/config.ts`), then render its model in
`src/world/Pois.tsx` in place of the placeholder `Plaza` (see how `rushmore` is handled). Keep the POI id
stable: questions point at it.

### Mount Rushmore faces

Put each friend's head as a GLB in `public/models/rushmore/` (facing +Z, about 1 unit tall) and list the
paths in `RUSHMORE_FACES` in `src/world/Rushmore.tsx`. They're given the snowy granite material automatically.
Image-to-3D tools (Meshy, Tripo, Hunyuan3D) can make a head from a few photos. Get each friend's OK first.

## Look

Painterly cel shading: `src/world/toon.ts` patches three.js's standard lighting once at startup (two soft
light bands, cool shadows, warm rim light), so every material picks it up. Blue-hour sky and haze are in
`src/world/Sky.tsx` (the fog colour matches the horizon so far mountains melt into the sky). All textures are
painted on canvases at startup (`src/world/textures.ts`), and all sound is synthesized (`src/lib/audio.ts`).

## Backend (Supabase)

1. Create a Supabase project. In the SQL editor run `supabase/migrations/0001_init.sql`, then `supabase/seed.sql`.
2. Authentication → Providers → Google: turn on, paste a Google OAuth client id and secret
   (Google Cloud console → Credentials → OAuth client, type "Web application", authorized redirect URI
   `https://<project>.supabase.co/auth/v1/callback`).
3. Authentication → URL configuration: site URL `https://codemas.aneeshiyer.com`; also allow `http://localhost:5199`.
4. Copy the project URL and anon key into `.env.local` (see `.env.example`) and into Vercel's environment variables.

### Writing a day's puzzle

In the Table editor:

- `questions`: `title`; `present_text` (what the present shows); `poi` (leave empty if the question is in
  the present, or a POI id such as `rushmore`, `poi-3` if the present is only a hint and the real question is
  hidden there); `prompt` (the hidden question, when `poi` is set). `release_at` is already noon ET.
- `answers`: the answer. Matching ignores case, spaces and punctuation.

Answers never reach the browser: `submit_answer()` checks them in the database, with a limit of 10 guesses
a minute. A POI-hidden question is only handed out to players who have visited that POI.

### Scoring

`codemas_score()` in the migration is the single place the formula lives. It's a placeholder for now:
1000 base + (1000 − minutes since release, never below 0); solves more than 24h late get 500 base.
Scores are calculated from timestamps, never stored, so changing the function recalculates the whole leaderboard.

### Usernames

Checked as you type with the `obscenity` library, and enforced in the database by a trigger against
`banned_terms` (leetspeak and repeated letters are folded first). Add rows to `banned_terms` to block more.

## Multiplayer

Players see each other through a Supabase Realtime broadcast channel (`world`), about 8 position updates a
second while moving and a heartbeat every 2s when idle. On Supabase's free tier that's fine for a few dozen
players at once. Past that, upgrade the plan or lower `SEND_HZ` in `src/world/Players.tsx`.

## Deploy

Vercel project `codemas`, domain `codemas.aneeshiyer.com` (Porkbun: `CNAME codemas → cname.vercel-dns.com`).
Pushing to `main` deploys.
