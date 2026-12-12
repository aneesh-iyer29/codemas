# Builder brief: `tesseract` (wave 3; starts once rail's R1 is committed and a wave-2 slot frees)

## Goal

Inside the cosy library, the middle of the back bookcase swings open. Step through and you float in an endless,
warm-lit lattice of bookshelves seen from behind: an original take on the film's library-beyond-time. You can push
books, read lit notes, follow a golden thread home, and step out at any moment.

## The owner's words

> for the library, make it like the weird 4d library thing from interstellar once you go inside!

## Design

`tesseract.md`, all sections and Appendix A (the 24 notes). Appendix B and the P2 parts are cut.

**Changes from the design (binding):**
1. **Framework API (FEATURES §2).** Activity `float`:
   - movement pose (the capsule is parked, so there is no kill-plane problem at y −400);
   - pointer lock;
   - menu, map, modal, hidden and unlock all pause;
   - touch `stick` with Up and Down buttons;
   - presence `event` (on change, plus a 2 s heartbeat; FEATURES §2.9);
   - title "Behind the shelves" (an owner question about the name), exit label "Step out", badge "Behind the shelves".
   - **Inputs.** Desktop: Space (`input.primary`) rises, Shift (`boost`) or C (`crouch`) sinks, E (`secondaryPressed`) pushes the targeted book or reads a note. Touch: the Up and Down buttons (`input.buttons.up` / `.down`) rise and sink, the action button (`primaryPressed` while `input.touch`) pushes, and `input.tap` on a book within reach pushes it. No Ctrl anywhere (FEATURES §0.7).
2. **ActivityEnv is the framework's env:** `pushEnv('tesseract', { hideWorld: true, fogColor: '#6e4b2c', fogDensity: 0.014, background: '#6e4b2c', snow: 0, stars: false, hemi, sun })` on entry and `popEnv` on exit.
   - The overworld group now includes Sky (the dome and its Stars) and Snow (FEATURES §2.10), so `hideWorld` takes the 900 m sky sphere and the camera-centred snow away and the warm background shows through every lattice gap. `snow: 0` and `stars: false` are belt and braces.
   - **Fog.** 0.014 is the env's base density. CameraDirector is the only fog writer and multiplies it by its mode factor and `CameraOut.fogScale` (leave that at 1), so nothing resets the pocket haze.
   - **Shader warm-up.** Hiding the overworld removes the POI point lights, which changes three's light count and so the program of every lit material still drawn (the avatars, your books). Push the env inside the entry fade's hold, then `await warmPrograms()` before the veil lifts; do the same on the way out. A map toggle inside the pocket may still hitch once: accepted (FEATURES §2.10).
   - **Zero new lights.** Light the pocket with emissive materials, the hemisphere and sun multipliers and bloom.
   - The overworld group, hiding it, and skipping discovery while hidden are all framework work. HiddenGifts stays outside the group, so gift prompts keep working.
3. **Interactables inside the pocket** use the framework prompt system with `modes: ['float']`. Aim prompts outrank proximity through your `setHud({ hint })`.
4. **Presence.** Register the `float` presence view (float pose). The design's echo and hide tricks aren't needed: remotes beyond 160 m are hidden by the framework, and the pocket's x and z match the library, so map dots are right.
5. **Loading.**
   - `prefetchNear([library anchor], 60, load)`, and the prompt's `pending` state while the pocket chunk loads (replacing the design's `ready()` wait).
   - The pocket renders under `<group name="activity-float">` so the census reports it.
6. **Pushes are P0, locally** (the critique: reaching through the shelves to push books is what makes the place recognisable, FEATURES §7).
   - **P0:** aim and push as the design's "Aiming and pushing books" says: the slab-method ray, the book key, `push.ts`'s pure animation (slide 0.55 m in 0.32 s, tip, fall at g 9.8, one bounce, rest, rewind after 40 s in 1.4 s with 8 gold motes), the hole glow on the outer face, a pool of 24 local books (the oldest rewinds early when full), at most 4 pushes a second. Nothing is broadcast.
   - **P1:** synced pushes through `sendActivityEvent('tess', …)` with `setEventRate('tess', 4)` (receivers validate; the extra 24-book remote pool), marks, mpushes and the membrane books.
6b. **A static string lattice is P0.** The vertical strings at every bookcase upright (36 per room) and the horizontal edge rails, for the near block of cells: one merged or instanced mesh in the warm gold glow material, no pulses. Plucking (the pulses, the pool of 16) is P1.
7. **Notes** persist with `saveProgress('tesseract', …)` (at most 2 KB) instead of raw localStorage.
8. **Cut:** P2 (the `shelf_bookmarks` table, the `stacks` spot, Appendix B). There is no migration and no new spot.
9. **Float style defaults to level float** (an owner question; the alternative is 6-DoF). Keep the 6-DoF code path behind `?float=6dof` only if it costs little.
10. **The library corridor** was cleared by rail's R1 (corridor moves only). Verify zero `conflicts(6)` hits and zero unexplained `heightDelta(14)` hits at the end. The corridor terrain is permanent from F3 (FEATURES §2.13).

