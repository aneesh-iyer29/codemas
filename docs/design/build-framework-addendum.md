# Addendum to build-framework.md (lead, 2026-12-08)

Same rules as the brief. These items join the checkpoints named. They come from the lead's QA list and the production
check; none of them changes a FEATURES.md signature.

## State of play

- **F4 kickoff (lead, 16:30): this bullet supersedes the commit list below.** main is at `273857d`. F3 is committed in five parts (`865e049` world clock, `12a64b4` rail modules and terrain corridor, `26652f3` env stack, `db41df3` site names and map activity lines, `72b62de` feature API and dev helpers), then the owner's star portrait (`b87761a`, `f19ced0`, `273857d`: `scripts/portrait/` and `src/features/skyview/portrait*.json`; not yours, leave them). `git status` is clean when you start. framework-notes.md has F3's section, deviations 60–86 and open items; F3's idle census is the new reference (parts 3, 4, 8, 9 and 12 lost corridor instances; part 10 gained 1 draw, 143 instances and 6 colliders).
- **Phones are out for launch (owner, Dec 8).** Production stays desktop-only: `touch` stays out of `VITE_FEATURES`, and phones get the DesktopOnly card. Keep the touch code compiling, but spend no F4 effort on touch.
- **Realtime is private-only on the live project** (a public channel join now gets `PrivateOnly`). 0002's policies cover topic `world`.
- **Parallel work in other branches; avoid these files in F4 unless your brief requires them (then keep the edit minimal and list it in your notes):** a collision pass and a signboard layout change (sector files under `src/world/sectors/**`, `src/world/Spawn.tsx`, `src/world/sectors/scatter.tsx`, `src/world/places/kit.tsx`, `src/world/Forest.tsx`, `src/world/Pois.tsx`); the Rushmore monument (`src/world/Rushmore.tsx`, `src/world/sectors/rushmore/**`). Keep presence internals (`src/activity/presence.ts`, the presence part of `backend.ts`, `src/world/Players.tsx`) as they are: a separate change to how players share channels may follow F4.
- **The world channel's CHANNEL_ERROR / TIMED_OUT item (lead, 18:00; this replaces any retry loop in db-notes item 9 or the F4 list).** realtime-js 2.120's Phoenix channel already rejoins after a join error, a join timeout or a channel error (1, 2, 5, 10 s, then every 10 s) and when the socket reopens. `sb.channel(topic)` returns the existing channel, and `subscribe()` does nothing unless that channel is closed. So an app-level retry either does nothing or starts a second loop. Do this instead, and nothing more:
  - Keep Phoenix's rejoin. Don't add a backoff loop or a timer.
  - Keep clearing `joined` on every status except `SUBSCRIBED`, as today. `RealtimeChannel.send()` falls back to a billed REST POST when it can't push, so never send while not joined.
  - Re-track on each `SUBSCRIBED`, as today. If `track()` resolves `'timed out'`, retry it once after 1 s.
  - On a join error whose message says the caller isn't authorized (no profile yet, or 0002 not applied), call `removeChannel` and stop. Rejoin only on the next `joinWorld` call, so a refused join can't retry every 10 s forever.
  - While not joined, expose that to the UI so the Menu can say "Other players are hidden for now." Don't list 429: a browser WebSocket only sees a close.
  - These go in the presence part of `backend.ts` only. That's the one exception to "keep presence internals as they are"; keep it to the subscribe callback and its state.
- **Lobbies are approved (owner, Dec 8, 18:30); they land as F5 after you.** Players will be split into lobbies of 16 (at most 25), one channel each. Don't build any of it in F4. Do add these sentences to the TSDoc in `src/activity/index.ts` (TSDoc only; no exported name or signature changes):
  - In the Presence block: "Remotes are the players in your lobby, not everyone online: 16 by default, at most 25. The whole set changes when the player switches lobby, so key per-remote state by id and drop it when the remote leaves. Anything every player must see goes through the database (kv, progress, boards), never through presence or activity events. Poses are dead-reckoned between packets, so start views from `out.pos`; in a full lobby a walker's packets can be about 1.4 s apart. A `remoteAnchor`'s `visible` is false while its remote isn't drawn (beyond 160 m), and instanced props skip hidden anchors."
  - In the activity events block: "Events reach only the players in your lobby."

