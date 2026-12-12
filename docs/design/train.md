# The Codemas line: a ring railway with a halt at every site and a grand terminal at the Train Station

The owner asked for this in their own words: "for the train station, make it work so they can take it around the map to go to different places, with each poi having an adaption with a smaller boarding zone and the train station zone itself having a dedicated like big station like penn station or whatever".

The design is one single-track ring line that runs clockwise through all 12 sectors at r 275–286. It has 12 stops: a grand terminal, *Codemas Central*, on the hour-5 spoke; a halt in Hollyberry Village; and a small themed halt for every other site, with its shelter 39–54 m from the site's centre. Four trains share one deterministic timetable computed from a shared clock. A train calls at every stop every 2 minutes. A rider boards from a platform, sits at a carriage window, picks a stop, and can skip ahead or step off at any moment.

The numbers below come from a survey of the main checkout on 2026-12-08. Builders were mid-edit at the time, so re-run the conflict check (section 12) before building.

## At a glance

| | |
|---|---|
| Route | Periodic cubic spline r(θ) through 11 control radii. Length 1,767.6 m, r 275.5–286, tightest curve radius 212 m, grades at most 2.5% (bridge humps included). |
| Stops | Codemas Central (θ 150) plus Hollyberry Village plus 10 POI halts. Platforms are 36 m long, 0.95 m high, with a shelter, a name board and a next-train dial. |
| Trains | 4 in service and 2 parked at Central. Each is a 4-4-0 engine, a tender and 3 clerestory coaches, 46.8 m in all. |
| Timetable | Period exactly 480 s; one train leaves Central every even UTC minute. Top speed 12 m/s, cosine ramps of 10 s, 15 s at halts, 39 s at Central. Mean wait 60 s. |
| Ride | Prompt "Board the train", then a 0.9 s camera glide into a window seat. Drag to look; V changes the view; choose a stop; F skips ahead; Esc or × leaves at once. |
| Crossings | 10 barrier crossings at the spokes. Hour 6 gets a flush crossing with ground lamps only, to protect the sightline. Also one footpath crossing, one diamond, 3 bridges and an embankment. |
| Terrain | One rail term at the end of `groundHeight` (a lookup table of 3,600 bins, about 40 ns inside the band, one compare outside it) and one `railBlocked()` check in `blocked()`. |
| Budget | About 37 static draws in the worst case (12–20 typical) and about 12 for trains. About 330k triangles in the worst case. About 260 colliders. No lights, no drei Text. A lazy chunk of about 70 KB gzip. |
| Backend | Trains are stateless. One `server_time()` RPC measures clock skew. Presence adds `a` (train and seat) and `tp`. A ride log is optional. |

---

## 1. Experience

### 1.1 A first ride, moment by moment

1. **From spawn.** You arrive in Hollyberry Village facing the tree. Ahead and to the left, behind the town hall, a berry-red shelter stands on a low stone platform beside a duck pond, with a cream enamel sign that says *Hollyberry Village*. A whistle comes from the right. A crimson engine with brass bands rolls across the avenue in front of the plaza, and its warm-windowed coaches slide past the tree for about four seconds. Lamps blink in the snow at the crossing. There are no barriers here, so the view of the tree stays clear the rest of the time.
2. **On the platform.** You walk up the ramp. A small glass capsule at the bottom of the screen says *Next train in 1:12*. On the shelter post a round dial of eight amber lamps counts down, one lamp for every 15 seconds.
3. **The train comes in.** The engine eases in on a cosine curve, so it doesn't snap to a stop. Steam rolls from the chimney and the brakes hiss. The coach doors are lit. The capsule becomes *E  Board the train*.
4. **Boarding.** You press E. The mouse is released, and the camera glides through the nearest door into a window seat in the middle coach in 0.9 s. A glass card slides in at the top left: the train's name (*Starlight*), *Next stop: Steam Hollow in 0:35*, a *Choose a stop* button, and *Skip ahead*, *Change view* and ×.
5. **Departure.** Three seconds before leaving, a door chime sounds. The train pulls away. The village falls behind and the duck pond slides past the window. The tree is on the right-hand side the whole way round; the sites and the hills are on the left. You drag to look across the aisle at the tree, then back out at the snow.
6. **Choosing a stop.** You open *Choose a stop* and pick *Frostgate*. Its row shows a check mark and the card now reads *Your stop: Frostgate in 3:05*. On the way the train climbs gently onto a candy-striped bridge over the chocolate river, and you pass the blue-flame braziers of the ice kingdom. V moves you to the rear balcony, open air with the line unspooling behind. V again puts you on the footplate beside the boiler, looking ahead.
7. **Arriving.** At Frostgate the card says *Getting off at Frostgate* and shows a *Stay on* button for 1.5 s. Then the camera glides out of the door onto the ice-blue platform, facing the castle about 50 m away. A toast says *Arrived at Frostgate*. Your train whistles and pulls away while you watch.
8. **Skipping ahead.** If you'd rather not sit through the trip, *Skip ahead* (F) fades to white with *Riding to Frostgate* in Newsreader. You land on the Frostgate platform 1.3 s later. Running (26 m/s) is quicker than riding (12 m/s), so the ride is scenery and company, and *Skip ahead* is how the line works as fast travel.
9. **Codemas Central.** Walk out along the hour-5 spoke from the tree and the path ends in a snowy forecourt. There are a lit Christmas tree, two horse-drawn sleighs and lamp standards. A Doric colonnade 60 m long rises behind them, with a clock set into its entablature. Inside, a barrel-vaulted waiting room glows warm under coffers and great semicircular windows. Long oak benches face a departure board that clicks over once a second. Beyond is a steel-and-glass concourse with snow lying on the panes. Three tracks: the live ring under the glass, and two reserve trains standing on the outer tracks. A gallery footbridge crosses to the old station, which is now kept as the heritage platform where the North Pole Express stands.

### 1.2 What makes it delightful

- **The world is a model railway.** Trains come and go everywhere on the same schedule for everyone. You see them across the fields, hear the bells at the crossings, and watch other players wave from the windows.
- **A ride is a tour.** An 8-minute loop passes every biome from a seat at the window: hot-spring steam, the lighthouse, the observatory dome, candy land, the ice palace, the granite faces, the frozen lakes, the warm house, the ski lodge and the library woods.
- **Small craft at every halt.** Each halt has the same bones (platform, shelter, sign and dial), dressed in its sector's colour with one ornament. Steam Hollow has a tea kettle steaming on a brazier; Pinecrest has a ski rack.
- **Central feels grand.** It is the only building in the world with an interior on that scale. You walk from the colonnade through the vaulted room and the glass hall to the trains without a single step.
- **It never traps or punishes.** You can't miss anything that matters: there's always another train in 2 minutes. You can step off any time and are placed safely beside the line. The puzzle flow is never interrupted.

### 1.3 How it answers the owner's words

| Owner's words | Design |
|---|---|
| "take it around the map to go to different places" | One ring through all 12 sectors and a stop for every site. You choose a stop and get off there, or skip ahead to it. |
| "each poi having an adaption with a smaller boarding zone" | 10 POI halts plus the village halt, each a 36 m boarding zone with a shelter in that sector's colour and its own ornament. The shelters are 39–54 m from the POI centres. |
| "the train station zone itself having a dedicated like big station like penn station" | Codemas Central at the Train Station spoke. It is an original Beaux-Arts design that evokes the vanished Penn Station: a columned front, a vaulted waiting room with thermal windows, a steel-and-glass concourse, a departure board and three tracks with four platform faces. |

---

## 2. Controls

### 2.1 Keyboard and mouse

| Where | Input | Effect |
|---|---|---|
| On a platform, train stopped | **E** | Board the train (prompt `E  Board the train`). |
| On a platform, no train | (none) | Passive capsule `Next train in 1:12` (no key). |
| Riding | Drag with the left button, or arrows / WASD | Look around: yaw ±110° from the view's default, pitch −35° to +25°. No pointer lock. |
| Riding | **V** | Change view: window seat → rear balcony → footplate → window seat (0.5 s blend). |
| Riding, moving | **E** | Get off at the next stop. This arms auto-alight; press again to cancel. |
| Riding, stopped | **E** | Get off here. |
| Riding | **F** | Skip ahead to the chosen stop, or to the next stop if none is chosen. |
| Riding | Click a stop in the card | Choose the stop to get off at. Click it again to clear. |
| Riding | **Esc** or **×** | Leave now. Stopped: alight onto the platform. Moving: hop off beside the line. |
| Riding | **M**, **L**, menu button | The map, leaderboard or menu opens over the ride and the ride carries on. Esc closes them first; the next Esc leaves the train. |
| Boarding glide | **Esc** or × | Cancel and glide back to the platform (0.4 s). |
| Alighting or skip fade | (none) | Already leaving; it ends within 1.5 s on a platform. |

### 2.2 Touch (when the desktop-only gate is lifted; both checkouts show `DesktopOnly` on coarse pointers today)

| Input | Effect |
|---|---|
| Tap the prompt capsule | Board. |
| One-finger drag anywhere outside the card | Look. |
| Tap card buttons (each at least 44 px) | Get off, skip ahead, change view, choose a stop. |
| Tap × (44 px, top left of the card) | Leave the train. |

### 2.3 States and transitions

| State | Entered by | Leaves to |
|---|---|---|
| `walk` | Default. | `boarding`: E or tap while this platform's train is stopped and at least 1.5 s remain. |
| `boarding` (0.9 s glide; crossfade under reduced motion) | E | `riding` when the glide ends; `walk` on Esc or × (0.4 s glide back). |
| `riding.moving` | Departure, or the end of `boarding` | `riding.stopped` on arrival; `hopping` on Esc, ×, or a forced end; `skipping` on F. |
| `riding.stopped` | Arrival | `alighting` on Esc, ×, E, or auto-alight 1.5 s after arrival; `riding.moving` on departure; `skipping` on F. |
| `alighting` (0.9 s glide out through the door) | See above | `walk`, standing on the platform and facing the site. |
| `hopping` (fade 0.25 s out, 0.35 s in) | Esc or × while moving; a forced end | `walk` at a validated spot beside the line, facing the departing train. |
| `skipping` (fade 0.35 s, caption held 0.6 s, fade 0.4 s in) | F | `walk` on the destination platform, plus a toast. |

**Forced ends.** These come from the framework: the new-day or recovery cinematic, sign-out, an exception, or a resume after a hidden tab whose destination was passed. If the train is stopped, the rider alights. If it is moving, the rider is placed on the *next stop's* platform, which is kinder than a field. Each end runs `exit()`, which returns a stand spot. The framework validates it with `findStandSpot` before teleporting.

### 2.4 Leaving at any moment

- Esc and × work in every riding state. The × is on screen from the first frame of boarding.
- The only moments without a leave control are the alight glide (0.9 s) and the skip fade (1.35 s). Both already end on a platform.
- The ride never holds pointer lock, so Esc always reaches the app at once. The browser does not eat it.

---

## 3. Mechanics and tuning

### 3.1 The shared clock

- `tRail = (worldNow() − EPOCH_MS) / 1000`, where `worldNow()` is `Date.now()` plus the measured server skew. It ignores the `?asof` offset in `clock.ts`, so the local demo's "pretend it's another day" never moves the trains.
- `EPOCH_MS = Date.UTC(2026, 11, 1)` is an even UTC minute.
- Train k (0–3) has local time `τk = mod(tRail − 120k, 480)`. At τ = 0 it leaves Central.
- So one train leaves Central at every even minute, and train k leaves at minutes ≡ 2k (mod 8).
- Everything (train positions, crossing arms, dials, the board) is a pure function of `tRail`, which is sampled once per frame.

### 3.2 Motion profile

A run of length D (m) between stops, with top speed V = 12 m/s and ramp τ = 10 s:

- **D ≥ Vτ (120 m).** T = D/V + τ.
  - Ramp up, u < τ: x(u) = V(u/2 − (τ/2π)·sin(πu/τ)).
  - Cruise, τ ≤ u ≤ T − τ: x(u) = Vτ/2 + V(u − τ).
  - Ramp down, with w = T − u: x(u) = D − V(w/2 − (τ/2π)·sin(πw/τ)).
  - Speed on a ramp is V(1 − cos(πu/τ))/2.
