# Hot springs: geyser rides and soaking with snow monkeys (sector 7)

Feature design for `src/world/sectors/SpringsSector.tsx`, `src/world/sectors/springs/*` and
`src/world/places/HotSprings.tsx`, plus what the shared activity framework has to give it. A check of the castle
plan (sector 11) is the last section.

How current this is: written on Dec 8 at about 01:50. The springs files haven't changed since 23:26 (layout.ts), 22:51
(SpringsSector.tsx, poiParts.ts) and 22:43 (HotSprings.tsx). The castle files last changed at 01:15–01:16. Every
coordinate below comes from the code (`biomes/springs.ts`, `springs/layout.ts`, `springs/poi.ts`) or a print-only
copy of `groundHeight`. Every tuning number comes from a print-only simulation (dt 1/240). Builders should check
heights again once the sector builders are done.

## 0. The idea

There are two things to do, both gentle and both social.

- **Ride the geyser.** Stand on the Great Geyser's vent. It erupts every 24 s on a clock that every player shares.
  The column throws you about 33 m up, a red paper parasol snaps open at the top, and you drift down through the
  warm air. You can steer anywhere within about 140 m: the hot springs' boardwalk, the monkey pool, the foot bath,
  or the first ledge of a basalt chimney.
- **Soak with the monkeys.** Step into one of about 25 spots in the pools and sink to your chin. Snow keeps falling
  and steam curls past. Over the next half minute snow monkeys wander over and settle in beside you. Every other
  player sees the same monkeys.

An optional secret ties the two together: the **steam stair**. It's a 28 m basalt chimney whose ledges have pressure
vents. Each vent hops you up, then you glide to the next ledge, until you reach the **sky bath** at the top. Up there
are an old monkey, a lantern and a visitors' book.

