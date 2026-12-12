# Real skiing at Pine Peak (sector 3, the ski lodge)

Design for build. Read alongside MASTER.md, 03-ski.md, UI.md, center.md and the shared activity framework spec.
Units are metres, seconds and m/s. Coordinates are world coordinates unless marked *local*. Hour 3's centre line
is +X. `P(r, lat)` is `ski/layout.ts` (`polar(3, r, lat / r)`). Positive lat and off point toward hour 4 (+z),
negative toward hour 2 (−z). Lodge-local to world: `world.x = 330 − local.z`, `world.z = local.x`.

The sector files are still being edited. Every position below is derived from a named constant (`RUNS`, `LIFT`,
`SUMMIT`, `JUMP`, `PARK`, `LO`, `DECK`, `SIDING`, `CHAIR_TOWERS`). Re-derive positions from those constants
instead of copying the numbers.

## 0. Decisions at a glance

- **Chairlift.** Board on the lodge's existing loading mat. You ride outward on one of the real moving chairs,
  seated in first person. Chair timing comes from the shared clock, so every player sees the same chairs. The
  lift runs like a detachable: 5 m/s on the line and 1 m/s in the stations. The ride takes about 47 s, and you can
  skip it. You get off on the summit deck with your skis already on.
- **Three timed runs.**
  - Green, *Snowberry*: a new 10 m road-run that winds down the south shoulder at no more than 12°.
  - Blue, *Summit Run*: the existing `summit-run`, keeping its GS gates.
  - Black, *Ibex Bumps*: the existing `ibex-moguls`, with moguls that the physics can feel.

  *Fox Trail* (`fox-run`) changes from red to blue and becomes an untimed run with three rollers. A cat track,
  *Ridge Road*, links the summit deck to the Fox and Ibex starts.