- **D < Vτ.** Peak speed v′ = D/τ and T = 2τ, using the same ramps with no cruise.

The cars follow the front's arc position s:

- Car i's bogie centres sit at fixed offsets behind the front.
- Each car's transform is the midpoint and heading of its two bogie points, from `railPose(s)`.
- On the 212 m minimum radius, a 10 m coach's chord sag is L²/8R = 0.06 m, which is invisible.

### 3.3 Timetable (offsets from departure at Central; identical for every train)

| # | Stop (site) | Hour | Run into it: D (m) / T (s) | Arrives | Departs | Front stops at θ |
|---|---|---|---|---|---|---|
| 0 | Codemas Central (Train Station) | 5 | 174.5 / 24.5 | 441.0 (7:21) | 480 = 0 | 154.78 (train centred on θ 150) |
| 1 | Hollyberry Village (spawn) | 6 | 214.4 / 27.9 | 27.9 (0:28) | 42.9 | 198.82 |
| 2 | Steam Hollow (Hot Springs) | 7 | 108.2 / 20.0 | 62.9 (1:03) | 77.9 | 220.58 |
| 3 | Beacon Point (Lighthouse) | 8 | 149.1 / 22.4 | 100.3 (1:40) | 115.3 | 250.72 |
| 4 | Starwatch Hill (Observatory) | 9 | 147.2 / 22.3 | 137.6 (2:18) | 152.6 | 280.80 |
| 5 | Gingerbread Lane (Gingerbread Bakery) | 10 | 146.7 / 22.2 | 174.8 (2:55) | 189.8 | 310.76 |
| 6 | Frostgate (Ice Castle) | 11 | 88.6 / 20.0 | 209.8 (3:30) | 224.8 | 328.78 |
| 7 | Granite Gap (Mount Rushmore) | 12 | 206.2 / 27.2 | 252.0 (4:12) | 267.0 | 10.74 |
| 8 | Icemere (Frozen Lake) | 1 | 89.1 / 20.0 | 287.0 (4:47) | 302.0 | 28.78 |
| 9 | Elsewhere (the Mill, becoming the warm house) | 2 | 208.2 / 27.4 | 329.3 (5:29) | 344.3 | 70.60 |
| 10 | Pinecrest (Ski Lodge) | 3 | 89.7 / 20.0 | 364.3 (6:04) | 379.3 | 88.76 |
| 11 | Lantern Wood (Cozy Library) | 4 | 145.6 / 22.1 | 401.5 (6:42) | 416.5 | 118.74 |

- **Totals.**
  - The run distances add up to 1,767.5 m. That is the loop length to rounding.
  - Running time is 276.0 s.
  - The 11 halts dwell 15 s each, 165 s in all.
  - That leaves 39.0 s for the Central dwell, which makes the period exactly 480 s.
- **Spacing.**
  - With 4 trains, at least 274.9 m (about six train lengths) separate any two consecutive trains at all times.
  - Single track, all clockwise, so no block signalling is needed.
- **Every stop gets a train every 120 s, at a fixed second offset.** For example, Hollyberry Village gets one 28 s past every even minute.
- **Waits.** The longest wait at a halt is 105 s (you just missed one). The mean is 60 s.
- **Ride-time examples.**
  - Central to Frostgate: 3:30.
  - Hollyberry to Elsewhere: 4:46.
  - The full loop: 8:00.

### 3.4 Why these numbers

- **12 m/s (43 km/h).**
  - Lateral acceleration on the 212 m minimum radius is 0.68 m/s², so the cars never visibly lean.
  - From the window, objects 6 m away cross at about 2 rad/s. That is brisk but readable.
  - 16 m/s or more blurs the near field, needs bigger radii, and makes stopping distances longer than the gaps between halts (88–215 m).
- **10 s cosine ramps.** Peak acceleration Vπ/2τ = 1.88 m/s². There is no jerk at the ends, and the train reads as a heavy engine easing in. Braking from 12 m/s takes 60 m, which fits even the 88.6 m Frostgate run (peak 8.9 m/s there).
- **15 s dwell.**
  - The prompt is live from arrival until 1.5 s before departure, which is 13.5 s to notice it and press E.
  - The door chime sounds at −3 s.
  - Longer dwells stretch the loop; shorter ones make boarding a reflex test.
- **4 trains.**
  - 3 trains would give a 160 s headway (mean wait 80 s).
  - 6 would give 80 s, but at 25k triangles a train, with crossings closed 19% of the time and a busier sightline.
  - With 4, a train is usually in view of any halt, and each crossing is closed about 13% of the time (about 15.4 s in every 120 s).
- **480 s, even minutes.** Departure-board times stay round: "12:06, then 12:08". The board shows local time. Times are whole minutes in every time zone and even minutes in all but the few zones with 45-minute offsets, where they fall on odd minutes.
- **Clockwise.** Halts are set out for one direction (section 4.4). The tree stays on the right and the sites on the left, so each window side has one character.

### 3.5 Crossings

A crossing is closed from 8 s before the front arrives until 2 s after the rear clears:

- The arms lower over the first 4 s and rise over the last 2 s.
- The lamps alternate at 1.5 Hz the whole time.
- The windows below are for train 0. Each crossing closes again at +120, +240 and +360 s.

| Crossing | θ | R | Closed (s in the period) |
|---|---|---|---|
| h1 | 30 | 284.3 | 298.1–313.4 |
| h2 | 60 | 285.3 | 312.0–327.3 |
| h3 | 90 | 280.9 | 375.4–390.8 |
| h4 | 120 | 275.6 | 412.5–427.9 |
| h6 (lamps only) | 180 | 277.5 | 7.3–21.2 |
| h7 | 210 | 285.0 | 45.0–60.7 |
| h8 | 240 | 282.8 | 82.9–98.3 |
| h9 | 270 | 280.1 | 120.2–135.5 |
| h10 | 300 | 280.7 | 157.4–172.8 |
| h11 | 330 | 282.1 | 220.9–236.2 |
| h12 | 0 | 281.0 | 234.6–250.0 |

- **Upstream halts** (Icemere, Frostgate, Pinecrest, Lantern Wood) stop with the front 6 m short of the crossing. Their crossing stays open during the dwell and closes 4 s before departure.
- **Downstream halts** stop with the rear 6 m past the crossing.
- **Only crossings within 150 m of the camera animate.** The rest hold their pose.
- **Arms are not colliders.** A player standing on a crossing is handled by the nudge (section 3.8).

### 3.6 Boarding, seats and views

- **Boarding zone.** The prompt shows when all of these hold:
  - the player is on a platform: track coordinates (s, d) within the platform rectangle plus 0.6 m, the player is grounded, and y is within 0.3 m of the platform top;
  - this stop's train is stopped;
  - at least 1.5 s remain.
- **At Central**, both faces of track 1 (P1 and P2) board.
- **Interactable priority.** Gifts and puzzle prompts win over boarding. No hiding spot lies within 16 m of the line (all 32 spots checked), so they never compete.
- **Seats.**
  - Each train has 24 window seats: 3 coaches × 4 bays × 2 sides, forward-facing. Overflow goes to 24 aisle seats.
  - A rider's seat is decided as follows:
    1. Sort the train's riders (from presence) by (`since`, id).
    2. Walk them in that order. Each takes `hash(id) mod 24`, probing upward past taken seats, and then the aisle seats.
  - Every client computes the same answer.
  - Past 48 riders, seats are shared (the avatars overlap). Boarding is never refused.