The owner had no specific wish for the springs ("see if there's something similar based on what I've given so
far"). This answer only reuses what the springs already have: the geyser, the pools, the snow monkeys, the red
wagasa parasols, the basalt columns and the steam. It turns them into things you do, and adds no new theme.

---

## 1. Experience walkthrough

1. **Walking in.** Just past the clearing, the entrance monkey pool steams to the right of the path. Walk along its
   rim and "E Soak in the pool" appears. The Great Geyser stands 75 m ahead. It may be erupting as you arrive: an
   18 m white column, a ring of benches, maybe someone's red parasol drifting away from it.
2. **The geyser.** Inside the fence the prompt counts down: "Next eruption in 12 s". Step onto the vent and the
   prompt changes to "Stay on the vent to ride the eruption", with a ring that empties as the burst gets closer. In
   the last 6 seconds:
   - the pool domes up
   - three small splashes jump
   - the sinter collar glows
   - the steam thickens
   - the ground trembles a little
3. **The ride.** The burst throws you up the column. You spend about 1 s inside the white: the screen edges mist
   over and the view widens. You come out of the top and keep rising, slowing, to about 33 m. At the top a red
   paper parasol snaps open over your head. The springs lie spread out below you:
   - the terraces
   - the hot springs' pools, 136 m away
   - off to the right, a dark basalt chimney with a lantern on top
4. **The glide.** You sink at walking pace (2 m/s) and steer at up to 8.5 m/s. Space folds the parasol so you drop
   fast; Space again opens it. You have about 17 s and 140 m of reach. That's enough to land on the boardwalk, splash
   into the monkey pool, reach the foot bath, or (with a good line) touch down on the chimney's first ledge.
   Landing folds the parasol and you walk on.
5. **The soak.** At the hot springs' upper pool, under the falls, "E Soak in the pool" sinks you to your chin,
   facing down the cascade toward the tree. Snow falls into the water and the edges of the view go warm.
   - After 5 s a snow monkey ambles along the rim and slides in a metre to your left.
   - Another arrives at 16 s, and a small one at 35 s.
   - Stay a minute and the first one leans against you.

   Others see you in the water with a towel on your head and monkeys around you. Getting out (E, any movement key,
   or the button) leaves you steaming gently for three minutes.
6. **The secret.** Three things point you toward the chimney: a monkey sits on one of its ledges, a lantern glows
   at its top, and the foot bath faces straight at it. At its foot a small vent on a pale apron hisses, with the
   prompt "Stand on the vent to ride the steam".
   - Hold still for a second and the vent hops you 12 m up. The parasol opens and you drift onto the first ledge.
   - Three more vents spiral up the ledges at 7.5, 14.5 and 21.5 m, to the summit at 28 m: the sky bath.
   - A toast appears: "You found the sky bath".
   - Up there are an old white-browed monkey in the water, room for two, and a visitors' book to sign. The whole
     valley lies below, with the geyser erupting at eye level.
   - To leave, walk off any edge; the parasol opens on its own.
7. **Optional flight home.** A bigger vent in the volcano's crater lake throws you about 36 m up, for a 220 m glide
   back to the hot springs or the bathhouse.

Nothing here is required. It doesn't touch the daily present, question or hidden-envelope flow. The POI spot ids
`waterfall`, `boulder-crack` and `towel-rack` don't change.

---

## 2. Controls

| State | Keyboard and mouse | Touch | How to leave |
|---|---|---|---|
| Walking (as today) | W A S D move, Shift run, Space jump, mouse look, E acts on the prompt | stick, drag to look, Jump button, tap the prompt | — |
| Geyser area and vent | as walking; standing on the vent is all it takes | same | walk off the vent |
| On a pressure vent | stand still for 1 s; any move or jump input resets the ring | let go of the stick for 1 s | walk off |
| Ascent (in the column and above it) | W A S D nudge (2 m/s), mouse look | stick nudges, drag to look | E, or the Land capsule (see Esc below) |
| Gliding | W A S D steer relative to where you look (8.5 m/s), mouse look, Space folds | stick steers, drag to look, Fold button | E, second Esc, Land |
| Folded | Space opens; W A S D steer weakly | Open button | same; touching down also ends it |
| Landing (Land pressed) | none; walking resumes when you touch down (about 3 s from the top) | none | automatic |
| Soaking, foot bath | mouse look (±105° around the seat's facing, pitch −34° to +52°) | drag to look, same limits | E, any of W A S D / arrows / Space, second Esc, Get out; on touch also pushing the stick past half way for 0.25 s |
| Visitors' book card | E again or walking 3 m away closes it; it never takes the mouse | close button, or walk away | — |

**Esc, step by step** (this extends the rules already in the perf branch's `App.tsx`):

1. With the mouse captured, the first Esc frees it (the browser does this). The activity keeps going, and its
   capsule becomes a clickable button.
2. With the mouse free, a trusted Esc that comes more than 400 ms after the unlock (the existing `unlockedAt` guard)
   leaves the activity: a soak gets out, a ride or glide lands.
3. The next Esc opens the menu, as today.

The map (M), the leaderboard (L), windows and cinematics still open during an activity. While they're open the
activity keeps running with no input: a glide keeps sinking and a soak keeps soaking. When you come back you're
where it left you.

**Exit at any moment:** every activity shows its exit capsule ("Land" or "Get out") for its whole length, and E
always works. The parasol can't be cancelled into free fall. Land is a controlled 12 m/s descent that ends when you
touch down. Falling is harmless in this game, so that's always safe.

---

## 3. Mechanics and tuning

### 3.1 One shared clock

- `worldNow()` is `Date.now()` plus a server offset when one is known (section 9). The geyser, vent bursts and
  visiting monkeys all run on it.
- Never use `clock.now()`: the local demo's `?asof` offset is different in each tab. Never use `performance.now()`
  either.
- Never pass epoch seconds into a float32 uniform. Shader animation stays on `clock.elapsedTime` (`SPRING_TIME`),
  and only the eruption phase is worked out on the CPU from `worldNow()`.

### 3.2 Great Geyser schedule

This replaces the 20 s `eruption(t)` in `landmarks.tsx`, which runs on each client's own elapsed time.

T = (worldNow() / 1000) mod 24, in seconds since the last burst.

| T (s) | Phase | Column height (× 18.5 m) | Launch strength | Tells and effects |
|---|---|---|---|---|
| 0–0.6 | burst | easeOutCubic 0 → 1 | 1.0 | spray ring; 0.006 rad shake within 15 m |
| 0.6–1.5 | full | 1 | 1.0 | |
| 1.5–6.0 | full | 1 (±4% flutter) | 0.85 | |
| 6.0–9.0 | decline | 1 → 0 (smoothstep) | 0 | |
| 9.0–18.0 | rest | 0.03–0.05 (burbles) | 0 | normal steam |
| 18.0–24.0 | build | pre-splashes at 19.5, 21.4 and 22.8 s (1.5, 2.6 and 4.0 m high, 0.8 s each) | 0 | pool domes up to 0.25 m (smoothstep from 18 to 23.6); collar glow 0 → 1; steam × 1.5; 0.004 rad rumble within 15 m from 21 s |

Why 24 s:

- It leaves 6 readable seconds of build-up.
- The 2.5 s ascent plus the ~17 s glide is about one cycle, so a group can ride, land, walk back and ride again.
- The longest wait is 24 s.

### 3.3 Launch and ascent (Great Geyser)

- **Trigger:** your feet are within 2.4 m of the vent's centre (horizontally) and no more than 1.0 m above the
  ground there, while launch strength is above 0. Walking into the spray mid-eruption launches you at 85%.
- **Push:** vy climbs at 80 m/s² to vs = 20·s m/s (s is 1 or 0.85) and holds there until your feet pass the column
  top (vent + 18.5·h).
  - The ramp takes vs/80 s and covers vs²/160 m: 0.25 s and 2.5 m at s = 1.
  - The rest of the column, (18.5 − 2.5)/20, takes 0.8 s, so you leave the top at about 1.05 s.
- **Above the column:** g = 14 m/s². That's lighter than walking's 26, because the spray still lifts you. It adds
  vs²/28 = 14.3 m in 1.43 s.
- **Apex:** 32.9 m above the vent at 2.48 s when s = 1; 28.9 m at 2.42 s when s = 0.85. The vent's ground is at
  y 1.79, so your feet reach about y 34.7.
- **Sideways:** inside the column you're pulled toward its axis at a rate of 2/s. Input adds up to 2 m/s (6 m/s²)
  all the way up.
- **One shared curve:** the ascent follows a closed form `ascentY(τ)` (in `tuning.ts`) through `slide()`, so the
  local rider and every remote copy follow the same curve. Hitting a ceiling ends the push.
- **Feel:**
  - FOV 72 → 86 over 0.3 s
  - 0.015 rad shake while inside the column
  - a white mist overlay at the screen edges (peaking at 0.55)
  - 16 rising streaks
  - the column's alpha drops to 0.25 for the rider only while the camera is inside it, so the view doesn't white out

### 3.4 Glide

- **Pop:** at the apex (vy ≤ 0) the parasol opens over 0.35 s. vy then eases toward −2.0 m/s at a rate of 4/s.
  Outside sector 7 the sink rate is 3.2 m/s instead.
- **Steering:**
  - The target velocity is your input, relative to the camera, times 8.5 m/s. Your velocity moves toward it at
    7 m/s².
  - Any part of your velocity that points against your input is cut at 10 m/s².
  - With no input it fades at 4 m/s².
  - From full speed you stop in 3.6 m holding S, or 9 m hands off.
- **Glide ratio** 4.25 : 1. FOV settles at 80. The parasol rolls up to 8° toward the side you steer and pitches up
  to 6°.
- **Range from the geyser's apex:** about 144 m in 17.6 s down to ground at y 0.

| Target from the Great Geyser | Distance | Target height | Reach at that height | Result |
|---|---|---|---|---|
| Hot springs boardwalk end | 114 m | 0.3 | 143 m | yes |
| Monkey pool | 131 m | 0.34 | 143 m | yes, about 12 m to spare (a fun skill shot) |
| Hot springs (POI) centre | 136 m | 0 | 144 m | yes |
| Foot bath | 82 m | 0.63 | 142 m | yes |
| Chimney ledge L1 | 83 m | 7.5 | 112 m | yes (a shortcut past the first vent) |
| Chimney ledge L2 | 92 m | 14.5 | 83 m | no |
| Sky bath (summit) | 86.5 m | 28 | 25 m | no: the stair is the only way up |
| Bathhouse | 205 m | 1.1 | — | no |

- **Time limit:** after 75 s a glide switches to Land.

### 3.5 Fold, reopen, land and auto-open

- **Fold (Space):** gravity 26, falling at up to 30 m/s, which takes 1.15 s and 17 m to reach. Sideways drag drops
  to 1 m/s² and steering to 3 m/s².
- **Reopen (Space again):** braking at 25 m/s² back to −2 m/s. From 30 m/s that takes 1.1 s and 18 m of height, then
  you're gliding again.
- **Land (E, second Esc, or the button):** the parasol folds, vy goes to −12 m/s (at 26 m/s²) and sideways speed
  fades at 6 m/s². Touching down ends the activity. From the apex it takes about 3 s.
- **Touchdown (any state):** grounded and vy ≤ 0 means the parasol folds over 0.3 s. Your sideways momentum carries
  into walking and fades over 0.3 s. If vy was below −12, the camera dips 0.18 m. A snow puff, or a splash if you
  land in a pool.
- **Auto-open (springs only):** this applies while walking (no activity) inside sector 7. If you're airborne, vy is
  below −8, and a ray straight down finds no ground within 3.5 m, the glide starts and the parasol pops.
  - In practice only falls of about 4.7 m or more trigger it. A normal jump lands at −9 m/s but has less than
    0.4 m to go, so it doesn't.
  - Only one ray is cast per frame, and only in that state.
  - Walking off the chimney, a ledge or the volcano's rim catches you.

### 3.6 Pressure vents and the steam stair

- **Trigger:** your feet are within 1.1 m of a vent's centre, you're on the ground, and there's no move or jump
  input for 1.0 s. A ring fills over that second; any input resets it.
- **Hop:**
  - vy climbs at 80 m/s² to 15 m/s, and the push lasts 0.35 s (covering 3.85 m).
  - Then g = 14 adds 8.0 m, for an apex 11.9 m above the vent at 1.43 s.
  - The whole time, a 2.5 m/s nudge pushes you toward the next ledge (about 3.6 m in total), and your input adds up
    to 4 m/s.
- After the hop the normal glide (3.4) takes over, and the parasol opens at the apex.
- **Vents fire per player,** not on a timer. Others see the vent burst when it fires (section 6).

| Step | Height climbed | Height to spare at the apex | Glide reach plus nudge | Distance to the next ledge's centre |
|---|---|---|---|---|
| L0 (ground vent) → L1 | 7.5 m | 4.4 m | 16 + 3.6 m | 10.4 m |
| L1 → L2 | 7.0 m | 4.9 m | 18 + 3.6 m | 8.2 m (vent to centre) |
| L2 → L3 | 7.0 m | 4.9 m | 18 + 3.6 m | 8.2 m |
| L3 → summit | 6.5 m | 5.4 m | 20 + 3.6 m | 1.5 m to the summit's edge |

Reach is generous on purpose. The skill is stopping over a ledge 4.9 m across (hold S to brake), and the landing
assist (3.7) helps with that. Falling off is harmless: below 4.7 m you just land, and higher up the parasol catches
you.

### 3.7 Landing assist

- **When:** gliding, within 3 m outside the edge of a ledge or of the summit (horizontally), above its top, and
  descending.
- **What:** an extra 3 m/s² toward its centre, and sideways motion past it is damped at 2 m/s².
- **On touch:** 5 m/s² from 4 m out.
- It applies to chimney ledges only, not pools.
- The dev flag `assist=0` turns it off for tuning.

### 3.8 Soaking

- **Seats:** about 25 fixed spots (4.5).
- **Prompt:** each pool has one interactable. It shows when the player is within 1.6 m of the pool's rim (distance
  to the ellipse) and their feet are within 1.2 m of the water's height. The prompt picks the nearest free seat. A
  seat is free when no remote has `act.seat` equal to its id and you aren't in it.
- **Getting in:**
  - The camera eases from your eye to the seat's eye over 0.6 s, along a small arc that rises 0.25 m half way.
  - The view turns to face the seat's direction.
  - The capsule stays where you stood, which is where you'll climb out.
- **Heights:** the seat's eye is at water + 0.29 m, and a remote avatar's hips at water − 0.55 m. All pool water
  materials are opaque, so anything below the surface is hidden.
- **Look limits:** yaw ±105° (1.83 rad) around the seat's facing; pitch −0.6 to +0.9 rad.
- **While soaking:**
  - a 1.5 cm bob at 0.2 Hz
  - 6 close steam puffs, reserved from the shared puff pool
  - a warm vignette at the edges of the view
  - the existing snowfall carries on
- **Getting out:** E, any of W A S D / arrows / Space, the second Esc, Get out, or pushing the stick. The camera
  rises back to the capsule's eye over 0.5 s.
  - If the capsule is more than 4 m away (a dev start, for example), it's placed at the seat's exit point first.
  - Each exit point is checked once at load with a capsule shape cast.
  - If an exit point fails, the nearest point on the pool's rim that passes is used instead.
- **Checks at load (once per seat):**
  - the water is at least 0.15 m deep there (water minus ground)
  - the seat is inside the water outline, at no more than 90% of the radius
  - it's at least 0.9 m from any static monkey (`layout.ts` removes static monkeys that are too close)
  - its exit point is clear

  A seat that fails is dropped and, in DEV only, logged.
- **Two players, one seat:** the one with the earlier `t0` keeps it; on a tie, the lower id keeps it. The other
  slides over 0.6 s to the nearest free seat in the same pool. If there's none, they get out and see the hint
  "Someone's sitting there".
- **Foot bath:** the pose is "feet". The eye sits 0.75 m above the bench top (bench top 0.5 m above the bath's
  base), facing the bath's local +Z. Pitch goes down to −0.8 so you can look at the water.

### 3.9 Visiting monkeys

- **Inputs:** the current soakers `{seat, t0, id}` (from presence, plus you) and `now = worldNow()`. Given those,
  every client works out the same monkeys.
- **Arrivals:** soakers are ordered by `t0`, then id. Each soaker gets arrivals at `t0` + 5 s, + 16 s and + 35 s.
  The third is a juvenile at scale 0.7.
- **Limits:** 3 per seat, 6 per pool, 10 in the sector. They're filled in that order, so later soakers get fewer.
- **Each monkey:**
  - Its den is `dens[pool][hash(seat, k) mod n]` (table in 4.6).
  - It walks the rim (the ellipse plus 0.35 m) at 0.9 m/s, from the rim point nearest its den to the rim point
    nearest its spot, taking the shorter way round.
  - It slides in over 0.6 s and settles with its chest at the water line (water − 0.36, as the existing soakers).
  - Its spot is measured from the seat, relative to the seat's facing:

    | Monkey | Distance | Angle |
    |---|---|---|
    | k = 0 | 1.1 m | −55° |
    | k = 1 | 1.2 m | +60° |
    | k = 2 (juvenile) | 0.8 m | +85° (beside k = 1) |

    Each one faces the soaker, give or take 25°.
- **Idling** (pure functions of the time):
  - a 3 cm bob and head turns of ±0.25 rad, as the existing soakers in `critters.tsx`
  - a dunk every 20–30 s (from the hash)
  - dozing (the head tilts) after 45 s
- **Leaning:** at `t0` + 60 s, monkey 0 slides to 0.55 m away and tilts 12° toward the soaker.
- **When the soaker leaves:** the monkeys stay 8 s, then walk back and disappear behind their den, which is always
  behind a rock or maple.
- Monkeys ignore collisions; rims are open ground.
- Someone who joins late works out the same state from (`t0`, now), so they may see a monkey mid-walk.
- **Where there are no visitors:** the foot bath, the cedar tub and the sky bath (it has its resident elder).

### 3.10 Toasty

- After a soak of 20 s or more, you steam for 180 s. Presence carries `warm` = the wall-clock ms when it ends.
- **What others see:** 2 wisps above your head. They come from the shared puff pool, for at most 3 toasty players
  within 40 m.
- **What you see:** nothing; it's a social signal.

### 3.11 Never trapped

- **Stuck:** airborne but moving less than 0.05 m vertically over 1.5 s ends the activity, and walking physics takes
  over.
- **Respawns and teleports:** falling below y −30 (the existing respawn), or any teleport, ends the activity with the
  reason `teleport`.
- **Leaving sector 7 mid-glide:** the sink rate becomes 3.2 m/s and the glide carries on.
- **A hidden tab:** no special handling; dt is still capped at 1/15. After 6 s the player goes stale for others
  (existing behaviour).
- **Outside events:** modals, the map, cinematics and solves never end an activity. They only take away its input.

### 3.12 Optional: crater spout

- A pressure vent at the centre of the crater lake: (−275.04, 17.2, 423.53). The floor is at 16, so standing leaves
  your eye 0.4 m above the water.
- **Hold:** 2.0 s. **Push:** 26 m/s for 0.6 s.
- **Apex:** about 36 m above the lake (y ≈ 53) at 2.5 s.
- **Glide:** about 220 m in 27 s. That's enough for the hot springs (176 m) or the bathhouse (161 m), so it works as
  a flight home from the far end of the sector.

### 3.13 Constants (the whole tuning set, in `tuning.ts`)

```ts
export const GEYSER = { cycle: 24, burst: 0.6, strongUntil: 1.5, fullUntil: 6, declineUntil: 9, buildFrom: 18,
  column: 18.5, disc: 2.4, discDy: 1.0, fence: 11.5, splashes: [[19.5, 1.5], [21.4, 2.6], [22.8, 4.0]] } as const
export const RIDE = { accel: 80, g: 14, vs: 20, late: 0.85, axisPull: 2, steer: 2, steerAccel: 6, fov: 86, shake: 0.015 }
export const HOP = { hold: 1.0, radius: 1.1, vs: 15, push: 0.35, nudge: 2.5, steer: 4 }
export const GLIDE = { sink: 2.0, sinkOutside: 3.2, sinkRate: 4, speed: 8.5, accel: 7, brake: 10, drag: 4, pop: 0.35,
  foldG: 26, foldMax: 30, foldDrag: 1, foldSteer: 3, reopenBrake: 25, landVy: 12, landDrag: 6, autoVy: -8,
  autoClear: 3.5, maxTime: 75, fov: 80, roll: 0.14, pitch: 0.1, stuckTime: 1.5 }
export const ASSIST = { range: 3, accel: 3, damp: 2, touchRange: 4, touchAccel: 5 }
export const SOAK = { enter: 1.6, dy: 1.2, eye: 0.29, hips: 0.55, yawRange: 1.83, pitchMin: -0.6, pitchMax: 0.9,
  easeIn: 0.6, easeOut: 0.5, bob: 0.015, bobHz: 0.2, warmAfter: 20, warmFor: 180, farExit: 4 }
export const MONKEYS = { arrive: [5, 16, 35], perSeat: 3, perPool: 6, total: 10, walk: 0.9, slide: 0.6, leanAt: 60,
  stay: 8, minSeatGap: 0.9 }
export const CRATER = { hold: 2.0, vs: 26, push: 0.6 }
```

---

## 4. Layout in world terms

### 4.1 Frames

- **Sector frame (u, v):** u runs along the 7 o'clock centre line and v points toward 8 o'clock.
  `uvToXZ(u, v) = (−0.5u − 0.866v, 0.866u − 0.5v)`; off = atan2(v, u). Helpers are `P(u, v)` and `yawUV(du, dv)` in
  `springs/layout.ts`.
- **POI-local (X, Z):** X points toward 8 o'clock, Z toward the tree, and the pad's ground is at y = 0. Convert with
  `poiToWorld(X, Z)` (`springs/poi.ts`; yaw is `faceTreeYaw(7)` = 150°):
  world = (−165.00 − 0.866X + 0.5Z, 285.79 − 0.5X − 0.866Z).
- **Chimney-local (x, z):** the same axes as the POI frame, with the origin at (u 282, v 50).
  u = 282 − z, v = 50 + x; world = (−184.30 − 0.866x + 0.5z, 219.22 − 0.5x − 0.866z).

### 4.2 Great Geyser (exists)

- **Vent:** (u 197.54, v 31.29) → world (−125.86, 155.43). The ground at the vent is y 1.79; the sinter mound
  reaches 2.35 at 3 m out.
- **Launch disc:** r 2.4. The countdown hint shows within r 11.5, inside the fence, which has an opening toward the
  boardwalk.
- The benches stand at r 14.6.
- No geometry changes, only the schedule and the tells (5).

### 4.3 The chimney (the steam stair; new, static, part of the sector build)

It stands in open field on the 8 o'clock side, 69 m from the POI's centre and 86.5 m from the geyser. The ground in
a 12 m ring around it varies by only ±0.32 m, so no terrain change is needed. The site is at off 10.05° and the
footprint reaches 12.5° at most, well inside the ±15° wedge. The nearest pool is 21.6 m away, the mud field 15.6 m,
the racks 23.4 m and the field boardwalk's end 48 m.

| Part | Chimney-local (x, z) | Sector (u, v) | World (x, z) | Top y | Build |
|---|---|---|---|---|---|
| Core | (0, 0) | (282, 50) | (−184.30, 219.22) | 28.0 | 37 hex columns (a centre column plus 3 rings at 1.56 m spacing), outer radius 5.6 m, all tops 28.0 ± 0.1 |
| L0: ground vent on an apron | (0, 9.5) | (272.5, 50) | (−179.55, 210.99) | 0.15 | sinter apron r 2.5, vent at its centre, GEYSER sign beside it |
| L1 ledge | (−7.61, 2.47) | (279.53, 42.39) | (−176.48, 220.88) | 7.5 | 7 columns (radius 2.46), hugging the core; resident monkey on the outer edge |
| L2 ledge | (−4.70, −6.47) | (288.47, 45.30) | (−183.47, 227.16) | 14.5 | 7 columns |
| L3 ledge | (4.70, −6.47) | (288.47, 54.70) | (−191.61, 222.46) | 21.5 | 7 columns |

- **Ledge positions:** r 8.0 from the core's centre, at θ = 0°, −72°, −144° and −216°, with
  x = r·sin θ and z = r·cos θ. L0 sits at r 9.5 and θ = 0°, so it faces the approach from the field and the geyser.
- **Clearances:**
  - Ledges are 9.40 m apart, centre to centre.
  - The straight line between neighbouring ledges passes 6.47 m from the core's centre: 0.87 m outside the core,
    or 0.49 m once the capsule's radius is counted.
  - L0's vent is 10.36 m from L1's centre.
- **Vents on the ledges** sit 1.2 m from each ledge's centre, toward the next target. Landing in the middle of a ledge
  doesn't start the next hop; you walk onto the vent.

| Vent id | Chimney-local (x, y, z) | Next target |
|---|---|---|
| `stair-0` | (0, 0.15, 9.5) | L1 centre |
| `stair-1` | (−7.24, 7.5, 1.33) | L2 centre |
| `stair-2` | (−3.50, 14.5, −6.47) | L3 centre |
| `stair-3` | (4.00, 21.5, −5.50) | summit centre |

- **Colliders** (in the sector's single `StaticColliders`), 6 in all:
  - the core: a cylinder r 5.5 from y −1 to 28.0
  - L1, L2 and L3: cylinders r 2.4 from the ground to 7.5, 14.5 and 21.5
  - two on the summit: a box for the shrine and a cylinder for the lantern

  The vent cones are 0.38 m tall and get no collider.
- **Columns:**
  - Each column's foot sinks 1 m below ground.
  - Yaws come in 60° steps with up to ±4° of tilt.
  - Walkable tops stay within ±0.12 m of their height (autostep is 0.7).
  - Side heights vary so the silhouette reads as natural columnar basalt, the same family as the causeway.

### 4.4 The summit and the sky bath

Chimney-local, with the top at y 28.0 and walkable within r 5.3.

| Item | Position | Size and notes |
|---|---|---|
| Sky bath water | centre (0, 1.6) | r 1.75, water at y 28.12 (flush with the top: you wade in), sinter rim from r 1.75 to 2.05, rim top 28.22, no rim collider |
| Seats | `sky-a` (−0.75, 2.35), `sky-b` (0.75, 2.35) | face the tree; `sky-a` is at world (−182.48, 217.55) with its eye at 28.41 |
| Elder monkey | (1.45, 0.95), in the water | scale 1.15, faces (0, 2.4) |
| Bamboo spout | (0, −0.35), pouring toward +z | `spoutProp` × 0.8 |
| Shrine and visitors' book | (−2.9, −2.3), faces the bath | a hokora 0.9 × 0.7 m, 1.1 m tall; interactable r 1.6 |
| Lantern beacon | (2.9, −2.3) | `lanternProp` × 1.3; glow 1.5, rising to 3.5 while anyone is up here (seen from far away) |
| Steam | over the bath | 2 fixed plumes (size 3, rise 6) in the shared pool |
| Snow caps | every top except within r 2.6 of the bath | the warm patch reads as melted |

You arrive from L3, at the back right, next to the lantern.

### 4.5 Seats (25, plus 2 optional)

**POI seats.** Coordinates are POI-local; the water level is `POI_POOLS[i].y`, except the tub at 1.15
(deck 0.45 + 0.7).

| Id | Pool | X, Z | Water | Faces | World (x, z) |
|---|---|---|---|---|---|
| `poi-lower-a` | lower | −1.6, 6.9 | 0.32 | the falls (0, −12) | −160.16, 280.61 |
| `poi-lower-b` | lower | 2.4, 6.9 | 0.32 | the falls | −163.63, 278.61 |
| `poi-lower-c` | lower | −3.6, 4.4 | 0.32 | across to (6, 4) | −159.68, 283.78 |
| `poi-lower-d` | lower | 6.0, 4.2 | 0.32 | across to (−4, 4) | −168.10, 279.15 |
| `poi-middle-a` | middle | 0.8, −0.6 | 0.95 | the tree (+Z) | −165.99, 285.91 |
| `poi-middle-b` | middle | −4.2, −2.4 | 0.95 | across to (4, −2) | −162.56, 289.97 |
| `poi-upper-a` | upper | −2.4, −7.0 | 1.60 | the tree, down the cascade | −166.42, 293.05 |
| `poi-upper-b` | upper | 2.6, −6.6 | 1.60 | the tree | −170.55, 290.21 |
| `poi-monkey-a` | monkey pool | 8.4, 4.6 | 0.34 | the pool's centre | −169.97, 277.61 |
| `poi-monkey-b` | monkey pool | 11.8, 5.4 | 0.34 | the pool's centre | −172.52, 275.21 |
| `poi-tub` | cedar tub | −13.0, −5.0 | 1.15 | the pools (0, −3) | −156.24, 296.62 |

The POI seats were checked against the static soaking monkeys in `HotSprings.tsx`. The closest gaps are 0.99 m
(`poi-upper-b`) and 1.13 m (`poi-middle-b`); all are at least 0.9 m. Every seat is inside its ellipse at 48–88% of
the radius. The runtime check confirms this using the actual ellipse yaws.

**Sector seats.** Water levels come from the pool records in `layout.ts`. These are starting positions: adjust them
after the first round of shoot views.

| Id | Pool | Position | Faces |
|---|---|---|---|
| `ent-a`, `ent-b`, `ent-c` | `pools[0]` (u 126, v 13, r 3.4) | uv (123.75, 13.82), (123.75, 12.18), (124.99, 10.83) | +u: across the pool to the geyser, 74 m away |
| `bath-a`, `bath-b`, `bath-c` | the bathhouse pool (bath-local centre (11.5, 1.5), rx 4.2, rz 3.2) | bath-local (9.9, 3.3), (11.5, 3.9), (13.1, 3.3) | bath-local +Z (the bathhouse faces the POI) |
| `hermit-a`, `hermit-b` | `pools[12]` (u 470, v −70, r 3.4) | uv (467.8, −70.9), (467.8, −69.1) | +u: the big volcano in the backdrop |
| `foot-a` … `foot-d` | the foot bath (`P(267, −11.8)`, ry = `yawUV(0, 1)`) | foot-local x = −2.1, −0.7, 0.7, 2.1; z −1.15 (on the bench) | local +Z (+v): straight at the chimney, 63 m away. Pose is "feet" |
| `sky-a`, `sky-b` | the sky bath | 4.4 | the tree |
| `lagoon-a`, `lagoon-b` (optional) | `pools[11]` (u 446, v 20, r 4.6) | uv (444.0, 22.5), (447.5, 22.8) | the causeway (418, 66) |

The static soakers in `pools[0]` and `pools[12]` are placed at random, so `layout.ts` drops any that land within
0.9 m of a seat (4.7).

### 4.6 Monkey dens

Every den is checked at load: not inside a collider (Rapier point query), and on ground sloping less than 30°.

| Pool | Dens |
|---|---|
| POI monkey pool | POI-local (16.0, 8.5), (15.0, −1.5) |
| POI lower | (8.0, 9.5) |
| POI middle | (−7.5, −4.5) |
| POI upper | (6.5, −11.0), in front of the basalt cliff |
| Entrance (`pools[0]`) | uv (126, 21), on the far side from the path |
| Bathhouse pool | bath-local (17.5, 2.0) |
| Hermit (`pools[12]`) | uv (474, −77) |
| Lagoon (optional) | uv (452, 27) |

### 4.7 Terrain and sector changes

- **No changes to `shape.ts` or `groundHeight`.**
- **`layout.ts` filters, applied after every list is built.** Don't add new `claim()` calls: a rejected claim skips
  `rand()` calls and reshuffles every random stream after it.
  - Drop items within 12.5 m of uv (282, 50) from the maples (this removes the maple at [287, 46], 6.4 m away),
    ferns, moss, stepping stones, knobs, outcrops and boulders, and from any other scatter that reaches it.
  - Drop static soakers (`soak`) within 0.9 m of any seat.
- **Base of the chimney:** add 10 fallen basalt blocks, using the existing rock or outcrop props, at r 6–11. Keep
  them off the L0 apron and out of the line between L0 and the field.
- **Steam:** the chimney adds sources to the shared pool:
  - L0 apron: size 1.6, rise 3
  - each ledge vent: size 1.2, rise 3, n 1
  - the 2 summit plumes
- **The Great Geyser's steam source** grows to × 1.5 during the build-up.

---

## 5. Art

**Reused as they are:**

- `basaltGeo` and `basaltCapGeo`, instanced with scale (0.9, H, 0.9): 58 columns and 58 caps.
- `ventProp(true)` at scale (1.25, 0.5, 1.25) for the 4 stair vents. Their glowing orange core flares from 3.2 to 6
  for 0.4 s when a vent fires.
- `sinterProp` for the crust on the L0 apron.
- `monkeyProp` and `monkeyWalkProp` for visiting monkeys, as 2 instanced meshes of 10.
- `spoutProp`, `lanternProp` and `signProp` with `signFace(SIGN.GEYSER)` at L0.
- `waterMaterial` for the sky bath disc (opaque, like every pool).
- Rock and outcrop props for the fallen blocks.

**New props** in `springs/kit.ts`, each built with `buildProp` (1–2 draws). Static ones are merged into one summit
prop.

- **Parasol, open:** taken from `umbrellaProp`. Canopy cone r 1.35, h 0.5, #c0392b; cream rim #f2e2c4; 8 ribs
  #5e3a24; no stone base. The shaft is 1.1 m, held below the canopy.
- **Parasol, closed:** the same red as a slim cone (r 0.14, h 1.25) with a cream tie band.
- **First-person parasol:** the open parasol at scale 0.8, attached to the active camera's position and yaw only (not
  its pitch).
  - The canopy's centre sits at rig-local (0.05, 0.82, −0.18), so looking level shows the underside and rim across
    the top ~12% of the screen. Looking up fills the view with red paper and ribs.
  - The shaft rises from the bottom right corner.
  - It draws with `depthTest: false`, `renderOrder` 10 and no frustum culling, so it never clips into ledges.
  - It sways (roll and pitch from 3.4) and bobs 2 cm at 0.5 Hz.
  - Folding takes 0.3 s: the canopy shrinks to r 0.15 and rises to (0.15, 1.0, −0.1).
  - Following the camera rather than the player means pinned dev cameras show it too.
- **Elder monkey:** `monkeyProp` plus white brow tufts (two flattened spheres, #f6f7fb), a longer white chin tuft and
  a red knitted bib (#c0392b), at scale 1.15.
- **Towel:** a folded cream towel, a rounded box 0.30 × 0.06 × 0.22, #f2e2c4 with a thin #2f6f9f stripe. Remote
  soakers wear it instead of their hat.
- **Shrine with the book:** a small cedar hokora (#5e3a24, with a #c0392b ridge) with a lectern and an open book
  (cream pages), about 1.1 m tall.

**Effects:**

- **Mist overlay:** CSS, a white gradient down from the top edge. **Warm vignette:** CSS, an amber radial gradient at
  14% opacity.
- **Rising streaks:** one `LineSegments` of 16 segments (additive, white, 25% alpha) around the camera, only while
  riding or gliding. They count toward the 40-sprite limit (section 11).
- **Splashes, landing puffs and vent bursts:** borrowed from the shared steam pool through a priority `burst()`.
- **Lantern:** an emissive glow with bloom (sectors have no lights).

**Palette:** no new colours. The elder's bib and the parasols reuse the springs' umbrella red. The chimney matches the
causeway's basalt, so it reads as the same geology rather than a new building.

---

## 6. Multiplayer

### 6.1 What others see

| You are | Others see |
|---|---|
| riding the geyser | you rising through the column with your arms up, on the same curve from your launch time; spray |
| gliding | your avatar under an open red parasol (2.7 m across, readable from 200 m), legs dangling, swaying with your steering |
| folded | the closed parasol held overhead, falling |
| soaking | your avatar sunk to the chest at the seat, a towel on your head instead of your hat, head turning with your look (±40°), name tag lowered to 0.35 m above the head; the monkeys visiting you |
| at the foot bath | sitting on the bench with your legs angled into the trough |
| toasty | two wisps of steam above your head |
| hopping off a stair vent | that vent bursting |
| on the summit | the lantern burning brighter |

Everyone sees the same eruptions and the same monkeys, give or take clock skew (13).

### 6.2 Presence payload

This piggybacks on the existing `world` broadcast; there's no new channel.

```ts
export type Act =
  | { k: 'ride'; v: VentId; t0: number; s: number } // launch wall-clock ms, strength
  | { k: 'glide'; f?: 1 }                            // f: folded
  | { k: 'land' }
  | { k: 'soak'; seat: string; t0: number }
// PlayerState gains: act?: Act | null; v?: [x, y, z] (m/s, one decimal, only while riding or gliding); warm?: number
```

**Sending** (`Players.tsx`):

- The change key gains a short `act` key (`k` plus vent or seat, `t0` and `f`). Starting, folding or ending an
  activity sends at once, within the existing 8 Hz cap.
- The 2 s heartbeat carries `act`, so a seated soaker costs no more than an idle player.
- A glider moves every frame, so it sends at 8 Hz like a walker. The extra payload is about 40 bytes.

**Receiving:** `RemotePlayer` asks a resolver registered for `act.k` (section 9) for its eye position, pose and yaw
limits.

| Act | How the remote is shown |
|---|---|
| ride | eye y = `ascentY((now − t0)/1000, …)` (or `hopY`) on the shared closed form; x and z lerp from broadcasts. After the apex, broadcast plus extrapolation (below) |
| glide, land | broadcast position, extrapolated as `target = p + v · clamp((now − t)/1000, 0, 0.25)` |
| soak | the eye comes from the seat table; yaw is clamped to ±40° around the seat's facing |

The springs chunk draws the decor (parasols, towels, wisps) as instances, in its single `useFrame`, looping over
`remotes`. There's no React component per remote.

### 6.3 Determinism

| Thing | Worked out from |
|---|---|
| Eruptions | `worldNow()` |
| Visiting monkeys | each soaker's (`seat`, `t0`, `id`) |
| Vent bursts | a remote's `act` changing to a ride on a stair vent, played at `t0`, deduplicated by (`id`, `t0`) |
| Summit lantern | any player, you or a remote, within 6 m of the summit's centre and above y 27 |

### 6.4 Conflicts and late joiners

- **Seat races:** resolved as in 3.8. A seat that a remote holds isn't offered.
- **Late joiners:** they get every player's `act` within 2 s from the heartbeat. Monkeys and ascents are worked out
  from `t0`, so they arrive in the correct state.
- **A soaker who goes stale (6 s):** they disappear for others, and their monkeys walk home.

### 6.5 Supabase (optional persistence)

These tables are optional; the feature works fully without them. Put them in a new migration,
`supabase/migrations/0002_activities.sql`. `0001_init.sql` was never applied, but a separate file keeps the
designers of other features from colliding. Don't touch `visits`: the leaderboard counts it.

```sql
-- Personal progress per world activity: one small JSON object per user and activity.
create table public.activity_progress (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  activity   text not null check (activity ~ '^[a-z][a-z0-9-]{1,23}$'),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, activity)
);
alter table public.activity_progress enable row level security;
create policy "read own activity progress" on public.activity_progress for select using (auth.uid() = user_id);
-- No insert, update or delete policies: writes go through save_activity, which caps the size.

create or replace function public.save_activity(p_activity text, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 2048 then raise exception 'bad progress'; end if;
  insert into activity_progress (user_id, activity, data) values (auth.uid(), p_activity, p_data)
  on conflict (user_id, activity) do update set data = excluded.data, updated_at = now();
end $$;

-- Visitors' books at hard-to-reach places: one signature per user and book (signing again refreshes it).
create table public.book_signatures (
  book      text not null check (book in ('sky-bath')),
  user_id   uuid not null references public.profiles (id) on delete cascade,
  signed_at timestamptz not null default now(),
  primary key (book, user_id)
);
alter table public.book_signatures enable row level security; -- no policies: only the functions below read or write it

create or replace function public.read_book(p_book text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'today',  (select count(*) from book_signatures where book = p_book and signed_at > now() - interval '24 hours'),
    'total',  (select count(*) from book_signatures where book = p_book),
    'mine',   exists (select 1 from book_signatures where book = p_book and user_id = auth.uid()),
    'recent', coalesce((select jsonb_agg(u) from (
                select p.username::text as u from book_signatures s join profiles p on p.id = s.user_id
                where s.book = p_book order by s.signed_at desc limit 8) r), '[]'::jsonb))
$$;

create or replace function public.sign_book(p_book text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into book_signatures (book, user_id) values (p_book, auth.uid())
  on conflict (book, user_id) do update set signed_at = now();
  return read_book(p_book);
end $$;

revoke all on function public.save_activity(text, jsonb), public.read_book(text), public.sign_book(text) from public, anon;
grant execute on function public.save_activity(text, jsonb), public.read_book(text), public.sign_book(text) to authenticated;
```

- **Signing doesn't prove you climbed.** A modified client could call `sign_book` from anywhere. That's acceptable,
  because no points or rankings depend on it.
- **Usernames:** `recent` exposes usernames the same way `leaderboard()` already does. If the owner prefers counts
  only, drop `recent` (owner question).
- **What's saved:** springs stores `{ skyBath: boolean, flights: number, signed: boolean }`. Those drive the one-time
  toast and the first-two-flights hints.

### 6.6 Local demo and ghosts

- **Presence:** `BroadcastChannel('codemas-world')` passes `act`, `v` and `warm` through untouched. Tabs share one
  machine clock, so there's no skew.
- **Progress:** saved in `localStorage` under the local backend's existing prefix: `act:<userId>:springs`.
- **The book:** `book:sky-bath` holds `{ names: [{ u, at }] }`, seeded with the demo's fake leaderboard names:
  frostbyte (2 hours ago), patristocrat (yesterday) and mistletoe_hill (3 days ago). "Today" counts the last
  24 hours, and signing adds your username.
- **Ghosts** (DEV or local demo, behind `?ghosts=1`, off by default) are injected straight into `remotes` with the
  ids `ghost:<name>`, at 8 Hz, with real `act` payloads:
  - frostbyte rides the geyser every other eruption, glides an S-curve to the hot springs' boardwalk, then walks
    back along the path.
  - vigenere_vibes soaks in `poi-monkey-a` with no end, with monkeys visiting.
  - patristocrat climbs the steam stair on a 90 s loop: the vents, 30 s in the sky bath, a jump off with a glide to
    the bathhouse, then the walk back.

---

## 7. UI (glass, sentence case, final copy)

### 7.1 Placement

| Where | What |
|---|---|
| Bottom centre, 40 px | **Exit capsule:** `activity-exit lg lg-thick lg-sheen lg-lens lg-capsule`, the same slot as Click to play, which is hidden during activities (clicking the play surface still captures the mouse) |
| Bottom centre, 92 px | **Prompt and hint capsule:** the existing `.prompt`. It can show a key cap, a progress ring in the key slot (an SVG circle whose `stroke-dashoffset` follows a CSS variable written in rAF, never React state per frame), or neither |
| Bottom centre, 144 px | **Visitors' book card:** `lg lg-thick lg-sheen lg-panel` (20 px radius), 320 px wide |
| Top centre | Toasts (existing) |
| Full screen, behind the HUD, no pointer events | **Overlays:** `.overlay-spray`, `.overlay-warm` |
| Touch | Framework controls: a stick on the left, drag to look on the right, a Jump circle at the bottom right with the action capsule (Fold / Open) above it, and the exit capsule as a button |

**Exit capsule states:**

| State | Shows |
|---|---|
| Mouse captured | a `<kbd>E</kbd>` key cap and the label; not clickable (the HUD is `inert` while the mouse is captured, as today) |
| Mouse free, or touch | a real `<button>` with the same look and the same label |

**During activities:**

- Interactable prompts are suppressed; only the activity's hint shows.
- The crosshair is hidden.
- After 6 s with no input in a soak, the exit capsule fades to 45%; any input brings it back.

### 7.2 Copy

| Where | Text | Key or ring |
|---|---|---|
| Geyser area, waiting (inside the fence) | Next eruption in 12 s | none; whole seconds |
| On the geyser vent | Stay on the vent to ride the eruption | ring empties toward the burst |
| Geyser area, erupting, off the vent | Step into the spray to ride | none; only while launch strength > 0 |
| Within 3 m of a stair vent | Stand on the vent to ride the steam | none |
| On a stair vent | Hold still to ride the steam | ring fills over 1 s |
| Pool | Soak in the pool | E |
| Cedar tub | Soak in the tub | E |
| Foot bath | Sit at the foot bath | E |
| Sky bath | Soak in the sky bath | E |
| Every seat in a pool taken | This pool is full | none |
| Shrine on the summit | Sign the visitors' book; after signing: Read the visitors' book | E |
| Exit capsule, ride and glide | Land | E |
| Exit capsule, soak and foot bath | Get out | E |
| Hint, first two flights, keyboard | Steer with [W] [A] [S] [D]. [Space] folds the parasol. | key caps inline |
| Hint after the first fold, keyboard | [Space] opens it again | |
| Hint, first two flights, touch | Steer with the stick. Tap Fold to drop faster. | |
| Hint after the first fold, touch | Tap Open to slow down | |
| Touch action button | Fold, or Open | |
| Seat taken while you sat down | Someone's sitting there | hint, 2 s |
| Toast, sky bath (once) | Title "You found the sky bath", body "Few make it up here. Have a soak." | tone `green` (pin) |
| Toast, signed | Title "You signed the visitors' book", body "{total} people have made it up here." When total is 1: "You're the first to make it up here." | tone `plain` |
| Book card | Title "Visitors' book"; lines "Signed today: {today}", "All time: {total}", "Recent visitors: frostbyte, patristocrat, mistletoe_hill" (only if the owner agrees to usernames) | close button |
| Book card, offline | The book is resting. Try again in a moment. | |

The hints show for 6 s after the parasol opens, or until 2 s after your first steering input, whichever comes first.

### 7.3 Motion and accessibility

- With `prefers-reduced-motion`:
  - no camera shake, bob or rumble
  - the FOV changes by at most 4°
  - overlays at half opacity
  - no parasol sway
- Every control is a real `<button>` with an `aria-label` that matches its visible label.
- The hint line is `aria-live="polite"`.
- The book card isn't a modal: no focus trap, Esc closes it, and it never takes the mouse.

---

## 8. Audio (optional: `SOUND_ENABLED` is false)

Everything is synthesized in `src/lib/audio.ts` style (WebAudio, no files) behind `SOUND_ENABLED` and the mute
switch. Exports: `sfx(kind, opts?)` and `windLevel(x)`.

| Sound | Recipe |
|---|---|
| Eruption | a noise burst through a bandpass sweeping 300 → 1200 Hz over 0.6 s, then 5 s of hiss (lowpass 2 kHz) fading out; gain 1/(1 + d/30) |
| Build-up | low gurgles (sine blips at 70–110 Hz, 0.15 s), more frequent toward the burst; each pre-splash gets a small whoosh |
| Parasol pop | a short fwump (noise for 0.08 s through a 600 Hz lowpass) plus a paper rustle (highpass noise, 0.12 s) |
| Wind while gliding | looped noise through a bandpass at 400–900 Hz, both pitch and gain (0.02–0.06) rising with speed |
| Landing | `footstep()` twice, or a splash (noise lowpassed at 1.5 kHz, 0.3 s) in water |
| Stair vent | a rising hiss over the 1 s hold (bandpass sweep), then a pop |
| Soaking | a very quiet bubbling bed (sine blips at 200–600 Hz, 30 ms long, every 150–600 ms); two quick FM chirps near 1.2 kHz when a monkey arrives |
| Sky bath | `chime('discover')` the first time; a page turn (highpass noise, 0.1 s) when signing |

---

## 9. Interfaces (proposed)

Framework pieces are marked; the rest belong to springs. Code style follows the repo: no semicolons, single quotes.

```ts
// ---- src/lib/worldTime.ts (framework) -------------------------------------------------------------------
/** Wall-clock ms shared by every client: Date.now() plus a server offset once known. Activities use this, never
 *  clock.now() (the demo's ?asof offset differs per tab) and never performance.now(). */
export function worldNow(): number
/** Set once at boot by the Supabase backend from a response's Date header (±0.5 s). Stays 0 in the local demo. */
export function setWorldOffset(ms: number): void

// ---- src/lib/input.ts (framework) ------------------------------------------------------------------------
export type Input = {
  move: { x: number; y: number } // the stick or W A S D/arrows: x right, y forward, length ≤ 1
  run: boolean
  jump: boolean                  // held: Space or the touch Jump button
  jumpPressed: boolean           // pressed this frame
  touch: boolean                 // the last input came from touch (hint copy, assist strength)
}
/** Keyboard and touch merged for this frame; all zero while a window, the menu or the map has the input. */
export function readInput(active: boolean): Readonly<Input>
/** DEV: script input for tests; cleared after `seconds`. */
export function scriptInput(i: Partial<Input>, seconds: number): void

// ---- src/lib/activity.ts (framework) -----------------------------------------------------------------------
export type ExitReason = 'button' | 'escape' | 'key' | 'move' | 'landed' | 'stuck' | 'timeout' | 'teleport'
  | 'replaced' | 'conflict'

/** One frame of an activity's control over the player. Preallocated: never keep references across frames. */
export type MotorFrame = {
  dt: number                 // ≤ 1/60: Player sub-steps long frames while an activity runs
  now: number                // worldNow()
  input: Readonly<Input>
  feet: THREE.Vector3        // capsule bottom (read only)
  vel: THREE.Vector3         // persistent velocity in m/s, owned by the activity
  grounded: boolean          // after the last slide
  hitCeiling: boolean
  slide(): void              // collide-and-slide by vel·dt through the character controller (no snap while rising)
  hold(): void               // stay put this frame (gravity only): seated activities
  place(x: number, y: number, z: number): void // set the feet position without collision (restoring a standing spot)
  eye: THREE.Vector3 | null  // set to override the eye (camera, presence and prompts use it); null = capsule eye
}

/** First-person camera adjustments, reset to defaults before each step(). */
export type CameraRig = {
  offset: THREE.Vector3      // added to the eye
  fov: number                // target, default 72 (CameraDirector already eases toward it)
  shake: number              // radians; forced to 0 under prefers-reduced-motion
  roll: number               // radians
  look: { yaw0: number; yawRange: number; pitchMin: number; pitchMax: number } | null // clamps mouse and touch look
}

export type ActivityHud = {
  exit: string | null                          // 'Land' | 'Get out'
  action: { id: string; label: string } | null // touch-only secondary button (Space on keyboard): Fold / Open
  hint: string | null                          // prompt-slot line; [W], [Space] render as key caps
  overlay: 'spray' | 'warm' | null             // its level is activity.overlayLevel, read in rAF
}

export interface ActivityDef<S> {
  kind: string
  begin?(s: S, f: MotorFrame, rig: CameraRig): void
  /** Runs inside Player's useFrame instead of walking. Return a reason to end the activity this frame. */
  step(s: S, f: MotorFrame, rig: CameraRig): ExitReason | void
  /** E, the second Esc or the exit button: end now (soak) or switch to a leaving phase (glide → land). */
  requestExit(s: S, reason: ExitReason): void
  onAction?(s: S, id: string): void
  /** Must leave the capsule standing somewhere valid. */
  end(s: S, reason: ExitReason, f: MotorFrame): void
  presence(s: S): Act | null
  hud(s: S): ActivityHud
}

export const activity: {
  readonly current: { def: ActivityDef<unknown>; state: unknown; since: number } | null
  start<S>(def: ActivityDef<S>, state: S): void  // ends the current one with 'replaced'
  requestExit(reason: ExitReason): void
  action(id: string): void
  touchHud(): void                               // push hud() into the store: on state changes, not per frame
  overlayLevel: number                           // 0..1
}

/** Consulted by Player while walking and airborne; return true once you've started an activity. */
export type FallHook = (feet: THREE.Vector3, vy: number) => boolean
export function registerFallHook(h: FallHook): () => void

// ---- src/lib/runtime.ts and store.ts (framework): key-less hints, rings and priority -----------------------------
export type Interactable = {
  id: string
  pos: THREE.Vector3
  radius: number
  label: () => string | null
  action?: () => void        // absent: a hint with no key (countdowns, "Stand on the vent…")
  ring?: () => number | null // 0..1 progress ring in the key slot (read in rAF)
  priority?: number          // higher wins when several are in range (default 0)
  dy?: number                // max vertical distance (default: radius)
}
export type Prompt = { id: string; label: string; key: boolean; ring: boolean } | null
// store: activityHud: ActivityHud | null; setActivityHud(h: ActivityHud | null): void

// ---- src/lib/types.ts (framework): presence --------------------------------------------------------------
export type Act =
  | { k: 'ride'; v: string; t0: number; s: number }
  | { k: 'glide'; f?: 1 }
  | { k: 'land' }
  | { k: 'soak'; seat: string; t0: number }
  | { k: string; [key: string]: unknown }        // other sectors' activities
// PlayerState gains: act?: Act | null; v?: [number, number, number]; warm?: number

// ---- src/world/Players.tsx and Avatar.tsx (framework): remote views --------------------------------------------
export type RemotePose = 'stand' | 'sit' | 'soak' | 'feet' | 'ride' | 'glide' | 'fold'
export type RemoteView = {
  pose: RemotePose
  eye: THREE.Vector3 | null  // overrides the lerped broadcast eye (a seat, the ascent curve)
  yawClamp: { center: number; range: number } | null
  nameLift: number           // name tag offset; default 0.65
}
/** Springs registers 'ride', 'glide', 'land', 'soak'. Resolvers write into `out` and never allocate. */
export function registerRemoteView(kind: string,
  resolve: (act: Act, rem: Remote, now: number, out: RemoteView) => void): () => void
// Remote gains `view: RemoteView` and `vel: THREE.Vector3`; posed remotes skip the per-frame setPhase leg swing.
// AvatarModel props gain: pose?: RemotePose (legs forward for sit, 60° for feet, right arm up for glide and fold,
// both arms up for ride) and towel?: boolean (hides the hat, shows a towel).

// ---- src/lib/progress.ts (framework) ---------------------------------------------------------------------
export function getProgress<T extends object>(activity: string, initial: T): T
/** Writes localStorage at once and the backend after a 2 s debounce. */
export function patchProgress<T extends object>(activity: string, patch: Partial<T>): void

// ---- Backend (types.ts) additions -------------------------------------------------------------------------------
loadActivity(activity: string): Promise<Record<string, unknown> | null>
saveActivity(activity: string, data: Record<string, unknown>): Promise<void>
readBook(book: 'sky-bath'): Promise<BookInfo>
signBook(book: 'sky-bath'): Promise<BookInfo>
export type BookInfo = { today: number; total: number; mine: boolean; recent: string[] }
```

```ts
// ---- springs/activities/tuning.ts: pure numbers and closed forms, no imports (node runs it directly) -------------
export function geyserT(nowMs: number): number                 // 0..24
export type GeyserState = { h: number; launch: number; dome: number; glow: number; rumble: number; steam: number; splash: number }
export function geyserState(T: number, out: GeyserState): GeyserState
export function ascentY(tau: number, vs: number, column: number): { y: number; vy: number; pushing: boolean }
export function hopY(tau: number, vs?: number, push?: number): { y: number; vy: number }
export function glideReach(fromY: number, toY: number, dt?: number): { range: number; time: number }

// ---- springs/activities/vents.ts ------------------------------------------------------------------------------
export type VentId = 'great' | 'stair-0' | 'stair-1' | 'stair-2' | 'stair-3' | 'crater'
export type Vent = { id: VentId; kind: 'geyser' | 'pressure'; x: number; y: number; z: number; r: number; hold: number;
  next: [number, number, number] | null }
export const VENTS: readonly Vent[]

// ---- springs/seats.ts: pure data, imported by layout.ts (filters) and the activity chunk -------------------------
export type SeatDef = { id: string; pool: string; frame: 'poi' | 'uv' | 'chimney' | 'bath' | 'foot'; x: number; z: number;
  face: [number, number] | 'tree' | 'pool'; pose?: 'soak' | 'feet'; exit?: [number, number] }
export const SEAT_DEFS: readonly SeatDef[]
export type Seat = { id: string; pool: string; x: number; z: number; water: number; eye: number; yaw: number;
  pose: 'soak' | 'feet'; exit: THREE.Vector3; ok: boolean; why?: string }
export function buildSeats(levels: Record<string, number>): Seat[]
/** World (x, z) of every seat, before validation: what layout.ts needs to drop static soakers. */
export function seatPoints(): [number, number][]

// ---- springs/activities/monkeys.ts -----------------------------------------------------------------------------
export type Soaker = { seat: string; t0: number; id: string }
export type MonkeyPose = { x: number; y: number; z: number; ry: number; walk: boolean; s: number }
/** Pure: the same soakers at the same time give the same monkeys on every client. Writes into `out`; returns the count. */
export function visitingMonkeys(soakers: readonly Soaker[], now: number, seats: ReadonlyMap<string, Seat>,
  out: MonkeyPose[]): number

// ---- springs/activities/index.tsx (lazy chunk) ----------------------------------------------------------------
/** Registers the activities, interactables, fall hook and remote resolvers. One useFrame: geyser hints, vents,
 *  monkeys, remote decor and ghosts. Sleeps beyond 260 m from every springs anchor. */
export function SpringsActivities(): JSX.Element
```

---

## 10. Files to create and change

**Framework:** whoever builds the shared activity framework owns these. Springs needs everything listed here.

| File | Change |
|---|---|
| `src/lib/activity.ts` (new) | the activity runtime, MotorFrame, CameraRig, fall hooks, Esc and E routing helpers |
| `src/lib/input.ts` (new) | merged keyboard and touch input, `scriptInput` for DEV |
| `src/lib/worldTime.ts` (new) | `worldNow`, `setWorldOffset` |
| `src/lib/progress.ts` (new) | progress store (localStorage plus backend) |
| `src/ui/ActivityHud.tsx` (new) | exit capsule, hint, ring prompt, overlays, touch action button |
| `src/ui/TouchControls.tsx` (new) | stick, drag to look, Jump; replaces `DesktopOnly` on touch devices |
| `src/world/Player.tsx` | hands control to the activity (sub-steps ≤ 1/60), look clamps, eye override, fall hooks, skips prompts during activities, exposes `player.vel` |
| `src/world/CameraDirector.tsx` | applies the rig (offset, fov, shake, roll) in the first-person branch; activities stay in mode `play`, so the 1.1 s mode blend isn't involved |
| `src/lib/runtime.ts`, `src/lib/store.ts` | Interactable `action?`, `ring?`, `priority?`, `dy?`; Prompt `key`/`ring`; `activityHud` slice; `player.act` |
| `src/lib/types.ts`, `src/lib/backend.ts` | `Act` and the PlayerState fields; `loadActivity`, `saveActivity`, `readBook`, `signBook` for both backends; Supabase `Date` header → `setWorldOffset` |
| `src/world/Players.tsx` | sends `act`, `v` and `warm`; `act` in the change key; remote resolvers; velocity extrapolation; no per-frame `setPhase` for posed remotes |
| `src/world/Avatar.tsx` | `pose` and `towel` props |
| `src/App.tsx` (perf branch) | the second Esc leaves an activity before opening the menu; E goes to the activity; touch controls instead of `DesktopOnly` |
| `src/ui/Hud.tsx`, `src/index.css` | mounts ActivityHud; ring and key-less prompt variants; hides Click to play and the crosshair during activities; book card styles |
| `src/lib/devflags.ts`, `src/world/dev.ts` | flags and helpers in section 12; a `fp` view (unpinned first-person camera) |
| `scripts/shoot.mjs` | `--eval "<expr>"` (repeatable): runs after ready, prints its JSON. `--views fp`. `--query hud=1` renders the HUD in shot mode |
| `src/lib/audio.ts` | optional `sfx` and `windLevel` (behind `SOUND_ENABLED`) |
| `supabase/migrations/0002_activities.sql` (new) | section 6.5 |

`src/world/World.tsx` needs no change. Activities stay in mode `play`, and `player.pos` carries the eye override, so
sun shadows and snow follow the player as they do now.

**Springs:**

| File | Change |
|---|---|
| `springs/activities/tuning.ts` (new) | constants and closed forms (3.13, 9); prints a check under `node` |
| `springs/activities/vents.ts` (new) | `VENTS`, the hold-still logic, vent bursts (local and remote) |
| `springs/activities/glide.ts` (new) | the ride and glide activity: ascent, glide, fold, land, auto-open hook, landing assist, rig, hints |
| `springs/activities/soak.ts` (new) | the soak activity, pool interactables, seat checks, conflicts, toasty |
| `springs/activities/monkeys.ts` (new) | deterministic visiting monkeys and their instanced meshes |
| `springs/activities/parasol.ts` (new) | first-person parasol and remote parasol and towel instances |
| `springs/activities/book.ts` (new) | shrine interactable, book card state, backend calls, local fallback |
| `springs/activities/ghosts.ts` (new, DEV and local only) | the three scripted ghosts |
| `springs/activities/index.tsx` (new) | `SpringsActivities` (lazy) |
| `springs/seats.ts` (new) | seat data (4.5) and helpers |
| `springs/chimney.ts` (new) | chimney constants, instance matrices, summit prop, colliders, steam sources |
| `springs/landmarks.tsx` | the Geyser follows `geyserState(geyserT(worldNow()))`: 24 s cycle, build-up tells (dome, pre-splashes, collar glow, steam × 1.5), column alpha 0.25 for the rider; shader time stays on `SPRING_TIME` |
| `springs/layout.ts` | filters in 4.7; exports pool water levels (`pools`, the bathhouse pool, the foot bath) for `buildSeats`; the resident monkey on L1 |
| `springs/steam.tsx` | dynamic sources (`addSource` / `removeSource`); `burst(x, y, z, size, life)` with priority and an immediate reassign; `reserve(n)` so streaks and soak puffs stay inside the 40 |
| `springs/kit.ts` | `parasolOpenProp`, `parasolClosedProp`, `elderMonkeyProp`, `towelProp`, `shrineBookProp` |
| `springs/critters.tsx` | no change. Visiting monkeys live in the activity chunk; the resident L1 monkey joins the existing static soaker list as an extra entry |
| `SpringsSector.tsx` | renders the chimney and its colliders (in the existing `StaticColliders`) and the 4 stair vents; registers the chimney's steam; mounts `<SpringsActivities />` with `lazy()` once `worldReady` is set and the camera comes within 400 m of a springs anchor (at once in DEV with `?act`) |
| `places/HotSprings.tsx` | no structural change. Its seats are data in `seats.ts`, in POI-local coordinates. If a seat check fails, move the static monkey, not the seat. Spot ids stay exactly as they are |

---

## 11. Performance

| Item | Added | Budget context |
|---|---|---|
| Static draws (census) | columns 1 (+1 shadow pass), caps 1, summit prop 2 (solid and glow), sky bath water 1; vents and fallen blocks join existing instance lists | sector ≤ 240 census, ≤ 140 per view |
| Dynamic draws (only while relevant) | first-person parasol 1, remote parasols 2 (open and closed), visiting monkeys 2 (sitting and walking), towels 1, streaks 1 | ≤ 7, usually 0–3 |
| Triangles | 58 columns × 24 + 58 caps × 24 ≈ 2.8k; summit prop ≈ 3.5k; blocks ≈ 0.8k; monkeys up to 10 × ~1.5k | < 25k worst case |
| Colliders | 6 | sector ≤ 450 |
| Shadow casters | 1 (the column instances) | sector ≤ 30 |
| Transparent sprites | 0 new. Streaks (16) and soak puffs (6) use `steam.reserve(n)`, which hands back dynamic puffs from the shared 40 while they're active. Bursts and toasty wisps borrow from the same pool | part ≤ 40 |
| Text | 0 (the book is HTML) | sector ≤ 4 |
| Lights | 0 (the lantern is emissive) | sector 0 |
| `useFrame` | 1 for the whole feature, asleep beyond 260 m from every anchor (geyser, chimney, POI, seats); the motor runs inside Player's existing `useFrame` | one per sector |
| Per-frame work while active | ≤ 20 monkey matrices, ≤ 24 decor matrices, 1 auto-open ray only while airborne with vy < −8 in sector 7, no allocations | ≤ 200 matrices |
| Load | static chimney parts are in the sector chunk (instances only, no new geometry: negligible). The activity chunk (~12 KB gzipped) loads after `worldReady`. Seat checks are about 30 shape casts and 8 point queries, once, in an idle callback | ≤ +3 s ready |
| Network | about +40 bytes per presence message, plus 1 forced send per activity change; still at most 8 Hz | |

---

## 12. Headless testing

**Dev URL flags** (DEV only, parsed in `devflags.ts`; pass them through the shoot tool with `--query`):

| Flag | Effect |
|---|---|
| `act=glide&at=x,y,z&yaw=deg` | start gliding with your feet at that point, parasol open |
| `act=ride&vent=great` (or `stair-0`…`stair-3`, `crater`) | stand on that vent and ride its next firing (stair vents fire at once) |
| `act=soak&seat=<id>` | start soaking in that seat, already settled |
| `geyser=<T>` | pin the geyser at T seconds into its cycle, frozen there (stable shots); `geyser=live` is the default |
| `monkeys=<s>` | backdate the local soak by s seconds (`monkeys=60` shows the lean) |
| `springs=geyser`, `chimney`, `summit` or `poi` | teleport there on load |
| `ghosts=1` | the local demo's ghosts |
| `touch=1` | touch controls on a desktop |
| `hud=1` | render the HUD in shot mode (DEV fakes a ready local session) |
| `assist=0` | landing assist off |

**`window.__codemas.springs`** (DEV):

- `ride(vent = 'great', s = 1)`, `glide(x, y, z, yawDeg)`, `soak(seatId)`, `exit()`, `phase(T | null)`
- `seats()`: every seat with `ok`, `why`, water depth and exit point
- `state()`: the current activity, its phase and its HUD
- `ghosts(on)`, `monkeys(seconds)`
- `simulate({ vent, steer: [x, y], yawDeg, dt = 1/60 })`: runs the real motor against the real colliders for up to
  40 s of fixed steps, with no rendering, and returns `{ apex, tApex, land: [x, y, z], tLand, range }`

**Scripted input:** `__codemas.input.script({ move: { x: 0, y: 1 } }, seconds)` together with
`__codemas.frames(n)`.

**Checks:**

1. `node src/world/sectors/springs/activities/tuning.ts` prints the derived numbers and fails loudly if a margin
   breaks:
   - geyser apex about 32.9 m at 2.48 s
   - glide reach at least 140 m to y 0, and at least 131 m (its distance) to the monkey pool's water
   - hop apex about 11.9 m
   - at least 4 m of height to spare on every stair step
   - fold and reopen distances

   Node 25 strips the types, so this runs without a build.
2. `node scripts/shoot.mjs --part 7 --census --calls --views none`: no new floating props; `air-` naming for the
   parasol and wisps; the sector's census within budget.
3. `--eval "__codemas.springs.seats().filter(s => !s.ok)"`: an empty list.
4. `--eval "__codemas.springs.simulate({ vent: 'great', steer: [0, 1], yawDeg: 163 })"`: lands within 10 m of the POI
   boardwalk. 163° faces the POI from the geyser.
5. `--eval "__codemas.springs.simulate({ vent: 'stair-0', steer: [0, 1], yawDeg: <toward L1> })"`, and the same for
   each stair step: lands on the next ledge (y = ledge top ± 0.1).

**Shoot views.** Polar specs are r, offDeg, height above ground; `abs:` specs are world coordinates.

| What | Command |
|---|---|
| Chimney from the field boardwalk's end | `--part 7 --cam "268,0.7,1.7>286.4,10.05,14,66"` |
| Chimney from the POI's viewing platform | `--part 7 --cam "320,0,2>286.4,10.05,16,60"` |
| The stair's spiral from L0 | `--part 7 --cam "abs:-176.55,1.7,205.79>-183.47,14.5,227.16,70"` |
| Sky bath view toward the tree | `--part 7 --cam "abs:-182.48,28.41,217.55>-143.92,18,171.58,72"` |
| Geyser at full eruption, from the boardwalk | `--part 7 --query "geyser=3" --cam "210.7,4.8,1.7>200,9,9,66"` |
| Build-up tells, close | `--part 7 --query "geyser=22.5" --cam "205,7.5,2>200,9,1,60"` |
| Parasol view at the apex | `--part 7 --query "act=glide&at=-125.86,34.6,155.43&yaw=163&geyser=4" --views fp` |
| Upper pool seat | `--part 7 --query "act=soak&seat=poi-upper-a" --views fp` (or pinned: `--cam "abs:-166.42,1.89,293.05>-156.42,0.5,275.73,72"`) |
| Monkey pool at 60 s | `--part 7 --query "act=soak&seat=poi-monkey-a&monkeys=60" --views fp` (pinned: `abs:-169.97,0.63,277.61>-173.5,0.5,277.2,75`) |
| Foot bath facing the chimney | `--part 7 --query "act=soak&seat=foot-b" --views fp` |
| Ghosts (remote parasol, towel, rider in the column) | `--part 7 --query "ghosts=1&geyser=4" --views poi`, plus `--cam "250,5,3>200,9,25"` |
| Touch HUD while gliding | `--part 7 --query "touch=1&hud=1&act=glide&at=-150,20,220&yaw=163" --views fp --size 1280x720` |
| Silhouette check | the standard `enter`, `poi`, `drone` and `far` views: the chimney reads, and doesn't crowd the POI |

**Two-tab check by hand** (local demo, by the builder):

- Tab A soaks; tab B sees the towel and monkeys arriving at the same moments, within 0.2 s.
- Tab A rides; tab B sees the ascent on the curve, the parasol and the landing.
- Both tabs grab one seat; the earlier one keeps it.

---

## 13. Risks and open questions

**Risks, each with its mitigation:**

1. **Fast vertical motion against 8 Hz presence.** Remote riders would look jerky. They follow the closed-form ascent
   from `t0`, and gliders are extrapolated from `v`.
2. **Long frames.** dt is capped at 1/15, and at 20 m/s that's 1.33 m per frame. The motor sub-steps at 1/60 or
   less, and the character controller's shape casts prevent tunnelling.
3. **Esc and pointer lock differ across browsers.** Browsers differ on whether the Esc that frees the mouse also
   reaches the page. Keep the existing `unlockedAt` guard (400 ms), and test Chrome, Safari and Firefox. E always
   works and the exit capsule is always visible, so nobody depends on Esc.
4. **Touch doesn't exist yet.** Non-desktop devices currently get `DesktopOnly`, so springs depends on the
   framework's touch layer. Gliding precision on a phone is harder; the assist is stronger on touch and the ledges
   are 4.9 m across.
5. **The camera inside the column could white out the screen.** The column fades to 25% for the rider; the mist
   overlay sells the spray instead.
6. **Transparency budget.** The springs' 40 puffs are already in use. Feature effects must borrow from the pool
   (`reserve`, `burst`), never add sprites.
7. **The chimney's size.** It's a 28 m new silhouette and a large shadow caster. Check the `aerial`, `drone` and
   `far` views and the shadow frustum (shadows only exist within ±85 m of the player).
8. **Builders are still editing springs files.** Coordinate the changes to `layout.ts`, `landmarks.tsx` and
   `steam.tsx`. Use filters, not `claim()`, so the random scatter stays as it is.
9. **Late joiners and clock skew.** There's no server time today. Eruptions and monkeys can be off by each client's
   skew (usually under 1 s). An optional `Date`-header offset brings it to about ±0.5 s.
10. **Supabase isn't configured locally.** The book and progress must work from `localStorage`, and migration 0002
    must be applied before production uses them. The feature never blocks on them.
11. **Uneven sector pools.** Water there is the lowest rim + 0.2, so seat checks may drop a seat. Review the shoot
    views.
12. **Random static monkeys** could sit on seats. `layout.ts` removes them.
13. **Motion sickness** from FOV kicks, shake and bob. These follow `prefers-reduced-motion` and stay small.
14. **The eye override.** Systems that read `player.pos` (prompts, gift proximity, visits) see the seat's position
    while soaking. That's harmless, but the framework builder should know.

**Open questions for the lead and the framework builder:**

- Should activities be a sub-state of mode `play` (proposed: the map, windows and shadows work unchanged) or a new
  mode?
- Should the touch layer ship with the framework, or later? Without it, the touch requirement can't be met.
- Is a one-shot presence `fx` field acceptable for moments like the castle's peak glow (section 14)?

**Owner questions:**

1. A 28 m dark basalt chimney with a glowing lantern on top would become a new landmark on the 8 o'clock side of the
   springs. Is that OK, or should the steam stair be lower (three ledges, about 21 m)?
2. A red paper parasol for the glide (the same umbrellas as the springs), or just floating on the steam?
3. The visitors' book at the sky bath: show the usernames of recent visitors (as the leaderboard does), or only
   counts?
4. Should a daily present or envelope ever be hidden on the steam stair or in the sky bath? The recommendation is no,
   so that a climbing challenge never stands between anyone and the daily puzzle.
5. Is the crater spout (a big vent in the volcano's crater lake, for a flight home) wanted, or out of scope?
6. In the local demo, should the scripted ghost players (riding, soaking, climbing) be on by default, or only behind
   a dev switch?
7. Castle questions: see section 14.

**Builder estimate:** about 40 focused hours for springs on top of the framework, plus about 3 more for the optional
pieces (ghosts, crater spout).

| Part | Hours |
|---|---|
| Geyser schedule and tells | 3 |
| Ride and glide with camera and parasol | 8 |
| Chimney and summit | 4 |
| Stair vents and assist | 3 |
| Soak and seats | 6 |
| Visiting monkeys | 5 |
| Multiplayer views and decor | 5 |
| Visitors' book and backend | 3 |
| Dev flags, simulate, shoot passes and tuning | 3 |

---

## 14. Castle check (sector 11)

### 14.1 Where it stands

- `fortress.ts` and `IceCastle.tsx` last changed at 01:15–01:16. `layout.ts` changed at 01:15; the other castle files
  are older.
- The code and the latest review shots (`scratchpad/shots/castle-p11/`) still show the old castle:
  - an ice-block medieval fortress: curtain wall at x ±15, z −18 to +13
  - a 12 × 10 m keep
  - a 6.3 m throne hall
  - a 38 m spire
  - royal-blue banners
  - a single point light at (0, 4.2, −12)
- **None of the owner's change is built yet:** no faceted palace, no great hall, no snow pillars, no snow pile with a
  hole.
- So this check is against the plan in `11-castle.md` ("Owner change") and the finisher's starting point.

What the plan gets right:

- the pillar heights (about 1–6 m)
- step and gap limits within the jump (each step ≤ 1.1 m, gaps ≤ 1.6 m)
- colliders on every pillar
- the pile with a child-shaped hole (arms up) and no collider in it
- subtle nods with no likenesses or names
- keeping the spot ids `throne`, `fountain` and `gate`

### 14.2 Where the plan, or the build so far, falls short of the owner's words

1. **"Be modeled off that castle."**
   - The fortress silhouette has to go: crenellated curtain wall, square keep, royal-blue banners, blue-flame
     braziers. The finisher must replace it with the faceted palace: a tall central faceted spire, slender side
     spires, a grand ice staircase up to the doors, and the snowflake on the façade.
   - Banners have no place on that palace. If any are kept, make them frosted crystal pennants.
   - There's a real ambiguity here (owner question 1 below). The pillar scene happened in the royal castle's
     ballroom, while the iconic "Frozen castle" is the ice palace. The plan's blend (palace outside, pillar room
     inside) is defensible, but the owner should confirm it.
2. **"The main room."** The pillars must be in the first room you walk into through the front doors, and visible
   from the doorway. Not a courtyard, not a side hall. The plan says "great hall", but nothing yet fixes it as the
   entrance room.
3. **The ceiling is too low.**
   - The plan says ≥ 9 m. Standing on the 6 m pillar puts the head at 7.76 m, and a jump reaches 9.32 m, so it would
     bump into a 9 m ceiling. Hanging icicle chandeliers would sit in the jump path.
   - Ask for at least 11 m of clear height over the pillar line. A faceted vault rising to 12–14 m reads better as a
     palace hall.
   - Hang the chandeliers away from the line, and put the fallen one on the floor away from it too.
4. **Domed tops against the character controller.**
   - Dome edges get steep. The controller starts sliding at 60°, and snapping only reaches 0.6 m, so players slide
     off domes.
   - Use flat cylinder colliders with radius ≥ 0.9 (1.0 is better for touch), with the visible dome at most 0.25 m
     above the collider. That reads as soft snow.
   - **The jump maths:** a 1 m step up gives 0.55 s of airtime, which covers about 5 m walking and 14 m running.
     Reach is easy; the challenge is stopping on a top 1.8–2 m across. Keep the gaps at ≤ 1.2 m if touch matters.
5. **The hole has to read.**
   - Face it toward the tallest pillar, so it says "someone jumped from the top and landed here". Its centre should
     be 1.5–2 m above the floor (the drop from 6 m), and it should be cut at least 0.5 m deep.
   - Size it for a child: about 1.3 m tall, about 1.6 m with the arms up, 0.7 m across the shoulders.
   - Shade the inside darker blue (about #7fa6d6 against pile white #f4f7fb) with a faint rim shadow, so the
     silhouette reads from the doorway, about 25 m away, and in the `poi` view.
   - The pile's collider should be a compound around the hole, leaving a slot about 1.0 m wide and 2.2 m tall, so a
     player can jump or tumble in.
   - The tiara nod should not be placed in or at the hole: nothing should suggest the injury.
6. **Remnants of the playtime, not sculpture.** In the film the pillars are part of a winter wonderland made indoors.
   Static pillars on a polished snowflake floor may read as an exhibit. Add:
   - drifts of snow across the floor around the pillars
   - a small glossy ice patch to slide on
   - the generic snowman (carrot nose, twig arms) inside the hall near the pillars, rather than elsewhere

   Keep the injury out entirely: no blast, no fallen figure, no white streak.
7. **Don't let the old brief's "Avenue of Pillars"** (ice pillars with blue-flame braziers along the approach)
   stand in for the snow pillars, or compete with them. Keep it subtle, or rename it "ice lanterns", so the snow
   pillars are clearly the pillars.
8. **Spots.**
   - Moving `throne` into the hall is fine, on a dais at the back, but never on a pillar or in the pile.
   - `fountain` should be the frozen fountain mid-splash.
   - Check both with `--spots`.

**A layout that satisfies all of this** (hall-local coordinates: origin at the hall's centre, +Z toward the doors,
floor at y 0):

- The hall is 20 × 28 m, with ≥ 11 m clear over the left half. The snowflake medallion (r 6) is in the centre.
- The pillar line:

  | Pillar | x, z | Height |
  |---|---|---|
  | P1 | −6.0, 7.0 | 1.0 |
  | P2 | −6.4, 4.0 | 2.0 |
  | P3 | −6.0, 1.0 | 3.0 |
  | P4 | −6.4, −2.0 | 4.0 |
  | P5 | −6.0, −5.0 | 5.0 |
  | P6 | −6.4, −8.0 | 6.0 |

  That's 3.03 m centre to centre: with top radius 0.95, gaps of 1.13 m and steps of 1.0 m.
- The pile is centred at (−6.0, −11.5): 3.5 m tall and 5 m wide, its front face at z −9.5, with the hole facing +Z
  toward P6.
- The throne dais is at the back centre, (0, −12). The fallen chandelier is at the front right, (6, 6).
- The POI's single point light rim-lights the pile.

### 14.3 What the feature phase should add beyond the static build

All of it is small and uses the same framework: toasts, progress flags, presence, dev flags.

- **A tiny parkour:**
  - Landing on each pillar top gives a soft snow puff and a rising chime: C, D, E, G, A, then high C on P6.
  - The next pillar's top shimmers with frost for 2 s as a hint.
  - On touch, a 0.6 m landing magnet helps.
  - Falling off is harmless (the drops are at most 6 m).
- **A gentle moment at the top.** Stand on P6 for 1.5 s and:
  - snow falls inside the hall for 8 s (a small indoor emitter in the existing snow style)
  - the chandeliers glimmer with an emissive pulse
  - a wave of frost glow runs outward across the snowflake floor over 2 s (one uniform)

  Others in the hall see it through a one-shot presence `fx: { k: 'peak', t0 }`. It's limited to one every 20 s per
  hall.
- **The flump:**
  - Drop from P6 into the hole and a trigger there gives a soft landing: the camera dips 0.5 m and recovers over
    0.6 s, a white flash at 35% for 0.4 s, and a snow puff. No thump.
  - The first time: a toast with the title "Soft landing" and the body "The snow pile caught you." That's original
    copy; there are no film lines anywhere.
  - Others see the puff.
- **Optional rising pillars:** only if the owner wants more than "just the pillars".
  - The pillars start as 0.3 m mounds, and each rises over 0.8 s as a player nears the one before it.
  - A pillar never rises under someone standing on it: check for a capsule within r + 0.5 and wait.
  - They sink back after the hall has been empty for 30 s.
- **Dev flags:** `?castle=pillars` (spawn at the hall door) and `?castle=peak` (stand on P6). A shoot view down the
  pillar line from the doorway.
- **Estimate:** 4–6 hours on top of the static build. Parkour feedback 2, the moment at the top 1.5, the flump 1,
  rising pillars (optional) 1.5.

**Castle owner questions:**

1. The ice palace (today's spec) with the pillar room inside, or the royal castle where the pillar scene happened?
2. Should the pillars stay "just the pillars", or rise as you climb, with a small reward at the top?
