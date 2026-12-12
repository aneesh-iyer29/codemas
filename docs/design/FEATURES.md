# Codemas features: the build plan

Architect's plan for the eleven owner asks. It sits on top of the eight designs in this folder (fishing, sled, ski,
tesseract, train, springs, skyview, gingerbread), MASTER.md, UI.md and the "Owner change" sections of 02-mill,
08-lighthouse and 11-castle. Where this file and a design disagree, **this file wins**; each builder brief lists
every change to its design. Written 2026-12-08 and revised the same day after three critiques (engineering and
performance, player experience, integration). Launch is Day 1 at noon ET on 2026-12-14.

Contents: 0 rules for everyone, 1 decisions at a glance, 2 shared systems (the framework), 3 ownership,
4 waves, merge points and the Supabase go-live, 5 budgets and the global performance check, 6 test plan, 7 MVP cut
lines and kill switches, 8 changes from the designs, 9 owner questions, 10 risks.

---

## 0. Rules for every builder

1. **Preconditions (lead, before wave 1).**
   - All 14 world builders are finished, reviewed and committed. `git status` in the main checkout is clean.
   - perf-pass is merged. Today its HEAD (5b36e2a) is already an ancestor of main (7f4bfc5). Merge anything newer first.
   - The lead keeps one dev server running for everyone: `npm run dev -- --port 5199` in
     `<repo>`. Builders never start servers.
   - **The stale perf-pass dev server on port 5200 is stopped.** It serves the codemas-perf worktree, and
     `scripts/ui-shot.mjs` defaults to 5200. Until F4 moves that default to 5199, every ui-shot command passes
     `--base http://localhost:5199`.
   - The Supabase go-live track (§4.2) and the owner's photo request (§9 Q2) start now, alongside everything else.
2. **One shared checkout, disjoint files.**
   - Every builder works in the main checkout and edits only the files its brief lists.
   - Builders never run git commands that change anything: no commit, stash, checkout, reset or branch.
   - The lead commits each finished part with a plain imperative message and **never a Co-Authored-By or AI
     attribution line**. If a builder is ever told to commit, the same rule applies.
3. **Keep the app compiling.**
   - Edit in small steps that compile. Never leave a syntax error behind: the shared dev server serves everyone.
   - Type check only your own files: `npx tsc -p tsconfig.app.json 2>&1 | grep -E "<your paths>"`.
   - Never run `tsc -b` or `npm run build`. The lead runs the full build after every merge, in the separate wt-check
     worktree (§4.1).
   - Run tsc at checkpoints only, at most every 20 minutes. Six builders share 16 GB of RAM.
4. **Browsers are scarce.**
   - `scripts/shoot.mjs` has 2 machine-wide slots; `scripts/ui-shot.mjs` has 1. Run one command at a time.
   - Batch views into one invocation (`--views a,b,c`). Save `--census --calls` for checkpoints.
   - From F4 on, both tools first print the dev server's root folder and git HEAD. If it is not the main checkout,
     stop and tell the lead. A Vite reload during a capture (another builder saved a file) is retried once and
     printed as `reloaded mid-capture`; a second failure is a real one.
5. **Style.**
   - Storybook winter at golden hour: smooth low-poly, vertex colours, glow materials plus bloom.
   - No external assets, no downloads, no new npm dependencies.
   - Evoke films and books through original designs: no names, logos, likenesses or long quotes in game.
6. **Performance.**
   - One `useFrame` per feature, plus the framework's hooks. No per-frame allocations.
   - Instancing, distance culling and lazy chunks. Static art of roughly 60 draws or fewer per feature.
   - No shadow-casting clutter. **Zero new lights**: the POIs already have their one point light.
   - Groups that mount by distance are shader-warmed before they show (§2.14).
7. **Players.**
   - Keyboard plus mouse **and** touch.
   - Every activity can be left at any moment with Esc and with an on-screen × button.
   - Nothing may trap a player or block the daily puzzle flow.
   - **No travel or downhill ride is slower than walking** (WALK = 9 m/s): the ski glide home, the sled, the train
     (with its skip). Rides that are about the view or the climb (the chairlift, the geyser glide) are exempt, and
     every slow ride offers a skip.
   - **No key binding uses Ctrl or Meta.** Ctrl+W closes the tab on Windows and ChromeOS, and the page can't block it.
8. **Copy and colour.** UI.md applies: sentence case, no all caps, no middle dots, no emoji, `kbd` for keys, Liquid
   Glass classes. HUD progress lines and toasts use the accent (`--os-accent`); festive red, gold and green stay in
   the 3D world. No in-game copy ever says "placeholder".

---

## 1. Decisions at a glance