- **Views** (car-local frame: x forward, y up from the bed, z to the left).

  | View | Eye | Default look | Notes |
  |---|---|---|---|
  | Window seat | (bay x, 2.48, ±0.85) | Yaw 55° toward the window from forward, pitch −3° | Window 1.6 × 1.0 m with its sill at 2.08 |
  | Rear balcony | (last coach's rear −0.8, 2.93, 0) | Facing back down the line | Open railing |
  | Footplate | (engine cab, 2.9, left side) | Ahead along the boiler, outer side | Shows the halts and sites coming up |

- **Sway, off under reduced motion.** Lateral 0.012 m at 1.1 Hz; vertical 0.008 m kicks at rail joints every 12 m (1 Hz at speed); roll ±0.3° as a curve is entered.

### 3.7 Getting off, skipping, hopping off

- **Stand spots.** Every platform has precomputed stand points, one per coach door, at d = 3.45 on the platform. Each faces the site's centre; at Central, P1's face the concourse.
- **Alighting** uses the door nearest the rider's seat.
- **Auto-alight.** If a stop is chosen, then on arrival the card shows *Getting off at X* and *Stay on* for 1.5 s, and then the rider alights. With nothing chosen, the rider stays on round the loop indefinitely.
- **Skip ahead.**
  - The target is the chosen stop, or the next stop.
  - The fade's midpoint teleports the player to that platform's first stand point and ends the activity with the reason `skip`.
  - It does not wait for the train, and it doesn't matter where the train actually is. On arrival the player simply stands on the platform.
- **Hop off (moving).** Candidates are tried in order:
  1. The rider's coach position at d +6, then −6, then ±8.
  2. The same at s − 10 and s − 20.
  3. Bridge bins are skipped and moved to the nearer bridge end.

  The first candidate that passes `findStandSpot` wins: a capsule shape query with radius 0.38 and half-height 0.5 that finds no collider and no water or ice, on a slope under 30°. If none passes, the player goes to the previous stop's platform.
- **Hidden tab.** On resume while riding:
  - if a chosen destination was passed, place the player on its platform;
  - otherwise keep riding. The train's position is recomputed from the clock, so nothing drifts.

### 3.8 Safety around the line

- Trains have no colliders. Moving kinematic bodies would cost physics time and could pin a player.
- Each frame the train module hands the framework up to 20 car oriented boxes (cars within 30 m of the player). If the player capsule overlaps one, the framework:
  - pushes the player sideways out of the box, away from the car's centreline, at up to 8 m/s through the character controller;
  - if the controller is blocked (for example between a platform face and a coach), teleports the player to `findStandSpot` on the platform side.
- Nobody is ever hurt or trapped. A player standing between the rails hears the bell (when audio is on) and sees the headlamp grow. The framework's nudge does the rest.

### 3.9 Failure states and resets

| Situation | What happens |
|---|---|
| Missed the train | The capsule says `Next train in 1:45`. The dial counts down. |
| Pressed E as it leaves | The prompt is gone 1.5 s before departure, so nothing happens. |
| Standing on the track | Nudge (3.8). |
| Rider's clock badly wrong (no RPC) | Trains are offset for that client only. Remote riders are still seated in that client's own trains (section 6). |
| Day rollover or recovery cinematic mid-ride | Forced end (2.3). The cinematic plays from a platform. |
| Sign-out or error | Forced end. The player stands on the next stop's platform. |
| Lazy chunk fails to load | The `Safe` boundary shows nothing. Halts still render (main chunk). No prompt appears, because the boarding interactable is registered by the chunk. |

### 3.10 Assists

There is nothing to master. The assists are:
- *Skip ahead* as fast travel;
- auto-alight at the chosen stop;
- the capsule and dial that say when the next train comes;
- crossfades instead of glides, and no sway, under reduced motion;
- the stops list works fully from the keyboard.

---

## 4. Layout

### 4.1 The ring

- **Control points** (θ in degrees clockwise from 12, r in metres):

  `[0,281] [36,285] [85,282] [131.5,276] [152,279.5] [180,277.5] [210,285] [245,282] [275,280] [305,281] [335,282]`

  The radius is a natural periodic cubic spline in θ (radians). Its second derivatives M solve the cyclic tridiagonal system (h<sub>i−1</sub>/6)·M<sub>i−1</sub> + ((h<sub>i−1</sub>+h<sub>i</sub>)/3)·M<sub>i</sub> + (h<sub>i</sub>/6)·M<sub>i+1</sub> = (r<sub>i+1</sub>−r<sub>i</sub>)/h<sub>i</sub> − (r<sub>i</sub>−r<sub>i−1</sub>)/h<sub>i−1</sub>. That is 11 unknowns, solved once at module load.
- **Curvature.** The curvature is κ ≈ 1/r − d²r/ds².
  - An outward bump tightens the curve; an inward dip relaxes it. So the radii vary by only 10.5 m round the loop.
  - The tightest radius is 212 m; a toy train at 12 m/s needs at least 120 m.
- **Arc length.** s starts at the h12 crossing (θ 0) and grows clockwise. L = 1,767.6 m.

| Hour | R at spoke | Crossing s | Why that radius |
|---|---|---|---|
| 12 | 281.0 | 0.0 | Clears the Rushmore cliff apron (cliff at 348) and crosses the quarry spur square-ish. |
| 1 | 284.3 | 147.9 | Runs along twinB's outer bank (pond centre r 271 at θ 38.5) on a low embankment. |
| 2 | 285.3 | 297.3 | Between the field walls and the orchard. Brook bridge at θ 55.1. |
| 3 | 280.9 | 445.8 | Inside the ski pad (flat to r 286). |
| 4 | 275.6 | 591.4 | Dips to 276 at θ 131.5 to pass inside the cipher stones (inner edge r 282.4). |
| 5 | 279.4 | 736.5 (no crossing) | Track 1 of Codemas Central. |
| 6 | 277.5 | 882.4 | 5 m inside the plaza ring lane (inner point r 282.5). |
| 7 | 285.0 | 1029.7 | Outside the geyser field. Conflicts with the new springs chimney (4.9). |
| 8 | 282.8 | 1178.9 | Between the bent pines and the trail walls. |
| 9 | 280.1 | 1326.0 | Between the boulders and the sundial lawn. |
| 10 | 280.7 | 1472.8 | Chocolate river bridge at θ 289.1. |
| 11 | 282.1 | 1620.2 | Crevasse bridge at θ 339.3; outside the labyrinth (r ≈ 260). |

### 4.2 Bed profile and grades

- **Survey.** Today's ground along the centreline is −1.9 to +2.2. Two passes of a ±40 m box filter give a bed of −0.56 to +1.64. Cut and fill stay within ±0.9 m everywhere except two places, both of which get bridges:
  - the bakery river: fill −1.94 at θ 287.8–290.5;
  - the castle crevasse: fill −1.16 at θ 338.5–340.1.
- The steepest raw grade is 4.05% at θ 189 (the village bump, ground +1.4 to 2.4 at θ 191–204). The limiter flattens it.
- **Bed algorithm** (in `buildRailLut`, about 6 ms, deterministic):
  1. Sample the base ground at each of the 3,600 bins (0.1°, about 0.49 m) on the centreline.
  2. Apply two passes of a circular ±40 m box filter.
  3. Hold fixed sections:
     - each halt platform ±6 m at the mean of the filtered bed there;
     - Central θ 140–160 at 0.00;
     - bridges at deck level = max(bank ground at ±14 m) + lift (bakery +0.7, castle +0.3, brook +0.2).
     - Each gets a 20 m ramp.
  4. Run a grade limiter: forward and backward passes with |Δbed| ≤ 0.025·ds, fixed sections as anchors, 3 iterations.
  5. Apply a final ±10 m box filter outside the fixed sections.
  6. In dev, warn when |ground − bed| > 1.5 m outside bridges (`[rail] cut 1.7 m at θ 191.4`), so builders see when their terrain fights the line.
- **Expected cut at the village halt.** About 1.0–1.3 m between θ 191 and 196, where the level platform meets the bump. The flat zone is narrow (4 m), so it reads as a shallow railway cutting.

### 4.3 Corridor rules and the rail mask

**Rules.**

| Item | Minimum distance from the centreline |
|---|---|
| Any prop (except crossings, platforms, signals and halt furniture) | 3.5 m |
| Any collider | 4.5 m |
| Trees and buildings | 6 m |
| Halts (outer side) | Reserve d −4.5 … +11 along the platform ±2 m |
| Codemas Central | Reserves its two rectangles (below) |

**Exact functions** (in `src/world/rail/route.ts`, main bundle, pure, no three or React):

```ts
const DEG = Math.PI / 180
export const RAIL_TOP = 0.41      // station kit: ballast 0.12 + sleeper 0.14 + rail 0.15
export const PLATFORM_H = 0.95    // platform top above the bed (the station POI's PH)
const BINS = 3600                 // 0.1° bins
const R_LO = 188, R_HI = 322      // the band anything can touch (Central's pad and its blend included)
const FLAT = 4.0, BLEND = 10.0    // default flat half-width and blend end. The ground grid is 4 m (SEG 440 over 1,760 m),
                                  // so a narrower flat would miss vertices.
const KEEP = 4.5                  // scatter and collider keep-out half-width
const BRIDGE = 1, PAD = 2, HALT = 4, CROSS = 8

type Lut = {
  R: Float32Array; S: Float32Array; BED: Float32Array
  FIN: Float32Array; FOUT: Float32Array; BIN: Float32Array; BOUT: Float32Array   // flat / blend-end half-widths
  KIN: Float32Array; KOUT: Float32Array                                         // extra keep-out (halts: KOUT 6.5)
  FLAG: Uint8Array
}
let lut: Lut | null = null
let base: ((x: number, z: number) => number) | null = null
export function setRailBase(fn: (x: number, z: number) => number) { base = fn; lut = null }

/** fractional bin of a world point: 0 ≤ a < 3600 */
function binOf(x: number, z: number) {
  let a = Math.atan2(x, -z) * (1800 / Math.PI)
  if (a < 0) a += BINS
  return a
}

/** Ground height with the rail bed and Central's pad cut in. h is the base height at (x, z); r = hypot(x, z). */
export function railHeight(x: number, z: number, r: number, h: number): number {
  if (r < R_LO || r > R_HI) return h                // 93% of ground vertices stop at this compare
  const L = lut ?? buildRailLut()
  const a = binOf(x, z), i = a | 0, f = a - i, j = i === BINS - 1 ? 0 : i + 1
  const flags = L.FLAG[i]
  if (flags & PAD) h = padHeight(x, z, h)
  if (flags & BRIDGE) return h                      // rivers and crevasses keep their own ground under the deck
  const d = r - (L.R[i] + (L.R[j] - L.R[i]) * f)
  const inner = d < 0, ad = inner ? -d : d
  const end = inner ? L.BIN[i] : L.BOUT[i]
  if (ad >= end) return h
  const bed = L.BED[i] + (L.BED[j] - L.BED[i]) * f
  const flat = inner ? L.FIN[i] : L.FOUT[i]
  if (ad <= flat) return bed
  const t = (ad - flat) / (end - flat)
  return bed + (h - bed) * t * t * (3 - 2 * t)
}

/** True inside the rail corridor, a halt's reservation or Central's footprint, widened by pad. */
export function railBlocked(x: number, z: number, pad = 0): boolean {
  const r = Math.hypot(x, z)
  if (r < R_LO - pad || r > R_HI + pad) return false
  const L = lut ?? buildRailLut()
  const i = binOf(x, z) | 0
  const d = r - L.R[i]
  if (d > -(KEEP + L.KIN[i] + pad) && d < KEEP + L.KOUT[i] + pad) return true
  return (L.FLAG[i] & PAD) !== 0 && centralKeep(x, z, pad)
}

/** 0..1 ballast tint for the ground's vertex colour: 1 within |d| ≤ 2.6, 0 by 4.5; 0 on bridges and the pad */
export function railTint(x: number, z: number): number
```

**Central's pad.** It uses the station frame: u along hour 5 (θ 150), v toward hour 6. So u = x·sin150° − z·cos150° and v = x·cos150° + z·sin150°.

```ts
// two rectangles: building + platforms (u 233..306, v −34..40) and forecourt (u 200..233, v −22..28)
function padHeight(x: number, z: number, h: number) {
  const q = centralDist(x, z)          // 0 inside either rectangle, metres outside
  if (q >= 12) return h
  const t = q / 12
  return h * t * t * (3 - 2 * t)       // the pad is level at y = 0, matching the station yard
}
function centralKeep(x: number, z: number, pad: number) { return centralDist(x, z) < pad }
```

**Per-bin widths.**

| Place | FIN | BIN | FOUT | BOUT | Keep-out extra | Why |
|---|---|---|---|---|---|---|
| Default | 4 | 10 | 4 | 10 | none | |
| Halts | 4 | 10 | 10 | 16 | KOUT 6.5 (keep-out to d 11) | Platform and shelter |
| twinB bank, θ 34–43 | 4 | 6 | | | | Keeps the toe out of the water |
| Village duck pond, θ 186–194 | 4 | 7 | | | | Pond centre at d −19.8; the rim begins at d −5.3 |
| Bridge decks | | | | | FLAG bridge | Plus 3 m |

**Cost.**

| Item | Cost |
|---|---|
| Outside the band | One compare (r is already computed in `groundHeight`) |
| Inside the band | One `atan2`, about 8 typed-array reads and one smoothstep: about 35–45 ns |
| Ground mesh | About 13.6k of its 194k vertices fall in the band: about 1 ms extra |
| `blocked()` | About 45 ns per call: under 2 ms per sector part. Scatter calls it tens of thousands of times. |
| Table build | 3,600 base-height samples, filters and limiter passes: about 6 ms once, on the first call in the band |
| Memory | 9 float arrays × 3,600 = 130 KB. Plus a pose table every 0.5 m (x, z, y, yaw: 3,536 × 4 floats = 57 KB) for `railPose(s)`. |

**Wiring.** The base height can't be imported into `route.ts` without a cycle (`shape.ts` imports the biomes, which import `frame.ts`). So `shape.ts` hands its base function over once (`setRailBase(baseHeight)`), and `route.ts` defines its own smoothstep.

### 4.4 Halts

**Placement.**
- **Downstream halts** stand clockwise of their spoke. The rear stops 6 m past the crossing, so the coaches sit nearest the spoke.
- **Upstream halts** stand before the spoke. The front stops 6 m short, so the crossing stays open while the train waits.
- The side was chosen per hour from the conflict survey with a 48 m footprint. Every platform is on the outer side: d +1.7 … +5.2, with the shelter behind it at d +5.4 … +8.0.

| Stop | Hour | Direction | Platform θ | Platform mid: θ, R | Shelter: θ, r | Shelter to POI centre |
|---|---|---|---|---|---|---|
| Hollyberry Village | 6 | (spawn) | 188.96–196.14 | 192.56, 280.2 | 190.6, 286.6 | 39 m to the town hall (−21, 305); 68 m to the plaza centre; 76 m from the spawn point |
| Steam Hollow | 7 | Down | 210.88–217.94 | 214.40, 285.5 | 211.68, 292.2 | 38.9 m |
| Beacon Point | 8 | Down | 240.88–248.02 | 244.46, 282.1 | 241.70, 289.5 | 41.5 m |
| Starwatch Hill | 9 | Down | 270.90–278.10 | 274.50, 280.0 | 271.70, 287.0 | 43.9 m |
| Gingerbread Lane | 10 | Down | 300.88–308.06 | 304.48, 281.0 | 301.70, 287.8 | 43.2 m |
| Frostgate | 11 | Up | 318.94–326.08 | 322.52, 281.9 | 325.28, 289.0 | 48.2 m |
| Granite Gap | 12 | Down | 0.88–8.06 | 4.48, 281.2 | 1.70, 288.1 | 42.9 m |
| Icemere | 1 | Up | 19.00–26.12 | 22.56, 283.3 | 25.32, 290.7 | 46.7 m |
| Elsewhere | 2 | Down | 60.88–67.94 | 64.40, 285.0 | 61.68, 292.2 | 38.9 m |
| Pinecrest | 3 | Up | 78.94–86.08 | 82.52, 282.5 | 85.28, 288.9 | 48.3 m |
| Lantern Wood | 4 | Up | 108.70–116.00 | 112.36, 276.4 | 115.18, 283.0 | 53.5 m |

**The village halt and the sightline.**
- The platform's spoke end at θ 188.96 sits at x ≈ −43.5, z ≈ 276 — just outside the wedge |x| < 10 + 0.12z (43.1 there). The platform is 0.95 m tall, so it would pass anyway.
- The shelter is centred at θ 190.6 (x −52.7, z 281.7). Its near end is 5.9 m outside the wedge.
- The ramp turns away from the track at the town end.
- A new 2.6 m spawn lane joins the ramp foot (u 281, v 45) to the plaza ring lane at (u 294.5, v 29.2), about 19 m.
- The duck pond is across the track (centre d −19.8): passengers look at the ducks.

**Standard halt.** A shared prop with a tint and one ornament per halt. Dimensions are in track coordinates; the spoke end is s0 for downstream halts and s1 for upstream ones.

| Part | Spec |
|---|---|
| Platform | 36.0 × 3.5 m at d 1.7–5.2, top at bed + 0.95. It runs from 2 m behind the last coach to 2.8 m past the first coach's front. Stone face, snowy top, white edge line 0.25 m. |
| Ramp at the spoke end | Downstream: perpendicular, from d 5.2 out to 12.8, 2.5 m wide, 1:8, then 5 m of gravel to the spoke path. Upstream: parallel, from s1 to s1 + 7.6, then an 8–11 m gravel walk beside the engine to the crossing. |
| Steps at the far end | 4 risers of 0.24 m, on the back edge. |
| Shelter | 6.0 × 2.6 m, 3.2 m to the eaves, at d 5.4–8.0, centred 6 m from the spoke end. Open front, back wall, bench, pitched snowy roof. |
| Name board | 3.2 × 0.7 m enamel sign on two posts at mid-platform (d 4.6, 2.6 m up). Double-sided, readable from the windows. |
| Next-train dial | 0.9 m disc on the shelter's spoke-end post: 8 amber lamps (15 s each) and a centre lamp (green when stopped, amber blinking in the last 15 s). |
| Lamp post | At the far end. Emissive head, no light. |
| Semaphore | At the departure end, 4.5 m; the arm lifts 3 s before departure. |

**Colliders, 9 per halt:** platform box, ramp (rotated box), steps, shelter back wall, 2 shelter posts, bench, 2 sign posts.

### 4.5 Crossings, the diamond and bridges

- **Barrier crossings at h1–h4 and h7–h12.**
  - Planks 6 m along the track over the path's width plus 2 m.
  - A crossbuck post on each side at d ±4.2, diagonally placed: outer side left of the path, inner side right.
  - Each post has 2 red lamps and a 4.2 m red and white arm covering its half of the path.
- **h6, the avenue.** Ground-only, inside the sightline wedge.
  - Flush planks across the 4.4 m avenue and painted white stripes (thin quads).
  - 4 in-ground red lamps on each side.
  - 4 bollards at most 0.9 m tall at the avenue edges.
  - Nothing taller than 1 m within |x| < 10 + 0.12z.
- **Footpath crossing at θ 127.1** (the library cipher trail). Planks and a 1.1 m crossbuck each side, with no barrier.
- **Diamond at θ 352.8, r 281.4** with the Rushmore quarry spur.
  - The spur runs almost radially and crosses at about 66°.
  - The ring's rails run through a flat diamond with check rails.
  - Spur sleepers within ±3 m of the centreline are removed. The flatcar sitting on the crossing point moves (section 4.8).
- **Bridges.**

  | Place | θ | Form | Clearance and ramps |
  |---|---|---|---|
  | Mill brook | 55.1 | 6 m stone arch, deck 8 m | Brook bed kept |
  | Bakery chocolate river | 289.1 | 24 m candy-striped girder bridge, deck raised 0.7 m | 2.4 m over the river surface; ramps of 28 m at 2.5% fit between Starwatch Hill (ends θ 278.1) and Gingerbread Lane (starts θ 300.9) |
  | Castle crevasse | 339.3 | About 10 m ice-blue girder bridge, deck 14 m | |
  | twinB bank, hour 1 | 35–42 | Low embankment, inner toe kept 6 m from the line | |

  Abutments hide where the flattened ground meets the untouched river banks.

### 4.6 Codemas Central

**Frame.** Station frame (u, v): u is radial along θ 150, and v points toward hour 6. Track 1 is the ring, R(θ) ≈ 278.3–279.6 over θ 143–157. Every face that runs along the line follows R(θ) plus an offset.

| Zone | u (radial) | v (across) | Heights | Contents |
|---|---|---|---|---|
| Forecourt | 200–233 | −22 … +28 | Ground 0 | Spoke path ends here. Christmas tree on the axis at u 214, 2 horse-drawn sleighs, 8 lamp standards, benches, snowmen. |
| Steps | 230–233 | ±30 | 0 → 0.95 | 5 risers of 0.19 m, plus a ramp at each end. |
| Portico | 233–239 | ±30 | Columns 0.95 → 13.9; entablature to 16.1; attics over the two end bays only, to 18.7 | 12 Doric columns Ø 1.6 m at 5.2 m pitch. A 2.0 m clock set into the entablature over the central bay. No attic over the centre, so the treetop stays in view (4.7). |
| Waiting room | 239–261 | ±28 | Floor 0.95; springing 11; crown 20 | 8 engaged Corinthian columns per long wall, coffered barrel vault (axis along v). End lunettes 16 × 8 m. On the spoke axis (v 0): an outer-wall thermal window, sill 9 m and 12 m wide, and an inner lunette cut into the vault, sill 11 m and top 19 m. Oak benches, ticket counter, newsstand, departure board. |
| Concourse | 261–273 | ±34 | Floor 0.95; ribs to 15 | 15 lattice arch ribs at 4.6 m pitch with glass. The glass continues over P1, track 1 and P2 to u ≈ 289. Four-faced hanging clock, gallery stairs. |
| P1 | R − 6.4 … R − 1.6 (273–277.8) | θ 143–157 | 0.95 | Inner face of track 1. |
| Track 1 | R (279.4 at θ 150) | | | The ring; trains stop centred on θ 150. |
| P2 (island) | R + 1.6 … R + 9.6 | θ 143–157 | 0.95 | Gallery stair in the middle. |
| Track 2 | R + 11.5 (290.9) | | | Parked reserve train. |
| P3 (island) | R + 13.1 … R + 19.4 | θ 144–156 | 0.95 | Gallery stair; cast-iron canopy. |
| Track 3 | R + 21.2 (300.6) | | | Parked reserve train. Low boundary wall at R + 23.5. |
| Gallery footbridge | 262–308 | v +6 | Deck +6.0 (trains top out at +4.7) | From a concourse mezzanine over tracks 1–3 to a stair tower beside the heritage platform's buffer stops (r ≈ 308). The h5 spoke path resumes there toward the old station POI. |

- **Track 2 and 3 connections.** Both meet the ring through visual-only turnouts at about θ 138 and θ 162. Trains never use them.
- **The turntable.** At (u 252.5, v −39.9), r 6. It stays as a static heritage display with a small shunter on it, 5.9 m from the waiting room's wall.
- **Platform length.** Platforms are 68 m (θ 143–157), so a 46.8 m train has 10.7 m spare at each end. Platform ends ramp down to track level, and players may cross the tracks there at grade (rails are not colliders).
- **Colliders, about 110.**

  | Item | Colliders |
  |---|---|
  | Floors and platforms | Boxes |
  | Portico columns | 12 cylinders |
  | Walls | Boxes, with doorways |
  | Benches | Boxes |
  | Stairs | Ramps as rotated boxes |
  | Gallery | Deck and parapets |
  | Parked trains | 5 boxes each |

**Station sector and old POI** (the station builder is mid-edit; these are the asks):

1. **Main line.**
   - Remove MAIN from u 226 inward: the r 80 curve and the station straight's inner part as far as the heritage buffer stops at S x ≈ −8 … −12 (about r 308).
   - Remove the passing loop's inner end and the turntable spur.
   - The yard straight (v −31.6) ends at a buffer stop at u 226. That is 7 m short of the portico, which now spans v ±30.
2. **Yard.** The yard (sidings A and B, the freight train, the turntable and its stalls) stays. It is level at 0, the same as the pad.
3. **Village fringe.** Move the fences at u 223–253, v −5…34, and the cottage at (271, 31.3), to v ≥ 42. Gap the hedge row at θ 163.4: its box collider (half-length 13.6) crosses the line at d −10 → +3.5.
4. **Old station POI (`station/poi.ts`).** It is kept as the heritage platform with the North Pole Express standing at it.
   - Remove: its level crossing and keeper's cottage, SIGNAL_AT, POND_AT, LOT_AT, HUT_AT, FORT_AT and WOODYARD_AT, and PINE_SPOTS (−56, −8), (−61, 9), (−50, −19) and, if the stair tower needs it, (−47, −33).
   - S_FRAME and every spot stay exactly as they are.
5. **What stays as scenery.** The viaduct, tunnel and the North Pole line beyond the heritage platform.
6. **Express parts.** Export the Express part builders, car-local, so the ring trains can reuse them (section 5.5).
7. **Discovery.** The POI marker stays over r 330. Add one extra discovery point for the station at the waiting room (r 252, off 0, radius 34) so walking into Central reveals the Train Station (config.ts; this is an owner question).

### 4.7 Sightlines

- **Spawn to tree.** Inside the wedge (θ 171.1–188.9 at the ring) the static parts are rails, sleepers and ballast (at most 0.41 m), flush planks, ground lamps and bollards (at most 0.9 m).
  - There are no signals, wires or fences, and the halt starts outside the wedge.
  - A train crosses in front of the tree for about 4.4 s every 2 minutes. The train is 4.3 m tall and 58.5 m from the eye, so it hides the lowest 17 m of the tree's 58 m. The crown and star stay visible.
  - Owner question 5.
- **The tree from the heritage platform.** Central stands between the old station POI and the tree. From the platform eye (r 320, about y 2.55) the building hides the lower two thirds of the tree.
  - The ray to the treetop (y 58) passes y 12.8 at the waiting room's outer wall (u 261), y 16.6 at its inner wall (u 239) and y 17.6 at the portico (u 233).
  - The ray to the star (y about 60) passes y 13.2, 17.1 and 18.0 at the same places.
  - So the openings on the spoke axis are sized to let both rays through:
    - the outer thermal window: sill 9 m, top 17 m;
    - the inner lunette cut into the vault: sill 11 m, top 19 m;
    - the glass concourse;
    - no attic over the portico's centre (entablature top 16.1 m).
  - The upper crown also shows between the columns, in a band at about y 37–46. The entablature hides y 46–54 from this eye.
  - Vault crown at most 20 m; end-bay attics at most 18.7 m.
  - Owner question 9.
- **From the clearing.** The colonnade at r 233 is 60 m wide and 18.7 m tall. It reads at once as "that's the station" from the clearing, as the master brief asks.

### 4.8 Sector by sector: what must move

The prop and collider lists come from the object dump and the conflict survey (W 6–11 m). Scatter that goes through `blocked()` clears itself. The items below are hand-placed.

| Sector | Changes |
|---|---|
| 12 Rushmore | The Rushmore POI (cliff, faces, spots) is untouched. **Move:** the flatcar at θ 352.8 (d 0.6, box collider), which sits on the diamond — slide its `put(spur, …)` t so it is at least 8 m off the centreline. Also the tall pines at θ 355.4 (d −2.1) and θ 347.1 (d 6.3; move 1 m), slabs and junipers at θ 348.1–348.6 and θ 3.9–12.9, boulders θ 5.6 (cylinder 1.3) and θ 8.4–12.9, young pines θ 9.0–9.3, the tall pine θ 10.4, and the rock spire at θ 11.9 (d 4.3, extent 2.3). **Remove:** spur sleepers within ±3 m. |
| 1 Lake | **Move:** the granite erratic at θ 20.0 (d 5.3, cylinder 2.2); willows θ 20.1, 21.5 and 37.1–43.0; birches θ 21.8, 35.4, 37.0 and 40.0; logs θ 21.7; the birch clump θ 36.9. **Trim:** twinB's jetty so its posts end at d ≤ −6 (posts at d −3.9, θ 38.1–38.6). Keep twinB's track-side bank as built; the rail mask narrows there. |
| 2 Mill (becoming the warm house) | **Move:** oakC θ 47.3 (d −4.5, cylinder 0.9); about 8 apple trees θ 67–73; beehives. **Gap:** the field fences, hedges and box colliders at θ 49–52, with a field gate each side; the stone walls θ 61–74. **Clear:** bales. Brook bridge at θ 55.1. The sled run and its red sled (r 306, θ 61.5) are clear of the line. |
| 3 Ski | **Gap:** the hedge θ 75.9. **Move:** firs θ 78.8 and 80.3; the ski-extras box colliders θ 94–99 (d 4.1, extent 2.5). Keep the ski pad at ground level near the line (4.9). |
| 4 Library | **Move:** the giant tree at θ 107.5 (d 5, trunk collider 3.3) with its hung lanterns, at least 8 m; book stacks θ 116.6 and 123.5; path lantern posts θ 120.8 and 126.4 (PATH_LANTERN skips \|d\| < 4.5); young trees θ 114.8 and 126.0; birch θ 130.9; the cipher bench (273.1, 62.2). Footpath crossing at θ 127.1. |
| 5 Station | See 4.6. |
| 6 Spawn (Hollyberry Village) | **Move:** cottage-a and its garden, which are on the line at θ 170–172 (box extent 3.6; garden box extent 4.7), to at least 10 m off the centreline. **Clear:** avenue hedges, candy canes, ground lights and snow lanterns within ±6 m of the line at θ 178–182 (z 271–284 along the avenue). **Halt reservation:** clear lamp posts, benches, pickets, snowmen, gift piles and small trees in θ 188.6–196.6, d −4.5…+11. **Add:** the new lane to the halt ramp. Keep the duck pond's track-side rim (≥ 5.3 m from the line). |
| 7 Springs | **Gap:** the boundary fences and bamboo at θ 196–197. **Move:** the cairn θ 204.5; granite θ 223.2; the torii at r 279 to r ≤ 275. **Hard conflict:** the new springs chimney sits on the line (4.9). |
| 8 Lighthouse | **Move:** bent pines θ 227–230; rowan; boulders. **Trim:** trail walls, lantern and box colliders at θ 240.7–241.3, so the walls end at r ≤ 276. Check that the climbable lighthouse rebuild keeps its approach clear of r 274–296. |
| 9 Observatory | **Move:** big boulders θ 257.9, 271.8 and 280.3; the benches, lecterns and lamps at θ 268–271; the tall cairn; the sundial at θ 274.6 (on the halt). **Move inward:** the tor at θ 283.6 (d −4.1, extent 2.7). |
| 10 Bakery | **Clear:** cane trees, shrubs and lollies within 3.5 m at θ 286–308; the lamp θ 299.2; the pinwheel θ 300.7. The gumball machine at θ 310.6 stays. River bridge at θ 289.1. Coordinate the Gingerbread Lane plots (4.9). |
| 11 Castle | **Move:** lantern posts θ 318–320; the frost oak θ 325.1. **Remove:** avenue pillar pairs and banners within ±7 m of the line (θ 328.9, 331.1). The labyrinth walls, more than 6 m away, are fine. Crevasse bridge at θ 339.3. |

### 4.9 Conflicts with the other feature designs

These were found by scanning the sibling briefs in `brief/features/`.

1. **Springs chimney (hard).** The new 28 m basalt "steam stair" sits on the line.
   - Its core is at world (−184.30, 219.22): θ 220.1, d +0.9.
   - Its ledges L0–L3 sit at d −8.4 … +8.1.
   - The Steam Hollow train's front also stops at θ 220.6.
   - The ring can't swerve: a 17 m dip needs about 160 m of half-width at the curvature limit, which would reshape hours 6–8.
   - **Proposal.** Move the chimney inward along its own off-angle to sector (u 262, v 46): r 266, about 19 m inside the line, with the ledges clear by more than 4.5 m. That is 80 m from the POI centre and about 69 m from the geyser. The springs designer re-checks pools, the mud field and the racks.
2. **Gingerbread Lane plots.** Ten plots line the hour-10 caramel path at r 292 → 252.5. R1 at (−245.8, −151.1) lands at θ 301.6, d +7.7, inside the halt.
   - **Proposal.** Shift the plots to r 222–268 on the tree side of the line.
   - The halt takes the name *Gingerbread Lane*. You alight, cross at the h10 crossing, and the lane begins.
3. **Ski pad at +5 m.** If the ski brief raises the pad 5 m and lays a fan along the hour-3 spoke, the ring meets the *Glide home* lane at about +4.9 m, inside the pad's slope. A 2.5% bed can't climb that between the Elsewhere and Pinecrest platforms (θ 68 → 79, a 7% grade).
   - **Proposal.** Use the ski brief's own no-terrain option (the 1.7° virtual glide assist in ski mode). Skiers cross at the h3 level crossing. The ski brief's Phase 1.5 scaffold at sector P(290, 28) is 11.6 m outside the line, which is fine if its run-out stays at d > 6.

---

## 5. Art

Everything is low-poly with vertex colours, golden-hour storybook, built once. Glow parts use emissive values above the bloom threshold (0.9). There are no real lights.

### 5.1 Track

- **Station track kit.** Reuse it from `sectors/station/track.ts`: `ballastGeometry` (a grey-brown trapezoid with snowy shoulders), the rail builder and sleeper items (`RAIL_TOP` 0.41). The ring then matches the station's tracks. If the station builder renames them, copy them into `rail/kit.ts`.
- **Ballast.** Half-width 2.0, top half 1.45, top 0.12. It gets an extra 0.2 m skirt below the bed so the 4 m ground grid never shows through or leaves a gap.
- **Sleepers.** 2,720 at 0.65 m.
- **Rails.** Sampled every 2 m.
- **Chunks.** All three are merged per sector into 12 chunk meshes in one vertex-coloured material, frustum-culled per chunk.
- **Folded into the chunks.** Crossing planks, the diamond, painted stripes and the bridge decks, abutments and girders.
- **Ground tint.** The ground under the formation takes `railTint` toward #8f877c (55%), with a trodden-snow fringe to 4.5 m.

### 5.2 Halts

- **One halt geometry** (platform, ramp, steps, shelter, bench, posts, picket back fence). Per halt it is tinted and merged with its ornament into one mesh: 11 meshes.

| Halt | Shelter tint | Ornament |
|---|---|---|
| Hollyberry Village | #b23a48 | Wreath on the gable, holly planter, a luggage trolley of wrapped trunks (`cartParts('trunks')`) |
| Steam Hollow | #c4512f | Bamboo screen, stone lantern, tea kettle on a brazier (1 steam plume from the shared pool) |
| Beacon Point | #2f4d7a | Ship's bell on a post, lifebuoy, rope coil |
| Starwatch Hill | #3d3a7a | Brass star finial, a small brass telescope on a stand (decor) |
| Gingerbread Lane | #d9708f | Candy-striped posts, gingerbread eave trim, gumdrop planter |
| Frostgate | #8fc4e8 | Ice-blue glass panels, icicle fringe, a blue-flame brazier (emissive) |
| Granite Gap | #7d7469 | Granite block plinth, pick and lantern, an ore cart on a stub siding |
| Icemere | #3f8a8c | Ice-fishing sled with a bucket, skates hung on the shelter |
| Elsewhere | #a8432f | Firewood stack, lantern, a warm-lit window in the shelter's back wall |
| Pinecrest | #2f6b4f | Ski rack with 3 pairs, crossed skis on the gable |
| Lantern Wood | #6e2f35 | Books stacked under the bench, a hanging paper lantern |

- **Name boards.** One canvas atlas (2048 × 512, static). It holds 12 halt names, Codemas Central and the 4 train name plates, drawn in the world's Newsreader 600 (`FONT_DISPLAY`, loaded with FontFace). Cream enamel with a green rim. One instanced board mesh with per-instance UV offsets: 1 draw.
- **Dials, lamp heads and semaphore lenses.** One instanced emissive mesh with `instanceColor`: 12 halts × 9 lamps plus 24 lamp heads. Colours update at 4 Hz.

### 5.3 Crossings and bridges

- **Crossbuck posts.** Merged into chunks.
- **Arms.** One `InstancedMesh`, 20 arms with red and white bands.
- **Lamps.** One instanced emissive mesh, 40 crossing lamps plus 8 ground lamps, with `instanceColor`.
- **Bollards.** Merged.
- **Stone arch.** Rough voussoirs, snow on the parapets.
- **Candy girder.** Red and white diagonal stripes as vertex colour, a gumdrop finial on each end post.
- **Ice girder.** Pale blue, a frosty translucent look from vertex colour; no transparency.

### 5.4 Codemas Central

- **Original design, no likenesses or logos.** It uses general Beaux-Arts station vocabulary: Doric front, vaulted room with thermal windows, steel-and-glass hall.
- **Portico.**
  - Each column has a 16-sided shaft with alternating vertex shading that suggests flutes, a simple capital and a base: about 600 triangles, instanced ×12.
  - The entablature has a triglyph band in vertex colour, with the 2.0 m clock (emissive face, hands updated each minute) set into it over the central bay.
  - The attics over the two end bays carry snow-laden wreaths. There is no attic over the centre (4.7).
  - Travertine cream #e8dcc4 with warm shadows.
- **Waiting room.**
  - Checkerboard terrazzo floor (vertex colour) and travertine walls.
  - Engaged columns are the portico column scaled to 1.2 m, with a leafy Corinthian-ish capital.
  - Coffers are a vertex-colour grid on the vault.
  - Thermal windows get mullions plus glass.
  - 6 rows of long oak benches; a ticket counter with 8 brass grilles along the CCW wall.
  - Newsstand (reuse `STALL`), 2 phone boxes (reuse `PHONE_BOX`), 6 hanging lanterns (emissive).
- **Concourse.**
  - Lattice arch rib (one geometry, instanced ×15), purlins and the mezzanine merged into the shell.
  - Glass is one transparent mesh (opacity 0.22, faint blue, `depthWrite: false`), with snow lying on the outer panes as vertex-coloured quads.
  - Four-faced hanging clock (emissive faces).
  - Ornamental iron platform gates.
  - Luggage carts (reuse `cartParts('mail')` and `cartParts('cases')`).
- **Departure board.** On the waiting room's outer wall above the concourse doorway: 12 × 4 m, centred at u 260.4, v 0, y 7.5. It is a 1024 × 512 canvas redrawn at 1 Hz in Courier Prime (`FONT_MONO`), amber on black, with a 0.12 s row "flip" when a value changes (no flip under reduced motion). Content is in 7.3.
- **Platforms.** Stone edges with white lines; cast-iron columns (instanced) under the P3 canopy; benches and lamps (reuse `LAMP`).
- **Gallery footbridge.** Lattice girders, small windows, a snowy roof and two stair runs (P2, P3) plus the outer stair tower.
- **Forecourt.**
  - A 12 m tree (reuse `bigTree` from `station/poi.ts`), 2 sleighs and horses (reuse `SLEIGH` and `HORSE`), 8 lamps (reuse `LAMP`), benches and snowmen.
  - The tree gets the single permitted point light (the station POI's own light budget is 1; if the old platform already uses it, the tree glows emissively instead).
- **Parked reserve trains** on tracks 2 and 3. They are instances of the rolling-stock meshes (5.5) in two more liveries: maroon #6d2335 and slate #4a5563.

### 5.5 Rolling stock

- **Express builders.** Extract the North Pole Express part lists from `buildStationPoi` (`station/poi.ts`, around line 820) into car-local builders: `expressEngine()` (9.6 m) and `expressTender()` (5.4 m). The heritage platform keeps placing its own static Express with them.
- **Bake two geometries per car type.**
  - *Livery parts* (boiler, tank and lower panels) get a white vertex colour and are tinted by `instanceColor`.
  - *Fixed parts* (black smokebox, brass, wheels, cream window band, gold lining) are a second mesh.
- **New clerestory coach.** 10 m long, 2.7 m wide, 4.3 m to the clerestory top, in the Express's style.
  - Underframe and bogies reuse the Express code.
  - Lower panels (livery); a cream window band with 4 window *openings* per side (1.6 × 1.0 m, sill 2.08) and pillars; upper band (livery).
  - The clerestory roof cylinder is reused; end doors, gold lining (fixed).
  - The last coach adds an open rear balcony with a railing and a tail lamp.
  - The window openings are open (no glass). From outside, the warm, slightly emissive interior reads as lit windows.
- **Interior.** Built only for the rider's coach, plus stopped coaches within 20 m: green velvet bay seats, wood panelling, luggage racks, 4 emissive ceiling lamps, end bulkheads. About 2k triangles. The interior material has a warm emissive 0.15 so it reads lamp-lit under the coach's own shadow.
- **Liveries and names** (owner question 3).

  | Train | Body | Lining |
  |---|---|---|
  | Hollyberry | Crimson #a3202e (the Express's) | Brass |
  | Evergreen | Forest green #2f5d45 | Cream |
  | Starlight | Midnight blue #23305e | Silver |
  | Snowdrop | Ivory #eee6d4 | Sky-blue #7fb3d9 |

- **Animated extras.**
  - Wheels: one `InstancedMesh` for all wheels across 6 trains (about 180), rotation s/r.
  - Side rods: one instanced mesh, 2 per engine.
  - Steam: chimney puffs from the shared steam particle pool, only for trains within 150 m of the camera, with a burst at departure.
  - Headlamp: an emissive disc plus an additive cone sprite (instanced).
- **Far LOD.** Beyond 220 m, each car is a silhouette of about 300 triangles (boxes and a cylinder roof). There are three far `InstancedMesh`es, and counts are updated per frame.

### 5.6 Reuse map

| Need | Reused from |
|---|---|
| Track, ballast, sleepers | `sectors/station/track.ts` |
| Engine and tender | `sectors/station/poi.ts` Express (extracted) |
| Lamps, sleighs, horses, tree, stall, phone box, carts | `station/poi.ts` part libraries (`LAMP`, `SLEIGH`, `HORSE`, `bigTree`, `STALL`, `PHONE_BOX`, `cartParts`) |
| Steam | The station POI's steam system and pool |
| Fonts | `src/world/fonts.ts` (local woff files) |
| Seated avatars | `AvatarModel` with the shared new `pose: 'sit'` (also wanted by the sled and skyview briefs) |

---

## 6. Multiplayer

### 6.1 What others see

- **Trains.** The same trains in the same places for every client: positions are a pure function of `worldNow()`. With RPC skew correction they agree to within about ±1 m.
- **Riders.**
  - Seated at their window: the avatar is in the sit pose, and its name tag shows through the window.
  - Standing on the rear balcony or in the cab when that view is chosen.
- **Boarding and alighting.** The avatar fades out on the platform and appears in its seat (0.3 s), and the reverse.
- **Hopping off or skipping.** The avatar leaves the coach and appears beside the line or on the destination platform (a `tp` bump, so no slide).
- **Crossings, dials and the departure board** agree everywhere.

### 6.2 Presence fields

```ts
// PlayerState additions (shared with the framework)
a?: ActivityPresence   // { k: 'train', ph: 0 riding | 1 boarding | 2 alighting, st: train * 100 + seat }
                       // seat: 0–23 window, 24–47 aisle, 90 rear balcony, 95 footplate
tp?: number            // bumped on every teleport (hop off, skip, forced end)
```

- **Sender.** While riding, the sender still fills `p` and `yaw` with the seat's world pose, for any client that lacks the view. The seat doesn't change while riding, so the framework may thin presence to 2 Hz while `a` is set and unchanged.
- **Receiver.** `registerPresenceView('train', …)` ignores `p` and computes the seat's pose from *its own* clock every frame. So the rider is always inside the coach as that client sees it, with no lerp lag at 12 m/s.

### 6.3 Clock sync

- **Measuring skew.** On joining the world, the client calls `backend.serverTime()` 3 times, 300 ms apart. It keeps the sample with the smallest round trip: `skew = server + rtt/2 − tReceive`.
- **Refresh.** Again every 10 minutes and on resume after a hidden tab.
- **Bad samples.** If |skew| > 12 h, it is ignored.
- **Local demo.** Every tab is on the same machine, so skew is 0.
- **Failure.** If the RPC fails, skew is 0 (the device clock). Most devices are within a second, which puts trains at most about 12 m apart between clients. Remote riders still render correctly (6.2).

### 6.4 Persistence (Supabase)

The trains need no stored state. Two pieces, to append to the unapplied migration (or a new `000N_activities.sql` that the lead merges):

```sql
-- 1. Server clock for client skew. The trains run on it. Volatile because clock_timestamp() moves.
create or replace function public.server_time() returns double precision
language sql volatile set search_path = public as $$
  select extract(epoch from clock_timestamp()) * 1000
$$;
grant execute on function public.server_time() to anon, authenticated;

-- 2. Optional ride log (owner question 7): one row per completed ride or skip, own rows readable,
--    insert only through the RPC.
create table public.train_rides (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  board      smallint not null check (board between 0 and 11),
  alight     smallint not null check (alight between 0 and 11),
  skipped    boolean not null default false,
  created_at timestamptz not null default now()
);
create index train_rides_user on public.train_rides (user_id, created_at desc);
alter table public.train_rides enable row level security;
create policy "read own rides" on public.train_rides for select using (auth.uid() = user_id);
-- no insert, update or delete policies: rows arrive only through log_ride

create or replace function public.log_ride(p_board int, p_alight int, p_skipped boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_board not between 0 and 11 or p_alight not between 0 and 11 then raise exception 'bad stop'; end if;
  -- one ride per 20 s per player is plenty (the shortest real ride is 35 s)
  if exists (select 1 from train_rides where user_id = auth.uid() and created_at > now() - interval '20 seconds') then
    return;
  end if;
  insert into train_rides (user_id, board, alight, skipped) values (auth.uid(), p_board, p_alight, p_skipped);
end $$;
grant execute on function public.log_ride(int, int, boolean) to authenticated;

create or replace function public.my_rides()
returns table (rides int, stops_reached int)
language sql stable security definer set search_path = public as $$
  select count(*)::int, count(distinct alight)::int from train_rides where user_id = auth.uid()
$$;
grant execute on function public.my_rides() to authenticated;
```

### 6.5 Local demo (production today)

| Need | Local version |
|---|---|
| Clock | `serverTime()` returns `Date.now()` |
| Presence | Rides on the existing BroadcastChannel; the `a` and `tp` fields pass through unchanged |
| Ride log | `localStorage['codemas:train:rides:<userId>']`, capped at 200 rows; `myRides()` reads it |

Two tabs side by side show the same trains and each other's seated riders.

---

## 7. UI and copy

Liquid Glass throughout:
- sentence case;
- no eyebrows, all-caps labels, middle-dot meta strings or emoji;
- Inter or system font at 13 px for UI, Newsreader `.display` for titles, tabular figures for times;
- accent #0a84ff, or #0071e3 under white text;
- easing cubic-bezier(0.32, 0.72, 0, 1).

### 7.1 Surfaces

| Surface | Where | Classes | Notes |
|---|---|---|---|
| Boarding prompt | Bottom centre (the existing `.prompt` slot, 92 px up) | `prompt lg lg-thick lg-sheen lg-lens lg-capsule` | `kbd` E plus label. Tappable on touch. |
| Status capsule | The same slot | `prompt status …` | No `kbd`, text-2 colour, not interactive, `aria-live="polite"` announced once on change of minute. A soft pulse in the last 15 s; none under reduced motion. |
| Ride card | Top left, 16 px inset, 288 px wide | `ride-card lg lg-thick lg-sheen lg-lens lg-panel` | Grows from the top left (transform-origin top left) over 240 ms; instant under reduced motion. Never overlaps the menu button (top right) or toasts (top centre). |
| Stop list | Inside the card, collapsed by default | `stop-list` (rows like `.menu-item`) | Up to 11 rows of 32 px. Scrolls inside the glass on short windows. |
| Close | Card top right | `close-btn` | 44 px hit area, `aria-label="Leave the train"`, title "Leave the train (Esc)". |
| Toasts | Top centre (existing) | `toast … lg-capsule` | |
| Skip caption | Centre, over the white fade | `cinematic-caption display` | |

### 7.2 Copy

| Moment | Copy |
|---|---|
| Prompt, train stopped | **E** Board the train |
| Capsule, waiting | Next train in 1:12 |
| Capsule, 15 s or less to arrival | Train arriving |
| Card title | Starlight (the train's name, Newsreader 17 px) |
| Card status, moving, nothing chosen | Next stop: Steam Hollow in 0:35 |
| Card status, moving, stop chosen | Your stop: Frostgate in 3:05 |
| Card status, stopped | At Beacon Point. Leaving in 0:09. |
| Card status, arriving at the chosen stop | Getting off at Frostgate |
| Stop list toggle | Choose a stop / Hide stops |
| Stop row | **Frostgate**, second line *Ice Castle* (only once discovered), right side *3:05*. The stop you're at shows *Now* and is disabled. The chosen row has a check glyph and `aria-pressed="true"`. |
| Primary button, moving | Get off at Steam Hollow (the next stop) or Get off at Frostgate (the chosen stop) |
| Primary button, stopped | Get off here |
| Secondary button | Skip ahead |
| Auto-alight window (1.5 s) | Stay on |
| View button | Change view (icon button, tooltip "Change view (V)") |
| Hint line, desktop | Drag to look around. Press V to change view. |
| Hint line, touch | Drag to look around. |
| Toast, arrived (ride, skip or resume) | Arrived at Frostgate |
| Toast, hopped off | You hopped off. Trains come by every 2 minutes. |
| Skip caption | Riding to Frostgate |

Icons go in `src/ui/icons.tsx`, Lucide-style at stroke 1.75:
- `TrainGlyph`: a small engine, for the card's leading mark when collapsed;
- `ViewGlyph`: an eye, for Change view;
- `SkipGlyph`: a double chevron, for Skip ahead.

`CheckGlyph` and `CloseGlyph` already exist.

### 7.3 In-world text

In-world text is not glass UI. It uses the world fonts, still in sentence case.

| Sign | Text |
|---|---|
| Halt name boards | Hollyberry Village, Steam Hollow, Beacon Point, Starwatch Hill, Gingerbread Lane, Frostgate, Granite Gap, Icemere, Elsewhere, Pinecrest, Lantern Wood |
| Central's portico | Codemas Central (carved letters, from the atlas) |
| Tender name plates | Hollyberry, Evergreen, Starlight, Snowdrop |

**The departure board** has amber Courier Prime columns and no middle dots:
- Header "Departures", with the local clock on the right ("12:05"; the example rows below are read at 12:05:30, while the 12:06 train is boarding).
- Next train: "12:06  Starlight  All stops  Track 1  Boarding". The status changes in turn: "On time" until 39 s before departure, then "Boarding" (blinking at 1 Hz in the last 10 s), then "Departed" for 3 s.
- "Calling at", with arrival clock times: Hollyberry Village 12:06, Steam Hollow 12:07, Beacon Point 12:07, Starwatch Hill 12:08, Gingerbread Lane 12:08, Frostgate 12:09, Granite Gap 12:10, Icemere 12:10, Elsewhere 12:11, Pinecrest 12:12, Lantern Wood 12:12, Codemas Central 12:13. These are departure plus the offsets in 3.3, floored to the minute. At 12:04:30 the board shows the 12:06 train, because the 12:04 train has just left.
- "Then 12:08, 12:10, 12:12".
- Last row: "North Pole Express  Heritage platform  Not in service".

### 7.4 Accessibility

- **The card** is a `role="region"` with `aria-label="Train"`.
- **Buttons** are real buttons reachable with Tab, and E, V, F and Esc work from anywhere. Keys are ignored while a text field has focus.
- **The stop list** is a list of toggle buttons, with Up and Down moving focus.
- **Live region.** The status line is announced only when the stop or state changes, not every second.
- **Motion and contrast.**
  - Reduced motion: crossfades instead of glides, no sway, no board flips, no pulse.
  - Reduced transparency: the card uses the opaque glass fallback.
  - More contrast: text-1 throughout and a 1 px rim.
- **Targets.** Every hit target is at least 44 px on touch.

---

## 8. Audio (optional; `SOUND_ENABLED` is false)

All sound is synthesised in WebAudio with the existing `audio.ts` helpers. It is positional by distance and silent beyond 120 m.

| Cue | Synthesis |
|---|---|
| Crossing bell | `bell()` at 880 Hz, 2 strikes a second while the lamps flash |
| Whistle at departure and approach | Two detuned saws at 520 and 650 Hz through a band-pass, 0.9 s with a pitch sag |
| Chuff | Low-passed noise bursts, 4 per driver revolution (about 5 Hz at 12 m/s), fading with speed |
| Brake hiss | Noise with a high-pass sweep from 6 kHz down to 2 kHz over 1.2 s on arrival |
| Door chime | Two sine notes (E5, C5) at departure −3 s |
| Riding | Brown noise at 300 Hz low-pass, plus a "clickety" tick at each 12 m rail joint (1 Hz at speed) |
| Board flip | Very short clicks, only within 15 m |

---

## 9. Interfaces

### 9.1 What the train needs from the activity framework

Names follow the framework draft used by the sibling briefs: `registerActivity`, `startActivity`, `endActivity`, `runTransition`, `teleportPlayer`, `registerPresenceView` and `worldNow`.

```ts
// src/activities/train/index.ts (main bundle, about 2 KB)
registerActivity({
  id: 'train',
  title: 'Train',
  pointerLock: 'none',                           // drag to look; the HUD stays clickable
  persistThrough: ['menu', 'map', 'modal'],      // NEW: the ride carries on under them; Esc closes them first
  exitLabel: 'Leave the train',
  hint: { keys: [['Drag', 'Look'], ['V', 'Change view'], ['F', 'Skip ahead'], ['Esc', 'Leave']], touch: 'Drag to look around' },
  prefetch: { near: HALT_ANCHORS, radius: 120 }, // NEW: several anchors (every platform)
  load: () => import('./TrainActivity'),
})

// The lazy module implements ActivityModule:
interface TrainModule extends ActivityModule<{ stop: number }> {
  enter(p: { stop: number }, ctx: ActivityContext): void
  frame(dt: number, input: ActivityInput, rig: CameraRig): void           // the framework's single useFrame
  pose(out: { pos: THREE.Vector3; yaw: number }): void                    // the seat: player.pos follows it
  exit(reason: EndReason): { standAt: THREE.Vector3; yaw: number }        // a platform or a hop-off spot
  presence(): ActivityPresence                                            // { k: 'train', ph, st }
  Hud: React.ComponentType                                                // the ride card
  Scene: React.ComponentType                                              // the rider's coach interior
}

interface ActivityInput {                 // as the train reads it
  look: { dx: number; dy: number }        // drag pixels this frame (mouse or one finger) plus arrows/WASD as rates
  pressed(k: 'E' | 'V' | 'F'): boolean    // edge-triggered since the last frame
}
type EndReason = 'user' | 'arrived' | 'hop' | 'skip' | 'cinematic' | 'signout' | 'error' | 'resume'
```

Framework behaviour the train relies on:

1. **Mode.** Store mode `'activity'`:
   - Player.tsx parks and disables the capsule;
   - the crosshair and "Click to play" hide;
   - Hud renders the module's `Hud`.
2. **Camera.** CameraDirector key `'activity'` copies the rig exactly each frame. The glides are the module's (0.9 s along a door-waypoint curve).
   - Rig, seat and coach transforms all come from the same per-frame `railNow()` sample, so they never disagree and never jitter.
   - Under reduced motion the framework offers a 0.25 s crossfade.
3. **Player position follows `pose()`.** Shadow focus, forest LOD, `Detail` culling and presence all follow the seat.
   - POI discovery, the interactable scan and gift pickup are suspended while the train owns movement. HiddenGifts needs no change.
4. **`runTransition({ out, hold, in, caption, mid })`.** White flat fade with a caption, reduced-motion aware.
5. **`teleportPlayer(pos, yaw)`** bumps `PlayerState.tp`. **`findStandSpot(candidates, { radius: 0.38, halfHeight: 0.5, maxSlope: 30 })`** runs a Rapier shape query per candidate and avoids water and ice.
6. **Interactables.**
   - `when()` predicate, priority (gifts and puzzle prompts win), a dynamic `label()`, and tappable on touch.
   - **A passive status capsule:** `setStatus(text | null)` or `Interactable.status()`, with no key, for "Next train in 1:12".
7. **Soft blockers.** `registerSoftBlockers((out: OBB[]) => number)`. Each frame the framework pushes the local capsule out of these moving boxes through the character controller, and calls `findStandSpot` if the push is blocked.
8. **Presence.**
   - `PlayerState.a` and `tp`.
   - `registerPresenceView('train', { remote(s, nowMs, out) { out.pos; out.yaw; out.pose: 'sit' | 'stand' } })`.
   - A 0.3 s fade on changes to `a`.
   - No per-frame `Vector3` allocation in RemotePlayer.
9. **Forced end.** On cinematic, recovery, sign-out or error, the framework calls `exit(reason)`. A resume hook `onResume(cb)` fires after a hidden tab.
10. **Shared clock.** `worldNow()` = `Date.now()` + skew from `backend.serverTime()` (6.3), independent of `?asof`. Springs' geyser uses the same clock.
11. **Glass HUD slot.** Top-left card container, toasts, and a caption over fades.
12. **Esc chain.** Modal → map → menu → activity. With no pointer lock the first Esc reaches the app.
13. **Dev flags and hooks.** Shared `devflags.ts` parsing, `shows('rail')` and `__codemas.train` (section 12).

### 9.2 Rail modules (pure, main bundle)

```ts
// src/world/rail/route.ts  (no three, no react; about 4 KB)
export const RING_CTRL: readonly (readonly [deg: number, r: number])[]
export function ringR(deg: number): number
export function ringLength(): number                               // 1767.6
export function sOfTheta(deg: number): number
export function thetaOfS(s: number): number
export interface RailPose { x: number; y: number; z: number; yaw: number; grade: number }
export function railPose(s: number, out: RailPose): RailPose       // rail-top height, heading for clockwise travel
export function trackCoords(x: number, z: number, out: { s: number; d: number }): void
export function setRailBase(fn: (x: number, z: number) => number): void
export function railHeight(x: number, z: number, r: number, h: number): number
export function railBlocked(x: number, z: number, pad?: number): boolean
export function railTint(x: number, z: number): number
export function railWarnings(): string[]                           // dev: big cuts and fills found at build

// src/world/rail/timetable.ts  (no three, no react; about 3 KB)
export const PERIOD = 480, HEADWAY = 120, TRAINS = 4, VMAX = 12, RAMP = 10, DWELL = 15
export const EPOCH_MS: number                                      // Date.UTC(2026, 11, 1)
export type StopId = 'central' | 'village' | 'springs' | 'lighthouse' | 'observatory' | 'bakery' | 'castle'
  | 'rushmore' | 'lake' | 'mill' | 'ski' | 'library'
export interface Stop {
  id: StopId; name: string; hour: number; poi: string | null       // poi id for the "site" second line
  frontS: number; arr: number; dep: number                         // offsets from departure at Central
  platform: { s0: number; s1: number; d0: number; d1: number; y: number }
  stands: readonly (readonly [x: number, y: number, z: number, yaw: number])[]   // one per coach door
}
export const STOPS: readonly Stop[]
export interface TrainState { k: number; frontS: number; speed: number; stop: number; nextStop: number; etaNext: number; dwellLeft: number }
export function railNow(): number                                  // seconds since EPOCH, sampled once per frame by the framework tick
export function trainState(k: number, t: number, out: TrainState): TrainState
export function nextArrival(stop: number, t: number): { k: number; inSec: number; atMs: number }
export function crossingPhase(crossing: number, t: number): { lamps: boolean; arm: number }   // arm 0 up … 1 down
export function carPose(k: number, car: number, t: number, out: RailPose): RailPose            // car 0 engine, 1 tender, 2–4 coaches
export function seatPose(ref: { train: number; seat: number }, t: number, out: { pos: THREE.Vector3; yaw: number }): void
export function assignSeat(train: number, me: string, riders: readonly { id: string; since: number }[]): number
```

The `THREE.Vector3` in `seatPose` is a type-only import.

### 9.3 Shared files

```ts
// src/world/shape.ts
export function baseHeight(x: number, z: number, r = Math.hypot(x, z)): number  // the current groundHeight body, unchanged
export function groundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z)
  return railHeight(x, z, r, baseHeight(x, z, r))
}
setRailBase(baseHeight)                                            // once, at module init

// src/world/sectors/frame.ts — blocked() gains one line, before the POI loop
if (railBlocked(x, z, pad)) return true

// src/world/Forest.tsx — post-filter, so the pine RNG stream (rot drawn only when placed) is unchanged
return out.filter((t) => !railBlocked(t.x, t.z, 1.5 + Math.max(0, t.s - 1)))   // end of placeTrees(); same for the rng(808) scatter

// src/world/Ground.tsx — after the trodden-path lerp
const rt = railTint(x, z); if (rt > 0) c.lerp(BALLAST, rt * 0.55)

// src/lib/types.ts
export interface ActivityPresence { k: string; ph: number; st?: number }
export type PlayerState = { /* id, username, avatar, p, yaw, moving, t */ a?: ActivityPresence; tp?: number }
export interface Backend { /* … */ serverTime(): Promise<number>; logRide?(r: { board: number; alight: number; skipped: boolean }): Promise<void>; myRides?(): Promise<{ rides: number; stopsReached: number }> }

// src/lib/backend.ts
//   supabase: serverTime = rpc('server_time'); logRide = rpc('log_ride'); myRides = rpc('my_rides')
//   local:    serverTime = Date.now(); ride log in localStorage

// src/lib/store.ts (framework-owned; the train adds nothing of its own)
mode: 'play' | 'map' | 'cinematic' | 'activity' | …;  activity: { id: string; since: number } | null;  status: string | null

// src/lib/config.ts
// POIS entry for station gains: discover: [{ r: 252, off: 0, radius: 34 }]  (extra discovery point at the waiting room)

// src/world/Avatar.tsx
export const AvatarModel: React.ForwardRefExoticComponent<{ look: AvatarLook; legPhase?: number; pose?: 'stand' | 'sit' }>
```

| File | Change |
|---|---|
| HiddenGifts.tsx | **None.** The scan is suspended while riding, so gifts can't be picked up from a coach. No hiding spot is within 16 m of the line. |
| Hud.tsx (perf) | Render the activity HUD slot. Add the `.prompt.status` variant without `kbd`. Make the prompt tappable. Add a `mode-activity` class. "Click to play" is already hidden because mode ≠ `play`. |
| App.tsx (perf) | Esc chain ending the activity. E, V, F and arrows routed to the activity input. No pointer-lock request during a ride. |
| index.css (perf) | `.ride-card`, `.stop-list`, `.prompt.status`, plus the reduced-motion, reduced-transparency and more-contrast variants. |

---

## 10. Files

**New, main bundle (pure or tiny):**

| File | Purpose |
|---|---|
| `src/world/rail/route.ts` | Spline, lookup table, bed algorithm, `railHeight`, `railBlocked`, `railTint`, `railPose`, `trackCoords` |
| `src/world/rail/timetable.ts` | Stops, schedule, motion profile, crossings, seats, `railNow` |
| `src/world/rail/stops.ts` | Halt names, tints, ornaments, platform stand points (data only) |
| `src/activities/train/index.ts` | `registerActivity`, boarding interactables (registered once the chunk loads), dev hooks `__codemas.train` |

**New, lazy chunk `rail` (loaded inside the world Suspense):**

| File | Purpose |
|---|---|
| `src/world/rail/Rail.tsx` | Mounts track chunks, halts, crossings, bridges, Central, trains. One `useFrame`. |
| `src/world/rail/trackMesh.ts` | Per-sector chunks from the station kit, planks, diamond, bridges |
| `src/world/rail/halts.ts` | Shared halt prop, 11 variants, colliders, sign atlas |
| `src/world/rail/central.ts` | Codemas Central geometry, colliders, parked trains |
| `src/world/rail/board.ts` | Departure board canvas (1 Hz) |
| `src/world/rail/rollingStock.ts` | Engine and tender from the Express builders, new coach, livery split, far LOD, wheels, rods, headlamps |
| `src/world/rail/crossings.ts` | Arm and lamp instancing |
| `src/world/rail/atlas.ts` | Canvas atlas: halt names, Central, tender plates |

**New, lazy chunk `train-activity`:**

| File | Purpose |
|---|---|
| `src/activities/train/TrainActivity.tsx` | State machine, camera rig and views, glides, seats, auto-alight, skip, hop-off, soft blockers, presence |
| `src/activities/train/RideCard.tsx` | Glass card, stop list, buttons, live region |
| `src/activities/train/Interior.tsx` | Rider's coach interior |
| `src/activities/train/presenceView.ts` | Remote riders' seat poses |

**Changed:**

| Area | Files |
|---|---|
| World | `shape.ts`, `frame.ts`, `Forest.tsx`, `Ground.tsx`, `World.tsx` (mount `<Rail/>` behind `shows('rail')` inside Physics, before `<Pois/>`), `Pois.tsx` (extra discovery points, suspension), `Avatar.tsx`, `Players.tsx`, `CameraDirector.tsx` |
| Lib | `types.ts`, `backend.ts`, `store.ts`, `config.ts`, `devflags.ts` |
| Perf UI | `Hud.tsx`, `App.tsx`, `index.css`, `icons.tsx` |
| Database | `supabase/migrations` |
| Tools | `scripts/shoot.mjs` (renders the rail with any part; `--js` train states) |

**Sector files** (asks in 4.6 and 4.8): `station/poi.ts` (export the Express builders, remove the listed items), `biomes/station.ts` (cut MAIN, the loop and the spur), `station/layout.ts`, and `layout.ts` in spawn, rushmore, lake, mill, ski, library, springs, lighthouse, observatory, bakery and castle.

**Feature briefs to reconcile:** springs (chimney), gingerbread (plots), ski (pad height).

---

## 11. Performance

| Item | Budget and estimate |
|---|---|
| Static draws | 37 at most, all visible from the air: track 12 chunks, halts 11 + 2 instanced (lamps/dials, name boards), crossings 2 (arms, lamps), Central about 10 (columns, shell, glass, furnishings, glow, board, forecourt, gallery). Typical at eye level: 12–20. |
| Dynamic draws | About 12: 3 car types × (livery + fixed + glow) near, plus 3 far LOD, wheels, rods, headlamps (merged into glow where possible). Plus 1 rider interior while riding. |
| Triangles | Track about 52k, halts about 33k, crossings about 11k, Central about 80k. Trains about 25k each near: 6 trains about 150k if all were near; with far LOD typically about 60k. Worst case about 330k, typical about 150k. |
| Colliders | Halts 99, Central about 110, crossing posts and bollards 26, bridges 12, parked trains 10: about 257. None moving. |
| Shadows | Cast by Central's shell, halt shelters and near trains (6 draws in the shadow pass). Not cast by track, lamps, arms, glass or far LOD. |
| Lights | None. Optionally one point light on the forecourt tree if the station's single light is free. |
| drei Text | 0. Canvas atlas and board instead. |
| Per frame | One `useFrame`, allocation-free (preallocated poses, matrices and colours). See the breakdown below. |
| Memory | Lookup tables 187 KB; geometry about 6 MB GPU; canvases (atlas 2048 × 512, board 1024 × 512) about 6 MB GPU |
| Load | Rail chunk about 70 KB gzip, loaded in parallel with the sectors inside the world Suspense. Build about 250 ms: track 60, Central 80, halts 40, trains 50, canvases 20. About 10k `groundHeight` calls (bed 3.6k, sleepers 2.7k, rails about 1.8k, halts and Central about 2k). |
| Lazy | `train-activity` chunk (about 25 KB gzip) is prefetched when within 120 m of any platform. The coach interior is built on first boarding. |
| Fonts | Canvases draw after `document.fonts.load(...)` for the two local world fonts, and redraw on `fonts.ready`. |

**Per-frame breakdown** (well under 0.1 ms in total):

| Work | Count |
|---|---|
| Train states | 4 |
| Car poses (2 table lookups each) | 20 |
| Wheel matrices | About 180 |
| Crossings | 10 arms and lamps, only within 150 m |
| Dial colours | 4 Hz |
| Board | Redraw at 1 Hz (about 0.5 ms each time) plus texture upload |
| Steam | Only near trains |
| Soft blockers | Only cars within 30 m |

---

## 12. Testing

**Dev flags** (parsed in `devflags.ts`):

| Flag | Effect |
|---|---|
| `?train=off` | Hide the rail and trains (the terrain term stays) |
| `?rail=0` | Also drop the terrain term and `railBlocked`, for A/B |
| `?trainat=<stop id or index>` | Spawn on that platform with a train arriving in 3 s |
| `?train=board` | Combined with `trainat`: seated at once |
| `?trainclock=<seconds 0–480>` | Pin the period phase at load and freeze it; `__codemas.train.run()` unfreezes |
| `?trainspeed=<x>` | Local time scale, dev only (breaks multiplayer sync by design) |
| `?trainview=window\|balcony\|footplate` | Starting view |
| `?railmask=1` | Overlay the corridor: flat zones green, blends yellow, keep-outs red, halts blue, the pad violet |

**`__codemas.train` hooks:**

| Hook | Effect |
|---|---|
| `clock(t)`, `run()` | Pin the phase, or let it run |
| `at(stop)` | Teleport onto that stop's platform |
| `board()` | Board the train at the player's platform |
| `ride(train, seat, view?)` | Seat directly in a train |
| `choose(stop)` | Choose the stop to get off at |
| `skip()` | Skip ahead |
| `hop()` | Hop off |
| `list()` | Trains, stops and next arrivals |
| `conflicts(W = 6)` | Every collider and named prop within W m of the centreline: θ, d, extent and the owning group. The conflict check builders run after edits. |
| `warnings()` | `railWarnings()` |

**Pure checks** (Node scripts in the style of the survey tools, no browser):

- **Timetable.** Runs sum to 1,767.6 m. The period is exactly 480. The minimum gap is at least 250 m for all t. Every crossing's closed window misses the dwell at its upstream halt. Every platform holds its coaches.
- **Corridor.** `railBlocked` is true for every halt and Central reservation sample. The bed grade is ≤ 2.5% everywhere and the cut is < 1.5 m outside bridges.
- **Determinism.** `trainState` agrees across a ±12 h sweep and at the DST boundaries (UTC-based).

**Scripted input** (shoot `--js` or the console):

1. `?trainat=village&trainclock=24`.
2. Press E at t = 28.5.
3. `choose('castle')`.
4. Run 180 s at `trainspeed=4`.
5. Assert auto-alight at Frostgate, standing on its platform.
6. `hop()` mid-run: assert a stand spot at least 4 m from the centreline, not in water.
7. `skip()`: assert the destination platform, a toast and a `tp` bump.
8. Esc during the boarding glide: assert back on the platform.

**Two-tab test** (local demo): one tab rides; the other watches from the platform and sees the seated avatar in the same coach, the fade on boarding, and the jump on skip.

**Shoot cameras.** Polar frame of the given part, `r,offDeg,h>r,offDeg,h`. The rail renders with every part.

| View | Command |
|---|---|
| Approach to Central | `--part 5 --cam "175,0,2.2>236,0,9"` |
| Central from the air | `--part 5 --cam "190,-28,70>275,0,0"` |
| Portico close | `--part 5 --cam "222,-4,2>236,2,10"` |
| Waiting room | `--part 5 --cam "241,-5,2.6>258,4,9"` |
| Departure board | `--part 5 --cam "246,0,2.6>260.4,0,7.5"` |
| Concourse to platforms, train in | `--part 5 --cam "264,-6,2.6>284,3,2" --js "__codemas.train.clock(450)"` |
| Platforms from the gallery | `--part 5 --cam "270,1.2,7>290,-6,1.5"` |
| Tree through the thermal windows | `--part 5 --cam "320,0,2.6>0,0,40"` (the crown must show) |
| Heritage platform from the footbridge | `--part 5 --cam "300,1,7>325,6,2"` |
| Village halt (spawn) | `--part 6 --cam "266,9.5,2.5>285,12.6,2"` |
| Spawn sightline, train crossing | `--part 6 --cam "336,0,1.6>0,0,30" --js "__codemas.train.clock(17)"` |
| Spawn sightline, no train | Same with `clock(60)` |
| h7 crossing, arms down | `--part 7 --cam "262,0,2>285,0,1.5" --js "__codemas.train.clock(52)"` |
| Bakery bridge | `--part 10 --cam "300,-14,2>281,-10.9,3"` |
| Window seat | `--js "__codemas.train.ride(0,9); __codemas.train.clock(200)"` (passing the ice kingdom) |
| Footplate | `--js "__codemas.train.ride(0,95); __codemas.train.clock(240)"` |

**Halts from across the track.** Use `--part H --cam "<R−14>,<off−3>,2.5><R+5>,<off>,2"`, where off = platform mid θ − 30H:

| Halt | Camera |
|---|---|
| h7 | `--cam "271.5,1.4,2.5>290.5,4.4,2"` |
| h8 | `--cam "268,1.5,2.5>287,4.5,2"` |
| h9 | `--cam "266,1.5,2.5>285,4.5,2"` |
| h10 | `--cam "267,1.5,2.5>286,4.5,2"` |
| h11 | `--cam "268,-10.5,2.5>287,-7.5,2"` |
| h12 | `--cam "267,1.5,2.5>286,4.5,2"` |
| h1 | `--cam "269,-10.4,2.5>288,-7.4,2"` |
| h2 | `--cam "271,1.4,2.5>290,4.4,2"` |
| h3 | `--cam "268.5,-10.5,2.5>287.5,-7.5,2"` |
| h4 | `--cam "262.5,-10.6,2.5>281.5,-7.6,2"` |

**Census gates for the `rail` group:**
- static draws ≤ 40, triangles ≤ 350k, colliders ≤ 300, Text 0, lights ≤ 1;
- no props off the ground except bridge decks, the gallery and roofs;
- no collider of any other group within 4.5 m of the centreline (the shoot prints violations from `conflicts()`).

---

## 13. Risks and open questions

### 13.1 Risks

1. **Springs chimney on the line** (hard conflict, 4.9). It must move (proposed sector (u 262, v 46)) before either is built.
2. **Gingerbread Lane plots** overlap the corridor and the h10 halt. Proposed: shift the plots to r 222–268.
3. **Ski pad at +5 m** would put the h3 crossing about 4.9 m up a slope the bed can't climb. Prefer the ski brief's virtual glide assist.
4. **Sectors are mid-edit.** Hand-placed items may move into the corridor after this survey. Mitigation: `__codemas.train.conflicts()`, the census gate and the `?railmask=1` overlay. Builders re-run them after each pass.
5. **The terrain term touches every sector** along r 275–290.
   - A few composed spots get flattened.
   - `blocked()` removes scatter there. `scatterWedge` draws its random numbers before `blocked()`, so only local items vanish. A few layout loops that draw after `blocked()` reshuffle locally.
   - Forest pines are post-filtered, so the global pine layout doesn't change.
6. **The station sector rework is the biggest ask:** cutting MAIN, the loop and the spur; moving the fringe; the heritage platform edits. The station builder is mid-edit.
7. **Central's scale.** About 80k triangles and 10 draws, and the heaviest load step. Keep the coffers and flutes as vertex colour, not geometry.
8. **Clock skew.** Without the RPC, trains differ between clients by the device-clock error. Riders still render correctly; only alight positions jump.
9. **Pointer lock.** The current Hud is `inert` while locked. The framework must release the lock on boarding, or the card can't be clicked.
10. **Touch is untested.** Both checkouts show `DesktopOnly` today; the touch path is designed but unproven.
11. **Discovery.** Halt shelters are 39–54 m from the POI centres, so alighting often lands inside the 48 m discovery radius and reveals the site at once. Riding past never does, because discovery is suspended on board. Lantern Wood (53.5 m) still needs a few steps.
12. **The nudge.** The tight gap between a platform face and a coach (0.25 m) relies on the `findStandSpot` fallback. Test it on every platform.
13. **Ground grid.** The 4 m ground grid is coarse against a 4 m flat zone. The ballast skirts hide it, but expect small ground pokes at the ballast toe on steep blends.

### 13.2 Questions for the owner

1. Is the terminal's name *Codemas Central*? Alternatives: *Evergreen Central*, *Grand Central North*.
2. Should halts carry place names (*Frostgate*, *Icemere*…, with the site name shown once discovered), or plainly the site names?
3. Train names and liveries: Hollyberry (crimson), Evergreen (green), Starlight (blue), Snowdrop (ivory)?
4. Keep the old station as the heritage *North Pole Express* platform, reached over Central's footbridge?
5. Is a train passing in front of the tree for about 4 s every 2 minutes on the spawn view acceptable? The crown stays visible and nothing static stands in the wedge.
6. Should *Skip ahead* work to any stop, including undiscovered sites? (Designed: yes. You still have to walk in to reveal a site.)
7. Do you want a ride log, for example a ticket stamped at each of the 12 stops? Designed but off by default.
8. Name the warm house's halt *Elsewhere* (a nod to The Giver's ending)? And what is the Mill's new display name?
9. Central stands between the old station and the tree. Is framing the crown through the thermal windows enough?
10. Should walking into Central's waiting room reveal the Train Station? And should the POI take the terminal's name?