## Your files

- `src/features/tesseract/**`: entry, constants, Door, push, sync, Pocket (lazy), float, lattice, books, geometry, notes, HUD.
- `src/world/sectors/library/*`, `src/world/sectors/LibrarySector.tsx`, `src/world/sectors/biomes/library.ts` (only if needed), `src/world/places/Library.tsx`.
- `tests/tesseract/**`.

**Library edits** (design §4 "Terrain and sector changes"):
- split the bookcase and add the door leaf `bookcase(q, 1.6, 2.6, 0.5, [0.1, 0.92, 1.74], 1, 114)`;
- export `secretDoor` and `READING_ROOM`;
- add the recess;
- a `secretDoorFill` collider, enabled only when `featureOn('tesseract')` is false;
- P1 membrane books (about 150);
- mount `<TesseractDoor/>` inside `Detail(110)`.

Spot ids are unchanged.

**Off-limits:** FEATURES §3.1.

## Interfaces

**You consume:** `registerActivity`, `ActivityModule` (pose, camera, presence), `ActivityInput` (`moveX/Y`, `lookDX/DY`, `primary`, `boost`, `crouch`, `secondaryPressed`, `buttons.up/down`, `tap`; see change 1), `pushEnv` and `popEnv`, `warmPrograms`, `HudSlot` (`card` for notes, `layer` for the radial veil), `setHud`, `runTransition`, `findStandSpot` (exit at world (295.23, 0.95, 170.45), yaw 60°), `registerInteractable` (with `modes`), `sendActivityEvent`, `onActivityEvent`, `setEventRate`, `saveProgress` and `loadProgress`, `registerPresenceView`, `prefetchNear`, `featureOn('tesseract')`.

**You provide:** nothing to others.

## Budgets

| Item | Budget |
|---|---|
| Outside (in the reading room) | ≤ 6 draws |
| Inside, overworld hidden | ≤ 40 calls including the string lattice (1–2) and the pushed-book pool and holes (2), ≤ 300k tris |
| Colliders | ≤ 4 |
| drei `Text` | 0 |
| Lights | 0 |
| Pocket chunk | ≤ 60 KB gz |
| Book atlas | ≤ 12 MB GPU, created on entry and disposed on exit |

One `useFrame`.

## Verification

1. `npx tsc -p tsconfig.app.json 2>&1 | grep -E "src/(features/tesseract|world/sectors/(library|LibrarySector|biomes/library)|world/places/Library)"`
2. **Reading room:** shots of the closed and the opening bookcase from tesseract.md §12's camera list. Then `--spots` for the library and `--census --calls` for part 4.
3. **Pocket:**
   - `node scripts/shoot.mjs --part 4 --query "play=1&hud=1&activity=float" --cam live --wait 2500`, plus two of §12's interior cameras through `--js`;
   - `--census` for the `activity-float` group: ≤ 40 calls, with the lattice in;
   - **a push:** `--js` aiming at a lower-row book and pressing E (`__codemas.activity.input({secondaryPressed: true})`), then shots at +0.2 s (sliding), +1.2 s (on the floor, the hole glowing) and +42 s (rewound);
   - **the lattice:** one interior shot down a shaft, showing strings unbroken from storey to storey and no sky, snow or sunset in the gaps;
   - **programs:** `--perf` prints `renderer.info.programs` before entry, after `warmPrograms()` and 2 s into the pocket: no new program appears after the veil lifts.
4. **Exit:** `--js "__codemas.activity.end('button')"`. The player must stand at the exit pose in the reading room with the world visible again (print `player.pos`).
5. **HUD:** `node scripts/ui-shot.mjs --states none --js "__codemas.activity.start('float', {})"`, then the same with `--query "touch=1" --size 844x390`.
6. **Corridor:** `--js "[__codemas.rail.conflicts(6), __codemas.rail.heightDelta(14)]" --views none` for part 4 reports zero hits (or explained height deltas).
7. **Tests** (`npm test -- tests/tesseract/`): float integration bounds (soft bound about 100 m) at frame dt 1/30 and 1/120, the push animation as a pure function of time (positions at 0.32 s, landing and the rewind after 40 s), the pool's oldest-first early rewind, the book-key lookup against `books.ts`, note selection.
8. **Prompts:** `--js "__codemas.activity.promptAudit()"` in the reading room: the "Step behind the shelves" prompt and the `shelf` and `armchair` spots are listed and explained.

## Definition of done

- **P0:** the secret door, the pocket, the float, the thread home, local book pushes (24-book pool, rewind after 40 s), the static string lattice, warmed shaders on entry and exit, the exit at any moment (Esc and ×) back to the reading room, touch, presence.
- **Then P1:** synced pushes and membrane books, notes, plucked strings with pulses, the ghost.
- tsc passes, the budgets are met, and your report includes shots.

## Notes

- **Do not commit**; the lead commits, with plain messages and no Co-Authored-By or AI attribution.
- No servers, builds or git writes. Use absolute paths.
- Original design: no film names, quotes, characters or watch props in game.