| Topic | Decision |
|---|---|
| Framework | One activity framework (`src/activity/*`, `src/ui/activity/*`) built first, alone. Twelve activity ids: `fish sled ski lift train float geyser soak lookout telescope build gallery` |
| Game mode | Store `mode` stays `'play'` during activities. A separate `useActivity` store holds the activity. Map, modal, menu and cinematic logic is untouched |
| Frame order and physics | `<Physics timeStep="vary" updatePriority={-2}>`: exactly one physics step per rendered frame, so walking, jumping and every motor no longer depend on the screen's refresh rate (today a 120 Hz screen halves walk speed and jump height). Explicit priorities: driver and Player −3, Physics −2, CameraDirector −1, everything else 0, EffectComposer 1 |
| Movement | Two models. `pose`: the capsule is parked and `player.pos` follows the activity. `motor`: the activity integrates its own motion and hands the character controller one displacement per frame (springs only) |
| Glider physics | **Not shared.** Sled uses a 1D course frame, ski a 3D surface and springs a KCC motor. Only small utilities are shared (`src/activity/motion.ts`) |
| Input surface | The canvas is the only input surface during activities. The HUD's full-screen "click to play" surface is not rendered while an activity runs or the touch layer is on, and `requestPlay()` never locks the pointer for a free-pointer activity |
| Presence | One `act` field `{k, ph, s, o, n, t0}` plus `vel`, `tp`, `pitch`, `warm` and `fx` on `PlayerState`. Moving activities (walk, ski, sled, geyser) send at up to 5 Hz; seated and static ones send on change plus a 2 s heartbeat. Supabase uses a private channel, and name tags come from the server, never from packets |
| Backend | A small kernel (`rpc`, kv, events, server time, error codes, `demo`). Each feature owns `src/features/<key>/api.ts` with Supabase and local halves. No feature methods on `Backend`. Fake players, names and board rows appear only in dev builds or with `?demo=1` |
| Supabase go-live | A lead-owned P0 track with dates: a scratch database on Dec 9, go/no-go on Dec 11 at 12:00 ET, production on Dec 12 (§4.2). Without it there is no real puzzle: the local backend has 3 demo questions and pins every visitor to Day 3 |
| Migrations | `0002_framework.sql`, then one file per feature: 0003 live edition, 0004 sled, 0007 gingerbread, 0008 lake, 0009 visits after launch, 0010 springs. New feature migrations take the next number after the newest applied one (never a lower number). 0001's `revoke … from anon` becomes `from public, anon` once, in wave 1. `seed.sql` is applied with 0001 |
| Rail | Wave 1 builds the pure rail modules and the terrain corridor (shape.ts, Forest, Ground, a scatter post-filter). **From F3 on the corridor terrain is permanent world, not behind a flag.** The wave-2 `rail` builder builds the static track, halts, crossings and bridges (also permanent once committed) and the running trains (behind `featureOn('rail')`). The `central` builder (wave 2, from rail's R1 and R2) builds Codemas Central, reworks the station and builds the ride (behind `featureOn('train')`) |
| Train travel | Skip to any halt, listed by its spoiler-free halt name. Pick a destination on the platform, so boarding and skipping are one action. "Skip the wait" fades straight there when the next train is more than 20 s away |
| Ski pad | Stays at 0 m: the ski design's fallback B, with a stronger virtual glide assist so the glide home never drops below walking speed |
| Springs chimney | Moves off the line to sector (u 262, v 46), world ≈ (−170.8, 203.9), about 18 m inside the ring |
| Gingerbread Lane | Moves inside the rail corridor (board edges at r ≤ 274.5) and clear of the bakery village. 8–10 plots |
| In-world text | One shared canvas text atlas (`src/lib/textAtlas.ts`) for name tags, badges, plates, halt boards and trail signs. drei `Text` stays only where a design keeps one or two |
| Feature mounting | `src/features/registry.ts` mounts each feature's lazy World and Hud in its own error boundary and Suspense. It never blocks "ready". Features never edit World.tsx or Hud.tsx. Dev builds mount every feature by default (`?feat=-key` turns one off); production follows `VITE_FEATURES` |
| Phones | The touch layer replaces the `DesktopOnly` fine-pointer gate behind `FEATURES.touch`, with a low quality tier. Production opens the gate only after one real mid-range phone holds 30 fps on low (owner question) |
| Cuts | Tesseract P2 (bookmarks, stacks); ski phase 2 (Eagle Jump, ambient skiers); springs crater spout (ghosts dev-only); skyview "your star"; sled carollers and carol; train ride log; castle rising pillars; gingerbread live building, Menu entry and remote turntables; all audio implementations (sound stays off; names are registered only) |

---

## 2. Shared systems (the `framework` builder, wave 1)

### 2.1 Layout

```
src/activity/            types.ts registry.ts store.ts driver.ts input.ts gestures.ts camera.ts motion.ts
                         transitions.ts standSpot.ts prompts.ts presence.ts env.ts colliders.ts hooks.ts dev.ts index.ts
src/ui/activity/         ActivityHud.tsx HudSlot.tsx Veil.tsx TouchControls.tsx activity.css
src/features/            registry.ts flags.ts types.ts   + a stub <key>/entry.ts for each feature (then owned by that feature)
src/lib/                 worldTime.ts kv.ts progress.ts settings.ts sfx.ts textAtlas.ts quality.ts   (+ edits)
src/world/rail/          route.ts timetable.ts stops.ts conflicts.ts   (pure data and maths, main bundle)
src/world/               GradeEffect.tsx EnvDriver.tsx LocalAvatar.tsx   (+ edits)
supabase/migrations/     0002_framework.sql   (+ the 0001 revoke fix)
tests/                   setup.mjs (Node module hooks) + framework tests (node --test, outside src so tsc ignores them)
```

**Feature code lives in `src/features/<key>/`.** Keys: `lake sled ski springs gingerbread rail train skyview tesseract
castle`. It also lives in the feature's own sector and POI files. This normalises the designs' mixed paths
(`src/world/activities`, `src/activities`, `src/world/sectors/ski/skiing`, `src/ui/ski`).

**Pure modules** are sims, rules and data. They import other project files only with explicit `.ts` extensions
(tsconfig has `allowImportingTsExtensions`) and use `import type` for types. They have no React and no runtime DOM.

**Tests and sims** run in Node 25 with `npm test` (`node --test --import ./tests/setup.mjs tests/`) and
`node --import ./tests/setup.mjs scripts/<x>-sim.mjs`. `tests/setup.mjs` resolves extensionless and folder imports
and gives src modules an `import.meta.env`, so tests may also import non-pure modules such as `shape.ts` and
`config.ts`. Nothing in a test renders React or touches WebGL.

### 2.2 Activity core (`src/activity/types.ts`, `registry.ts`, `store.ts`, `driver.ts`)

```ts
export type ActivityId = 'fish' | 'sled' | 'ski' | 'lift' | 'train' | 'float' | 'geyser' | 'soak' | 'lookout' | 'telescope' | 'build' | 'gallery'   // plus a dev-only 'test' id for the framework's own checks
export type FeatureKey = 'lake' | 'sled' | 'ski' | 'springs' | 'gingerbread' | 'rail' | 'train' | 'skyview' | 'tesseract' | 'castle'
export type ExitReason = 'button' | 'escape' | 'done' | 'replaced' | 'modal' | 'map' | 'menu' | 'unlock' | 'hidden'
  | 'cinematic' | 'phase' | 'signout' | 'teleport' | 'error' | 'idle' | 'dev'
export type Interrupt = 'menu' | 'map' | 'modal' | 'hidden' | 'unlock'
export type Policy = 'exit' | 'pause' | 'continue'
export type TouchLayout = 'none' | 'walk' | 'look' | 'stick' | 'halves' | 'gestures'
export type AvatarPose = 'stand' | 'walk' | 'sit' | 'ski' | 'sled' | 'float' | 'soak' | 'feet' | 'ride' | 'glide' | 'fold' | 'lean' | 'recline'

/** Static, cheap, registered at boot from the feature's entry.ts (main bundle). */
export interface ActivityDef<P = unknown> {
  id: ActivityId
  feature: FeatureKey
  title: string                        // capsule title, sentence case: 'Fishing', 'On the chairlift'
  exitLabel: string                    // × aria-label and tooltip: 'Stop fishing' → tooltip 'Stop fishing (Esc)'
  badge?: string                       // second line on remote name tags: 'Fishing'
  glyph?: React.ComponentType<{ size?: number }>
  movement: 'pose' | 'motor'
  pointer: 'free' | 'lock' | 'keep'    // free: release pointer lock on enter; lock: request it (desktop only); keep: leave as is
  presence: 'move' | 'event'           // move: up to 5 Hz while moving; event: on change plus the 2 s heartbeat (2.9)
  policy?: Partial<Record<Interrupt, Policy>>   // default 'exit' for every interrupt
  touch: TouchLayout
  touchButtons?: { id: string; label: string; glyph?: React.ComponentType<{ size?: number }>; hold?: boolean }[]
  crosshair?: boolean                  // default false
  allowPrompts?: (it: Interactable) => boolean  // default: no world prompts while active
  allowDiscovery?: boolean             // default false
  hidesGifts?: boolean                 // unfound gifts are not drawn while active (lookout, telescope)
  keys?: string[]                      // extra KeyboardEvent.code values the activity consumes, e.g. ['Tab'] (2.4)
  blockKeys?: string[]                 // KeyboardEvent.code values swallowed while active, e.g. ['KeyM', 'KeyL']
  load: () => Promise<{ default: ActivityModule<P> }>
}

/** The lazy part. Every method is optional except enter, update and exit. */
export interface ActivityModule<P = unknown> {
  enter(ctx: ActivityCtx<P>): void | Promise<void>
  update(ctx: ActivityCtx<P>, dt: number, input: Readonly<ActivityInput>): void   // dt ≤ 1/15 s; not called while paused
  pose?(out: PoseOut): void                      // movement 'pose': body pose (eye-height convention, see 2.9)
  motor?(m: MotorFrame): void                    // movement 'motor': see MotorFrame below
  camera?(out: CameraOut, dt: number): boolean   // false → the normal first-person camera
  late?(camera: THREE.PerspectiveCamera): void   // after the camera's matrices are final: project DOM labels here
  presence?(out: ActPresence): void              // filled at send time (2.9)
  requestExit?(reason: 'escape'): boolean        // return false to consume one Esc (close a sheet, pause). Only Esc can be vetoed
  pause?(paused: boolean): void
  exit(reason: ExitReason): void                 // idempotent, never throws, never loses drafts
  exitPose?(): { pos: THREE.Vector3; yaw: number; pitch?: number } | null   // validated by findStandSpot
  Hud?: React.ComponentType<{ ctx: ActivityCtx<P> }>     // DOM, rendered inside the HUD shell (2.6)
  World?: React.ComponentType<{ ctx: ActivityCtx<P> }>   // in-canvas extras while active, inside Physics
}

/** springs.md §9's MotorFrame, adapted to one physics step per frame (the collider's pose only updates inside the
 *  step, so the controller can't be sub-stepped within a frame). */
export interface MotorFrame {
  dt: number                 // this frame's dt, ≤ 1/15 s. Sub-step your own integrator; the controller runs once per frame
  now: number                // worldNow()
  input: Readonly<ActivityInput>
  feet: THREE.Vector3        // capsule bottom after the last step (read only)
  vel: THREE.Vector3         // persistent velocity in m/s, owned by the activity; the driver adds no gravity in motor mode
  grounded: boolean          // after the last slide
  hitCeiling: boolean
  slide(disp?: THREE.Vector3): void   // one collide-and-slide per frame, by disp (default vel·dt); no ground snap while rising
  hold(): void               // stay put this frame
  place(x: number, y: number, z: number): void   // set the feet without collision; applied at the top of the next tick
  eye: THREE.Vector3 | null  // set to override the eye (camera, presence and prompts use it); null = capsule eye
}

export interface ActivityCtx<P = unknown> {
  readonly id: ActivityId
  readonly params: P
  readonly since: number               // performance.now() at enter
  readonly paused: boolean
  setHud(patch: HudPatch): void        // on state changes only, never per frame
  setRing(v: number | null): void      // hint and touch action-button ring, 0..1: a CSS variable written through a ref, no store update
  end(reason?: ExitReason): void       // default 'done'
  transition(spec: TransitionSpec): Promise<void>
  teleport(pos: THREE.Vector3, yaw: number, pitch?: number): void   // queued to the top of the next tick (2.8); snaps the camera, bumps presence tp
                                       // ignored once this run's exit is queued, and dropped if still queued when it exits (Dec 10):
                                       // to move and leave, return the spot from exitPose (or teleport from inside exit())
}

// registry.ts
export function registerActivity<P>(def: ActivityDef<P>): () => void
export function activityDef(id: ActivityId): ActivityDef | undefined
export function prefetchActivity(id: ActivityId): Promise<void>     // warms def.load()

// store.ts (zustand, separate from useGame)
export interface ActivityState {
  current: { id: ActivityId; params: unknown; since: number; phase: 'loading' | 'active' | 'exiting'; paused: boolean } | null
  hud: HudPatch
}
export const useActivity: UseBoundStore<StoreApi<ActivityState>>
export function startActivity<P>(id: ActivityId, params: P): Promise<boolean>
export function endActivity(reason?: ExitReason): void
export function activeId(): ActivityId | null          // cheap, for per-frame code
```

**Lifecycle.**
- **Start.** `startActivity` returns false and does nothing when any of these hold:
  - phase is not ready, `worldReady` is false or mode is not `'play'`;
  - a modal is open, or `recovering` or `growing` is set;
  - the feature's kill switch is off.
- Starting while another activity runs ends the old one with `'replaced'`.
- **Pending prompt.** While `def.load()` resolves, the prompt that started it shows its `pending` state. After 8 s, or on a failed load, the start is abandoned with toast "That needs a moment" / "Try again in a bit."
- **Forced exits** (no veto; `exit(reason)` then end):
  - mode becomes `'cinematic'`, or `recovering` is set;
  - phase leaves ready (`'phase'`), the user signs out (`'signout'`) or the user changes;
  - an error in the feature's boundary (`'error'`);
  - `teleportPlayer` from outside the activity (`'teleport'`);
  - the dev `end()` (`'dev'`).
- **Interrupts** follow `def.policy`:
  - **menu**, **map** and **modal** come from the existing UI;
  - **hidden** is `visibilitychange`;
  - **unlock** is pointer lock lost while `pointer: 'lock'` or `'keep'` had it.
  - `'exit'` ends the activity. `'pause'` calls `pause(true)`, freezes update, holds pose and camera, and shows the paused sheet (2.6). `'continue'` keeps updating and removes input only (the menu, map or modal has the keyboard).
  - The map always shows the overworld from above. A paused activity resumes on its own when the menu or map closes; the paused sheet offers Resume and Leave.
- **Exit** is queued and applied at the top of the next driver tick, with the same steps for every reason:
  - call `exit(reason)`;
  - take `exitPose()`, else the parked capsule position, and validate it with `findStandSpot`. Fallbacks are the POI plaza centre, then SPAWN;
  - teleport the body there (2.8's queued teleport), re-enable the collider, set vy to 0;
  - blend the camera back to first person over 0.6 s, or snap if the exit used a fade;
  - clear the HUD and the presence `act`.
  - Feature state such as drafts is never discarded.

**Frame order** (`driver.ts`; explicit priorities, no extra `useFrame`).
- R3F runs `useFrame`s by priority, and equal priorities in mount order, which today depends on whether sign-in
  finished before the scene mounted. So every framework hook sets its priority:
  1. **−3, Player.tsx.** It calls `activityTick(dt)` at the top of its frame: apply queued teleports and exits, build
     `ActivityInput`, call `update`, then either `pose` (→ `player.pos`, `yaw` and `pitch`, with the capsule parked and
     its collider disabled) or `motor` (one `computeColliderMovement` and one `setNextKinematicTranslation`). With no
     activity, Player walks as today, one controller move per frame, and calls `resolvePrompt()` (2.7).
  2. **−2, `<Physics timeStep="vary" updatePriority={-2}>`.** One world step with this frame's dt (rapier clamps it at
     0.5 s; Player clamps its own integration at 1/15 s). Nothing in the world is dynamic, so a variable step costs no
     determinism.
  3. **−1, CameraDirector.** It steps the env (2.10), runs the `'activity'` key (`activityCamera(out, dt)`), writes fog
     and background, updates the camera's matrices, then calls the active module's `late(camera)`.
  4. **−0.5, Players.tsx** (Dec 10). Presence send, remotes resolved and drawn, and their anchors placed (`visible`
     false beyond 160 m), so every feature frame sees this frame's remote poses and anchors, whatever the mount order.
  5. **0**: everything else, including feature `useFrame`s. **1**: EffectComposer renders.
- Players.tsx sends presence on its own schedule (2.9) and calls `activityPresence(out)` at send time.
- Dev: `?fps=30|60|120` drives the frame loop at exactly that rate (Canvas `frameloop="never"` plus `advance()` on a
  timer), so refresh-rate behaviour can be checked on any machine.

### 2.3 Activity table (policies are binding)

| id | Feature | Movement | Pointer | menu / map / modal | hidden | unlock | Presence | Touch | Exit label | Badge | Remote pose |
|---|---|---|---|---|---|---|---|---|---|---|---|
| fish | lake | pose (seat) | lock | exit | exit | exit | event | stick (hold action) | Stop fishing | Fishing | sit + rod |
| sled | sled | pose | free | pause | pause | – | move | halves | Leave the run | Sledding | sled + lean |
| ski | ski | pose | keep | pause | pause | pause | move | stick + Hop | Take off your skis | Skiing | ski + lean/crouch |
| lift | ski | pose | free | continue | continue | – | event | none (+ Skip button) | Get off | On the chairlift | sit (chair) |
| train | train | pose | free | continue | continue | – | event | look | Get off (the × takes you to this or the next platform) | On the train | sit / stand |
| float | tesseract | pose | lock | pause | pause | pause | event | stick + Up/Down | Step out | Behind the shelves | float |
| geyser | springs | **motor** | keep | continue | continue | continue | move | stick + Fold | Land | Gliding | ride / glide / fold (the hop phase uses ride) |
| soak | springs | pose | keep | continue | continue | continue | event | look | Get out | Soaking | soak |
| lookout | skyview | pose (fixed) | lock (touch: drag) | exit | exit | exit | event | look (+ pinch zoom) | Step back | At the spyglass | lean |
| telescope | skyview | pose | lock (touch: drag) | exit | exit | exit | event | look | Get up | Stargazing | recline / lean |
| build | gingerbread | pose (stand spot) | free | exit | exit | – | event | gestures | Leave the decorating table | Decorating | stand |
| gallery | gingerbread | pose | free | exit | exit | – | event | gestures | Leave the gallery | Browsing houses | stand |

- `hidesGifts: true` on lookout and telescope. `keys: ['Tab']` on lookout (label cycling).
- **Esc chain** (App.tsx): menu open → close it; modal → close it; map → close it.
- After that, with an activity active: `requestExit('escape')` may veto once (close a sheet, sled pause); otherwise end with `'escape'`.
- Only after all of that, while playing with the mouse free, does Esc open the menu (the existing 400 ms `unlockedAt` guard stays).
- With the pointer locked, the browser's Esc releases the lock and the `unlock` policy applies; the next Esc reaches the chain. For fish, lookout and telescope that first Esc already ends the activity.
- **The × is always visible and always works.** It ends immediately with `'button'` and may use a fade of 600 ms or less.
- **Gentle endings.** Springs' gentler "Land" and the sled's "Back to the top" are separate HUD actions, never the ×.

### 2.4 Input, touch and gestures (`input.ts`, `gestures.ts`, `src/ui/activity/TouchControls.tsx`)

```ts
export interface ActivityInput {           // one shared object, rebuilt each frame, never reallocated
  moveX: number; moveY: number             // −1..1: A/D, W/S, arrows, touch stick (x right, y forward)
  lookDX: number; lookDY: number           // radians this frame: locked mouse ×0.0022, touch or free-mouse drag on the canvas ×0.005, arrows with no move use
  zoom: number                             // log-zoom delta: wheel, pinch, +/−
  primary: boolean; primaryPressed: boolean        // Space, the touch action button, left button while the pointer is locked
  secondary: boolean; secondaryPressed: boolean    // E, the touch secondary button
  boost: boolean; brake: boolean; crouch: boolean  // Shift; S/Down; C (read only by activities that want a crouch)
  cyclePressed: boolean; confirmPressed: boolean   // V; Enter
  buttons: Record<string, boolean>         // def.touchButtons and mapped keys, held state
  pressed: Record<string, boolean>         // edge-triggered since the last frame
  tap: { x: number; y: number } | null     // a canvas tap or click this frame (free pointer)
  touch: boolean                           // the last input came from touch
  pointerLocked: boolean
}
export const input: Readonly<ActivityInput>   // that object, rebuilt at the top of Player's tick every frame, also while walking (the springs vent hold reads it)
export function scriptInput(patch: Partial<ActivityInput> | null): void   // bots, tests and __codemas.activity.input; with no activity it drives the walker (moveX/Y, primary = jump, boost = run); touch: true routes moveX/Y through the touch walk mapping; pointerLocked: true makes real canvas mouse buttons count as locked (headless browsers may refuse the lock)
```

- **No Ctrl or Meta bindings**, in the framework or any activity; a framework test fails on them. C is crouch only in
  activities that read it. V is the cycle and camera key.
- **Keys while active.** Esc goes to the chain, and `def.blockKeys` are swallowed. While an activity is active and no
  text field has focus, App.tsx hands Space, Enter, Shift, the arrows and `def.keys` to the driver and calls
  `preventDefault` on them, so a focused HUD button never fires from Enter or Space. Tab reaches the activity only
  when `def.keys` lists it (the lookout cycles labels with it, pointer locked or not); otherwise Tab behaves as today.
  Every other key reaches the activity. M and L open the map and leaderboard, which then counts as an interrupt. A
  focused text field keeps its keys (App.tsx's `typing()` rule).
- **Mouse.** While an activity is active, mouse movement goes to `input.lookDX/DY`, not `player.yaw`. With a free
  pointer, looking is a drag on the canvas (train, lift) and a click is `input.tap`.
- **One input surface.** During activities, and whenever the touch layer is on, pointer events reach the canvas:
  - Hud.tsx doesn't render `.play-surface` or "Click to play" then;
  - `requestPlay()` does nothing while the active def's pointer is `'free'` (or `'keep'` with the pointer free);
  - closing the map (M, the map's close button, the Menu's map row) goes through `resumePointer()`: with an activity
    it locks only for `'lock'`, or for `'keep'` when the pointer was locked as the map opened; with none it is
    today's `requestPlay()`.
  - an activity with `pointer: 'lock'` whose lock request is refused (the browser's short cool-down after an Esc
    unlock) keeps running with the pointer free: keys still work, and the first canvas click requests the lock.
- **Touch layer.** On when `matchMedia('(pointer: coarse)')` matches, with `?touch=1|0` to force it.
  - **walk** (the default when no activity runs):
    - a dynamic stick on the left half: 132 px base, 56 px knob, dead zone 0.12. Deflection 0.12–1.0 maps linearly to 0–WALK; there is no auto-run;
    - a latching **Run** button (56 px, above the jump button) switches the stick's top speed to RUN; it releases after 1.5 s without stick input;
    - drag on the right half to look;
    - a 64 px jump button;
    - the prompt capsule becomes a button: tap to act.
  - **stick:** the walk stick, right-side look and an 84 px action button with a progress ring (`setRing`), plus `touchButtons` (44 px or larger).
  - **halves:** holding the left or right half of the screen steers; both halves brake. The action button is the push or kick.
  - **look:** drag to look and pinch to zoom.
  - **gestures:** everything goes to `canvasGestures`.
  - **none:** the canvas does nothing.
  - Everything respects safe-area insets. `touch-action: none` applies on the canvas while the layer is on.
  - **Phone layout.** With the layer on, the prompt, the hint and the cinematic caption sit above the controls
    (bottom at least 200 px plus the safe area), may wrap to two lines and are at most `calc(100vw − 32px)` wide
    (index.css). Checked at 390×844 and 844×390 with the stick and the action button showing.
- **Gestures**, for gingerbread and lookout aim:

```ts
export type Gesture = { type: 'tap' | 'dragstart' | 'drag' | 'dragend' | 'longpress' | 'pinch' | 'wheel' | 'twodrag';
  x: number; y: number; dx: number; dy: number; scale: number; pointerType: 'mouse' | 'touch' | 'pen'; button: number; alt: boolean; shift: boolean }
export const canvasGestures: {
  on(cb: (g: Gesture) => void): () => void
  screenRay(x: number, y: number, out: THREE.Ray): THREE.Ray
}
```
  - Pointer Events on the canvas element only, so presses on HUD DOM never arrive (the one-input-surface rule above makes sure the canvas gets them).
  - Under 6 px of movement is a tap. A long press is 400 ms.

### 2.5 Camera (`camera.ts`; `CameraDirector.tsx` edits)

```ts
export interface CameraOut {
  pos: THREE.Vector3; quat: THREE.Quaternion; fov: number   // pre-filled with the current camera
  near: number            // default 0.1
  fogScale: number        // default 1: one factor in the fog product (2.10)
  blend: number           // seconds to blend in when the rig first takes over (default 1.1, the existing cubic); 0 = snap
  showSelf: boolean       // draw the local player's avatar at the pose (third-person rigs)
}
export function aim(out: CameraOut, eye: THREE.Vector3, target: THREE.Vector3, roll?: number): void
```

- During the blend-in, CameraDirector eases from the current camera with the existing cubic. **Once the blend is
  done it applies `pos`, `quat`, `fov` and `near` verbatim**, with no fov lerp, so rig zooms and label maths stay exact.
  Its own fov lerp applies only to its own modes. `updateProjectionMatrix` runs only when fov or near change.
- CameraDirector is the only writer of `scene.fog` and `scene.background` (2.10).
- The `__codemas.cam` dev pin still overrides everything.
- `LocalAvatar.tsx` draws your own avatar (the rebuilt parts, 2.9) with the current `PoseOut` while `showSelf` is set. It casts a shadow only within the sun box.

### 2.6 The glass activity HUD (`src/ui/activity/*`, mounted by Hud.tsx)

Everything uses UI.md classes and tokens (`.lg .lg-thick .lg-sheen .lg-lens` with `.lg-capsule`, `.lg-panel` or `.lg-window`; `--text*`, `--accent-strong`, `--r-panel`, `--ease-panel`).

- **Mounting.** `ActivityHud` mounts from Hud.tsx as a sibling of `.hud`, outside its `inert` wrapper, so its live
  regions still announce during locked activities (lookout, float, fish). While the pointer is locked its buttons
  take `tabindex="-1"`, so no key reaches them. Slots render inside a `pointer-events: none` wrapper; each control
  opts in with `pointer-events: auto`. The `layer` slot never takes pointer events unless a feature asks.
- **Capsule** (always, while active): top-left, 16 px from the top and left edges (plus the safe area), 44 px tall (48 px on touch).
  - It holds the glyph, the title, a muted `detail`, `chips` (tones plain, gold, green, warn) and a 2 px `progress` line in the accent colour under the capsule.
  - It ends with the `.close-btn` × (44 px hit area, aria-label `exitLabel`, tooltip "{exitLabel} (Esc)").
  - It may expand into a 288 px `.lg-panel` card under the same anchor (train ride card).
- **Hint**: the bottom-centre prompt slot (`.prompt`, bottom 92 px; above the controls on touch, 2.4). Its shape is `{text, key?, ring?, status?}`; `status` has no key ("Next train in 1:12"). It replaces the world prompt while active.
- **Card host** `.act-card`: bottom-centre at bottom 144 px, at most 360 px wide (fish meter and card, springs book card, sled finish card).
- **Paused sheet**: a centred `.lg-window` with a title, an optional body, [Resume] (primary) and [Leave].
- **Panel host**: `right` (top 60, right 16, bottom 16, like the map panel) or `center`.
- **Layer**: a full-screen overlay under the controls (eyepiece mask, spray, warm glow). Pointer events are off unless asked for.
- **Veil**: a full-screen colour fade above the canvas and below the HUD, with an optional `.cinematic-caption` (`Veil.tsx`, used by transitions).
- **Touch controls**: bottom-left stick, bottom-right action cluster.
- **Unchanged**: the menu button stays top-right, toasts stay top-centre and the crosshair shows only if `def.crosshair`. "Click to play" and the play surface are not rendered while active (2.4).
- **API**:

```ts
export interface HudPatch {
  detail?: string | null
  chips?: { id: string; text: string; tone?: 'plain' | 'gold' | 'green' | 'warn' }[]
  progress?: number | null
  hint?: { text: string; key?: string; ring?: boolean; status?: boolean } | null   // ring: show it; its value comes from ctx.setRing
  ring?: boolean                        // show the touch action button's ring
  expanded?: boolean                    // capsule → card
  paused?: { title: string; body?: string } | null
}
export function HudSlot(p: { name: 'card' | 'card-expanded' | 'rail' | 'dock' | 'panel-right' | 'panel-center' | 'layer'; children: React.ReactNode }): JSX.Element  // portal
```

- **Accessibility.**
  - On entry with a free pointer, focus moves to the capsule itself (`tabindex="-1"`, labelled with the title), never to the ×, which is next in Tab order. On exit it returns to the canvas. There is never a focus trap.
  - `.hud` keeps its `inert`-while-locked rule; the activity shell sits outside it (above).
  - Reduced motion: no shake, fades of 150 ms or less, no idle spins. Reduced transparency and more contrast use the existing token overrides.
  - A feature's live region goes in its own Hud.

### 2.7 Prompt system (`prompts.ts`; `src/lib/runtime.ts` and `store.ts` edits)

```ts
export type PromptLabel = string | { text: string; key?: string; disabled?: boolean; ring?: boolean; pending?: boolean } | null
export type Interactable = {
  id: string; pos: THREE.Vector3; radius: number
  reach?: 'band' | 'sphere'         // band (default): horizontal distance ≤ radius and pos.y inside the band; sphere: today's 3D distance from the eye
  band?: [number, number]           // band limits from the player's feet, default [−0.5, 2.2] m: no prompts through floors
  priority?: number                 // unfound gifts and presents 10; features 0 (the default); a found gift's Reopen −1
  modes?: (ActivityId | 'world')[]  // default ['world']: live only with no activity
  when?: () => boolean              // cheap gate
  label: () => PromptLabel          // existing string labels keep working
  action: () => void                // E, or a tap on the touch prompt
}
export function registerInteractable(i: Interactable): () => void    // unchanged signature, extended type
export function resolvePrompt(): void                                 // called from Player; allocation-free
export function registerSpotReach(poi: string, fn: (spotId: string, local: THREE.Vector3) => boolean): () => void   // a POI's own wall test
export function spotReach(poi: string, spotId: string, local: THREE.Vector3): boolean                              // true when none is registered
export function promptAudit(): { interactable: string; spot: string; distance: number }[]                        // dev: feature prompts near hiding spots
export function setPromptRing(v: number | null): void   // the world prompt's ring, 0..1, while no activity runs (geyser countdown, vent hold); the same CSS variable as ctx.setRing
```

- **Resolution:** among candidates in reach whose `modes` match, `when()` holds and `label()` is not null: highest priority first, then nearest.
- `useGame.prompt` becomes `{ id, label, key?, ring?, disabled?, pending? }`. Hud shows `<kbd>{key ?? 'E'}</kbd>`; on touch the capsule is a `<button>`. Ring values come through `setRing`, never the store.
- **Gifts.** HiddenGifts keeps today's 3D sphere (`reach: 'sphere'`, radius 3.4 m), so validated spots keep working, and adds `when: () => spotReach(poi, spotId, local)`.
  - An **unfound** gift has priority 10.
  - A **found but unsolved** gift ("Reopen the Day N question") drops to priority −1 and radius 1.5 m, so it never hides a feature prompt for the days it can stay unsolved. The day's present under the tree also reopens the question ("Open the question").
  - Presents keep priority 10.
- **Spot reach.** A POI registers its wall test at module load, for example Mill.tsx calls `registerSpotReach('mill', (id, local) => …)`. No edit to `places/index.ts` is needed.
- **Audit.** `promptAudit()` lists every feature interactable within its radius + 1 m of any hiding spot. Builders run it for their POI; the lead runs it for all of them in wave 4.
- **Gift visibility.** HiddenGifts draws an unfound locked gift only within 90 m (horizontal) of the player, fading out from 70 m, and draws none while the active def has `hidesGifts`. That stops the lookout, the telescope, the castle pillars and the tree top from revealing gifts, and saves draws. It also exports `forEachUnsolvedHide(cb)`, so the lake pile can keep clear of tree-relative hides.

### 2.8 Transitions, teleports and stand spots (`transitions.ts`, `standSpot.ts`, `hooks.ts`)

```ts
export interface TransitionSpec { out: number; hold: number; in: number; color?: string; caption?: string; mid?: () => void | Promise<void> }
export function runTransition(spec: TransitionSpec): Promise<void>   // reduced motion: 150 ms crossfades, same mid
export function teleportPlayer(pos: THREE.Vector3, yaw: number, o?: { pitch?: number; validate?: boolean }): boolean   // queued
export function fadeTeleport(pos: THREE.Vector3, yaw: number, o?: { color?: string; ms?: number }): Promise<boolean>  // ≤ 600 ms
export function findStandSpot(near: THREE.Vector3 | THREE.Vector3[], o?: { radius?: number; maxSlope?: number; facing?: number }): THREE.Vector3 | null
export function registerSoftBlocker(test: (x: number, z: number) => boolean): () => void           // water, ice, rail bed
export function registerMovingBlockers(fill: (out: { x: number; z: number; hx: number; hz: number; yaw: number }[]) => number): () => void
export function registerFallHook(fn: (s: { vy: number; feet: THREE.Vector3; clearance: number }) => boolean): () => void
export function warmPrograms(): Promise<void>   // renderer.compileAsync(scene, camera): await it inside a fade's hold
```

- **Queued teleports and exits.** DOM handlers (the ×, Esc, a fade's midpoint) never move bodies directly, because collider poses only update inside the physics step. The driver applies the queue at the top of its tick: `setTranslation` and `setNextKinematicTranslation` to the same point, vy 0, the collider re-enabled, the controller skipped for that frame, the camera snapped.
- `findStandSpot` uses a capsule shape query (r 0.38, half-height 0.5) per candidate that excludes the player's own collider, on a slope under 30°, outside soft blockers. Candidates are the given points, then a spiral out to `radius` (default 6 m).
- Moving blockers (trains) push a walking player out through the character controller. They only run within 15 m of the track.
- **`launchPlayer` is gone.** The walker rebuilds horizontal motion from the keys every frame and uses g = 26, so it can't carry a vent hop; the springs vent hops are a phase of the geyser motor instead.
- `LOCK_SPAWN`: while it is on and `now()` is before LAUNCH, `teleportPlayer` refuses destinations outside the spawn town. This covers the train, Skip the wait and fade teleports.

### 2.9 Presence (`presence.ts`; `types.ts`, `backend.ts`, `Players.tsx` and `Avatar.tsx` edits)

```ts
// types.ts: PlayerState gains
pitch?: number
act?: ActPresence | null          // { k: ActivityId; ph?: number; s?: number; o?: string; n?: number[]; t0?: number }
vel?: [number, number, number]    // m/s, for dead reckoning
tp?: number                       // increments on teleports: remotes snap instead of lerping
warm?: number                     // springs "toasty": whole seconds left (0–255), never a timestamp
fx?: { k: string; t0: number } | null   // one-shot effects (castle peak)
// WorldLink gains
emit(name: string, payload: unknown): void
onEvent(cb: (name: string, payload: unknown, from: string) => void): () => void

// presence.ts
export interface PoseOut { pos: THREE.Vector3; yaw: number; pitch: number; pose: AvatarPose; lean: number; crouch: number; vel: THREE.Vector3; prop: string | null }
export interface RemotePose { pos: THREE.Vector3; yaw: number; pitch: number; pose: AvatarPose; lean: number; crouch: number; headYaw: number; hide: boolean; prop: string | null }
export interface PresenceView { pose(r: Readonly<Remote>, out: RemotePose, dt: number): void; badge?(r: Readonly<Remote>): string | null }
export function registerPresenceView(k: ActivityId, v: PresenceView): () => void
export function remoteAnchor(id: string): THREE.Object3D | null     // follows each remote's avatar root, for feature props
export function forEachRemote(cb: (id: string, pose: Readonly<RemotePose>, r: Readonly<Remote>) => void): void
export function injectRemote(s: PlayerState): void                  // demo bots: ids 'bot:…' or 'ghost:…' (kernel.demo only)
export function removeRemote(id: string): void
export function sendActivityEvent(name: string, payload: unknown): void   // ≤ 1 KB; 1/s per name (setEventRate up to 4/s)
export function onActivityEvent(name: string, cb: (payload: unknown, from: string) => void): () => void
export function setEventRate(name: string, perSecond: number): void
export function setPresenceFx(k: string): void   // sends fx {k, t0: worldNow()} at once and repeats it for 2 s (castle peak)
```

- **Positions.** `PoseOut.pos` uses the existing `player.pos` convention: avatar root + 1.6 m. Each `AvatarPose` documents its contact points in `Avatar.tsx` (for example, sit puts the seat 0.45 m above the root).
- **Sending** (Players.tsx).
  - **move** (walking with no activity, and activities with `presence: 'move'`): at most 5 Hz, and only when the player moved more than 5 cm or turned more than 0.01 rad since the last packet.
  - **event** (every other activity): when `act` changes (aim changes at most 1 Hz).
  - Both: a 2 s heartbeat, plus an **immediate** packet when `act`, the pose, `fx` or `tp` change. They are part of the dedup key; today's key is only position and yaw, so a seated phase change or a castle `fx` would wait for the heartbeat.
  - Remote views of event activities rebuild positions from `act` (train and lift from `worldSec()`, seats from `s`), so nothing streams while seated.
- **Wire.** Positions in centimetres, yaw and pitch to 0.01 rad, `vel` to 0.1 m/s, `t` from `worldNow()`, absent fields omitted. Username and avatar travel once: in the channel's presence metadata (Supabase) or on join and every 10 s (local). A typical packet is 160 bytes of JSON or less; the two-tab check prints the measured size and messages per second.
- **Trust** (Supabase).
  - The `world` channel is private (`config: { private: true }`). 0002 adds RLS policies on `realtime.messages` so only authenticated users can join, send and receive on topic `world`, and go-live turns off public Realtime access.
  - Name tags come from an id → username cache filled by the `profile_names(ids)` RPC (0002), never from packets. Names in profiles already pass `enforce_clean_username` and `banned_terms` (seed).
  - Receivers clamp and validate every field: finite numbers, |x| and |z| ≤ 900, y in [−450, 400] (the tesseract pocket sits at y −400), known activity ids, strings of 32 characters or fewer, arrays of 8 numbers or fewer. A sender above 12 messages per second is ignored for 10 s.
  - Residual risk: broadcast carries no verified sender, so a signed-in griefer could still move a fake avatar under someone else's id (risk 5).
- **Rendering remotes.** Players.tsx is rewritten:
  - one `useFrame` for all remotes, with no React state per frame and no allocations;
  - registered views or the default walk view, with dead reckoning (`vel`, at most 0.25 s) and a snap on `tp`;
  - a 0.3 s fade when `act` changes;
  - full detail for the nearest 16 within 40 m, a single merged low-poly figure beyond 40 m, nothing beyond 160 m;
  - every name tag and badge in one instanced text-atlas draw, replacing drei `Text`.
- **Avatar.** `AvatarModel` (today about 19 meshes, each with its own material, about 10 of them casting shadows) is rebuilt into at most 6 rigid parts: torso with scarf, head with hat (one part per hat style), two arms, two legs. Parts are merged with vertex colours and share one material.
  - Remotes draw as instanced parts, one InstancedMesh per part type, with per-instance colours: 10 draws or fewer for every remote together. Two instance sets keep shadows to remotes within 30 m.
  - Pose, lean, crouch, headYaw and hideHat drive part matrices. Prop anchors (hands, feet, seat) stay.
  - LocalAvatar uses the same parts.
  - Fallback if instancing slips: per-avatar merged meshes, 5 draws each, shared materials.
- **Props.** Features draw them on `remoteAnchor`s: sled, skis, rod, parasol, towel.
- **Bots and demo players.** `bot:` and `ghost:` ids never count toward `remoteCount`. They exist only when `kernel.demo` is true (dev builds or `?demo=1`); `?bots=0` turns them off there.
- **Events.** Supabase uses broadcast event `'act'` on the same private `world` channel. Local mode uses `codemas-world` messages `{type: 'act', n, p, f}`. Receivers validate payloads.
- **Interest management** (P1, only if the load test in §4.2 needs it): per-ring-sector channels.

### 2.10 Environment, world services and quality (`env.ts`, `EnvDriver.tsx`, `GradeEffect.tsx`, `colliders.ts`, `quality.ts`)

```ts
export interface EnvPatch {
  hideWorld?: boolean          // the 'overworld' group goes invisible; colliders stay
  night?: number               // 0..1: hemi ×0.25, sun ×0.12 tinted #a8b8ff, env ×0.3, fog/background #1a2142, density ×0.8 at 1.
                               // The Sky dome isn't touched: night activities draw their own dome (skyview's NightSky)
  fogColor?: string; fogDensity?: number; background?: string   // base values; CameraDirector multiplies the density (below)
  snow?: number                // multiplies snowfall
  stars?: boolean              // drei Stars in Sky.tsx
  lodScale?: number            // multiplies Detail ranges (kit.tsx), capped at 4
  hemi?: number; sun?: number; envMap?: number
  grade?: { saturation?: number; keepRed?: number; hue?: number; warmth?: number; contrast?: number } | null
                               // saturation 1 = today's look, 0 = grey, up to 1.5 boosts past today (the sled's flood); keepRed 0..1 keeps reds saturated. P0: saturation, keepRed. P1: the rest
  forestLod?: { near?: number; mid?: number; shadowReach?: number } | null
  treeFade?: number            // P1: 0..1 dithers the tree's camera-facing half (the lookout aiming past the tree)
}
export function pushEnv(owner: string, patch: EnvPatch, blendSec?: number): void
export function popEnv(owner: string, blendSec?: number): void
// colliders.ts
export function tagCollider(handle: number, tag: string): void        // 'ground' | 'rideable' | 'water' | 'ice' | feature tags
export function colliderTag(handle: number): string | undefined
// quality.ts
export function quality(): 'high' | 'low'
export function onQuality(cb: (q: 'high' | 'low') => void): () => void
```

- **The overworld group** (World.tsx) wraps Ground, Forest, Sectors, Pois, Center, Spawn, Details, Tree, BranchPath, Presents, Mountains, **Sky (the dome and its Stars) and Snow**. HiddenGifts, Players, LocalAvatar, the feature groups and EnvDriver stay outside it.
  - Hiding it also hides the POI point lights, which changes three's light count and so the shader variants of everything still drawn. Activities that hide it await `warmPrograms()` inside their fade, so the variants compile before the veil lifts. A map toggle inside the pocket may still hitch once (accepted).
- **Fog has one writer.** `EnvDriver.tsx` holds the env's scene references but no `useFrame`. CameraDirector calls its `envStep(dt)` first in its frame (priority −1), which lerps the env stack (the latest push wins per field) into resolved values: fog colour, base density, background, lights, snow, stars, grade. CameraDirector then writes `scene.fog` and `scene.background` once: density = env base × its mode factor (map 0, attract 0.55) × `CameraOut.fogScale` × the dev multiplier.
- `GradeEffect` replaces `<HueSaturation saturation={0.14}/>`. Neutral (saturation 1, keepRed 0) must be pixel-identical to today; check with a shot diff. It replaces an existing pass, so it adds nothing on the low tier.
- `Forest.tsx` exports `CulledInstances` and honours `forestLod`.
- `StaticColliders` (scatter.tsx) gains a `tag?: string` prop. `Ground` tags its collider `'ground'`.
- `biomes/util.ts` gains `drift(x, z)`: the three-sine snow drift moved out of `groundHeight`, so biomes can import it without a cycle. It also gains an optional `Biome.pineVeto?(x, z, r): boolean`, which Forest calls after the RNG draw so the stream is unchanged.
- `Pois.tsx` skips discovery while an activity without `allowDiscovery` runs or while `hideWorld` is on. It also reads extra discovery points from config: `DISCOVERY_EXTRA = [{ poi: 'station', x, z, r: 34 }]` at `clockPos(5, 252)`.
- **Activity lines.** `POI_ACTIVITY` in config.ts gives one line per site: lake "Ice fishing on the lake", mill "Sled run to the house", ski "Chairlift and three ski runs", station "Trains to every site", springs "Geyser rides and hot pools", lighthouse "A spyglass at the top", observatory "Stargazing on the blankets", bakery "Build a gingerbread house", castle "Snow pillars to climb". Once a site is discovered and its feature is on, the map card shows the line and the discovery toast mentions it once. The library's secret door is never listed.
- **Quality.** `quality()` is `'low'` on coarse pointers, with `?quality=low`, or after a PerformanceMonitor decline (remembered in settings for the next load).
  - World.tsx applies the low tier from the first frame: dpr 1, a 1024 shadow map (SHADOW_HALF unchanged), multisampling 0, no N8AO, snow ×0.35, `lodScale` 0.7 and forest `near` 60.
  - A decline during a session changes only what is cheap to change (dpr, N8AO, snow, lodScale); the shadow map and multisampling follow on the next load.
  - Features honour `quality()` for their own extras.

### 2.11 Time (`src/lib/worldTime.ts`; `clock.ts` edits)

```ts
export const WORLD_EPOCH_MS = Date.UTC(2026, 11, 1)
export function worldNow(): number          // Date.now() + skew; never follows ?asof
export function worldSec(): number          // (worldNow() − WORLD_EPOCH_MS) / 1000
export function startWorldClock(): void     // Supabase: server_time() ×3, lowest-RTT sample; resync every 10 min and on visibility; local: skew 0
export function onWorldClockJump(cb: (deltaMs: number) => void): () => void   // corrections > 250 ms jump; smaller ones slew at ≤ 50 ms/s
// clock.ts
export function useDay(): number             // currentDay(now()); re-renders when it changes (noon ET)
export function onDayChange(cb: (day: number) => void): () => void
```

- Dev: `?wt=<seconds>` offsets world time, or `?wt=<ISO>` pins it. Shots of trains, geysers and lifts use it.
- **Users:** the train timetable, the chairlift, the geyser cycle, the lighthouse beam and meteors.
- **The local backend's Day 3 pin** (`now()` fixed at 2026-12-16T18:00Z when there is no `?asof`) applies only in dev builds. Production local builds use the real clock, so `VITE_LOCK_SPAWN=1` holds there too.
- clock.ts's ticker is `unref()`'d where that exists (Node tests).

### 2.12 Backend kernel, storage and migrations (one section for every backend change)

```ts
// backend.ts additions (Backend interface unchanged except WorldLink.emit/onEvent)
export interface Kernel {
  mode: 'supabase' | 'local'
  demo: boolean                                                      // dev builds or ?demo=1: fake players, names, seeds and board rows
  sb: SupabaseClient | null
  rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T>    // throws friendlyError codes
  userId(): string | null
  username(): string | null
  kv: LocalKV
  serverTime(): Promise<number>
}
export const kernel: Kernel
export function registerErrorCodes(codes: readonly string[]): void   // adds to friendlyError's known list
// kv.ts (local demo storage; keys are prefixed 'codemas:')
export interface LocalKV {
  read<T>(key: string, dflt: T): T
  write(key: string, v: unknown): void
  update<T>(key: string, dflt: T, f: (v: T) => T): Promise<T>    // navigator.locks 'codemas:<key>' when available
  subscribe(key: string, cb: () => void): () => void              // storage event plus same-tab notify
}
// progress.ts
export function loadProgress<T>(feature: FeatureKey, dflt: T): Promise<T>
export function saveProgress(feature: FeatureKey, v: unknown): Promise<void>   // debounced 2 s, ≤ 2 KB JSON
```

- **Local identity is per tab.** Today the local backend re-reads the shared localStorage `user` key on every call, so opening a second tab as bob turns the first tab into bob. The local backend now captures the user once per tab at boot (`?as=` goes to sessionStorage). `kernel.userId()` and every local API use it, and per-user kv keys are namespaced by user id.
- **Feature APIs.** Each feature writes `src/features/<key>/api.ts`, choosing its half by `kernel.mode`: `supabaseX(kernel)` / `localX(kernel)`. Fake data, demo seeds and bots live in that feature's local half or a lazy demo chunk, and **appear only when `kernel.demo`**. The existing fake leaderboard rows in backend.ts follow the same rule.
- **Production local mode** (the go-live fallback, §4.2) shows no invented player anywhere: demo gingerbread houses are labelled as the bakery's samples, the lake copy says "your gifts", and shared-only UI (boards, co-rider lines) is hidden rather than shown empty.
- **Migrations.** Order and owners:

| File | Owner | Contents |
|---|---|---|
| `0001_init.sql` (edit) | framework | Every `revoke execute … from anon` becomes `from public, anon`. Review that every function is granted on purpose. Nothing else changes. `seed.sql` (banned terms, placeholder questions) is applied with it |
| `0002_framework.sql` | framework | `server_time()` (volatile; anon and authenticated). `current_day()` (latest released day; security definer). `activity_progress (user_id → profiles on delete cascade, feature text check (feature in ('lake','sled','ski','springs','gingerbread','rail','train','skyview','tesseract','castle')), data jsonb ≤ 2048 bytes, updated_at, pk (user_id, feature))`, RLS on with no policies. `save_activity(p_feature, p_data)` (at most one write per second, otherwise ignored) and `load_activity(p_feature)`, authenticated only. `profile_names(p_ids uuid[])` (security definer, at most 64 ids, returns id and username only, authenticated). RLS policies on `realtime.messages` for topic `world`: authenticated may receive and send broadcast and presence |
| `0003_lake.sql` | lake | `lake_gifts`, `lake_stats`, `catch_gift()`, the profile-follow trigger and the publication (fishing.md, Supabase section). `catch_gift` takes its lock (or `select … for update` on the caller's `lake_stats` row) **before** the 6 s rate check, and takes `p_avoid smallint[]` (at most 16 slots the caller's unsolved tree-relative hides block; it never fills them) |
| `0004_sled.sql` | sled | `sled_runs`, `record_sled_run`, `my_sled`, `sled_board`, using `current_day()`. Before the board goes public (P1), `start_sled_run()` issues a run token and `record_sled_run` rejects times under the floor measured from it |
| `0005_ski.sql` | ski | `ski_runs`, `submit_ski_run`, `ski_leaderboard`, normalised (FK to profiles, uppercase error codes, `current_day()`), with the same run-token rule before the board goes public |
| `0010_springs.sql` | springs | `book_signatures`, `read_book`, `sign_book` (activity_progress moved to 0002) |
| `0007_gingerbread.sql` | gingerbread | gingerbread.md §6.3 as its own file, with two changes: a report counts toward auto-hide only from an account at least 24 h old or with one find, and every auto-hide writes a row to `gingerbread_hidden_log`, read through the admin view `gingerbread_hidden_review` (no grants to anon or authenticated, so only the dashboard sees it) |

- **Rules for every migration.**
  - RLS on; access through security-definer RPCs with `set search_path = public`.
  - `revoke execute … from public, anon`, then grant to `authenticated`. Grant anon only for read-only boards a design marks public.
  - Error codes uppercase, registered with `registerErrorCodes`.
  - Only `lake_gifts` joins `supabase_realtime`. Everything else is broadcast or polled.
- **Realtime.** Presence and activity events use the private `world` channel. Lake uses `postgres_changes` on `lake_gifts`, with refetch on resubscribe and a 20 s poll fallback.

### 2.13 The ring railway: pure modules and terrain (`src/world/rail/*`; train.md §4.1–4.3, §9.2)

- **`route.ts`.** Implement train.md §9.2's signatures exactly:
  - the periodic spline through `RING_CTRL`, L ≈ 1767.6 m;
  - `railPose`, `trackCoords`, `railHeight`, `railBlocked`, `railTint`, `setRailBase` and `railWarnings`;
  - Central's `padHeight` rectangles;
  - the bed algorithm (box filters, fixed sections, grade limiter) and the constants `RAIL_TOP 0.41`, `PLATFORM_H 0.95`, `BINS 3600`, `R_LO 188`, `R_HI 322`, `FLAT 4`, `BLEND 10`, `KEEP 4.5` with the BRIDGE, PAD, HALT and CROSS flags.
  - Early-out on r outside [R_LO, R_HI]. The wrapper must cost at most 8 ms per 100k calls on top of `baseHeight`.
- **`timetable.ts`.** The §9.2 timetable on `worldSec()`:
  - PERIOD 480, HEADWAY 120, TRAINS 4, VMAX 12, RAMP 10, DWELL 15 (39 at Central), plus 2 parked trains;
  - `trainState`, `nextArrival`, `crossingPhase`, `carPose`, `seatPose`, `assignSeat`.
- **`stops.ts`.** The STOPS data: Central plus the 11 halts from §4.4's table (θ ranges, platform mid, shelter, stand spots per coach door), plus the crossing and bridge lists (§4.5).
- **Integration** (shared files, framework only; **unconditional from F3 on**):
  - `shape.ts`: today's `groundHeight` becomes `baseHeight`. The new `groundHeight(x, z) = railHeight(x, z, r, baseHeight(x, z))`, with `setRailBase(baseHeight)` at module load. No flag: the corridor is part of the world, so the terrain, the hand-cleared corridor and every placement agree whatever the flags say.
  - `scatter.tsx` `scatterWedge`: a post-filter `!railBlocked(x, z, pad)` on its output, after every RNG draw, so indices, variants and spacing elsewhere in the wedge don't change. `frame.ts` `blocked()` is unchanged.
  - `Forest.tsx`: a post-filter `!railBlocked(t.x, t.z, 1.5 + max(0, t.s − 1))` after the RNG draws.
  - `Ground.tsx`: tint toward BALLAST by `railTint`, and build the trimesh collider in shot mode when `?play=1` (today `!SHOT` skips it, so headless players fall through the terrain).
- **Flags.** The terrain, the corridor, the station cut, the track, halts, crossings and bridges are permanent once committed. `featureOn('rail')` gates only the running trains (rolling stock, moving blockers, crossing lamps and arms, halt dials). `featureOn('train')` gates boarding, the ride and Skip the wait, and needs rail on.
- **Dev tools.**
  - `?railmask=1` draws the corridor and halt reserves as a ground overlay.
  - `conflicts.ts` exposes `__codemas.rail.conflicts(W = 6)`: every collider and mesh bounding box within W m of the centreline, grouped by part (`sector-N`, `poi-x`, `feature-x`).
  - `__codemas.rail.heightDelta(W = 14)`: every object whose base stands where `groundHeight` and `baseHeight` differ by more than 0.1 m, within W m of the centreline. This is the blend band that `conflicts(6)` and the census float thresholds miss.
  - Every builder whose sector the ring crosses runs both before handing off and reports zero hits (or explains each one).
- **Corridor rules** (train.md §4.3), binding on everyone:
  - props at least 3.5 m from the centreline, colliders 4.5 m, trees and buildings 6 m;
  - nothing in a halt reserve (d −4.5 … +11 along the platform θ range);
  - no collider within 4.5 m of the centreline.
  - Trains have no colliders.

### 2.14 Feature registry, kill switches, lazy loading (`src/features/*`)

```ts
// features/types.ts
export interface FeatureEntry {
  key: FeatureKey
  activities?: ActivityDef[]                   // registered at boot (cheap)
  boot?: () => void | (() => void)             // main-bundle setup; keep it tiny
  World?: React.LazyExoticComponent<React.ComponentType>   // mounted in <group name={`feature-${key}`}>, inside Physics
  Hud?: React.LazyExoticComponent<React.ComponentType>     // mounted in Hud, outside the activity shell (e.g. GiftTag)
  near?: { x: number; z: number; r: number }[] // one-way mount latch; prefetch at r + 150 m. Omit to mount at boot
}
// features/flags.ts
export function featureOn(k: FeatureKey | 'touch'): boolean   // dev: all on, ?feat=-ski,+train; prod: VITE_FEATURES
```

- **Defaults.** Every feature is on in dev builds; test an off-state with `?feat=-key`. Production follows `VITE_FEATURES`, which is inlined at build time, so every production flip is a redeploy.
- `registry.ts` imports every `features/<key>/entry.ts` (stubs at first: `export const entry: FeatureEntry = { key }`).
- `<FeatureWorlds/>` (World.tsx) and `<FeatureHuds/>` (Hud.tsx) wrap each entry in `<Safe name={key}>` plus `<Suspense fallback={null}>`. **Features never sit inside the world Suspense that gates the loader**, so they cannot delay "ready".
- On an error the boundary ends the feature's activity, unmounts the feature and shows one toast ("{Title} needs a moment" / "Try again in a bit.").
- **New deploys.** A chunk that fails because a deploy replaced it (`vite:preloadError`, or a chunk load error caught by the boundary) shows "A new version is ready" with a Reload button instead, at most once a minute. vercel.json stops rewriting `/assets/*` to index.html, so a missing chunk is a fast 404 rather than a MIME error.
- `?featfail=<key>` simulates a failed import.
- **Focus and readiness.** With `?focus=`, FeatureWorlds mounts only features whose `near` anchors fall in the focused parts (plus any `?feat=+key`). `__codemas.featuresReady()` resolves once every mounted feature World has rendered a frame and finished its shader warm-up; shoot.mjs awaits it after `ready()`, so shots don't depend on a guessed `--wait`.
- **Shader warm-up.** `useNearLatch` mounts a latched group with `visible = false`, awaits `renderer.compileAsync(group, camera, scene)`, then reveals it. Reuse the cached shared materials. `shoot --perf` prints `renderer.info.programs` before and after each latch.
- A feature's sector and POI edits go in its own sector files, which load with the sector as today. A feature's heavy sector parts are `lazy()` inside its own sector component and latched by distance.
- **Prefetch helper** (`hooks.ts`): `useNearLatch(anchors, r)` and `prefetchNear(anchors, r, load)`.

### 2.15 Shared helpers

| Helper | Signature and behaviour |
|---|---|
| `src/lib/textAtlas.ts` | `class TextAtlas { constructor(o: { width: number; height: number; cellW: number; cellH: number }); set(i, lines: { text: string; font: 'display' \| 'body' \| 'strong' \| 'mono'; px: number; color: string }[], bg?: { fill: string; radius?: number; stroke?: string }): void; uv(i): [u0, v0, u1, v1]; readonly texture: THREE.CanvasTexture; dispose(): void }` and `loadAtlasFonts(): Promise<void>`. The project woff files load through FontFace under private names. Cells redraw when fonts load. Georgia and system-ui are the fallbacks |
| `src/lib/sfx.ts` | `registerSfx(name, (ac: AudioContext, out: AudioNode, o?) => void)` and `sfx(name, o?)`. A no-op while `SOUND_ENABLED` is false or muted. Features register names only |
| `src/lib/settings.ts` | `getSetting<T>(key, dflt)`, `setSetting(key, v)`, `useSetting(key, dflt)`: per device, localStorage `codemas:set:<key>` |
| `src/activity/motion.ts` | `class Substepper { constructor(hz: number); step(dt: number, f: (h: number) => void): number }` (for an activity's own integrator), `damp(cur, target, lambda, dt)`, `springDamp(state, target, omega, dt)`, `steerRamp(cur, input, up, down, dt)`, `wrapAngle(a)`, `deadReckon(out, p, v, age, max)` |
| `src/ui/icons.tsx` | Export `Glyph` so features can draw local icons. Add the shared set: Pause, Play, Camera, Eye, Skip, Train, Ticket, Fish, Sled, Ski, Lift, Telescope, Spyglass, Book, Feather, Undo, Redo, Rotate, Eraser, Heart, HeartFilled, Flag, Dice, Search, MapPin, Sparkles, Candy, House, ArrowUp, ArrowDown, Hand |
| `prefersReducedMotion()` | In `src/activity/hooks.ts`. Every fade, shake and idle animation checks it |

### 2.16 Dev flags, console APIs, shot tools, tests

- **URL flags** (dev only, parsed in `src/lib/devflags.ts`):
  - `?activity=<id>` starts once `worldReady` (and `featuresReady`). Every other query key goes to `params` as a string; each brief lists its keys, such as `at`, `seat`, `station` and `stop`.
  - Others: `?feat=±key`, `?featfail=key`, `?wt=`, `?fps=30|60|120`, `?touch=0|1`, `?demo=1`, `?bots=0|1`, `?quality=low`, `?railmask=1`, `?perf=1` (logs `PERF avg=… p95=…` after 5 s).
  - In shot mode only: `?play=1` (sign in local player `shot`; mount Player, the driver and the ground collider; phase ready) and `?hud=1` (also mount the HUD).
- **Console APIs:**
  - `__codemas.activity = { start(id, params), end(reason?), state(), list(), input(patch | null), hud(), promptAudit() }`
  - `__codemas.time = { now(), set(sec | iso) }`
  - `__codemas.env = { push, pop }`
  - `__codemas.rail = { conflicts(W), heightDelta(W), pose(s), state(k) }`
  - `__codemas.featuresReady()` and `__codemas.build()` (`{ root, head }`, from vite.config.ts `define`)
  - Features add `__codemas.<key>`.
- **shoot.mjs additions:**
  - `--js "<expr>"`: evaluated after ready and `featuresReady()`, awaited; its result is printed.
  - `--wait <ms>`.
  - `--cam live`: capture the live camera, so activity rigs show.
  - `--perf <s>`, printing `renderer.info.programs` too.
  - The census reports `feature-*` and `activity-*` groups as their own parts.
  - It prints `__codemas.build()` first and retries once on a mid-capture reload.
- **ui-shot.mjs.** The default `--base` becomes `http://localhost:5199`; `--query` is added; it prints `__codemas.build()` and retries once on a mid-capture reload. Its `--js` is how builders shoot HUD states (it loads the full app as a local player).
- **Tests.** `tests/**/*.test.ts` run with `npm test` (`"test": "node --test --import ./tests/setup.mjs tests/"`). `tests/setup.mjs` uses `module.registerHooks` to resolve extensionless and folder specifiers to `.ts` and `index.ts`, and prepends `import.meta.env ??= {}` to src modules. config.ts reads `import.meta.env?.VITE_LOCK_SPAWN`.
- **Framework tests:**
  - `route`: length, continuity, grade ≤ 2.5%, `railBlocked` at known points, and the 8 ms per 100k `groundHeight` micro-bench;
  - `timetable`: departures on every even UTC minute; the smallest front-to-rear gap between trains is at least 270 m, sampled every 0.1 s over the 480 s period (four trains on 1767.6 m average 441.9 m apart, and train.md's minimum is 274.9 m); car clearance from the parked trains; dwell windows;
  - `worldTime`: slew and jump;
  - `prompts`: resolution order, band and sphere reach, a Reopen at −1 losing to a feature prompt in range;
  - `keys`: no binding uses Ctrl or Meta;
  - `kv.update` under contention.
- **Browser checks** (framework, F1–F4): with `?fps=30` and `?fps=120`, 5 s of scripted walking covers 45 ± 0.5 m, running 130 ± 1.5 m, and a jump peaks at 1.56 ± 0.1 m; with `?shot=1&play=1` the player stays at ground + 1.6 m for 10 s.

---

## 3. Ownership

### 3.1 Rules

- **Off-limits to every feature builder** (after wave 1, only the lead changes these):
  - `src/App.tsx`, `src/main.tsx`, `src/index.css`;
  - `src/ui/*.tsx` and `src/ui/presence.ts`, `src/ui/activity/**`;
  - `src/activity/**`, `src/lib/**`;
  - `src/features/{registry,flags,types}.ts`;
  - `src/world/*.tsx` and `src/world/*.ts` (World, Player, CameraDirector, Players, Avatar, LocalAvatar, Pois, HiddenGifts, Presents, BranchPath, Tree, Center, Spawn, Ground, Forest, Sky, Snow, Mountains, Details, MapView, Safe, Rushmore, GradeEffect, EnvDriver, shape, dev, fonts, materials, textures, toon, sunFocus);
  - `src/world/rail/{route,timetable,stops,conflicts}.ts`;
  - `src/world/sectors/{frame.ts,index.tsx,scatter.tsx}`, `src/world/sectors/biomes/{util,index}.ts`;
  - `src/world/places/{index.ts,kit.tsx}`, `src/world/sectors/center/**`, `src/world/sectors/frontier/**`;
  - `scripts/shoot.mjs`, `scripts/ui-shot.mjs`, `package.json`, the lockfile, configs (`vite.config.ts`, `vercel.json`, `tsconfig*`), README.md;
  - migrations 0001 and 0002, and `seed.sql`;
  - and every file another builder owns.
- **Change requests.** Append to `docs/design/requests.md` with your key, the file, the exact change and why. Then carry on with a local workaround in your own files. The lead batches requests, applies them between merges and notes each answer under the request. Never edit around the rule.
- **Sequential ownership.** A file can pass from one builder to another only after the lead has committed the first builder's work. Section 3.3 lists the handoffs.
- **The rail corridor in your own sectors.** Every sector owner applies train.md §4.8's moves for its sector, and gets zero hits from `__codemas.rail.conflicts(6)` and zero unexplained hits from `heightDelta(14)` for its parts.

### 3.2 Who owns what

| Builder | Wave | Owns (new unless marked edit) |
|---|---|---|
| framework | 1 | Everything in 2.1. Edits: App.tsx, main.tsx (`vite:preloadError`), index.css (phone-width and touch-layout fixes only), ui/Hud.tsx, ui/Menu.tsx (`requestPlay` and `resumePointer` only), ui/Screens.tsx (gate), ui/icons.tsx, lib/{store,runtime,types,backend,clock,devflags,config}.ts, world/{World,Player,CameraDirector,Players,Avatar,Pois,HiddenGifts,Presents,Ground,Forest,Sky,Snow,Tree,shape,dev}.ts(x) (Tree only for the P1 `treeFade`), sectors/scatter.tsx, biomes/util.ts, places/kit.tsx (Detail lodScale), scripts/shoot.mjs, scripts/ui-shot.mjs, vite.config.ts (`define` of root and HEAD only), vercel.json (the assets rewrite only), package.json (test script only), migrations 0001 (revoke fix) and 0002, and the stub entry.ts files |
| rail | 2 | `src/world/rail/{Rail.tsx,trackMesh.ts,halts.ts,crossings.ts,bridges.ts,rollingStock.ts,boards.ts,lamps.ts,farLod.ts}`, `src/features/rail/**`, `tests/rail/**`. **Until R1 is committed:** corridor moves in any file of `sectors/{library,spawn,springs,lighthouse,observatory,castle,rushmore}/*` and their `*Sector.tsx`; the station cut in `biomes/station.ts` (MAIN, loop and spur only), `sectors/station/*`, `StationSector.tsx` and `places/Station.tsx` (MAIN cut, loop and spur cut, fences, cottage, Express export) |
| ski | 2 | `src/features/ski/**`, `src/world/sectors/ski/*`, `SkiSector.tsx`, `biomes/ski.ts`, `places/SkiLodge.tsx`, `supabase/migrations/0005_ski.sql`, `scripts/ski-sim.mjs`, `tests/ski/**` |
| sled | 2 | `src/features/sled/**`, `src/world/sectors/mill/*`, `MillSector.tsx`, `biomes/mill.ts`, `places/Mill.tsx`, `0004_sled.sql`, `scripts/sled-sim.ts`, `tests/sled/**` |
| gingerbread | 2 | `src/features/gingerbread/**`, `src/world/sectors/bakery/*`, `BakerySector.tsx`, `biomes/bakery.ts`, `places/Bakery.tsx`, `0007_gingerbread.sql`, `tests/gingerbread/**` |
| lake | 2 | `src/features/lake/**`, `src/world/sectors/lake/*`, `LakeSector.tsx`, `biomes/lake.ts`, `places/Lake.tsx`, `0003_lake.sql`, `scripts/fish-sim.mjs`, `tests/lake/**` |
| central | 2 (station files from R1) | `src/features/train/**` and `tests/train/**` from the start (new files only, no mounting or shots, until rail's R1 and R2 are committed). Then `sectors/station/*`, `StationSector.tsx`, `biomes/station.ts`, `places/Station.tsx` (taken over from rail at R1), plus `src/world/rail/*` art files only by lead-approved request |
| springs | 3 | `src/features/springs/**`, `src/world/sectors/springs/*`, `SpringsSector.tsx`, `biomes/springs.ts`, `places/HotSprings.tsx`, `0010_springs.sql`, `tests/springs/**` |
| skyview | 3 | `src/features/skyview/**`, `sectors/lighthouse/*`, `LighthouseSector.tsx`, `places/Lighthouse.tsx`, `sectors/observatory/*`, `ObservatorySector.tsx`, `places/Observatory.tsx`, `biomes/{lighthouse,observatory}.ts`, `scripts/portrait/**`, `tests/skyview/**` |
| tesseract | 3 | `src/features/tesseract/**`, `sectors/library/*`, `LibrarySector.tsx`, `biomes/library.ts`, `places/Library.tsx`, `tests/tesseract/**` |
| castle | 3 | `src/features/castle/**`, `sectors/castle/*`, `CastleSector.tsx`, `biomes/castle.ts`, `places/IceCastle.tsx`, `tests/castle/**` |

Unowned in every wave, so frozen: center, frontier, rushmore (except rail's corridor pass), spawn (except rail's halt lane) and the Rushmore monument (`src/world/Rushmore.tsx`).

**Update (lead, Dec 8), out-of-wave owners:**
- **rushmore-faces** (branch `rushmore-faces`): `scripts/rushmore/**`, `public/models/rushmore/**`, and in `src/world/Rushmore.tsx` the `RUSHMORE_FACES` list and `ScannedHead`. All four heads become the owner, made from private photos in `<portrait folder>/rushmore/`, which never enter the repo.
- **owner-portrait** (branch `owner-portrait`): `scripts/portrait/**` and `src/features/skyview/portrait*.json`, built ahead of skyview. Skyview takes them over as they are; script changes go through a change request.

### 3.3 Integration points (one owner each)

| Point | Owner | How |
|---|---|---|
| The 11 halts and the Hollyberry Village halt | rail | Placed by `halts.ts` from `stops.ts`. Sector owners only keep the reserve clear |
| Crossings at the spokes (h3 crossbucks at \|lat\| ≥ 6.5; h6 lamps only) | rail | From `stops.ts` crossings |
| Boarding prompts, the destination picker and Skip the wait, at every halt and Central | central | Interactables from `STOPS[i].stands` |
| Codemas Central platforms and building | central | The track through it is rail's mesh, from `route.ts` data |
| The station sector | rail (R1: `biomes/station.ts` MAIN, loop and spur cut; `sectors/station/*` corridor, cut and Express export) → central (after R1: everything else) | Sequential |
| Library, springs, lighthouse, observatory and castle sectors | rail (R1: corridor only) → tesseract, springs, skyview, castle (wave 3) | The lead commits R1 and releases them |
| The gift pile under the tree | lake | Via its registry World (no Center edits). Slots keep 2 m from unsolved tree-relative hides (`forEachUnsolvedHide`) |
| The ski glide's stop in the clearing | ski | Physics only, no Center edits: a centreline search (\|lat\| ≤ 1.5) from r 90 inward, lane centring down to r 85, the gate posts as bump obstacles, every stop at r ≥ 50.2 |
| The ski lane at the h3 level crossing | ski | Skiers pass through trains with a near-miss shake and a snow puff; never a hard stop |
| The mill house door, knock and clue gate | sled | Owns places/Mill.tsx and mill/poi.ts. Gift reach through `registerSpotReach('mill', …)` |
| The lighthouse spyglass spot (the 2 × 2 m clear gallery spot) | skyview | Owns Lighthouse.tsx in wave 3 |
| The castle pillar hall | world finisher (static art) → castle (verify, re-aim the hole, extras) | Wave 3 |
| POI display names and activity lines in config.ts | framework | Defaults: mill "Elsewhere", station "Codemas Central", pending the owner; `POI_ACTIVITY` (2.10) |
| Extra station discovery point (r 252, radius 34) | framework | `DISCOVERY_EXTRA` in config.ts |
| Remote props: sled, skis, rod, parasol, towel | each feature | Drawn on `remoteAnchor`s from its own World |
| The hiding-spot changelog for the owner | lead | README's spot table regenerated with label, POI display name and one `--spots` image per spot. The diff of moved or relabelled spots goes to the owner in wave 0 (the world finishers' moves) and after each merge that touches spots. Station spots are frozen |

---

## 4. Waves, merge points and go-live

### 4.1 Waves

| Wave | Builders (at most 6 at once) | Starts when | Notes |
|---|---|---|---|
| 0 | lead | now | Preconditions (0.1). Baseline census: `node scripts/shoot.mjs --part <p> --census --calls --views none` for 1–12, center and frontier, saved to `docs/design/baseline.txt`. The first spot changelog and the photo request go to the owner. The go-live track starts (4.2) |
| 1 | framework (alone) | wave 0 is done | Four checkpoints; the lead commits each. **F1** core, store, driver, frame order and the physics step, the input surface and keys, HUD shell, prompts and the gift rules, queued transitions, Esc chain. **F2** presence rewrite (rates, wire, trust), the rebuilt avatar, LocalAvatar, touch layer, gestures, the quality tier, gate. **F3** rail pure modules plus the permanent terrain, env with the overworld group and the single fog writer, minimal Grade, forest LOD, collider tags, worldTime, day hooks, config lines. **F4** kernel (demo, per-tab identity, clock pin), kv, progress, migrations, text atlas, sfx, settings, registry and stubs, dev flags, shot-tool fixes, the test loader, tests. After F4 the lead takes the frame-time baseline with every feature off (5.2) |
| 2 | rail, ski, sled, gingerbread, lake, central | F4 is committed and the lead's post-F4 census shows framework idle cost ≈ 0 | Rail's R1 (corridor pass in sectors 4, 6, 7, 8, 9, 11 and 12, plus the station cut) and R2 (rolling-stock exports, stubs allowed) come first. Central works on new files only until R1 and R2 are committed, then takes the station files |
| 3 | springs, tesseract, skyview, castle | Rolling: each starts once a wave-2 slot frees **and** rail's R1 is committed. Springs goes first | Castle is mostly verification: it can take whichever slot frees last |
| 4 | lead | everything merged, or the cut-off (Dec 13, 12:00 ET) | Global performance check (5.2), end-to-end checks (6.3), the final spot changelog, the production flag list and deploy. Unfinished features ship dark and roll out during the event |

**Merge point**, after every builder hands off:
1. The lead reads its report.
2. The lead type-checks its files.
3. The lead runs its verification commands, or a subset.
4. The lead re-censuses the parts it touched against the baseline.
5. The lead commits (plain imperative message, no attribution line) and adds the key to the production `VITE_FEATURES` list once its P0 is verified.
6. **The lead builds that commit in the wt-check worktree** (`<scratch dir>`, away from the dev server): `nice npx tsc -b && nice npx vite build`. A failure blocks the next merge. This catches commits that lean on another builder's uncommitted export, and keeps every commit safe to revert to.
7. If the feature has a migration, the lead applies it to the scratch database the same day (4.2).

**Browser slots.** shoot.mjs allows 2 at once and ui-shot.mjs 1. With six builders, each runs one browser command at a time and queues; the scripts already wait for a free slot.

**Escape hatch** (lead's call only). If wave 1 runs long, wave-2 builders may start early on **new pure files only**: sims, format and rules, with no shared edits, no mounting and no shots. Central works this way by design until rail's R1 and R2 are committed.

### 4.2 Supabase go-live (lead, P0, alongside the waves)

Production runs the local demo today. Without Supabase nobody sees anyone else, and there is no real puzzle: the local
backend serves 3 bundled demo questions and pins every visitor's clock to Day 3. The seven migrations have never been
applied anywhere, and `VITE_SUPABASE_*` are inlined at build time, so going live is a rebuild and redeploy.

| When (ET) | Step |
|---|---|
| Dec 9 | A scratch Supabase project (or local Postgres with an `auth.uid()` shim; psql is installed, the supabase CLI isn't). Apply 0001 and `seed.sql`. Smoke-test every 0001 RPC as anon and as authenticated: grants, RLS, uppercase error codes, rate limits |
| After F4, then each merge | Apply 0002, then 0003–0007 as each feature merges, with the same smoke test. Fixes go forward in the feature's own migration file |
| Dec 11, 12:00 | **Go/no-go**, with the owner: the account and plan tier, expected peak players, and the plan's Realtime limits (messages per second, monthly messages) against the presence rates measured in the two-tab test |
| Dec 12 | Production project: 0001–0007 and `seed.sql`'s banned terms, then the real questions and hides in place of `seed.sql`'s placeholder questions; Google auth, the `questions` storage bucket, the `lake_gifts` publication, Realtime public access off, env vars, redeploy. A two-browser presence test on production, and a load test of about 20 scripted clients on the scratch project |
| Dec 13, 12:00 | Cut-off. Production build with the final `VITE_FEATURES` |

**No-go fallback.** Production stays local: the real clock (no Day 3 pin), `kernel.demo` false (no fake players,
names or board rows anywhere), shared-only UI hidden, "your gifts" copy and demo houses labelled as the bakery's
samples. How the puzzle itself runs is the owner's call (owner question 1).

---

## 5. Budgets

### 5.1 Per feature

The feature adds these on top of its parts' MASTER budgets, and its parts must still meet those budgets. Measure with
`--census --calls` before and after.

| Feature | Idle, far (> 300 m or not loaded) | Near, static | Active extra | Triangles | Colliders | Text (drei) | Load (lazy, gz) |
|---|---|---|---|---|---|---|---|
| framework | 0 draws, 0 colliders | – | HUD only; LocalAvatar ≤ 6 draws in third person | 0 | 0 | 0 (name tags move to the atlas) | main +≤ 40 KB |
| remotes (framework) | – | ≤ 10 draws for every remote together, plus ≤ 10 shadow draws; 1 draw for all name tags | – | ≤ 2k per full-detail avatar | 0 | 0 | – |
| rail | far LOD ≤ 14 calls for the whole ring | ≤ 40 static + ≤ 12 dynamic (trains) | – | ≤ 350k | ≤ 160 (halts, about 9 each) | 0 | ≤ 75 KB, mounted at boot (exempt, 5.2.3); the track builds in idle slices after `worldReady` |
| central | within the station POI and sector budgets | Central ≤ 60 static within 400 m | interior ≤ 15 | ≤ 250k | ≤ 110 | 0 (boards on the atlas) | ≤ 45 KB |
| ski | ≤ 6 | ≤ 20 static + ≤ 4 dynamic (chairs instanced) | ≤ 8 | ≤ 120k | ≤ 40 | ≤ 1 | ≤ 45 KB; physics ≤ 0.6 ms/frame |
| sled | ≤ 6 (course art except the ribbon behind Detail or a distance latch) | ≤ 25 static | ≤ 6 | ≤ 160k (ribbon plus about 230 firs) | ≤ 40 | 1 | ≤ 35 KB |
| lake | pile ≤ 12 (always on, hidden beyond 300 m) | holes ≤ 5 within 120 m | ≤ 5 | pile ≤ 25k, holes ≤ 15k | ≤ 11 | 1 (chalkboard) | ≤ 25 KB |
| springs | ≤ 6 | ≤ 6 static + ≤ 7 dynamic | ≤ 4 | ≤ 30k | ≤ 10 (chimney 6) | 0 | ≤ 15 KB |
| gingerbread | 0 (not loaded beyond 450 m) | ≤ 38 typical, ≤ 50 worst (`gbLane=max`) | +12 build | ≤ 260k worst lane | ≤ 140 | 0 | lane ≤ 40 KB, editor ≤ 30 KB, demo ≤ 8 KB |
| skyview | ≤ 4 | spyglass + blankets ≤ 4 | NightSky ≤ 8; lookout LOD bias ≤ +60 calls (measured; drop it if over) | ≤ 40k | ≤ 4 | 0 | ≤ 30 KB + portrait JSON ≤ 16 KB |
| tesseract | ≤ 6 outside | – | inside ≤ 40 calls with the overworld hidden (string lattice included) | inside ≤ 300k | ≤ 4 | 0 | ≤ 60 KB; atlas ≤ 12 MB GPU |
| castle | ≤ 3 | – | – | ≤ 8k | 0 new unless fixing pillars | 0 | inside the sector chunk |

**Everyone.**
- Zero new lights.
- At most 12 new shadow casters per feature, inside MASTER's per-part caps.
- At most 40 transparent sprites per part.
- At most 200 matrix updates per frame per feature.
- No `useFrame` work beyond a distance check when the player is more than 300 m away.
- CanvasTextures redraw only when their text changes, and only near and in view (the departure board: within 60 m, no mipmaps).
- Presence: at most 5 messages per second per moving player and 0.5 per second for a seated or idle one.

### 5.2 The global performance check (lead, wave 4, and after each merge)

1. **Census against the baseline.**
   - Run `--census --calls --views none` for every part.
   - No part may exceed its MASTER budget.
   - The idle feature cost at the six standard spawn and tree views must be +30 calls or fewer.
2. **Frame time.**
   - Baseline, taken right after F4 (the flags don't exist before it): `node scripts/shoot.mjs --part center --with 6 --query "play=1&perf=1&feat=-lake,-sled,-ski,-springs,-gingerbread,-rail,-train,-skyview,-tesseract,-castle" --perf 5` at the spawn-to-tree view. Alternatively run F4's shoot.mjs against the pre-wave-1 commit in wt-check.
   - Gate: the same command with every feature on is ≤ +1.0 ms average.
   - Also measure, feature on against off at the same view: Central's forecourt with two trains in, the bakery at `gbLane=max`, the ski base during a lift cycle, the lookout at 6× zoom, and 24 bots seated in one coach.
3. **Load.**
   - Time to `worldReady` must be ≤ +1.5 s against baseline (shoot prints it).
   - The main bundle (the per-merge wt-check build) must be ≤ +60 KB gz.
   - No feature chunk may load at boot except the lake pile, the rail World (always mounted, its track built in idle slices after `worldReady`) and the tiny entries.
4. **Worst cases:**
   - `gbLane=max` at the bakery;
   - every activity entered once in one session (memory must return to within 5% after exits; `renderer.info` printed by `__codemas.perf()`);
   - the lookout at 6× zoom;
   - the tesseract interior;
   - 24 bots seated in one coach.
5. **Shader programs.** `renderer.info.programs` before and after each feature latch (`shoot --perf`), and no visible hitch when walking into a feature.
6. **Allocation scan.** Grep feature files for `new THREE.` and object literals inside `useFrame` and `update`.

---

## 6. Test plan

### 6.1 Dev flags per feature

Each brief lists its own. All of them sit on 2.16's shared flags: `?activity=`, `?wt=`, `?fps=`, `?feat=`, `?featfail=`,
`?touch=`, `?demo=`, `?bots=`, and shot mode's `play=1&hud=1`.

### 6.2 Headless verification per feature (builders)

- **World art:** `node scripts/shoot.mjs --part <hour> --views … --census --calls`, plus `--spots` for any POI whose spots or spot surroundings changed.
- **Activities:** `node scripts/shoot.mjs --part <hour> --query "play=1&hud=1&activity=<id>&<params>" --js "<expr>" --cam live` (shoot awaits `featuresReady()`; add `--wait` only for timed moments).
- **HUD states:** `node scripts/ui-shot.mjs --states none --js "__codemas.activity.start('<id>', {...})"` at 1440×900, and `--size 390x844` for touch with `?touch=1`. (Before F4 lands, add `--base http://localhost:5199`.)
- **Rail corridor:** `--js "__codemas.rail.conflicts(6)"` and `--js "__codemas.rail.heightDelta(14)"` for each sector you own that the ring crosses.
- **Prompts:** `--js "__codemas.activity.promptAudit()"` for your POI; no feature prompt within its radius + 1 m of a hiding spot unless the report explains it.
- **Unit tests:** `npm test -- tests/<key>/` (or `node --test --import ./tests/setup.mjs tests/<key>/`) and sims with `node --import ./tests/setup.mjs scripts/<key>-sim.mjs`.

### 6.3 End-to-end checks (lead, wave 4)

1. **The daily puzzle with everything on.** Find a gift, open the question, solve it, watch the cinematic. Each step runs once with an activity active: the modal interrupts per the 2.3 policies, and the cinematic forces an exit. Unfound gifts and presents win over feature prompts; a found but unsolved gift at the lake's `fishing-hole` spot doesn't block fishing; `promptAudit()` is clean.
2. **Exits.** Esc and × leave every activity in every state: paused, mid-transition, sheet open, mid-air, on the train between stops. This is checked with the mouse free and with it locked. Enter pressed right after entering any free-pointer activity doesn't end it.
3. **Input surface.** With build and with train active, a canvas click produces `input.tap` (and a gesture for build) and `document.pointerLockElement` stays null; the × stays clickable. Closing the map mid-activity doesn't lock the pointer for a free-pointer activity. With fish active and the pointer locked, holding the left button drops and reels, the same as Space.
4. **Touch.** At 390×844 and 844×390 with `?touch=1`: walk (the stick walks, the Run button runs), prompts by tap, enter and leave fish, sled, train and build, and use the × button. The prompt, hint and captions don't overlap the stick or the action button.
5. **Kill switches.** Each `?feat=-key` and each `?featfail=key` loads cleanly, with one toast at most, and the puzzle still works. Shots of the station and Central with `feat=-rail`: static track, no trains, no boarding prompts.
6. **Two tabs** (`?as=alice`, `?as=bob`): each tab keeps its own identity; every activity's badge and pose, train riders on the same coach, gingerbread bake refresh, and lake pile updates. Print the packet size and messages per second.
7. **Time.** A `?asof` day change at noon while sledding: the door state updates and nothing crashes. `?wt=` keeps trains, geysers and lifts in sync across tabs.
8. **Spawn lock.** With `?lock` before launch, no ride, skip or teleport leaves the town.
9. **Refresh rate.** With `?fps=30` and `?fps=120`: walking, running, a jump, a geyser launch, a vent hop and a sled run behave the same.
10. **Gifts stay hidden.** From the lighthouse gallery at 6×, every unfound gift is unmounted or under 2 px; the same from the top castle pillar and the tree's star platform.
11. **Performance.** 5.2 in full.
12. **Supabase** (4.2): 0001–0007 plus `seed.sql` applied to the scratch project and every RPC smoke-tested as anon and as authenticated; the two-browser presence test and the load test against real Supabase.
13. **A real phone.** One mid-range phone holds 30 fps on low at the spawn-to-tree view before production opens the touch gate.
14. **Spots.** The regenerated README spot table matches `--spots` for every POI, and the owner has the changelog.

---

## 7. MVP cut lines and kill switches

Each feature ships behind `featureOn(key)`. Builders deliver P0 first and the lead commits it; then P1. If a feature
is not at P0 by the cut-off it ships off.

| Feature | P0 (launch) | P1 (when P0 is solid) |
|---|---|---|
| framework | Core, frame order and the physics step, the input surface and keys, HUD shell, prompts and gift rules, queued transitions, presence with poses (rates, wire, trust), the rebuilt avatar, touch walk plus layouts, gestures, quality tier, world time, rail pure plus permanent terrain, env with the overworld group and one fog writer, GradeEffect with saturation and keepRed, kernel and kv, registry, dev flags, shot-tool fixes, the test loader and tests | GradeEffect hue, warmth and contrast; `treeFade`; lodScale; `?perf`; per-sector presence channels (only if the load test needs them) |
| lake | Fishing at the 3 POI holes (pointer lock: hold to reel), the gift pile under the tree (both backends) in its own gift look, the pile cap, slots clear of unsolved hides | Long and tarn camps, golden gifts, the bot (demo only), assists, GiftTag |
| sled | Course, crash reset, finish, door, clue inside, assists to Guide, the Giver colour (grey start with red kept, colour returning down the run, the flood on arrival) | Times and board (with run tokens), memory rider, per-section grade bands |
| ski | Chairlift ride, 3 runs retuned so no ride is slower than walking, the glide home (fallback B) into the clearing, crash and tumble, the train-crossing pass-through | Timing and boards (with run tokens), first-person camera, trail map window, Fox Trail |
| rail | Track, 11 halts, running trains, crossings, corridor clean (permanent once committed) | Bridges polish, far LOD, parked trains, crossing arms |
| central | Codemas Central (static), the ride: pick a destination, board, sit, ride, get off at any stop, skip to any halt, Skip the wait | Departure board, balcony and footplate, ride card polish |
| springs | Geyser launch, glide, land, soak with monkeys (POI seats) | Chimney climb, sky bath and book, vents (the geyser's hop phase), visiting monkeys, warm |
| gingerbread | Build, bake, lane (yours plus others plus samples), hearts, the gallery list and detail with hearts, Report and "Show on the lane" | Thumbnails, search, coach marks, showcase |
| skyview | Lighthouse lookout (zoom ≤ 6×, gifts hidden), stargazing with the owner's portrait if the photo arrives by Dec 10, otherwise stars only with no portrait and no placeholder copy | Labels with occlusion, long beam, meteors, wink, the tree fade; the portrait switched on mid-event when the photo arrives |
| tesseract | Secret door, pocket, float, exit, thread home, local book pushes (books slide out and fall, for you), a static string lattice | Pushes seen by others, membrane books, notes, plucked strings, ghost |
| castle | Hall verified (pillars climbable, ceiling), the hole re-aimed at the tallest pillar and reachable by stepping off it (keyboard and touch), soft landing | Chimes, frost hint, peak moment |

---

## 8. Changes from the designs (summary; every brief has its full list)

1. **One framework API.** Gingerbread §9.6, springs §9, skyview §9.1, tesseract §9, train §9.1, sled §9 and ski §9.1 each proposed their own; all are replaced by section 2 here, with unified names.
2. **No `'activity'` store mode.** Gingerbread and train asked for one; the separate `useActivity` store replaces it.
3. **One presence shape.** `act {k, ph, s, o, n, t0}` replaces lake `act {id, spot, ph, v, since}`, sled and train `a {k, ph, st}`, ski `act + v[]`, gingerbread `activity {id, s, o, r}` and skyview `act {id, seat, pose, aim, zoom}`. Send rates follow two classes, and names come from the server.
4. **No feature methods on `Backend`.** Gingerbread's `backend.gingerbread` and lake's local implementation in backend.ts become feature `api.ts` files on the kernel. Feature error codes go through `registerErrorCodes`.
5. **One migration per feature (0002–0007).** Gingerbread wanted to append to 0001; springs wanted `0002_activities`; lake wanted `0002_lake_pile`. The 0001 revoke fix is done once. Ski's SQL is normalised (profiles FK, uppercase codes, `current_day()` rather than the missing `puzzle_day()`).
6. **Folder normalisation** to `src/features/<key>/`. **Registry mounting** replaces edits to World.tsx, Hud.tsx and Center.
7. **Interrupt policies** are fixed per activity (2.3). The × can never be vetoed; only Esc can.
8. **The text atlas** replaces drei `Text` for name tags, badges, ski signs (6 → at most 1), halt boards and plates.
9. **No shared glider physics.** Only `motion.ts` utilities are shared.
10. **Terrain conflicts resolved.** The ski pad stays at 0 (fallback B, with a stronger virtual assist). The springs chimney moves off the line. Gingerbread Lane moves inside the corridor.
11. **The train splits** into `rail` and `central`, both wave 2 (central from rail's R1 and R2). The ride log (`train_rides`) is cut; `server_time()` moves into 0002.
12. **Cuts:** tesseract P2; ski phase 2 and phase 1.5 Menu rows (V toggles the camera, saved in settings); springs crater spout, with ghosts dev-only; skyview "your star"; sled carollers and carol; castle rising pillars; gingerbread live building, Menu entry and remote turntables (P2); audio synthesis everywhere.
13. **MVP cut lines** (7) and kill switches for every feature.
14. **Report, don't fix.** Lake's HiddenGifts dev warning is cut. The pre-existing segment-0 strut clipping Day 11's present is reported to the lead.
15. **Station discovery point and POI renames** move to the framework (config.ts) rather than the train and sled builders.
16. **Fishing uses pointer lock.** fishing.md's hold-to-drop and hold-to-reel assume it; the first plan's free pointer made holding the mouse button do nothing.
17. **The train's skip goes back to the design:** any halt, listed by halt name, plus a destination picker and "Skip the wait".
18. **Springs vent hops** are a `hop` phase of the geyser motor with springs' own integrator, not the walker's `launchPlayer` (removed).
19. **Ski speeds** are retuned so the glide home never drops below walking speed and the black run reaches running speed; §3.12 is re-derived at g 11; the clearing stop follows the centre's real geometry; skiers pass through trains with a near-miss.
20. **Tesseract local pushes and a static string lattice** are back in P0, as the design had them.
21. **The sled's Giver colour** is P0 in a minimal form (saturation with red kept, and the flood on arrival).
22. **The gingerbread gallery, hearts and Report** are P0, with a new "Show on the lane" action.
23. **The castle hole** faces the tallest pillar.
24. **Skyview** ships no placeholder copy and hides gifts while looking; the snowman portrait is dev-only.
25. **Lake** gifts get their own look and keep clear of unsolved hides; `catch_gift` locks before its rate check.
26. **`warm`** is seconds left everywhere (springs.md used a timestamp).

---

## 9. Owner questions

Each comes with a default; the plan proceeds on the default until the owner answers. Questions 1–3 are urgent.

1. **Supabase, and so the real puzzle.** Without it production has no real puzzle (3 demo questions, every visitor pinned to Day 3) and nobody sees anyone else. The lead's go-live track (4.2) has a go/no-go on Dec 11 at 12:00 ET. Who owns the Supabase account, which plan (its Realtime limits), and how many players at once at peak? On a no-go: (a) delay the launch, or (b) launch on the local backend with the real questions bundled (their answers would be readable in the page) and no shared features? Default: go live on the free tier, sized for about 30 players at once; on a no-go, the lead asks again before the cut-off and prepares (b)'s clean local mode either way.
2. **Your face in the stars, by Dec 10.** Send a photo (front-facing, even light, plain background) and the "arthur armaing" link (we couldn't find it). You'll get two debug renders to choose from, a stippled likeness and constellation lines, and a name for the constellation if you want one. The photo is processed offline and never committed. Default: stars only (no portrait, no caption, no placeholder text) until the photo arrives; then the face turns on mid-event.
3. **Walking and running speed.** This machine has a 120 Hz ProMotion display. Today a 120 Hz screen halves walking, running and jumping, so in Chrome you have probably been playing at about 4.5 and 13 m/s with 0.8 m jumps. The fix makes every screen behave like the spec: 9 and 26 m/s and 1.56 m jumps (the castle pillars and the lighthouse stair were validated at those). Keep the spec, or slow walking and running down (jumps stay)? Default: keep the spec; try it on your machine during wave 1.
4. **Phones.** Open the desktop-only gate once one real mid-range phone holds 30 fps on the low tier? Default: yes.
5. **Names.** Mill POI "Elsewhere"? Station "Codemas Central" and the halt names? Library pocket "Behind the shelves"? Default: yes to all three.
6. **Train.** Skip to any halt (halt names give nothing away), and "Skip the wait" when the next train is more than 20 s off? Default: yes.
7. **Lake.** A fixed pile cap of 120 gifts? When full, the oldest gift of whoever has the most is replaced? Show usernames on gift tags? Reset after Dec 25? Fished gifts in their own look (frosted paper with a fish charm)? Default: yes, yes, yes, no reset, yes.
8. **Sled.** Does the house door close again each day? Should there be a public fastest-times board? Default: yes; board in P1.
9. **Ski.** Speeds in mph? Public times board? The black run now tops out near 26 m/s (58 mph)? Default: mph; board in P1; yes.
10. **Gingerbread.** OK to move the lane inside the railway (8–10 plots)? Who reviews reports (auto-hidden houses land in an admin view)? One house per player? A gallery item in the Menu? Default: yes, the owner checks the view daily, one house, no Menu item.
11. **Fake players.** Demo bots, fake names and fake board rows only in dev builds, never in production, even on the local backend? Default: yes.
12. **Springs.** Show usernames in the sky-bath visitors' book? Default: yes, signed-in players only.
13. **Rollout.** Launch with whatever is ready and switch the rest on during Dec 14–25 (each switch is a redeploy)? Default: yes.
14. **Sound.** Keep it off? Default: yes.
15. **Hides.** Hiding spots have moved (mill spots into the house, the castle hall, perhaps the lighthouse lamp room) and two sites are renamed. Write the remaining hides against the lead's changelog (the first in wave 0, the last after wave 3)? Default: yes.

---

## 10. Risks

1. **Schedule.** Six days and roughly 430 design-hours of work. Mitigations: P0 and P1 lines, kill switches, central moved into wave 2, the rolling wave 3, the escape hatch and dark launches. The puzzle never depends on a feature. Springs (now wave 3) is the riskiest late start.
2. **The framework is a bottleneck and a single point of failure,** and it now also carries the physics step, the frame order, presence trust and the avatar rebuild. Mitigations: four committed checkpoints, wave 2 starting only after F4, a frozen API after wave 1 (changes by request only), the avatar's merged-mesh fallback, and Grade's extras and `treeFade` in P1.
3. **The shared checkout.** One builder's syntax error breaks the dev page for everyone, and saves reload other builders' shots. Mitigations: small compiling steps, lazy feature chunks behind boundaries, the lead watching the dev server log, and shot tools that print their server and retry once after a reload.
4. **The terrain change.** The rail corridor shifts ground heights at r 188–322 in every sector, permanently from F3. Mitigations: everyone builds on the final terrain; `conflicts(6)`, `heightDelta(14)` and a `--spots` pass on every POI after F3; each owner fixing their own sector.
5. **Supabase go-live is the launch's critical path** (4.2). The migrations run for the first time days before launch, the Realtime limits are unknown until the plan is chosen, and a signed-in griefer could still spoof another player's position (broadcast carries no verified sender; names stay server-side).
6. **The physics fix changes the feel on 120 Hz screens,** including the owner's own (owner question 3).
7. **Phones and low-end GPUs.** The low tier cuts dpr, shadows, MSAA, AO and snow, but about 15 point lights still loop in every lit fragment (a fixed light pool would fix that, but it touches every POI file in the final week). Real-device testing is one phone.
8. **Machine saturation.** Six builders, three browser slots and tsc on 16 GB, plus the per-merge build in wt-check. Mitigations: tsc only at checkpoints, batched views, one command at a time, `nice` on the merge builds.
9. **Moderation of player content** (gingerbread). Name filters on client and server, weighted reports, auto-hide, the hidden-house log and the admin flag. A design can still draw something rude.
10. **Copyright.** The owner names films and books. Every builder uses original architecture and nods only: no names, logos, likenesses or quotes in game.
11. **Puzzle regressions.** Hidden spots moved by sector edits (mill spots inside the house; castle `throne`; lighthouse `lamp-room`). Mitigations: `--spots` for every touched POI, spot ids never change, station spots are frozen, and the owner gets a changelog.
12. **Deploy skew.** Every rollout and hotfix is a redeploy. Open tabs get "A new version is ready" instead of a silently missing feature.