- main is at `dbffe3f`. F2 is committed in five parts (`7b655c2` quality tier, `e76b014` avatar, `ca5ccb8` presence and remotes, `df68519` touch, `70d7b28` feature API and dev helpers), then `e0fd4fa` (.gitignore) and the lead's `dbffe3f` (World.tsx: PerformanceMonitor bounds that decline below a true ~41 fps and never incline). F1 is `5b8c3ae`, the database work `9ff8849`. `git status` is clean when you start. Leave your work uncommitted; the lead commits each checkpoint after its own checks.
- The only dev server is `http://localhost:5199`, serving the main checkout. Never start a server; if 5199 stops answering, say so in your report and stop.
- The lead's baseline census (parts 1–12, center, frontier, `--census --calls --views none`) is in `docs/design/baseline.txt`. F1 left the idle census identical to it. F1's "before" ui-shot folder is named in framework-notes.md; take your own "before" run (at `dbffe3f`, with `?quality=high`) before your first edit if your checkpoint touches UI or the world's look.
- The production build after F2, headless at 1440×900: the high tier renders 38 fps on this machine until the decline (5–8 s after ready), then 60 fps at dpr 1; `?quality=low` holds 60 from the start. About 520 MB JS heap, no console errors, +15 KB gzipped over F1. (F1's "60 fps" came from a decline during load, which F2 now ignores.)
- Headless runs can decline mid-run now (from 5 s after ready, whenever frames fall below a true ~41 fps), which drops N8AO, thins the snow and shortens Detail ranges partway through a shot. For any before/after pixel comparison (GradeEffect neutrality, shadow-box shots, ui-shot regressions) add `?quality=high`, which never declines, to both runs.
- `scripts/ui-shot.mjs` reads `window.__codemas`, which exists only in dev builds. That's fine: it is a dev tool.

## F1 additions

1. **Shadow type.** World.tsx `<Canvas shadows>` asks for `PCFSoftShadowMap`, which three 0.187 removed: it warns once and falls back to `PCFShadowMap`. Use `shadows="percentage"` (the same PCF map, no warning). The picture must not change.
2. **HUD during the loader's fade.** Today the HUD (prompt, chips, "Click to play", the menu button) is live underneath the loader while it fades (0.9 s), so a click there can lock the pointer before the world is shown. Keep the HUD inert and visually absent until the loader is gone. You may edit `src/ui/Loading.tsx` for this (for example, set a store flag when the fade ends); keep its look and timing.

## F2 additions

13. **Focus after Resume.** After the framework's paused sheet resumes (the [Resume] button or Enter), focus falls to BODY (F1 open item). Put it on the activity capsule, the way entry does, but never take focus out of an open menu, modal or the map.
14. **Phones stay off in production.** The `touch` feature key stays out of the production `VITE_FEATURES` list until the lead checks a real phone. Build and verify the touch layer in dev (`?touch=1`, coarse-pointer emulation), and keep the fine-pointer desktop path pixel-identical in the ui-shot regression.

15. **Realtime message budget (Supabase Pro).** Supabase bills and rate-limits each broadcast as 1 message sent plus 1 per subscriber that receives it, so one `world` channel costs about r × N² messages a second for N players sending r each. Pro (the owner's plan) allows 500 messages a second project-wide (a rolling one-minute average; past it, clients are disconnected until traffic drops), 50 presence messages a second, and 5 million messages a month. Build for that:
   - **Adaptive send rates.** Each client scales its move and heartbeat rates so the estimated project total (Σ rate × (1 + receivers), with N = remoteCount + 1, bots excluded) stays under `PRESENCE_BUDGET` messages a second: one exported constant in `config.ts`, default 350, so the lead can retune it at go-live. Never exceed FEATURES 5.1's caps (5 a second moving, 0.5 idle). Slow idle and seated players first, then movers. Keep the immediate packets for `act`, `tp` and `fx` changes, limited to 1 a second per client.
   - **Smooth at low rates.** Remotes must look right down to one packet every 4 s: dead reckoning from `vel`, a soft correction, and no visible snap except on `tp`.
   - **Presence stays cheap.** `channel.track()` only on join and when the username or avatar changes, never per move.
   - **Measurable.** Add `__codemas.presence.stats()` (dev): packets sent and received per second, the current send rates, and the estimated project total, for the lead's two-tab and load tests.

## F3 additions

3. **Pines stay put.** `Forest.tsx` keeps its single `rng(1225)` stream. The corridor filter and `Biome.pineVeto` test each candidate *after* its draws, never skipping or adding draws, so every pine outside the corridor (and outside a veto) keeps its exact position, scale and variant. Verify: dump pine transforms before and after (a dev console helper is fine) and print the count of pines that moved outside the corridor; it must be 0. The sled course and the world builders' framed views depend on this.
4. **Snowfall (Snow.tsx).**
   - Flakes are drawn as hard squares, which read badly near the camera. Make them round and soft (a circular alpha falloff), and fade each flake out within about 2 m of the camera.
   - Snow falls inside buildings today (the library reading room, the mill house, the castle hall, the lighthouse, Codemas Central later). Add shelters to `env.ts`: `registerSnowShelter(id, { x, y, z, hx, hy, hz, yaw })` returning an unregister function, with at most 16 shelters as shader uniforms; a flake inside any shelter is not drawn (collapse it in the vertex shader; no fragment loops). Feature owners register their own interiors in waves 2 and 3. Export it from `src/activity/index.ts` with TSDoc. The env `snow` factor still scales everything.
   - Zero cost when no shelter is registered beyond a uniform count check.
5. **Shadow-box edges.** The sun's shadow camera follows the player (`SHADOW_HALF`), and its edge shows:
   - from high views as a dark rectangle on the ground (the frontier `f-high` view; the lighthouse gallery at y 30.7 looking out and a geyser glide at about 60 m will be worse);
   - possibly at ground level too: in today's production shot walking from spawn toward the tree, hard-edged pale rectangles lie on the snow either side of the lane. Find out whether that is the same cause or the lane's own ground patches.
   Fix the edge with the cheapest robust approach you can show works, for example fading `light.shadow.intensity` with the camera's height above the ground, an edge falloff, or both. Shadows at ground level near the player must look exactly as they do now. Verify with before and after shots: `f-high`, a ground-level spawn view and a camera at the lighthouse gallery.
6. **`groundStrip` winding.** The lead's QA noted that the shared `groundStrip` (biomes/util.ts) emits downward-facing triangles. Check every user (grep); if all of them want upward faces, flip the winding and confirm with a before and after shot of one user. If any user relies on the current winding, leave it and report.
7. **dev.ts.** The frontier `f-orbit` view's camera should aim further out, at the backdrop rather than the playable edge (dev only).
8. **One clock.** Once `worldNow()` exists, switch presence `t`, `act.t0` and `fx.t0` and F1's `motor.now` to it (F2's open item), keeping milliseconds as the unit.

## Handoff notes

Keep a running file `docs/design/framework-notes.md`: one section per checkpoint with what you built, the files you changed, every deviation from FEATURES.md and why, and anything left open. The next checkpoint's builder starts from it, and the feature builders read its final API section.

## Parallel lead work (not yours)

- The gumdrop range edit (`src/world/Mountains.tsx`, `sectors/frontier/ranges.ts`) is committed at `483e1cf`; frontier census differences against baseline.txt in those files come from it, not from you.
- From F2 on, a separate database agent works in parallel on `supabase/migrations/0001_init.sql`, a new `supabase/migrations/0002_framework.sql`, `supabase/seed.sql` and the harness under `scratchpad/supabase-local/`. Those files are not yours: leave them out of your files list and don't edit them. It never touches `src/**` or the dev server. Its notes go to `brief/features/db-notes.md`; F4 builds the client side (the backend kernel) on top of them.

## F4 additions (the database)

The lead had the current schema tested in a local Postgres with a Supabase shim. The harness is at
`<scratch dir>` (`bash run.sh` applies the shim, every migration
in the repo in name order, `seed.sql`, then `tests/*.sql`; exit 0 = no FAIL; logs in `logs/`; read its run.sh header).
Today: 187 PASS, 9 FAIL, 8 WARN. Validated fixes are in `supabase-local/proposed/supabase/migrations/0002_proposed_fixes.sql`
(with `REPO=<harness>/proposed bash run.sh`: 202 PASS, 0 FAIL, 1 WARN). Read it and the agent's notes in it.

**Update (lead, 10:55): the database part of F4 is done and live.** A separate database agent folded the fixes into 0001, wrote `0002_framework.sql` and the harness tests (416 PASS, 0 FAIL), and the lead committed it (`9ff8849`) and applied 0001, 0002 and `seed.sql` to the live Supabase project `codemas` (ref `oxswhijusrjfsgekuwbm`). Items 8–11 below are therefore done; read `brief/features/db-notes.md` for the exact API (signatures, return shapes, error codes, limits). For F4:
- **Never edit `0001_init.sql`, `0002_framework.sql` or `seed.sql` again**: the live project's migration history lists them. Any SQL change goes in a new migration file numbered from `0008_` (0003–0007 are the features'), with harness tests, and the lead applies it.
- **Build the client side to db-notes.md.** Its client-change list: `LeaderRow.user_id` becomes `string | null` (only the caller's own row carries it); key leaderboard rows by `r.user_id ?? r.username` in `src/ui/Modals.tsx` and `src/world/Spawn.tsx`; the local backend's fake rows get `user_id: null` and appear only when `kernel.demo`; `registerErrorCodes(['BAD_FEATURE', 'BAD_PROGRESS', 'TOO_MANY_IDS'])`; map SQLSTATE 42501 to NOT_SIGNED_IN in `kernel.rpc` and `friendlyError`; `saveProgress` checks `new TextEncoder().encode(JSON.stringify(v)).length <= 2048`, never sends null, and re-sends once after about 1.1 s when `save_activity` returns false; `loadProgress` uses `data ?? dflt`; `serverTime()` reads `server_time` as epoch ms; the world channel handles CHANNEL_ERROR and TIMED_OUT. The local backend's `norm()` should strip accents the way the server now does (NFKD, drop combining marks).
- **Avatars are pinned by a database check:** exactly `coat`, `hat`, `scarf`, `skin` (each `#rrggbb`) and `hatStyle` in `beanie | santa | earmuffs`. A new avatar field or hat style needs a migration first.

8. **Fold those fixes into `0001_init.sql` itself.** 0001 has never been applied anywhere, so one clean schema beats a
   fix-up migration. This widens the brief's "revoke fix only" rule for 0001 to exactly these fixes:
   - revoke the player functions from `public, anon` and grant to `authenticated`; revoke the global PUBLIC execute default for later functions;
   - `search_path = public, pg_temp` on every security definer function (yours in 0002 too);
   - the banned-terms match that lets each letter of a term repeat, plus the letters-only check on `banned_terms`;
   - `submit_answer`: a per-player advisory lock, `on conflict do nothing` on solves (returning `already: true`), guesses capped at 500;
   - `visits.poi` limited to the real POI ids (keep in step with `POIS` in config.ts), avatars ≤ 1024 bytes of JSON object, answers that keep a letter or digit;
   - the narrower table privileges;
   - `leaderboard()` filling `user_id` only on the caller's own row, with the client change: rows keyed by `username` in `src/ui/Modals.tsx` and `src/world/Spawn.tsx`, `LeaderRow.user_id: string | null` in `src/lib/types.ts`. You may make exactly that change in those two files.
9. **`seed.sql`:** delete the placeholder answers insert (every answer is `PLACEHOLDER<day>`; if seed.sql reaches production, any day released before its real answer is set could be solved by typing that). `submit_answer` then says NO_ANSWER_SET until real answers exist. You may edit seed.sql for this only.
10. **Optional, if cheap:** answer normalisation drops non-ASCII letters, so an answer `NOËL` would refuse the guess `Noel`. Strip diacritics first (Supabase has `unaccent`; the shim may need it added) or leave it and say so.
11. **Tests:** add `supabase-local/tests/0002_framework.sql` covering everything 0002 adds (server_time, current_day, activity_progress with its feature check, save_activity, load_activity, profile_names, and the `realtime.messages` policies for topic `world`), as anon and as two players, in the style of `0001_smoke.sql`; and update `0001_smoke.sql` where the fixes change expected results. `bash run.sh` must end with 0 FAIL. Keep the harness's helpers and conventions.
12. **Leave as they are** (the owner's call or inherent): the username false positives (Sheila, Dickinson, Montenegro…), and `find_question` trusting the client about the walk to the hide.