- **Ski physics.** A custom integrator on an analytic ride surface. It covers gravity along the fall line, edge
  grip (carving versus skidding), the plough and skid brakes, tuck, pole pushing, soft speed caps by zone,
  ballistic air, crash rules for landings and obstacles, and a 1.4 s recovery after a fall. There is one
  `useFrame` (the framework's), and nothing is allocated per frame.
- **Run-out.** All finishes funnel into a 6 m ski-through past the lodge, then onto the *Glide home* trail along
  the spoke path. A friction ramp in the clearing stops skiers 50–66 m from the tree.
- **The terrain answer.** If both ends sit at h = 0, no terrain profile can carry a gliding skier 182 m from the
  lodge to the clearing, because friction and drag need about **5 m of net drop** (1.6–1.8°). Recommendation:
  raise the ski POI pad to **+5 m** and lay a smoothed, constant-grade fan from r 104 to r 286. That gives
  **1.77°** on the spoke path, far under the 12° limit. If the pad can't move, use the same lane smoothing plus
  a 1.7° *virtual* glide assist that applies only in ski mode (section 4.1). The code supports both and picks
  automatically from the pad height.

---

## 1. Experience

**The loop takes about 2 minutes: rack → lift → summit → run → glide home → tree.**

1. **Arrive.** From the tree, the hour-3 spoke now climbs gently and visibly toward the lodge, which sits 5 m up
   on its pad with the mountain behind it. The hour-3 gateway shows crossed skis. A groomed corduroy strip, the
   *Glide home* trail, runs down the middle of the path.
2. **Gear up, optional.** At the rental counter or any public ski rack, the prompt **Put on skis** puts you in ski
   mode where you stand. You can ski the lower slopes, the snow park and the trail home without riding the lift.
3. **Board.** Walk through the rope maze onto the rubber loading mat. The prompt **Ride the chairlift** handles
   skis for you: if you aren't wearing them, you get them. You're snapped to the yellow load line, facing the
   mountain. A small countdown dial in the prompt shows the next chair (at most 3.5 s away, because chairs crawl
   through the station at 1 m/s). The chair scoops you up and the camera settles to seated eye height. Two seconds
   later the safety bar swings down into view, with your skis dangling over the footrest.
4. **Ride (about 47 s).** The chair accelerates out of the station to 5 m/s and climbs toward the summit over the
   apron and the runs. Below you, other skiers carve, and the finish arches and the jump tower pass by. Chairs
   coming down pass about 3.6 m to your left. You can look around freely. The glass capsule at the top shows
   *Pine Peak chair · 0:38 to the top* with a thin progress line. *Skip to the top* is always available, and so
   is *Get off*.
5. **Summit.** The chair slows into the top station. The bar lifts 4 s before the deck, and you slide off down the
   unload ramp onto the summit flat at about 2.5 m/s, already skiing. Signs point to the runs.
6. **Run.**
   - The *Summit Run* start line is just below the summit edge, and the *Snowberry* road leaves from the
     south-west corner.
   - *Ridge Road* glides along the summit toward hour 4, past the *Fox Trail* top to the *Ibex Bumps* start.

   Crossing a start line starts the timer. The run takes 10–17 s of carving, with GS gates on the blue, moguls on
   the black and gentle switchback turns on the green.
7. **Finish.** You pass under the finish arch and the time locks. A glass finish card rises from the bottom showing
   the time, any personal best, your rank today, *Ride again* and *Times*. You keep moving while it's open.
8. **Glide home.** Nets and slow-zone banners funnel everyone through the *Glide home* arch into the ski-through
   past the lodge deck. The trail beyond drops 5 m over 182 m, steady enough that a tuck holds about 8.6 m/s
   (19 mph) without any input. You pass the lamps, the Pine Peak arch and the gateway. On the trampled snow of
   the clearing, friction rises and you coast to a stop in the inner plaza, 50–66 m from the tree. After 1.2 s
   standing still, your skis come off: *Skis off. Ride again from the lodge.*

**Social.**
- Riders who board the same chair share it, up to 4 seat slots, and see each other seated.
- Other players appear skiing, in a proper ski pose with skis and poles, or seated on their actual chair.
- There's a daily leaderboard and an all-time leaderboard for each timed run.

**Never trapped, and the daily puzzle comes first.**
- **Esc** or the glass ✕ ends the activity at any time:
  - On skis, you skid to a stop in at most 0.6 s and step out (after landing, if you're in the air).
  - On the chair, the screen fades out and back in at the nearer terminal.
- Opening the menu, map or puzzle panels, or a gift cinematic, suspends ski physics. The skier freezes in place
  and the current run is no longer timed.
- Fast travel takes your skis off.
- Gift prompts always win over ski prompts.

---

## 2. Controls

| Action | Keyboard + mouse | Touch | Notes |
|---|---|---|---|
| Put on skis / ride the lift / read the trail map | **E** at the prompt | Tap the prompt capsule | Uses the existing prompt system |
| Steer | **A D** or **← →** | Left stick, x axis | Key input is smoothed (τ 0.12 s). The stick is analog. |
| Tuck (moving) / pole push (slower than 4.5 m/s) / absorb in moguls | **W** or **↑** (hold) | Stick up | One input; the effect depends on speed and terrain |
| Brake: plough under 7 m/s, skid at 7 m/s or more | **S** or **↓** (hold) | Stick down | Holding it while stopped keeps you parked on slopes up to 19° |
| Hop / pop off a lip | **Space** | **Hop** button (64 px) | 0.6 s cooldown. Popping within 0.12 s of a lip adds height. |
| Spin in the air (phase 1.5) | **A D** while airborne | Stick x while airborne | You must land within 55° of your direction of travel |
| Camera: behind / first person | **C** | Camera button (44 px) | Saved as a setting |
| Look around | Mouse (pointer lock) | Drag on the right half of the screen | Behind view: orbits up to ±60° and recentres after 1.2 s. First person: head turn up to ±100°. |
| Restart the timed run / ride again | **R** | *Ride again* on the finish card | Fades to the run's start, so you skip the lift |
| Take off skis | **Esc** | ✕ at top right | Skid stop of at most 0.6 s, then you're walking |
| Lift: skip to the top | **Space** | *Skip to the top* button | Available 2 s after boarding |
| Lift: get off | **Esc** | ✕ at top right | Fades to the nearer terminal |

Optional gamepad: left stick to steer and tuck or brake, RT to tuck, LT to brake, A to hop, Y for the camera, B to
exit. Mouse X never steers: the mouse is camera only, which keeps steering identical on keyboard and touch.

---

## 3. Mechanics and tuning

### 3.1 Ride surface (`skiing/surface.ts`)

The surface is analytic, not a Rapier ground contact, so the skier can be fast, smooth and fly properly. Each
sample returns `{ h, nx, ny, nz, zone, mu, cap, grip, lane }`.

- **Height `h`.** Interpolate barycentrically on the same 4 m triangulation that Ground.tsx builds (cells
  `a=(ix,iz) b=(ix,iz+1) c=(ix+1,iz+1) d=(ix+1,iz)`, triangles `(a,b,d)` and `(b,c,d)`). The skis then sit
  exactly on the visible snow. Cache the four corner heights per cell.
- **Normal `n`.** Use the analytic gradient of `groundHeight`, by central differences with e = 0.75 m, so the
  forces stay smooth instead of jumping at every 4 m facet.
- **Features**, each with an AABB, read from the same data that draws the props:
  - **Moguls on Ibex.** Ellipsoid caps from the shared `MOGULS` list (runs.ts):
    `max(0, 0.8s·√(1 − (u/1.5s)² − (w/1.3s)²) − 0.16s)` in each mogul's rotated frame. Look them up with a
    3.5 m grid hash and take the max of the 3×3 neighbours.
  - **Park kickers** (kicker-local, riders +Z, |u| ≤ 3): ramp `y = 1.6t²` with `t = (w+8)/5` for w −8 to −3; a
    table at 1.6 for w −3 to 1.2; a landing for w 1.2 to 8 that matches park.ts's landing curve.
  - **Summit unload ramp**: a linear ramp patch fitted to `summitTerminal`'s ramp.
  - **Eagle Jump in-run** (phase 2).

  Additive bumps (moguls) add to the ground. Absolute surfaces (kickers, ramp, in-run) use
  `max(ground, surface)`.
- **Rollers, roads, the lane and the jump landing hill are terrain** (ski.ts). The surface reads them through
  `groundHeight` for free.

### 3.2 Zones (`skiing/zones.ts`)

Zones are classified from the existing `runDist`, `apron`, `parkMask` and the new `laneMask` and `roadMask`, in
the priority order of the table below. The cap is a soft governor (section 3.3).

| Zone | μ (snow friction) | Cap (m/s) | Edge grip (m/s²) | Notes |
|---|---|---|---|---|
| Snowberry road and Summit Run lower bowl (green) | 0.035 | 12 | 11 | *Slow zone* banners at the top and the finish |
| Summit Run (blue), Fox Trail (blue) | 0.035 | 17 | 11 | |
| Ibex Bumps (black) | 0.04 | 22 | 9 | Moguls; crouching absorbs |
| Ridge Road | 0.025 | 9 | 11 | Groomed cat track |
| Off-piste, inside the wedge | 0.05, plus powder drag 0.004·v² | 16 | 8.5 | Slower and looser |
| Snow park | 0.035 | 14 | 11 | Kickers are features |
| Apron and finish (r 362–412) | 0.03 | 12 | 11 | |
| Ski-through across the lodge pad | 0.02 | 10 | 11 | *Slow zone* |
| *Glide home* lane (r 104–290) | 0.02 | 10 | 11 | Lane assist (section 3.8) |
| Clearing, r < 104, all azimuths | `0.025 + 0.375·(1 − smoothstep(34, 70, r))` | 8 | 11 | The stop zone |
| Outside the ski wedge, r ≥ 104 and \|off\| > 15° | — | — | — | Skid stop, then skis off: *Skis stay on Pine Peak.* |

### 3.3 The step (`skiing/physics.ts`, pure and testable in node)

Use fixed 1/120 s substeps, at most 4 per frame (frame dt clamped to 1/30). `g_ski = 11` applies in ski mode only;
walking keeps 26. The extra 12% over real gravity gives snappier air, and every distance ratio below is
independent of g.

```
state: p, v (3D), yaw, edge (visual lean), grounded, crouch, wobble (s), tumble (s), spin
input: steer ∈ [-1,1], throttle ∈ [-1,1] (+ tuck/push, − brake), pop (edge)

S = surface(p)                                     // cached from the previous substep
if grounded:
  a  = g·(down − (down·n)n)                        // gravity along the surface (fall line)
  f  = normalize(projectOnPlane(dir(yaw), n)); s = n × f
  // steering: rate-limited, slower when fast, in a tuck or wobbling
  ω  = steer · 2.6/(1 + |v|/9) · (tuck ? 0.65 : 1) · (wobble > 0 ? 0.4 : 1);  yaw += ω·dt
  // edge grip: remove lateral velocity up to grip·n_y·dt; return η of it forward (carve vs skid)
  vs = v·s; dvs = clamp(vs, ±S.grip·n_y·dt); v −= dvs·s
  β  = atan2(|vs|, max(0.01, v·f)); η = β < 12° ? 0.9 : max(0, 0.9·(1 − (β − 12°)/33°)); v += η·|dvs|·sign(v·f)·f
  // resistances, opposing v̂
  μ  = S.mu + (brake && |v| < 7 ? 0.22 : 0)
  r  = μ·g·n_y + k·|v|² + capDrag + (brake && |v| ≥ 7 ? 5.5 : 0)      // k = tuck ? 0.0016 : 0.0035
  capDrag = |v| > cap' ? 1.5·(|v| − cap')² : 0                          // cap' = S.cap + (tuck ? 1.5 : 0)
  // pole push: throttle > 0, |v| < 4.5, slope < 8°
  a += f · 2.2·(1 − |v|/4.5)
  assists (3.8); v += (a − r·v̂)·dt; p += v·dt
  S' = surface(p)
  takeoff if  p.y − S'.h > 0.04                                     // a lip or a drop
         or  (|v| > 6 && κ_along_v · v_along² < −g·n_y)             // a crest: the surface falls away faster than gravity
  else      p.y = S'.h; v −= min(0, v·n')·n'                        // remove only the into-surface part
else (air):
  v.y −= g·dt; v −= k·|v|·v·dt; p += v·dt; yaw += steer·3.2·dt (spins, phase 1.5)
  if p.y ≤ S'.h: land()
obstacles: castShape(ball 0.4 m at p + 0.9 up, displacement v·dt) → respond (3.7)
hard limit |v| ≤ 30
```

- `κ_along_v` is a 3-tap second difference of `h` along v̂ (d = 0.75 m), evaluated only above 6 m/s.
- **Pop**: +2.6 m/s vertical (+1.2 extra on a lip). Pop counts as a takeoff.
- **Auto kick-turn**: if |v| < 0.5 and yaw points more than 100° from the fall line, yaw rotates toward across the
  slope at 1.5 rad/s. You never slide backward.
- **Edge hold**: if |v| < 0.3 with no throttle, or with brake held, a static μ of 0.35 parks you on slopes up to 19°.

### 3.4 Speeds this produces (sanity numbers)

| Situation | Result |
|---|---|
| Lane at 1.77°, μ 0.02, tuck / upright | Terminal **8.6 / 5.8 m/s** (19 / 13 mph) |
| Green caps on its 10–12° road | Holds 12–13.5 m/s |
| Blue 14–17° pitches | Capped at 17–18.5 m/s; hard turns skid (lateral need over 11 m/s² above about 13 m/s at full steer) |
| Black | 18–22 m/s on smooth sections. Moguls pull it down to 9–13 through landing losses. |
| Kicker lip 32.6° at 8 m/s | About 0.8 s of air, landing on the knuckle or in the sweet spot. At 12 m/s you overshoot onto the flat (a rough landing). |
| Fox Trail roller (1.1 m tall, 14 m long; crest curvature 0.111 /m) | Lifts off above 9.8 m/s; 0.3–0.6 s of air at 13–16 m/s |

### 3.5 Brake, plough, tuck, push

- **Under 7 m/s**, S is a **plough**: μ + 0.22 (about 2.4 m/s²). In first person the ski tips close into a wedge
  (±12°).
- **At 7 m/s or more**, S is a **skid** (hockey stop): 5.5 m/s² of deceleration, the skis visually turn 60° across
  the direction of travel, and a spray burst fires.
- **W at 4.5 m/s or more** is a **tuck**: k drops from 0.0035 to 0.0016, the cap rises by 1.5, steering is ×0.65,
  and the camera lowers. Under 4.5 m/s on slopes below 8°, W **poles**: 2.2·(1 − v/4.5) m/s², with a
  first-person pole plant every 0.55 s.

### 3.6 Air and landing

The flight is ballistic with drag. On landing, `v_n = −v·n` and `slip` is the angle between yaw and the
horizontal velocity:

| Landing | Rule | Outcome |
|---|---|---|
| Clean | v_n < 6.5 (×1.3 while crouched) and slip ≤ 55° | Velocity projected onto the surface; v ×(1 − 0.015·v_n); squash pose |
| Rough | 6.5 ≤ v_n < 10 (×1.3 crouched) | v ×0.8; wobble 0.4 s (steering ×0.4); camera dip |
| Crash | v_n ≥ 10, or slip > 55° above 6 m/s | Tumble (3.7) |

Spins (phase 1.5): if total |spin| is at least 300° with a clean landing, show the toast chip *360*. At least 660°
gives *720*.

### 3.7 Obstacles, crash and tumble

- **Detecting obstacles.** Run one Rapier `castShape` per substep while |v| > 1: a ball of radius 0.4 at hip
  height (0.9 m), swept by `v·dt`. Use `filterExcludeRigidBody(player)` and a predicate that skips the ground
  collider handle and the registered **rideable** handles (park kickers' boxes). Argument objects are reused, and
  the call returns null (no allocation) when nothing is hit.
- **Response**, where `v_n = −v·n_hit`:
  - v_n < 4: slide along the obstacle (remove the normal component).
  - 4 ≤ v_n < 7: **bump**. v ×0.6, wobble 0.5 s, a small camera shake.
  - v_n ≥ 7: **tumble**.
- **Tumble** (1.4 s):
  - The skier slides along the surface with μ 0.6, inside the collision response.
  - Behind view: the avatar cartwheels. First person: the camera rolls 360° and pitches, with a snow burst.
  - Reduced motion: a 0.3 s white flash instead of rolling.
- **Recovery.** You stand at the stop point facing the fall line at v = 0. If that point is inside a collider or on
  a slope over 30°, you stand at the nearest centreline point of the run or road, uphill of where you stopped. The
  toast is *Yard sale! Back on your skis.* the first time in a session, then *Back on your skis*. During a timed
  run the timer keeps going: the time lost is the penalty.
- **Small firs.** Firs with `k ≤ 0.74` have no colliders and remain pass-through, as they are for walkers. Keep
  `firDensity` at 0 within 7 m of road and lane centrelines so this rarely shows.

### 3.8 Assists and boundaries

- **Lane assist** applies on *Glide home* and the ski-through, where `lane > 0`. After 0.4 s with no steering
  input:
  - yaw eases toward the lane tangent at 0.9·lane rad/s;
  - a lateral centring acceleration of 0.5·clamp(lat/6, −1, 1) m/s² pulls toward the centreline.

  Steering cancels the assist immediately. The terrain dish (section 4.1) does the same job physically.
- **Virtual glide assist** (fallback B only, when `POI_PAD_Y[3] < 4`): on the lane, accelerate along −r̂ by
  `g·sin(1.7°) − g·max(0, actualGrade)`.
- **Boundaries**:
  - Leaving the ski wedge at r ≥ 104 triggers a skid stop and skis off, with *Skis stay on Pine Peak.*
  - The play radius is already walled by edge hills; skiers can't climb them.
  - In the clearing, after 1.2 s below 0.3 m/s, skis come off with *Skis off. Ride again from the lodge.*

### 3.9 Camera (activity camera mode)

| Mode | Spec |
|---|---|
| **Behind** (recommended default) | Target at the skier + 1.2 m. Camera 4.6 m behind along a heading blended 70% velocity and 30% yaw, 1.9 m up. Critically damped spring, ω 6. Clamped to at least 0.7 m above the surface. Horizon held in the air. FOV 70 → 78 with v/22. Mouse orbit up to ±60°, recentring after 1.2 s. |
| **First person** | Eye 1.45 m (1.15 in a tuck). Roll = 0.35 × lean, at most 12°. Pitch follows the slope at 50%. FOV 72 → 82. The ski rig (2 skis, 2 poles) is visible at the bottom of the view and leans with the carve. |
| **Lift** | Eye 0.82 m above the seat top, 0.05 m back. Yaw ±110° and pitch −65°/+30° around the chair's heading. ±1.2° sway when passing a tower (off with reduced motion). |

With reduced motion there is no roll, no FOV kick and no tumble spin (fades instead), and camera springs are 1.5×
stiffer.

### 3.10 Chairlift ride (`ski/liftTiming.ts`, `skiing/LiftRide.ts`)

- **Detachable timing**:
  - Speed along the loop is `v(s)`: 5.0 m/s on the line and 1.0 m/s inside each station, with linear 8 m ramps.
  - Base station zone: from x 338 on the arriving line, around the bullwheel, to x 338 on the departing line.
  - Summit station zone: from x 531 arriving, around the summit wheel, to x 531.
  - Precompute `τ(s) = ∫ds/v` as a 512-entry LUT over the existing `express.loop` (about 426 m), giving
    `τLen ≈ 111 s`.
  - Chair *i* at shared time T: `τ_i = (T + i·τLen/32) mod τLen`, then `s_i = τ⁻¹(τ_i)`.
  - With 32 chairs: one every **3.5 s**, about 16 m apart on the line and 3.5 m apart in the stations.
  - **T is `worldTime()`** (clock.ts `now()/1000` with the server offset, wrapped mod τLen in float64), not the
    R3F clock, so all clients agree.
- **Load point.** On the up line (`z = LIFT.z + LIFT.gauge` = 11.8) at x 334.9 (the yellow line). The seat is about
  1.25 m above the pad.
- **Unload point.** On the up line at x 533.5, over the summit deck (x 531–538).
- **Boarding.** In the board zone (the rubber mat, world x 331.7–335.1 and z 11.0–13.2, plus 0.5 m), pressing E:
  1. Picks the chair with the smallest `(τ_load − τ_i) mod τLen ≥ 0.6 s`; the ETA is that value.
  2. Snaps the player to the load line facing +x and shows the countdown.
  3. On arrival: mode becomes `lift`, the player's collider is set to sensor, and the camera blends to the seated
     eye over 0.35 s.

  Walking off the mat before the chair arrives cancels boarding.
- **Seat slots.** −0.9, −0.3, +0.3, +0.9 m along the seat (fit these to `chairParts`' seat width). The first free
  slot is taken, using the remote riders' presence (`v = [chair, slot]`). The rider's transform each frame is
  `chairPose(i, T)` (grip position, travel yaw) plus the seat offset in the chair frame. The seat faces chair-local
  +Z (verify that MovingOnLoop orients +Z along the travel tangent).
- **Rider rig.** A lowered safety bar, the footrest and the rider's dangling skis: 3 meshes, drawn only while
  seated. The instanced chair's raised bar sits above and behind the eye and can stay.
- **Ride.** About 3 s at 1 m/s to the station exit, 2.7 s accelerating, about 36 s on the line, 2.7 s
  decelerating and 2 s to the unload point: **about 47 s** in total. The bar lifts at `τ_unload − 4 s`.
- **Unload.** At `τ_unload` the rider is placed at the seat's front edge, projected onto the unload ramp feature,
  and switched to ski mode with v = 2.5 m/s along the ramp's fall direction. If a panel or menu is open, v = 0 and
  ski mode starts suspended. **Nobody ever rides around the bullwheel.**
- **Skip.** Space or the button (after 2 s) fades out over 250 ms, unloads as above with v = 0, and fades in over
  250 ms.
- **Get off.** Esc or ✕ fades out, then:
  - if progress is under 50%: you stand on the platform's exit side (local (12.1, −1.2), world x 331.2, z 12.1),
    on foot, with *Back at the lodge*;
  - otherwise: you're placed as at unload, with *You're at the summit*.

### 3.11 Timing

- **Gate lines** are 2D segments (section 4.4). They're tested by segment intersection with each substep's motion,
  pre-filtered by a radius band of ±30 m.
- **Run states**:
  - *Armed*: entered the summit area.
  - *Timing*: crossed the start line moving downhill.
  - *Finished*: crossed the finish line with both checkpoints, in order.
  - *Void*: a checkpoint was skipped, you were more than 25 m outside the run corridor for over 1 s, or the run
    was paused. The HUD timer greys out with the chip *Not timed*.
- **Summit Run GS gates** stay where runs.ts puts them (r 406–526 every 12 m, ±4.5 m off the run line). Each gate
  is a 6 m segment from the turning pole outward. Missing one adds **+3 s** (chip *+3 s*).
- **Result** `{ run, ms, splits: [cp1, cp2], crashes, missed }` is submitted (section 6). Penalties are added
  server-side.

### 3.12 Run-out validation (scratch bot sim, g 9.81, PAD 5, lane μ 0.02, tuck when straight)

| Quantity | Result |
|---|---|
| Speed leaving the ski-through (r 286) | 4.2–8.6 m/s |
| Speed entering the clearing (r 104) | 5.2–7.8 m/s |
| Pole pushing needed after the finish | ≤ 9 s, only for the slowest (always braking) bot |
| PAD 0 with no assist | **22–49 s of pole pushing** on the trail. This is the failure the pad raise fixes. |
| PAD 0 with a 1.6° virtual grade | Same as PAD 5 (≤ 4 s of pushing) |

Clearing stop radius (g 11, upright drag) for each entry speed at r 104, with the zone formula from section 3.2:

| Entry speed (m/s) | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|
| Stop radius (m) | 89 | 78 | 66 | 60 | 56 | 53 | 51 | 49 |

If the centre can only keep the axis clear down to r 62, use `smoothstep(50, 84, r)`, which stops skiers at r 61–74.

### 3.13 Tuning block (one exported `SKI` const)

```ts
export const SKI = {
  g: 11, substep: 1 / 120, maxSubsteps: 4, hardMax: 30,
  drag: { upright: 0.0035, tuck: 0.0016, powder: 0.004 }, capK: 1.5, tuckCapBonus: 1.5,
  steer: { rate: 2.6, falloff: 9, tuck: 0.65, wobble: 0.4, keySmooth: 0.12, air: 3.2 },
  carve: { eta: 0.9, beta0: 12, beta1: 45 },
  brake: { ploughMu: 0.22, skidDecel: 5.5, skidAbove: 7, holdMu: 0.35 },
  push: { accel: 2.2, below: 4.5, maxSlopeDeg: 8 },
  pop: { up: 2.6, lipBonus: 1.2, lipWindow: 0.12, cooldown: 0.6 },
  land: { rough: 6.5, crash: 10, crouchMul: 1.3, slipDeg: 55, loss: 0.015 },
  hit: { slide: 4, crash: 7, bumpKeep: 0.6 }, tumble: { time: 1.4, mu: 0.6 },
  takeoffGap: 0.04, laneAssist: { yawRate: 0.9, centre: 0.5, idle: 0.4 },
  virtualGradeDeg: 1.7, clearing: { mu0: 0.025, mu1: 0.4, r0: 34, r1: 70, stopIdle: 1.2 },
  lift: { rope: 5, station: 1, ramp: 8, count: 32, skipAfter: 2, barUpLead: 4, unloadSpeed: 2.5 },
} as const
```

---

## 4. Layout

### 4.1 The terrain answer: from the clearing (r 104) to the lodge

**Why the current profile can't work.** Over a lane of length L with no net drop, a glider keeps
`v² = v₀² − 2g(μL + drag losses)`. With μ 0.02 over the 182 m from r 286 to r 104, that needs v₀ ≥ 8.9 m/s at
the trail head with no drag at all. With tuck drag it needs about 12 m/s, and about 13 m/s back at the lodge
because of the 88 m flat pad. Greens arrive at 5–8 m/s and stall.

Dips and rises don't help: they only convert speed into height and back, and lose energy to friction along the
way. The pad is pinned to h = 0, the clearing is held at 0 by shape.ts, and the 4 m/90 m POI rule spans the whole
wedge (its half-width at r 330 is 88 m), so **there is no room for a drop unless the pad moves**. The required
drop is `μL + k·v²·L/g ≈ 3.6 m + 1.3 m ≈ 5 m`.

**Recommendation A (needs owner approval): raise the ski pad to +5 m.**

1. **shape.ts** gets `POI_PAD_Y = { 3: 5 }`. Inside `groundHeight`, add
   `padLift = Σ POI_PAD_Y[h] · (1 − smoothstep(POI_FLAT, POI_FLAT + POI_BLEND, d_h))`. Also export the drift
   expression as `drift(x, z)` so biomes can cancel it. Pois.tsx, HiddenGifts.tsx and SkiLodge.tsx follow
   automatically, because they place things relative to `poiCenter`.
2. **Fan** (ski biome). Over the whole wedge, add `fan = PAD · S(r) · taper(off)`:
   - `S(r)` is 0 at r ≤ 104 and 1 at r ≥ 286. It is linear between r 124 and r 266, with parabolic eases over
     r 104–124 and 266–286. With `u = (r − 104)/182` and `e = 0.11`:
     ```
     S = u < e   ? u²/(2e)/(1−e)
       : u > 1−e ? 1 − (1−u)²/(2e)/(1−e)
       :           (u − e/2)/(1−e)
     ```
   - `taper = 1 − smoothstep(11.5°, 15°, |off|)`, so the neighbouring sectors see no change at the wedge borders.
     The steepest taper slope is about 20°, in open snow only.
   - The whole mountain rises by 5 m with it: the summit flat ends up at about 34.5.

   | r | 104 | 124 | 150 | 200 | 250 | 266 | 286 to 374 (pad) |
   |---|---|---|---|---|---|---|---|
   | h (m) | 0 | 0.31 | 1.11 | 2.65 | 4.20 | 4.69 | 5.00 |

   **The steepest grade on the spoke path is 1.77°, against the 12° limit.**
3. ***Glide home* lane** (ski biome):
   - `laneMask = (1 − smoothstep(6, 14, |lat − latC(r)|)) · smoothstep(96, 104, r) · (1 − smoothstep(290, 300, r))`.
   - On the lane, the biome returns `fan − dish − drift(x, z)`. This cancels the shared drift and the biome noise,
     whose ±1 m undulations (up to ±4° locally) stall gliders on a 1.8° grade.
   - `dish = 0.2 · max(0, 1 − (lat/6)²) · smoothstep(104, 120, r)` is a gentle self-centring trough.
   - The result is a dead-straight, constant grade 12 m wide, blending into the natural snow by ±14 m.
   - The ring path, the gateway and the clearing are untouched, because the fan is 0 for r ≤ 104.
   - Set `firDensity` to 0 for |lat| < 9 between r 104 and 290. `groomAt` returns `laneMask`, and Groomed.tsx's
     range starts at r 100.
4. **Fixes for absolute heights.**
   - In Lifts.tsx, the base wheel `a = [LIFT.x0, LIFT.wheelY, LIFT.z]` becomes
     `LIFT.wheelY + POI_PAD_Y[3]`. It's the one absolute y found; grep for others.
   - In the shoot tool, the POI terrain rule becomes `|h − padY| ≤ 4 m within 90 m`.
5. **Train.** The hour-3 halt sits either at pad level (+5) with gradients of 2.5% or less, or in a shallow cutting
   at 0 with a stair up to the pad (the biome adds a cutting mask along the track). See section 13.

**Fallback B (the pad stays at 0).** Keep everything in step 3 (lane smoothing, dish, grooming), but with a fan of
0, and enable the virtual glide assist (section 3.8). The trail looks flat while skiers glide at the same speeds.
Fallback B changes no shared terrain, so the train and the POI rule are untouched.

### 4.2 Lodge pad ski-through (r 372 down to 286)

- **Centreline**: `latC = 0`, except −0.5 for x 318–342, between the deck stairs and the siding.
- **Keep-clear box**: world x 286–372, z −3.6 to +2.7. No new props or colliders go inside it. Existing edges:

  | Edge | Position (world) | Lodge-local origin |
  |---|---|---|
  | Siding posts | z 3, at x 331.2 and 337.2 | local x 3/5, z −1.2/−7.2 |
  | Deck rail | z −4.5 | |
  | Deck stairs | z −4.2, x 326.4–329.2 | |
  | Snowman | (311.8, −5.4) | |
  | Approach lamps | z ±3.6, x 288–305 | |
  | Lift tower | P(356, 7.5) | |
- **Rope line**: knee-high posts and rope along both corridor edges, with walk-through gaps every 8 m. For skiers
  they act as soft guides: a repulsive push of 2 m/s² within 1 m, plus a steering nudge. They have no colliders.
- **Signpost**: move runs.ts `sign(372, −2)`, which stands on the line, to `P(374, −8)`.

### 4.3 Funnel and finishes (the apron, r 370–410)

- **Funnel nets.** Two soft net lines, drawn as nets. For skiers they repel (1.2 m band, steering along the net,
  10% speed loss). They have no colliders, so walkers can pass.
  - +z side: P(408, 62) → P(398, 34) → P(388, 14) → P(378, 6) → P(370, 4.4).
  - −z side: P(408, −50) → P(398, −36) → P(388, −16) → P(378, −6) → P(370, −4.4).
  - The tower at P(378, 8.5) stays outside the funnel. The tower at P(400, 9.5) is inside it: give it the orange
    tower pad.
- **The *Glide home* arch**: posts at P(370, −4.4) and P(370, 3.6), 4.8 m of clearance, with a *Slow zone*
  banner.
- **Finish lines.**

  | Finish | Position | Notes |
  |---|---|---|
  | Summit Run and Snowberry (shared) | Across the summit-run channel at r 404 (lat −43 to −13) | If the existing `finish` district (386, −24.5) already has an arch, use its radius instead |
  | Ibex Bumps | r 400, lat 41–59 | |
  | Fox Trail | — | Untimed, no line |

### 4.4 Summit: unload, start lines, Ridge Road

- **Unload.** Fit the ramp feature to `summitTerminal`'s unloading ramp ("sloping off to the side"). Skiers leave
  at about 2.5 m/s onto the summit flat (centre (547, 2), radius 12).
- **Start lines.**

  | Run | Start line | Placement |
  |---|---|---|
  | Summit Run | r 528 across the channel, lat −43 to +5 | Just below the flat's edge. The viewpoint props (peak sign, telescope, bench) stay on the flat above it. |
  | Snowberry | Across the road's first segment at P(532, −38) | South-west corner, past the thermometer (539, −24) and the racks (545, −25) |
  | Ibex Bumps | r 540, lat 92.5–110.5 | `ibexLat(540) = 101.5 ± 9` |
- **Checkpoints.** Summit Run at r 480 and r 440 across the channel. Snowberry at the road waypoints (488, −58) and
  (444, −32). Ibex at r 480 (lat 90.2 ± 9) and r 440 (lat 71.6 ± 9).
- **Ridge Road** (a new road channel: 7 m flat, blended out to 12 m, design grade 2.5° downhill, cut 2.5 m or
  less). Waypoints (r, lat):

  `(533, 12) → (531, 24) → (538, 36) → (546, 43)` *[Fox Trail top]* `→ (540, 62) → (542, 82) → (541, 100)` *[Ibex start]*

  It runs 3 m from the summit bench (536, 21) and the map board (538, 16). Check its clearance from the T-bar top
  station (545, 70), and pull it in toward the tree if needed. Keep r ≤ 546 so it stays clear of the edge hill.
  Expect about 15 s of gliding and occasional poling to reach Ibex.

### 4.5 Runs

| Run | Grade | Source | Line | Width | Grade profile | Features | Par / minimum plausible time |
|---|---|---|---|---|---|---|---|
| **Snowberry** | Green ● | **New road-run** in ski.ts `ROADS` | P-waypoints (532,−38) → (520,−52) → (504,−60) → (488,−58) → (472,−50) → (458,−40) → (444,−32) → (436,−30), then the summit-run lower bowl to the finish | 10 m flat, blended out to ±16 | Constant grade from the start height to `h(436, −30)`, about 10–12° | Wide turns, no moguls, firs at least 8 m from the edges, *Slow zone* banners at the start and at r 410, cap 12 | 16 s / 10 s |
| **Summit Run** | Blue ■ | Existing `summit-run` (blue) | `lat = −24 − 7·sin((r − 380)/38)` | 30 → 52 m | 30° summit shoulder (the blend), 14–16° at r 495–520, 9° at r 450 | Existing GS gates (9–11), cap 17 | 11 s / 7 s |
| **Ibex Bumps** | Black ◆ | Existing `ibex-moguls` | `0.188r − 25·(1 − ss(405, 470, r))` | 18 m | 18° top, the mogul field from r 436 to 536 | Analytic moguls (shared `MOGULS`), glade firs 2 m off the edges, cap 22 | 15 s / 6.5 s |
| **Fox Trail** | Blue ■ (recoloured from red) | Existing `fox-run` | As now | 24 m | As now | Rollers at r 488, 452 and 418: `1.1·½(1 + cos(π(r − r_k)/7))` for \|r − r_k\| < 7, inside the channel with 3 m soft edges | Untimed |

- **Building the Snowberry road.** Precompute the waypoint heights at module load: `hw = base height + drift`.
  The road surface is linear in arc length, and `bh = h_road(s) − drift` inside `roadMask`. Shift waypoints by up
  to ±8 m lat to keep the road at least 6 m outside `jumpMask` (the knoll's flank reaches about lat −60 at r 478),
  clear of glade, bowl and avalanche features, and with cut or fill of 3 m or less. Check with a print script, the
  same way as in section 12.
- **Optional softening for the blue.** Widen the SUMMIT blend from 24 m to 30 m over azimuths facing the tree
  ±50°, to tame the 30° shoulder.

### 4.6 Snow park

- **Phase 1.** Register the three kickers (P(266/244/222, 25)) and their box colliders as **rideable**, and expose
  the kicker transforms for the surface features. Skiers coming off the ski-through at 7–8.6 m/s can steer into the
  park and hit the first kicker at about 7.5 m/s. The half-pipe and the jib line stay solid; bumping into them is
  harmless at park speeds.
- **Phase 1.5.** Add a 5 m scaffold drop-in at P(290, 28): 30°, 10 m long, giving 10 m/s at the bottom. Players
  starting from a standstill on the pad can then hit the kickers.

### 4.7 Clearing stop zone (centre coordination)

- **Ask the centre**: keep the hour-3 spoke axis free of colliders at |lat| ≤ 4 from r 104 to r 44. This means:
  - the gateway's clear width of at least 6 m is centred on the axis;
  - the hour-3 ice sculpture sits at |lat| ≥ 6;
  - the lantern posts stand at |lat| ≥ 3.5;
  - the toy train track, if it crosses, is ground-hugging.
- **Effect**: skiers stop between r 49 and r 66 (section 3.12). The hollow under the tree (r < 21) is never
  reached.
- **If the centre can't**, move the friction ramp to r 50–84 so skiers stop between r 61 and r 74.

### 4.8 Eagle Jump (phase 2, optional)

The existing jump gives 5–9 m hops at every speed: the lip is 2.5 m above a knoll whose smoothstep top is flat for
the first few metres, and the −11° takeoff dives into it (computed).

**Redesign.**
- **Takeoff**: the last 6 m of the in-run curve from −11° to **+4°**.
- **Landing hill**: `jumpProfile` becomes `14·(1 − smootherstep((431 − r)/45))`, with the knuckle at the lip
  (r 431) and the landing flat again by r 386.

**Computed flights (g 11).**

| Takeoff speed | Flight | Normal speed at landing |
|---|---|---|
| 10 m/s | 8 m | 6.1 m/s |
| 14 m/s | 15 m | 4.1 m/s |
| 17 m/s | 27 m | 6.3 m/s |

**Start benches** set the speed at the lip:

| Bench | In-run position | Speed at the lip |
|---|---|---|
| *Practice* | d = 17 | 12 m/s |
| *Hill* | d = 23 | 14 m/s |
| *Big* | d = 30 | 17 m/s |

**Play.**
- The prompt **Climb to the start** at the jump's foot fades you to the chosen bench.
- Distance is measured along the hill from the lip, with markers every 5 m.
- It has its own leaderboard: *Longest jump*.

### 4.9 Lift changes (Lifts.tsx and SkiLodge.tsx)

- **Lifts.tsx**:
  - `MovingOnLoop` for `air-chairs` uses `chairS(i, worldTime())` from liftTiming.ts in place of `t * speed`.
    The gondola and T-bar switch to `worldTime()` but keep their speeds.
  - Fix the wheel y (section 4.1).
  - Export `chairPose`.
- **SkiLodge.tsx**:
  - Bullwheel spin becomes `worldTime() · LIFT_TIMING.rope / WHEEL.r`, replacing `t · 0.9 / WHEEL.r` (about
    line 592).
  - Add the interactables below.
  - **SPOTS stay unchanged** (`chair`, `ski-rack`, `deck`).

| Interactable | Where (world) | Lodge-local origin |
|---|---|---|
| **Ride the chairlift** | The board zone | |
| **Put on skis** | The rental counter, about (322.5, 23) | Counter on the +Z face of the shed at local (23, 4.6) |
| **Put on skis** | Racks at (320.6, 9.2), (321.1, 20.8), (321.1, 25.2) and (323.4, −20.5) | Not the gift rack `RACK` |
| **Read the trail map** | The map board, (322.4, 7.2) | |
| **Put on skis** | Summit racks at (545, −25) and (550, −26.5) | |

---

## 5. Art

All art is original, generic ski-area furniture: no resort marks and no logos. It uses `buildProp` and
PropInstances, the grade colours from runs.ts, and the existing palette. **No new lights and no new shadow
casters.**

| Item | Description | Draw calls |
|---|---|---|
| Start wands | Two banded posts per start, in grade colours, with a small timing box | 1 instanced |
| Finish arches | Inflatable-style arch from merged segments; 3 runs plus the *Glide home* arch | 1 instanced |
| Arch and start text | drei Text: "Snowberry", "Summit Run", "Ibex Bumps", "Finish" ×2, "Glide home" | 6 Text |
| Funnel nets | Orange net panels and posts | 2 instanced |
| *Slow zone* banners | Yellow banner on two posts (×4), with shared Text | 1 instanced + 1 Text |
| Rope line on the pad | Posts and sagging rope segments | 2 instanced |
| Summit unload ramp skirt | Fills under the existing ramp if needed | 1 |
| Road signs | `signpostProp` reused: arrows for Snowberry, Ridge Road, Fox Trail and Ibex Bumps | 0–1 |
| Fox Trail rollers | Terrain only; corduroy already follows | 0 |
| **Static subtotal** | | **≈ 17 draw calls**, well inside 60 |
| First-person ski rig | 2 skis (1.7 m, upturned tips, grade-neutral red) and 2 poles; ski mode only | 2 instanced |
| Rider rig | Lowered bar, footrest and dangling skis; on the chair only | 3 |
| Snow spray | 48 billboard quads, white with soft alpha, emitted on skids, landings and tumbles; ≤ 40 visible | 1 instanced |
| Avatar ski gear (remote players, or you in the behind view) | Skis and poles per skier | 2 per skier |
| Phase 2: Eagle Jump | Bench boards, distance markers (instanced) and a scoreboard | 2–3 + 1 Text |
| Phase 2: ambient skiers | One merged low-poly skier InstancedMesh (6 skiers) on recorded splines and chairs | 1 |

**Ski pose** (Avatar, facing −Z): knees bent 25°, torso forward 15°, hands forward holding the poles.
- `lean` rolls the body about the forward axis, up to ±40°.
- `crouch` lowers the hips 0.35 m and folds the torso 45° into a tuck.
- The plough pose angles the ski tips ±12°.
- The sit pose (for the lift) bends hips and knees 90° and drops the arms to the bar.

---

## 6. Multiplayer

### 6.1 Presence (existing realtime `world` channel, `pos` broadcast)

`PlayerState` gains two compact fields:

```ts
act?: 'ski' | 'lift' | null
v?: number[]   // ski:  [vx, vy, vz, lean, crouch, flags]  (2 decimals; flags: 1 air, 2 tumble, 4 brake, 8 tuck)
               // lift: [chair, slot]
```

- **Send rate.** It stays at 8 Hz, so Supabase message volume doesn't change. While skiing, a send is forced on
  takeoff, landing, a crash or recovery.
- **Remote skiers.** Dead reckoning: `p_display = p + vel·min(age, 0.3)`, then a lerp at 12/s toward the
  extrapolated point, with yaw from the velocity heading. They're rendered with Avatar `pose: 'ski'`.
- **Remote riders.** Their pose comes straight from `chairPose(chair, worldTime())` plus the slot offset, so it's
  exact with no jitter. They're rendered with `pose: 'sit'`. `p` is still sent for the map and for fallback.
- **Local demo.** The BroadcastChannel `codemas-world` carries the same fields, so tabs on one machine see each
  other ski and ride.

### 6.2 Leaderboards (Supabase)

```sql
create table public.ski_runs (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  run         text not null check (run in ('snowberry', 'summit', 'ibex')),
  ms          integer not null check (ms between 5000 and 600000),
  penalty_ms  integer not null default 0,
  score_ms    integer generated always as (ms + penalty_ms) stored,
  splits      integer[] not null,
  crashes     smallint not null default 0,
  day         date not null,
  created_at  timestamptz not null default now()
);
create index ski_runs_board on public.ski_runs (run, day, score_ms);
create index ski_runs_user  on public.ski_runs (user_id, created_at desc);

alter table public.ski_runs enable row level security;
create policy "ski runs are public" on public.ski_runs for select using (true);
-- no insert/update/delete policies: writes go through the RPC only
revoke insert, update, delete on public.ski_runs from anon, authenticated;

create or replace function public.submit_ski_run(
  p_run text, p_ms int, p_splits int[], p_crashes int, p_missed int
) returns table (best_ms int, today_rank int, today_count int, is_best boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_min   int  := case p_run when 'snowberry' then 10000 when 'summit' then 7000 when 'ibex' then 6500 end;
  v_day   date := public.puzzle_day(now());      -- reuse the daily puzzle's day helper (or utc date)
  v_pen   int  := 3000 * greatest(0, least(p_missed, 20));
  v_prev  int;
  v_last  timestamptz;
begin
  if v_uid is null then raise exception 'sign in to save times'; end if;
  if v_min is null then raise exception 'unknown run'; end if;
  if p_ms < v_min or p_ms > 600000 then raise exception 'implausible time'; end if;
  if coalesce(array_length(p_splits, 1), 0) <> 2
     or p_splits[1] < v_min * 0.3 or p_splits[2] - p_splits[1] < v_min * 0.25
     or p_splits[2] >= p_ms then raise exception 'bad splits'; end if;
  select max(created_at) into v_last from ski_runs where user_id = v_uid;
  if v_last is not null and now() - v_last < make_interval(secs => greatest(6, p_ms / 1000.0 - 1)) then
    raise exception 'too soon';
  end if;
  if (select count(*) from ski_runs where user_id = v_uid and day = v_day) >= 300 then
    raise exception 'daily limit';
  end if;
  select min(score_ms) into v_prev from ski_runs where user_id = v_uid and run = p_run;
  insert into ski_runs (user_id, run, ms, penalty_ms, splits, crashes, day)
  values (v_uid, p_run, p_ms, v_pen, p_splits, least(greatest(p_crashes, 0), 99), v_day);
  return query
    with best as (
      select user_id, min(score_ms) s from ski_runs where run = p_run and day = v_day group by user_id
    )
    select least(coalesce(v_prev, p_ms + v_pen), p_ms + v_pen),
           (select count(*)::int + 1 from best where s < (select s from best where user_id = v_uid)),
           (select count(*)::int from best),
           (v_prev is null or p_ms + v_pen < v_prev);
end $$;
grant execute on function public.submit_ski_run(text, int, int[], int, int) to authenticated;

create or replace function public.ski_leaderboard(p_run text, p_scope text default 'today', p_limit int default 10)
returns table (rank int, username text, avatar text, score_ms int, is_me boolean)
language sql stable security definer set search_path = public as $$
  with best as (
    select user_id, min(score_ms) s from ski_runs
    where run = p_run and (p_scope = 'all' or day = public.puzzle_day(now()))
    group by user_id
  ), ranked as (select user_id, s, rank() over (order by s) r from best)
  select r::int, p.username, p.avatar, s, user_id = auth.uid()
  from ranked join public.profiles p on p.id = ranked.user_id   -- adjust to the existing profile table
  where r <= p_limit or user_id = auth.uid()
  order by r;
$$;
grant execute on function public.ski_leaderboard(text, text, int) to anon, authenticated;
```

- **Anti-cheat stance.** The plausibility floors, split sanity, rate limits and daily cap stop casual tampering.
  Timing is client-side. That's acceptable for a cosy daily board, but it isn't proof.
- **Local-demo fallback** (no Supabase env):
  - `localStorage['codemas.ski.v1'] = { best: {snowberry, summit, ibex}, day, today: {run: ms[]} }`.
  - The board mixes your bests with seeded fake rows for `frostbyte`, `vigenere_vibes`, `patristocrat` and
    `mistletoe_hill`. Their times are par × (1.04–1.45), seeded by a hash of the date, so they shift daily.
  - The window footnote reads *Times are saved on this device.*
  - Submissions resolve locally in the same `{bestMs, todayRank, todayCount, isBest}` shape.

---

## 7. UI (glass language, sentence case, final copy)

Everything uses the existing tokens:
- surfaces `.lg`, `.lg-thick`, `.lg-sheen`, `.lg-lens`, `.lg-capsule`, `.lg-panel`, `.lg-window`;
- `--accent #0a84ff`, `--text`;
- `--font` for the UI with `font-variant-numeric: tabular-nums` on times and speeds;
- Newsreader for titles;
- easing `cubic-bezier(0.32, 0.72, 0, 1)`; reduced-motion → fades only; reduced-transparency → solid surfaces;
- icons in the lucide style at 1.75 stroke (icons.tsx). New glyphs: grade circle, square and diamond (filled in
  the grade colour), chair, skis, mountain.

**Activity HUD capsule.** Top centre, `top: max(14px, safe-area)`, `.lg.lg-capsule.lg-thick`, 40 px tall.

| State | Content |
|---|---|
| Free skiing | Mountain glyph · **Pine Peak** · *23 mph* |
| On the trail home | Mountain glyph · **Glide home** · *19 mph* |
| Timed run | Grade glyph · **Summit Run** · thin divider · **0:08.42** (17 px) · *41 mph* (13 px, secondary). Chips appear at the right end: *+3 s* (2 s, accent-tinted), *Not timed* (stays; the timer turns secondary grey). |
| Lift | Chair glyph · **Pine Peak chair** · *0:38 to the top*, with a 2 px accent progress line along the capsule's inner bottom edge |

**Exit button.** A 36 px `.lg.lg-lens` circle with an ✕ glyph, immediately left of the menu button. Its
aria-label and tooltip are *Take off skis* or *Get off the chair*.

**Lift action.** A bottom-centre glass capsule button, *Skip to the top*, with the kbd chip `Space`. It appears 2 s
after boarding.

**Prompts** (existing `.prompt` capsule with a kbd chip):

| Context | Copy |
|---|---|
| Rental counter and racks | **Put on skis** `E` |
| Loading mat | **Ride the chairlift** `E` |
| While boarding | **Chair coming** with a countdown dial (no kbd) |
| Trail map board | **Read the trail map** `E` |
| Jump foot (phase 2) | **Climb to the start** `E` |

**Hints** (`.play-hint`, shown once, auto-hiding after 6 s):

| Context | Keyboard | Touch |
|---|---|---|
| First ride | *Look around with the mouse. You'll hop off at the top.* | *Drag to look around. You'll hop off at the top.* |
| Skiing controls | `A D` steer · `W` tuck · `S` brake · `Space` hop · `C` camera · `Esc` skis off | — |
| First time on the trail home | *Glide home. Hold W to tuck.* | *Glide home. Push up to tuck.* |

**Coach card** (first time on skis): a small `.lg-panel` at bottom left, titled **Skiing**, with four rows of kbd
chips:
- *A D or ← → to steer*
- *W to tuck, S to brake*
- *Space to hop*
- *Esc to take off skis*

It dismisses on the first steer, or after 8 s.

**Toasts** (existing `.toast`):
- *Welcome to the summit. Pick a run.* (first unload only)
- *Back at the lodge* / *You're at the summit*
- *Yard sale! Back on your skis.* / *Back on your skis*
- *Paused, so this run isn't timed.*
- *Missed a checkpoint, so this run isn't timed.*
- *Skis stay on Pine Peak.*
- *Skis off. Ride again from the lodge.*
- *Couldn't save that time.*
- Phase 1.5 chips: *360*, *720*.

**Finish card.** Bottom centre, 140 px up, 340 px wide, `.lg-panel`. It rises 18 px with a fade over 420 ms and
dismisses itself after 10 s unless hovered or focused. Contents:
- Overline: grade glyph + run name.
- Time: 34 px tabular, for example **0:15.88**. With penalties: *0:12.88 + 3 s*.
- Status: the accent chip *New personal best*, or *Best 0:14.40*.
- Rank: *3rd today of 12 skiers*. In the local demo: *3rd today*.
- Buttons: primary **Ride again** `R`, secondary **Times**, and an ✕ labelled *Close*.

**Times window.** A centred `.lg-window` built like the map panel, with a close button.
- Title: **Pine Peak times** (Newsreader).
- A segmented control: ● Snowberry · ■ Summit Run · ◆ Ibex Bumps.
- Tabs: **Today** | **All time**.
- Rows: rank, avatar dot, name, time. Your row gets an accent tint, and a gap row if you're outside the top 10.
- Empty: *No times yet today. Be the first down.*
- Error: *Couldn't load times.* with **Try again**.
- Local demo footnote: *Times are saved on this device.*

**Trail map window.** A `.lg-window` titled **Pine Peak trail map**. It contains a hand-drawn SVG of the wedge:
the lift line, runs with grade glyphs, Ridge Road, *Glide home*, the park and the lodge, plus your best time next
to each timed run. No interaction beyond close.

**Touch overlay** (provided by the framework, laid out by the ski feature):
- A left stick: a 132 px `.lg-lens` base with a 56 px `.lg-thick` knob, floating where the thumb lands in the left
  40% of the screen.
- On the right: a **Hop** button (64 px) and a camera toggle (44 px).
- The ✕ at top right.
- The right half drags to look.
- On the lift: only drag-to-look, *Skip to the top* and ✕.
- Hit areas are at least 44 px and respect the safe area.

**Menu settings rows** (Menu.tsx):
- *Ski camera*: segmented **Behind** | **First person**.
- *Speed*: segmented **mph** | **km/h**.

---

## 8. Audio (optional; `SOUND_ENABLED` is false)

Procedural WebAudio only, with no asset files.
- Wind: band-passed noise, gain ∝ v² and filter frequency ∝ v.
- Edge hiss: high-passed noise ∝ the grip being used.
- Skid scrape: a burst on brake ≥ 7 or a skid.
- Landing thump: a 60 ms low-passed burst, gain ∝ v_n.
- Pole click: on each push.
- Chair clack: a click and creak when the rider's chair passes a tower (positions from `CHAIR_TOWERS`).
- Bullwheel hum: a quiet 55 Hz hum within 25 m of either terminal.

Everything goes through one gain node per category, gated by `SOUND_ENABLED`.

---

## 9. Interfaces

### 9.1 What the ski feature needs from the shared activity framework (names indicative)

```ts
// src/activity/types.ts
export type PlayerMode = 'walk' | 'ski' | 'lift' | (string & {})
export type ExitReason = 'user' | 'boundary' | 'menu' | 'teleport' | 'finished' | 'error'
export type Press = 'primary' | 'secondary' | 'jump' | 'action' | 'camera' | 'exit' | 'restart'

export interface InputState {
  move: { x: number; y: number }          // keys/arrows or touch stick, −1..1 (y: forward)
  look: { dx: number; dy: number }        // mouse delta or right-half drag, px this frame
  held: Record<Press, boolean>
  pressed: ReadonlySet<Press>             // edges this frame (Space=jump, E=action, C=camera, Esc=exit, R=restart)
  source: 'keyboard' | 'touch' | 'gamepad'
}

export interface PlayerHandle {
  readonly position: THREE.Vector3        // feet
  yaw: number
  pitch: number
  take(owner: string, opts?: { sensor?: boolean }): void   // Player.tsx skips its KCC step; body becomes a puppet
  setPose(p: THREE.Vector3, yaw: number): void             // setNextKinematicTranslation
  release(at?: { p: THREE.Vector3; yaw?: number }): void   // KCC resumes; capsule placed above ground
}

export interface ActivityUi {
  setHud(node: React.ReactNode | null): void              // top-centre glass capsule slot
  setExit(btn: { label: string; onPress: () => void } | null): void
  setActions(btns: { id: string; label: string; kbd?: string; onPress: () => void }[]): void
  setTouch(layout: TouchLayout | null): void
  hint(text: string | null): void
  toast(text: string, opts?: { kind?: 'info' | 'success'; ms?: number }): void
  card(node: React.ReactNode | null): void               // bottom-centre card host (finish card)
  openWindow(id: 'ski-times' | 'ski-map', props?: unknown): void
}
export type TouchLayout = {
  stick?: 'left'
  lookDrag?: boolean
  buttons: { id: Press; label: string; icon: string; hold?: boolean }[]
}

export interface ActivityCtx {
  dt: number
  t: number
  worldT: number                          // clock.ts now()/1000, server-offset
  input: InputState
  player: PlayerHandle
  camera: THREE.PerspectiveCamera         // owned while active (CameraDirector mode 'activity')
  physics: { world: RAPIER.World; groundCollider: number; rideable: ReadonlySet<number> }
  ui: ActivityUi
  presence: { set(act: string | null, v?: number[]): void; force(): void }
  transition: { fade(during: () => void, opts?: { outMs?: number; inMs?: number }): Promise<void> }
  reducedMotion: boolean
  settings: { get<T>(k: string, d: T): T; set<T>(k: string, v: T): void }
}

export interface Activity<A = unknown> {
  id: string
  mode: PlayerMode
  enter(ctx: ActivityCtx, args: A): void
  tick(ctx: ActivityCtx): void            // from the framework's single useFrame, before render
  exit(ctx: ActivityCtx, reason: ExitReason): void | Promise<void>
  suspend?(ctx: ActivityCtx): void        // menus, puzzle panels, map, cinematics
  resume?(ctx: ActivityCtx): void
  allowInteract?(): boolean               // gift and prompt pickup while active
}
export declare function registerActivity(a: Activity): void
export declare function startActivity<A>(id: string, args?: A): boolean
export declare function requestExit(reason?: ExitReason): void
export declare function currentActivity(): string | null

export type RemotePose = {
  p: THREE.Vector3; yaw: number; pose: 'walk' | 'ski' | 'sit'
  lean?: number; crouch?: number; flags?: number
}
export declare function registerRemotePose(
  act: string,
  fn: (s: PlayerState, worldT: number, out: RemotePose) => void
): void

// runtime.ts interactables gain:
//   enabled?(): boolean; modes?: PlayerMode[]; priority?: number   (gifts 100, ski 10)
```

### 9.2 Ski feature exports

```ts
// ski/liftTiming.ts
export const LIFT_TIMING: { rope: number; station: number; count: number; tauLen: number; sLoad: number; sUnload: number }
export function chairS(i: number, worldT: number): number
export function chairPose(i: number, worldT: number, out: { pos: THREE.Vector3; yaw: number }): void
export function nextChair(worldT: number, minEta?: number): { i: number; eta: number }
export function rideProgress(i: number, worldT: number): number          // 0 at load, 1 at unload

// ski/skiing/surface.ts
export interface SurfaceSample {
  h: number; nx: number; ny: number; nz: number
  zone: ZoneId; mu: number; cap: number; grip: number; lane: number
}
export function sampleSurface(x: number, z: number, out: SurfaceSample): SurfaceSample

// ski/skiing/physics.ts (pure; node-testable)
export interface SkiState {
  p: THREE.Vector3; v: THREE.Vector3; yaw: number; edge: number
  grounded: boolean; crouch: number; wobble: number; tumble: number; spin: number
}
export interface SkiInput { steer: number; throttle: number; pop: boolean }
export interface SkiEvents {
  takeoff(): void; land(vn: number, kind: 'clean' | 'rough' | 'crash'): void
  hit(vn: number, kind: 'slide' | 'bump' | 'crash'): void
}
export function skiStep(
  s: SkiState, inp: SkiInput, dt: number,
  surf: typeof sampleSurface, obstacles: ObstacleQuery | null, ev: SkiEvents
): void

// ski/skiing/timing.ts
export type RunId = 'snowberry' | 'summit' | 'ibex'
export interface SkiResult { run: RunId; ms: number; splits: [number, number]; crashes: number; missed: number }
export const COURSE: Record<RunId, {
  start: Seg; cp: [Seg, Seg]; finish: Seg; gates?: Seg[]; par: number; min: number
}>

// shared mutable telemetry (no React re-render; the HUD reads it in its own rAF)
export const skiTelemetry: { speed: number; run: RunId | null; t0: number; timing: 'off' | 'on' | 'void'; missed: number }
```

### 9.3 Shared file changes

| File | Change |
|---|---|
| **shape.ts** | `POI_PAD_Y = { 3: 5 }` (dev override `?skipad=`); `padLift` in `groundHeight`; export `drift(x, z)` |
| **frame.ts** | None. Use the existing POI frame helpers for lodge-local to world. Add `sectorOff(x, z)` only if missing. |
| **store.ts** | `activity: { id; mode }`, `setActivity`; `ski: { panel: 'finish' \| 'times' \| 'map' \| null; lastResult }`; settings `skiCam: 'behind' \| 'fp'`, `speedUnit: 'mph' \| 'kmh'` (persisted) |
| **backend.ts** | `submitSkiRun(r: SkiResult): Promise<{ bestMs; todayRank; todayCount; isBest }>`; `skiLeaderboard(run, scope): Promise<Row[]>`; the local-demo fallback in section 6.2 |
| **types.ts and Players.tsx** | `PlayerState.act` and `v`; dead reckoning; remote pose registry; seat slots read from presence |
| **Avatar.tsx** | `pose: 'walk' \| 'ski' \| 'sit'`, `lean`, `crouch`, ski gear meshes |
| **Player.tsx** | `take` / `release` / `setPose`; sensor collider while on the lift; skip the KCC while taken |
| **CameraDirector.tsx** | An `activity` mode; the activity writes position, rotation and FOV |
| **runtime.ts** | Interactable `enabled`, `modes` and `priority`; `groundCollider` handle (from Ground.tsx); `rideable` handle set; `skiTelemetry` |
| **HiddenGifts.tsx** | Pickup and prompts only when `currentActivity()` is null or `allowInteract()` is true (ski: only below 1 m/s; lift: never). Spot ids untouched. |
| **Hud.tsx** | Hosts for the activity HUD slot, exit button, actions, card, windows and touch overlay |
| **Menu.tsx** | *Ski camera* and *Speed* rows |
| **config.ts** | `SKI_ENABLED`, `SPEED_UNIT` default, dev flags (section 12) |
| **App.tsx** | Esc goes to the activity first; the touch path replaces the `DesktopOnly` gate (a framework item) |
| **index.css** | `.act-hud`, `.act-chip`, `.act-exit`, `.ski-finish`, `.ski-times`, `.ski-map`, `.grade-glyph`, `.touch-stick`, `.touch-btn` |
| **clock.ts** | Export `worldTime()` in seconds if it doesn't exist |
| **Ground.tsx** | Register the trimesh collider handle in runtime |
| **scatter.ts (StaticColliders)** | Optional `onCreate(handles)` so park.ts can register rideable boxes |
| **Pois.tsx** | No change (the raised pad is picked up automatically) |
| **Shoot tool** | POI rule relative to pad height; new cams (section 12) |
| **Supabase migration** | `ski_runs` plus the two RPCs |

---

## 10. Files

**New**

| File | Purpose |
|---|---|
| `src/world/sectors/ski/liftTiming.ts` | Detachable LUT, `chairS`, `chairPose`, `nextChair` |
| `src/world/sectors/ski/course.ts` | Data (start, checkpoint, finish and gate segments, funnel and rope polylines, banner spots, road waypoints, unload-ramp patch) and the art component `<Course/>` |
| `src/world/sectors/ski/skiing/surface.ts` | Ride surface, mogul hash, kicker features |
| `src/world/sectors/ski/skiing/zones.ts` | Zone classification, caps, μ, lane and clearing |
| `src/world/sectors/ski/skiing/physics.ts` | Pure step, constants (`SKI`) |
| `src/world/sectors/ski/skiing/timing.ts` | Gate crossing, run state machine, results |
| `src/world/sectors/ski/skiing/SkiActivity.ts` | Activity: enter, tick, exit, camera, crash and recovery, telemetry, presence encode |
| `src/world/sectors/ski/skiing/LiftRide.ts` | Activity: boarding, riding, skip, unload, get off |
| `src/world/sectors/ski/skiing/rigs.tsx` | First-person ski rig, rider rig, snow spray |
| `src/world/sectors/ski/skiing/remote.ts` | Remote pose renderers for `ski` and `lift` |
| `src/ui/ski/SkiHud.tsx` | Capsule HUD |
| `src/ui/ski/LiftHud.tsx` | Lift capsule HUD |
| `src/ui/ski/FinishCard.tsx` | Finish card |
| `src/ui/ski/SkiTimes.tsx` | Times window |
| `src/ui/ski/TrailMap.tsx` | Trail map window |
| `src/ui/ski/glyphs.tsx` | Grade, chair, skis and mountain glyphs |
| `scripts/ski-sim.ts` | Node bot sim and assertions (dev only, prints) |
| `supabase/migrations/<date>_ski_runs.sql` | Leaderboard schema and RPCs |

**Changed (sector)**

| File | Change |
|---|---|
| `biomes/ski.ts` | Fan and taper, lane, dish, drift cancel, `ROADS` (Snowberry, Ridge Road), Fox rollers, fox grade to blue, firDensity and groomAt for the lane and roads, optional summit blend; phase 2: jump landing hill |
| `ski/runs.ts` | Export `MOGULS`; move the signpost; markers and nets along the new roads |
| `ski/Lifts.tsx` | `liftTiming`, `worldTime`, wheel y + pad, export `chairPose` |
| `places/SkiLodge.tsx` | Bullwheel spin; interactables; rope line; keep-clear |
| `ski/park.ts` | Register rideable kicker colliders, export kicker transforms; phase 1.5: drop-in |
| `ski/places.ts` | Start wands, *Slow zone* banners, the *Glide home* arch spot (or put these in course.ts) |
| `SkiSector.tsx` | Mount `<Course/>`, register both activities |
| `ski/Groomed.tsx` | Start the range at r 100; include the lane and roads |
| `ski/jump.ts` | Phase 2: in-run lip at +4°, benches, distance markers |

---

## 11. Performance

**Idle (not skiing or riding):**
- No ski code runs, apart from the interactables, which the framework checks in its existing loop.
- The chair update becomes a LUT lookup plus `sampleLoop` for 32 chairs, about the same cost as now, and is still
  gated by `near`.
- The course art is static instanced meshes inside the sector's existing culling.

**Active:**

| Cost | Detail |
|---|---|
| Frame work | One framework `useFrame` tick. 2–4 substeps × (1 surface sample + 1 cast). |
| `groundHeight` calls | About 40 per frame: corner cache, gradient, a curvature tap above 6 m/s |
| CPU budget | **≤ 0.6 ms per frame** on a mid laptop. The `?skidebug=1` overlay shows it. |
| Allocations | None per frame: preallocated vectors and samples; Rapier `castShape` returns null when nothing is hit |
| HUD | Timer and speed are written by the HUD's own rAF into text nodes, not through zustand |
| Draw calls | +2 (first person) or about +19 (behind: avatar plus gear), +1 spray, +3 on the lift. Static course ≈ 17. |
| Lights and shadows | No new lights, no shadow casters |
| Network | Unchanged 8 Hz presence, plus 4 short arrays |

---

## 12. Testing

**Dev URL flags** (config.ts):

| Flag | Effect |
|---|---|
| `?ski=snowberry\|summit\|ibex\|fox\|ridge\|home\|park\|lodge` | Spawn on skis at that start |
| `?lift=load\|ride\|top` | On the mat / seated at 30% / at unload |
| `?skicam=behind\|fp` | Camera mode |
| `?skidebug=1` | Overlay: speed, zone, μ, cap, slope°, grounded or air, last v_n, assist, tick ms. Draws gate segments, lane centreline and funnel lines. |
| `?skibot=snowberry\|summit\|ibex\|home` | Autopilot (waypoint follower: tucks on straights, brakes above 0.9 × cap on green). Logs `[ski] summit fin 15.2 lane 8.6 clear 7.8 stop r 54 t 58s push 0s`. |
| `?skipad=0\|5` | Override the pad height to compare A with B |

**Scripted hooks** (dev only): `window.__codemas.ski = { input(partial), state(), start(run), board(), skip(),
exit(), seed(n) }`. Inputs held through `input()` override the keyboard until `input(null)`.

**`scripts/ski-sim.ts`** (node, print-only) imports `physics.ts`, `surface.ts` and the real `groundHeight`, runs the
bot down every run three times, and asserts:
- every finish leads to a stop in the clearing between r 45 and r 72;
- pole pushing after the finish ≤ 10 s for the slowest bot;
- speed per zone ≤ cap + 1.6;
- no tumbles on Snowberry;
- each run's par is within ±25% of the bot's time;
- with `?skipad=0`, the assist reproduces the PAD 5 speeds to within 10%.

**Manual checklist:**
- Boarding waits are 3.5 s or less; the ride lasts 44–50 s.
- In two tabs (local demo), the same chair index is within 5 cm in both.
- Esc exits within 0.7 s on the ground, after landing in the air, and with a 0.3 s fade on the chair.
- Opening the puzzle panel mid-run freezes the skier and voids the timer.
- A gift prompt beats *Put on skis* at the gift rack.
- Touch: the stick, Hop, the camera button and ✕ all work, at 44 px or larger.

**Shoot cams** (add to the shoot tool for later; don't run it now):

| Cam | View |
|---|---|
| `ski-lane` | From r 100 at eye height, looking out along *Glide home* |
| `ski-funnel` | 25 m above P(395, 0), looking at the ski-through |
| `ski-chair` | Rider eye at 30% of the ride |
| `ski-summit` | Start lines from the unload deck |
| `ski-snowberry` | Over the road's first switchback |
| `ski-finish` | The finish arches from P(380, 0) |
| `ski-jump` | Phase 2 |

**Terrain check.** The `--terrain` spoke profile must show a monotonic rise of 1.77° at most between r 104 and
286. Rerun the POI rule relative to the pad height.

---

## 13. Risks and open questions

**Owner questions**
1. Approve raising the ski POI pad to +5 m, which restates the "|h| ≤ 4 m within 90 m of a POI" rule relative to
   pad height? This is the only honest gravity answer for the run-out. Or keep the pad at 0 and accept an
   invisible glide assist on the trail home?
2. Can the ambient chairlift speed up to detachable timing (5 m/s line, 1 m/s stations, a ride of about 47 s, with
   *Skip to the top*)? It currently crawls at 0.9 m/s, which would make the ride about 4 minutes.
3. Should the default ski camera be behind the skier (recommended for jumps and moguls) or first person, which
   matches walking?
4. Should speed show in mph or km/h by default?
5. Add the new green road-run *Snowberry* on the south shoulder, or just relabel Summit Run green with a 12 m/s
   cap? Its top pitch is about 30°, which isn't really green. And can Fox Trail change from red to blue?
6. Leaderboards: daily and all-time for each run, with public usernames, using the daily puzzle's day boundary.
   Is that OK?
7. Phase 2: should we build the Eagle Jump (reshaped landing hill, distance board) and the ambient AI skiers?
8. Can the centre keep the hour-3 axis free of colliders (|lat| ≤ 4) from r 104 down to r 44? Otherwise the stop
   zone moves out to r 61–74.
9. Train: should the hour-3 halt sit at pad level (+5) or in a cutting at 0?
10. Should skis work outside Pine Peak? They currently come off at the wedge boundary.

**Risks**
- **The pad raise touches shared terrain.** The train's formation, the POI rule in the shoot tool, and any code
  that assumes POI pads at y = 0 are all affected. The Lifts bullwheel is the one known case; grep before merging.
- **Lift timing.** It changes the sector's look and must stay synced with the lodge bullwheel. It also depends on
  the clock offset: a resync makes chairs jump, so smooth offset corrections over about 1 s.
- **Touch isn't supported anywhere yet** (`DesktopOnly`). The touch half of this brief depends on the framework.
- **Feel needs iteration**, and the shoot tool and browser can't be used now. Mitigations: the bot sim, the debug
  overlay, and a single `SKI` constants block.
- **Duplicated geometry.** The surface data duplicates prop geometry (moguls, kickers, unload ramp). Keep one
  source of truth, exported from runs.ts and park.ts, or physics and visuals will drift apart.
- **Collision gaps.** Obstacles come only from colliders. Small firs and nets are pass-through. Bodies created
  outside the Rapier world (none known) would be missed.
- **Mid-edit sector files.** Road waypoints may collide with the jump flank, glade, bowl or avalanche features, the
  T-bar top or summit props. Positions are derived from constants, and the builder must verify cut and fill and
  clearances with a print script.
- **Multiplayer smoothness.** Presence at 8 Hz for skiers at 20 m/s relies on dead reckoning. Expect visible
  corrections on hard turns; 10 Hz while skiing is an option if traffic allows.
- **Leaderboard integrity.** Client-timed; only plausibility checks.
- **Motion sickness.** Chase-camera swings and first-person roll. Mitigated by reduced motion, the clamps above
  and the camera setting.
- **Crowding in the clearing.** Skiers stopping among walkers is fine, because remote avatars don't collide, but the
  centre's props must stay off the axis.
