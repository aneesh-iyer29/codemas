# Behind the shelves: the tesseract inside the Cozy Library (sector 4)

Owner's words: *"for the library, make it like the weird 4d library thing from interstellar once you go inside!"*

In one breath: you walk into the library's reading room, and the middle of the back bookcase is standing ajar like a
secret door, with gold light and taut threads spilling out of the gap. Walk in and the room unfolds. You're floating,
weightless, behind the shelves of the room you were just standing in, and that same reading room repeats endlessly
above, below and to every side. Each copy is seen from behind its bookcases and glows through the gaps between the
books. Golden strings run between the rooms like harp strings. You can drift anywhere, push books out of the shelves
so they tumble into the rooms, and find small notes tucked into glowing books. Friends standing in the real reading
room see the books you push slide out and fall at their feet. A red-gold thread always leads back to the door. Esc, E
at the door, or the on-screen × takes you straight back into the reading room.

The word "tesseract" is code-only. In the game it's called **Behind the shelves**.

Priorities, so the builder can cut cleanly:

- **P0 (the feature):** the secret door and its portal, the transitions, the float mode, the lattice (near and far
  tiers, strings, fog), the home cell, pushing books, notes, the HUD, exits, presence (others in the pocket see you
  float; people outside don't see you), dev flags, and touch controls (these use the framework's touch layer).
- **P1 (the multiplayer magic):** "membrane" books synced between the pocket and the real reading room, echoes of
  reading-room players inside the home cell, a shimmer behind the shelves in the real room where someone floats, the
  local "ghost" pushes so it feels alive offline, plucked strings, the Ariadne thread.
- **P2 (optional):** bookmarks (one short preset message per player, left on a guest shelf and stored in Supabase),
  and an optional extra hiding spot `stacks` inside the pocket (needs owner sign-off).

---

## 1. Experience

### Moment by moment

1. **From the porch (about 19 m out).** The library's front doors already stand wide open. Straight through them,
   at the far end of the reading room, a hairline of gold light outlines one section of the back bookcase, and a few
   threads of light run from it across the floor. It's the brightest, warmest thing in the room, and it's dead
   centre in the doorway. (This view is shot `porch` in section 12.)
2. **Inside the reading room.** The hearth, the armchairs and the Christmas tree are exactly as the library builder
   made them. About 4 s after you come in, one book on the back wall slides out by itself and drops to the floor (the
   "ghost", see section 6). Walk toward the glow, and once you're within 7 m a red book on the top shelf of the
   middle section tips forward with a click. Then the whole 1.6 m section swings open toward you on a hidden hinge
   (0.9 s). Gold light pours from the gap, dust motes drift out, and five thin threads of light stretch from the
   opening to the green armchair, a table leg, the island bookcase, the gallery rail and the floor. Within 2.6 m the
   prompt appears: **E  Step behind the shelves**.
3. **Entering.** Walk into the gap or press E. The view pushes 0.7 m forward into the light, the field of view
   widens, and the screen fills with warm gold (0.45 s).
4. **Arriving.** The gold clears. You're floating half a metre behind the back wall of the very room you just left,
   looking at it *from behind its bookcases*: the fore-edges of the books, cream page edges, and through the gaps the
   hearth's glow, the red armchair and the twinkling tree. Over 1.6 s you drift backward and up (the "unfold"). As
   you do, the room shrinks into a wall of identical rooms: the same reading room to the left and right, above and
   below, every one glowing through its shelves and fading into a golden-brown haze. Vertical golden strings run up
   past every bookcase upright and cross the gaps to the room above, like the strings of an endless harp. A small
   glass hint shows the keys.
5. **Floating.** Look where you want to go and press W, and you glide that way. Look up and press W, and you rise up
   a shaft of stacked rooms. Space and Shift float you straight up and down. Drift through a curtain of strings and
   they ring, sending pulses of light running up and down them. A red-gold thread leads from just in front of you,
   along the gaps, back to the door you came through.
6. **Pushing books.** Float up to a shelf and the crosshair becomes a ring over a book: **E  Push the book**. It
   slides away from you into the room, tips, and tumbles to the floor (or onto the gallery). Warm light shines
   through the hole it leaves. Some books glow, with a folded slip of paper sticking out. Push one of those and the
   slip flutters out to you, and a glass card opens with a short note: *"Note 7 of 24. Stay a while. The fire is
   warm."* A few notes are written in easy ciphers (Atbash, Caesar, Morse, numbers for letters, backwards). The
   plain text fades in under the cipher after 5 s, so cipher fans get a moment to try it first.
7. **Friends.** Back at the home room, through the gaps, you can see your friend standing by the fire in the real
   library. They can't see you. Push a book on the shelf beside them, and in the real reading room they see that book
   slide out of the shelf and fall at their feet, with a soft warm shimmer behind the books where you're floating.
8. **Time runs backward here.** About 40 s after a book falls, it lifts off the floor and slides back into its slot
   in reverse, trailing a little gold.
9. **Leaving.** Follow the thread to the glowing door gap in the home room's back wall: **E  Step back into the
   library** (or just float into the gap). Esc, or the × on the glass capsule at the top left, works from anywhere.
   The screen goes gold, and you're standing in the reading room 2 m in front of the open shelf, facing the room. The
   shelf swings shut once you walk away, its light narrowing back to a hairline.

### Why it's delightful

- The library knows you're there: the self-pushing book, the creaking secret door, threads reaching out to you.
- The unfold reveal: being drawn out of a cozy room and seeing it multiply into infinity. That's the moment people
  will screenshot.
- Real weightlessness with physical touches you can play with: strings that ring and pulse, books that tumble and
  rewind.
- It's the one place where players in two different "worlds" communicate, the emotional core of the film's scene,
  turned into a playful mechanic: you see your friend, they see the books move.
- Small rewards for curiosity: 24 notes, some of them Codebusters ciphers, and a thread so nobody gets lost.

### How it matches the owner's words, and what is original

- "Once you go inside": the opening is the first thing you see inside the library, framed dead centre by the front
  doors, and it's 11 m from the threshold.
- "The 4D library thing": an endless lattice of the same bookshelf-lined room seen from behind its shelves, along
  three axes, weightless, with taut glowing threads, and books pushed out from behind to talk to someone in the room.
- Original rather than copied: the repeated room is the Cozy Library's own reading room (hearth, armchairs, tree,
  chandeliers), not a bedroom. The threads are harp strings on the bookcase uprights. The palette is storybook golden
  hour. The messages are our own notes and preset bookmarks. Deliberately left out: no watch, no dust patterns, no
  binary, no character, no line from the film. The single word "stay" appears in one note, inside our own sentence.

### Why the entrance is a secret door inside the reading room (and not the front door)

The reading room holds two of the library's three hiding spots (`shelf`, `armchair`). If the front threshold were
the portal, every daily gift hunter would be forced through the pocket, and the room would only be reachable through
a lazy-loaded chunk that could fail. With the secret door, the real room keeps working exactly as built, the daily
flow never depends on the feature, and the opening is still the first thing you see once you're inside. If the owner
wants the front door anyway, it's one trigger volume to move (section 4); it's owner question 1.

---

## 2. Controls

### Keyboard and mouse (pointer locked)

| Input | Walking in the reading room | Floating behind the shelves |
|---|---|---|
| Mouse | look | look (pitch clamp stays ±1.45 rad, no roll) |
| W/S, ↑/↓ | walk | float forward/back **along the view direction** (look up and press W to rise) |
| A/D, ←/→ | strafe | strafe (horizontal) |
| Space | jump | rise (world up) |
| Shift, or C | run | sink (world down). Never Ctrl: Ctrl+W closes the tab |
| E | "Step behind the shelves" within 2.6 m of the opening (walking into the gap also works) | push the targeted book / read a note / "Step back into the library" at the door gap |
| Esc | frees the mouse (browser) | frees the mouse and **pauses** (paused sheet appears). A second Esc **steps out** |
| M / L | map / leaderboard | the same; both pause the float (the framework restores the overworld for the map) |

Holding forward for 1.2 s ramps up a glide boost (no extra key).

### Touch (uses the framework's touch layer)

- Left thumb: a virtual stick. Up and down on the stick floats along the view direction; left and right strafes.
- Drag anywhere on the right 60% of the screen to look.
- Right edge: **Float up** and **Float down** round glass buttons (48 px, hold).
- Bottom right: the action button (64 px glass circle). It shows the current prompt's verb and is dimmed when
  there's no target.
- Tap a book directly on screen (within reach) to push it.
- Top left: the activity capsule's × (44 px hit area) steps out at any time.

### States and transitions

```
WALKING (reading room) --within 7 m--> DOOR_OPEN --E or walk into gap--> ENTERING (veil in 0.45 s, input off)
ENTERING --chunk ready--> ARRIVING (veil out 0.65 s + 1.6 s unfold; look on at once, move on after 0.8 s) --> FLOATING
ENTERING --chunk not ready--> LOADING (veil held, "Opening the shelves…" after 0.6 s) --ready--> ARRIVING
LOADING --8 s or error--> back to WALKING (veil out, toast "The shelves won't open", 3 s trigger cooldown)
FLOATING --pointer freed / menu / map / modal / tab hidden--> PAUSED (velocity eases to 0 in 0.4 s)
PAUSED --click scene / "Keep floating" / close the map or window--> FLOATING
FLOATING or PAUSED --E at door gap / float into gap / Esc (second if locked) / × / "Step out"--> EXITING
EXITING (veil in 0.35 s, swap, veil out 0.6 s) --> WALKING at the exit pose, re-entry trigger off until >2.2 m away for 1 s
any state --cinematic starts (a solve)--> forced EXITING first, then the cinematic plays
any state --error inside the pocket (error boundary)--> EXITING + toast
```

Every state has a way out within one or two keypresses, and the on-screen × is always there. You can't fail and you
can't get trapped: the thread always points home, the soft boundary pulls you back, and stepping out is instant from
anywhere.

Reduced motion (`prefers-reduced-motion`): no camera push, no field-of-view changes, no unfold drift, no idle sway,
no auto pulses on the strings. Plain crossfades (0.25 s in, 0.35 s out), and you arrive directly at the end pose.

---

## 3. Mechanics and tuning

### The float integrator (`float.ts`, pure functions)

Per frame, with dt clamped to 1/30 s and every vector preallocated:

```
f = (-sin yaw · cos pitch, sin pitch, -cos yaw · cos pitch)     // view forward (Player.tsx yaw convention)
r = (cos yaw, 0, -sin yaw)
wish = f·move.y + r·move.x + UP·rise            // move, rise in [-1, 1]; normalise if |wish| > 1
hold = move.y > 0.5 ? hold + dt : 0
accel = lerp(11, 17, smoothstep(1.2, 2.2, hold))  // m/s²: base, then glide boost
v += wish · accel · dt
v *= exp(-(|wish| > 0.05 ? 1.8 : 3.2) · dt)       // drag while moving / braking drag when idle
v += pullTowardHome(p) · dt                        // soft bound, below
p += v · dt
collide(p, v)                                      // ≤ 8 room boxes, below
eye = p + idleSway (0.03 m, 4 s period, only when |v| < 0.3, off for reduced motion)
```

| Quantity | Value | Why |
|---|---|---|
| Top speed | 11/1.8 = **6.1 m/s**; boost 17/1.8 = **9.4 m/s** | A lattice period is 13–26 m, so crossing one takes 2–4 s. That's calm in 4–5 m gaps. The boost matches the walk speed (9 m/s) for longer trips. |
| Response | time constant 0.55 s moving | Floaty but steerable. Full speed in about 1.5 s. |
| Stopping | about 1.9 m from 6.1 m/s (idle drag 3.2) | You can park in front of a shelf without overshooting. |
| Collision radius | **0.45 m** (sphere) | Keeps the camera (near plane 0.1) at least 0.35 m from the book quads, so nothing clips. |
| Wall contact | push out; `v -= n·min(0, v·n)·1.15` | A soft, slightly padded bounce, with sliding along walls. |
| Reach | **2.6 m** from the eye | From the middle of a 5.2 m gap you reach both walls. |
| Push rate | at most 4 per second (250 ms cooldown) | Spam-safe, and still feels responsive. |

**Collision.** Rooms are axis-aligned boxes in a periodic lattice (section 4). For each axis, take the two nearest
room-centre indices (floor and ceiling of `(p − O)/P`), giving 8 candidate boxes. Do a sphere-vs-AABB test against
each and push out along the closest-point normal. The home cell's door gap is exempt: if the sphere's (x, y) is
inside the gap rectangle shrunk by the radius, skip the home box so you can float into the gap.

**Soft bound (endless to the eye, about 100 m to the body).** Measure the continuous cell offset from home per axis:
`i = (p.x − O.x)/26`, `j = (p.y − O.y)/13`, `k = (p.z − O.z)/16`. The excess is `max(0, |i| − 4)·26`,
`max(0, |j| − 7)·13`, `max(0, |k| − 6)·16`. Beyond it, accelerate toward the home door point (0, 2, −16) at
`min(12, 0.8·excess)` m/s², which stalls a full-boost push about 15 m past the line. The first time per visit that
the excess passes 2 m, show a toast. The lattice keeps being drawn around you wherever you are, so you never see an
end.

**Resets.** If the position is NaN or more than 400 m from home, reset to the arrival pose. If a render error is
caught by the pocket's error boundary, exit with a toast.

### Aiming and pushing books

- Every frame (while floating), cast a ray from the eye along the view direction against the outer faces of the same
  8 candidate boxes (slab method) and take the nearest hit within 2.6 m. Wall faces only; slabs (floor and ceiling
  faces) never target.
- Convert the hit to wall coordinates: wall id (0 = +x, 1 = −x, 2 = +z, 3 = −z), `u` in metres along the wall from
  its left edge as seen from outside, and `v` = height above the room floor. Find the row from the row table, then
  `tile = floor(u / 3.2)`, then the book by binary search in that row's layout (`books.ts`; it's the same data that
  painted the texture, so it always matches). A hit in a gap means no target.
- **Book key** = `{cell [i,j,k] absolute, wall, row, tile, book}`. Membrane books use `{membrane: n}`.
- **Animation** (`push.ts`, a pure function of time since push, so remote and late viewers agree):
  1. Slide 0.55 m along the inward wall normal in 0.32 s (ease-out cubic).
  2. Tip 90° about the bottom inner edge and fall with g = 9.8 m/s². Lower rows land on the floor (y 0.06); upper
     rows land on the gallery deck (y 4.6). The fall from the highest lower row (3.38 m) takes 0.83 s.
  3. One small rotational bounce (0.15 s), then rest.
  4. After 40 s, rewind along the same path in 1.4 s (ease-in-out) with 8 gold trail motes.
- While a book is out, its slot gets a "hole" patch on the outer face, a glow quad (#ffc77a × 1.6), so light pours
  through the hole.
- The pool holds 24 local plus 24 remote books. When it's full, the oldest book rewinds early. A second push on a
  book that's already out is ignored.
- A remote push for a cell outside your near block is dropped. Pushes on membrane books are always kept, so someone
  arriving in the reading room within 40 s still sees those books on the floor.

### Notes (lit books)

- Each near cell has exactly one lit book: a glow patch on its fore-edge pulsing between 1.4 and 2.0 intensity
  (unread notes) or 0.8 (read notes), plus a cream slip with a red wax dot sticking out 4 cm.
- Placement is deterministic per absolute cell (hash): wall = h mod 4. Two cells in three put the book in rows 1–3
  (eye level); one in three put it in rows 5–8, so some notes need you to float up. The book chosen is one at least
  5 cm wide.
- Note assignment: a fixed table gives the 27 cells around home (i, j, k ∈ {−1, 0, 1}) notes 1–24, with three repeats
  (3, 11, 19), so every note can be found within one room of the door. Cells farther out use `hash mod 24`.
- Pushing a lit book slides it in like any other. The slip separates and flutters to 0.6 m in front of your eye over
  0.7 s (rotation wobble), then the note card opens. The card lasts 6 s (plain) or 9 s (cipher). Pushing another
  book, or pressing E with no target, dismisses it early.
- Found notes are stored per player in localStorage (section 6). Finding all 24 shows a one-time gold toast.

### Strings

- One vertical string at every bookcase upright (every 1.6 m around each room: 36 per room), 0.2 m outside the wall
  face. Each string spans a full vertical period, so the strings run unbroken from storey to storey. Horizontal edge
  rails run along each room's floor and ceiling edges.
- Plucking: each frame, test the player's movement segment against the strings in the current cell and its
  neighbours (an analytic vertical line test, radius 0.35 m). A hit spawns 2 light pulses (sprites, pool of 16) that
  run ±y along the string at 9 m/s and fade over 1.2 s, plus a soft note if sound is on. Each string has a 0.5 s
  cooldown.

### The Ariadne thread (always home)

The negative space is three families of slabs (gaps between rooms along x, y and z). Any point reaches the door with
at most 4 straight, collision-free segments:

1. If you're in the home slab (z ∈ [−18.6, −13.4]), go straight to (0, 1.3, −16.0), then to the door (0, 1.3, −13.6).
2. Otherwise, if you're in an x-gap or y-gap slab, go along z to z = −16.0, then do step 1.
3. Otherwise (you're in some other z-gap slab), go along x to the nearest x-gap centre, then along z, then step 1.

Recompute this every frame into a fixed 6-point buffer (no allocation), with rounded corners from 2 extra points each.
It starts 0.6 m below and 0.8 m ahead of the eye. Colour #ff8a5a, intensity 0.9 inside the home slab and 1.6 beyond.

### Ambient life (offline-safe)

- **Self-pushing books in the pocket:** every 7–11 s, a random book 12–30 m from the camera slides out (local only).
- **Ghost lantern:** one warm orb drifting 1.5 m/s along a corridor 30–60 m away, respawning when it gets out of
  range. Only shown when no real player is in the pocket.
- **Dust motes:** 600 gold points in a 30 m box that wraps around the camera (Snow.tsx's shader pattern, slow drift).

### Difficulty and assists

There's nothing to fail. The assists are the thread, the braking drag, the padded walls, the 2.6 m reach, a 0.06 rad
aim cone on touch, tap-to-push, and instant exit. Notes are clustered near home, so a casual player finds several in
under a minute.

---

## 4. Layout

### Frames and numbers

- **Library POI:** centre (285.788, 0, 165.000), yaw = faceTreeYaw(4) = −120° (−2.0944 rad). POI-local to world:
  `x = 285.788 − 0.5·lx − 0.866·lz`, `z = 165 + 0.866·lx − 0.5·lz`.
- **Pocket:** the library POI frame moved **straight down 400 m**. It's a group at (285.788, −400, 165) with the
  same yaw, so pocket-local coordinates are POI-local coordinates. The home cell is *literally* the reading room,
  shifted down. Echoes and synced pushes therefore need no maths beyond `y ± 400`. On the map, the pocket sits under
  the library. Nothing in the overworld ever looks down through the opaque ground. The pocket is only mounted on the
  clients of players who are inside it.
- **Why this works without engine changes:** HiddenGifts and the prompt system read `player.pos`, which the float
  mode writes. Presence sends a world position. Physics: the walker's capsule stays parked at the door, and the
  float uses its own analytic collision, so the pocket needs no Rapier colliders.
- **Walker yaw for facing local +Z** (into the room / toward the tree): 60° (1.0472 rad).

### The real reading room (from `sectors/library/poi.ts`)

- Hall interior: x ∈ [−10.4, 10.4], z ∈ [−13.4, −2.6], height 8.2. Front door: x ∈ [−1.5, 1.5] at z = −2, already
  open.
- **Secret door:** the middle 1.6 m of the back wall's central bookcase (seed 102, 6.2 m wide). It covers
  x ∈ [−0.8, 0.8], y ∈ [0, 2.6]. Front face (room side) at z = −12.9, back at −13.4. Hinge on the vertical line
  (0.8, ·, −12.9); it opens by rotating the leaf +1.25 rad (72°) about y, so its free edge swings into the room.
- The straight walk from the front door (0, −2.6) to (0, −12.9) is clear. The reading table and its chairs end at
  x ≈ −0.85, and the circulation desk and island bookcase start at x ≥ 2.5. The green armchair (x ≤ −1.8) is clear
  of the door.
- **Recess:** with the door section's back panel removed, the 0.45 m bookcase depth in front of the stone wall
  becomes the portal (the glow plane sits at z = −13.35).
- **Entry trigger:** the walker's body centre (POI-local) at |x| < 0.7 and z < −12.6, or E within 2.6 m of
  (0, 1.2, −12.9). The door opens at 7 m from (0, 0, −12.9) inside the hall and closes again past 9 m.
- **Exit pose:** body centre at (0, 0.95, −10.9) POI-local = world (295.23, 0.95, 170.45), yaw 60°, pitch −0.05.
- **Preload radius:** 45 m from the POI centre, horizontally. That's about 6 s of walking before the door.

### The lattice (pocket-local)

| | Value |
|---|---|
| Home room centre O | (0, 4.1, −8.0) |
| Room box (outer) | half extents (10.4, 4.4, 5.4): x ±10.4, y −0.3…8.5, z −13.4…−2.6 |
| Walls | 0.5 m-deep bookcases forming the room's sides: room face at ±9.9 / −12.9 / −3.1, back face (corridor side) at ±10.4 / −13.4 / −2.6 |
| Period P | (26, 13, 16): gaps 5.2 m (x), 4.2 m (y), 5.2 m (z) |
| Cell (i, j, k) centre | O + (26i, 13j, 16k) |
| Shelf rows (per wall) | lower tier y₀ = 0.1, 0.92, 1.74, 2.56, 3.38 (top 4.3); gallery beam 4.3–4.6; upper tier 4.62, 5.36, 6.1, 6.84 (top 7.6); frieze 7.6–8.2 |
| Uprights | every 1.6 m; texture tile 3.2 m wide |
| Home door gap (pocket side) | x ∈ [−0.8, 0.8], y ∈ [0, 2.6], z ∈ [−13.6, −12.9] = exit trigger |
| Arrival | unfold from (0, 1.6, −13.9) to (0, 2.0, −16.2), facing +Z |
| Fog | #6e4b2c, FogExp2 density 0.014 (16% at 30 m, 39% at 50 m, 86% at 100 m, 96% at 130 m) |

Top view at storey j = 0 (+Z points toward the tree; every storey repeats 13 m up and down):

```
            x: -36.4   -15.6 -10.4                  10.4  15.6    36.4
   z = 13.4    ┌───────┐     ┌──────────────────────┐     ┌───────┐
               │(-1,0,1)│     │       (0,0,1)        │     │(1,0,1) │
   z =  2.6    └───────┘     └──────────────────────┘     └───────┘
               ░░░░░░░░░░░░░░░░░░░░ z-gap 5.2 m ░░░░░░░░░░░░░░░░░░░░
   z = -2.6    ┌───────┐ x-  ┌──────front wall──────┐ x-  ┌───────┐
               │(-1,0,0)│ gap │  HOME (0,0,0) = the  │ gap │(1,0,0) │
               │        │5.2 │  reading room, 400 m │5.2  │        │
   z = -13.4   └───────┘     └──back wall──[door]───┘     └───────┘
               ░░░░░░░ home slab ░░░░░░░ ★ arrive (0, 2.0, -16.2) ░░░
   z = -18.6   ┌───────┐     ┌──────────────────────┐     ┌───────┐
               │(-1,0,-1)│    │       (0,0,-1)       │     │(1,0,-1)│
   z = -29.4   └───────┘     └──────────────────────┘     └───────┘
```

### Terrain and sector changes

There are no terrain or biome changes. The pocket needs nothing from `shape.ts` or `frame.ts`. Library sector changes
(to `sectors/library/poi.ts` and `places/Library.tsx`; make them with or after the library finisher, because those
files are mid-edit):

1. Split the central back-wall bookcase (`q.at([0, 0, Z0 + 0.25], 0, () => bookcase(q, 6.2, …, 102))`) into a
   left section x ∈ [−3.1, −0.8] (2 bays), a right section x ∈ [0.8, 3.1] (2 bays), and a fixed lintel section
   x ∈ [−0.8, 0.8], y ∈ [2.6, 4.3]. Build the **door leaf** separately as
   `bookcase(q, 1.6, 2.6, 0.5, [0.1, 0.92, 1.74], 1, 114)`, plus one red "lever" book tilted 12° out on its top
   shelf. Export it as `secretDoor: { leaf: Built; hinge: V3 }` with the leaf built around its hinge (so the
   component only rotates it).
2. Remove the back panel behind the door section (the recess). The stone wall stays.
3. Colliders: split `box(0, 1.2, Z0 + 0.25, X, 1.2, 0.25)` into two boxes that leave |x| < 0.8 open, and export
   `secretDoorFill` (box 0, 1.3, −13.15, half 0.8 × 1.3 × 0.25). It's enabled only when the feature is off or failed.
4. Export a `READING_ROOM` layout object (IN, H, FIRE, CHAIR + the green chair, ISLAND, the two reading tables, the
   desk, the card catalogue, the globe, the tree, the chandeliers, the gallery heights) so the pocket's home cell
   copies the real room without duplicating numbers.
5. (P1) **Membrane books:** in the left section's right bay (x ∈ [−1.95, −0.8]) and both right-section bays
   (x ∈ [0.8, 3.1]), rows 0–3, *don't merge* the books. Export them as `membraneBooks: {pos: V3; size: V3;
   color: string}[]` (about 150). Leave out books at x < −1.7, so falling books never land on the green armchair.
6. `places/Library.tsx`: inside `<Detail range={110}>`, mount
   `<TesseractDoor door={P.secretDoor} books={P.membraneBooks} fill={P.secretDoorFill} />`. The library already
   uses its one point light (the hearth), so the door adds none.
7. Re-run `--spots`. `shelf` (island bookcase) and `armchair` don't move, and `book-return` is outside.

**The hiding spots and the pocket.** All three ids stay where they are. The real room stays walkable whether or not
the feature loads. The home cell shows the island bookcase (with its empty compartment) and the red armchair through
the shelves, as stylised copies. Optionally (P2, owner question 2), a *new* id `stacks` could sit in the pocket at
pocket-local (0, 1.4, −16.2), floating where the threads cross behind the door. That's spot y = −398.6 in the POI
frame, labelled "Behind the shelves, where the threads cross". It would need these HiddenGifts changes:

- a `pocket: 'tesseract'` flag on the spot;
- a fallback position (0, 0, −12.2, "In front of the shelf that opens") used when the feature is unavailable;
- the recover flight starting from that fallback point (the activity exits before the cinematic).

The gift is reachable because the float goes anywhere, and pick-up still uses the 3.4 m radius around
`player.pos`. Existing ids never change.

**Front-door variant (if the owner prefers it):** move the trigger volume to the front threshold (POI-local |x| < 1.4,
z ∈ [−2.9, −2.2]) and put the exit pose inside the reading room. The rest is unchanged. I don't recommend it.

---

## 5. Art

### Palette (pocket)

| Use | Colour |
|---|---|
| Fog and background | #6e4b2c (warm walnut-amber haze) |
| Shelf wood, uprights | #5e3e28 (poi.ts `COL.shelf`), shadow #3b2617, boards #4a3324 |
| Page fore-edges | parchment #e9dcc0, per book #d9c8a4…#f1e6cc, page lines 6% darker; keep ≤ 0.85 brightness so they don't bloom |
| Spines (room side) | `LEATHERS` + poi.ts `BOOKS` (maroon, navy, forest, gold #c9a23a, cream, teal #3e6e6e, red #8e2b2b, ink #2b3550) |
| Gap glow (far tier) | #ffb45e; about 15% of cells use a pale "morning" #d8e4ff instead |
| Strings and rails | #ffcf86 × 1.8 (HDR, so it blooms) |
| Ariadne thread | #ff8a5a × 0.9–1.6 |
| Holes, highlight rim | #ffc77a × 1.6, #fff1c8 × 2.0 |
| Lit book | #ffb347 pulsing 1.4–2.0; slip #f4ecd8, wax #b3203a |
| Motes | #ffd9a0, additive |

All pocket surfaces use **MeshBasicMaterial with baked vertex shading**: a ColorFn of `base × (0.62 + 0.38·max(0,
n·L))` with L = norm(0.3, 1, 0.5). Corridor-facing surfaces get a #ffd8a8 tint; room interiors get #ffe9c8 and +10%.
Glow uses `glowMaterial()`. So scene lights don't matter, there's no light count, and fog comes from `scene.fog`.
Build with `sectors/library/asm.ts` (`Asm`: box/cyl/cone/blob/torus with ColorFns and glow parts), which is the
same toolkit the library's interior uses, so the copies match its style.

### In the real reading room (eager, small, inside Detail)

- **Door leaf:** poi.ts's own bookcase geometry (so it's identical to the shelves around it), plus the red lever book,
  which tips 30° just before the swing. The swing takes 0.9 s ease-in-out to 72°.
- **Hairline:** while the door is shut, 4 thin glow strips (8 mm, #ffc77a × 1.4) around the leaf's edges.
- **Portal:** a 1.5 × 2.5 m glow plane in the recess with a canvas radial gradient (#fff6dc → #ffbe6a → #b06a2a),
  intensity 1.8, breathing at a 0.97–1.03 scale on a 4 s cycle.
- **Spilling threads:** 5 straight glow boxes, 1.2 cm thick, intensity 1.3, from inside the recess to the green
  armchair back (−2.3, 0.9, −11.6), a reading-table leg (−1.0, 0.1, −6.1), the island bookcase corner
  (3.7, 1.9, −9.0), the gallery rail (1.5, 5.4, −12.2) and the floor (0.4, 0, −9.5). Shown only while the door is
  open.
- **Motes:** 80 points drifting out of the gap (3 m box).
- **Membrane books (P1):** two InstancedMeshes sharing matrices, 150 instances. Covers use instance colour =
  leather; fore-edges are a cream quad, so leather doesn't darken the page edges.
- **Presence shimmer (P1):** up to 4 additive glow sprites (Sky.tsx `useGlowTexture`, 1.4 m), at z = −13.15
  behind the books, wherever a remote pocket player floats within 4 m behind the back wall.

### The lattice

- **Wall texture** (built once in `books.ts`): a 1024 × 2048 DataTexture with two bands. The top band is the
  fore-edges seen from the corridor; the bottom band is the same layout mirrored, as spines seen from inside. Each
  band covers a 3.2 m × 8.2 m tile: books 4.5–10.5 cm wide and 20–45 cm tall, 3.5% missing, shelf boards and two
  uprights painted in. Alpha = book mask, so the space above shorter books and the missing books are see-through.
  In the top band, the RGB under alpha 0 is painted amber. That way the far tier, drawn without alpha test, shows
  glowing gaps from the *same* texture. (Canvas can't keep RGB under alpha 0, so draw colour and mask on two canvases
  and combine them with getImageData into a DataTexture: about 15 ms at preload.) Use RepeatWrapping on S, clamp on
  T, mipmaps, and `alphaToCoverage` when the composer multisamples.
- **Near tier** (3 × 3 × 3 cells around the camera's cell; one InstancedMesh per part, 27 instances):
  - walls: an outer and an inner quad per wall, alpha-tested (1 draw);
  - `nearSolid`: geometry uprights and shelf-board edges (about 1,000 tris), floor and ceiling slabs (dark planks
    and joists outside; planks, a red-and-gold rug and beams inside), a gallery deck at 4.5 m round all four walls,
    and the interior impostor (1 draw);
  - `nearGlow`: hearth glow, banker's lamps, tree baubles and star, two chandelier rings with 8 candle points each
    (1 draw);
  - lit-book markers (1 draw).
  The impostor is a stylised copy of the real room: hearth on the back wall at x −5, the red and green armchairs,
  the island bookcase, two reading tables, the desk, the tree by the "bay window" corner and two chandeliers. About
  500 solid + 200 glow tris. Through the gaps you see a bright, warm, book-lined room.
- **Far tier** (11 × 21 × 17 = 3,927 cells, minus the 27 near ones, which are zero-scaled for good): `farWalls`, 4
  textured quads per instance (no alpha test, so the gaps glow), and `farSlabs`, 2 vertex-coloured quads. 2 draws,
  12 tris per cell. Instance colour carries a per-cell tint: brightness 0.85–1.1, candle versus morning. Recompute it
  from the absolute cell index whenever the block moves.
- **Camera snapping:** `cell = round((camLocal − O) / P)`. When it changes, move the near and far groups to
  `cell·P` and rewrite the instance colours (one loop of about 4k, only on a crossing). Zero-scale the instance that
  sits on home's absolute index (and restore the previous one), because home is drawn by its own meshes.
- **Strings and rails:** one `LineSegments2` (three examples, already in node_modules; `LineMaterial` supports fog
  and HDR colour) built once for the whole far block, relative to its centre, and moved with it. Every upright gets a
  string within ±1 cell, every other one beyond. Rails: 8 per cell within ±2, 4 beyond. Width 1.6 px; update the
  material's `resolution` on resize. Pluck pulses: a sprite pool of 16.

### The home cell (one-off, static in the pocket group)

- Walls: the near-tier construction, except the back wall, which has the door gap (framed and lit) and, for P1, the
  membrane zone (x ∈ [−1.95, 3.1], y ∈ [0, 3.3]). There the quads are cut away and the 150 membrane books are drawn
  as geometry (the same InstancedMesh pair as the real room, fed the same data).
- Interior: a higher-fidelity copy from `READING_ROOM` (about 10k tris): shaped armchairs, the island bookcase with
  its empty compartment, tables with lamps, the desk, the card catalogue, the globe, the tree, chandeliers, the
  gallery railing, the sleeping cat. The door leaf is drawn open at 72°, mirroring the real one.
- Fire: 3 flame blobs flickering the way Library.tsx does it (a scale flicker, no light).

### Other pocket objects

- **Pushed books:** an InstancedMesh pool of 48 using a book geometry (covers via instance colour) and a fore-edge
  quad pair.
- **Hole patches** (48), the **highlight rim** (one 4-strip mesh, moved to the target), **note slips** (pool of 4).
- **Ariadne thread:** a 6-point `Line2`, 2.2 px.
- **Dust motes:** a Points mesh with Snow.tsx's wrapping shader, recoloured and slowed.
- **Ghost lantern:** one glow sprite.
- **Avatars of pocket players:** the shared AvatarModel in a float pose (framework).

---

## 6. Multiplayer

### What others see

| Viewer is | Remote is | Viewer sees |
|---|---|---|
| in the pocket | in the pocket | the avatar floating at its position (float pose: arms out 30°, legs slightly bent, body pitched 0.4 × view pitch, 0.08 m bob), name tag |
| in the pocket | inside the real reading room (POI-local box x ±10.4, y 0–8.2, z −13.4…−2.6) | an **echo**: the avatar drawn at p − 400 m in y, so it stands inside the home cell |
| in the pocket | anywhere else | nothing (skipped, not just fogged) |
| outside | in the pocket | no avatar. A shimmer behind the back shelf if they float within 4 m behind it. Membrane books that slide out. On the map, their dot pinned to the library |
| anyone | anyone | the online count includes everyone, as now |

The 400 m teleports on entry and exit must *snap* for remote viewers, not lerp. That's what the framework's teleport
counter `tp` is for.

### Real-time events (never persisted)

They go over the existing `world` channel. On Supabase, that's broadcast event `act`; locally, a BroadcastChannel
message `{ type: 'act', ev }`.

```ts
type TessEvent =
  | { id: 'tesseract'; k: 'push'; by: string; cell: [number, number, number]; wall: 0 | 1 | 2 | 3; row: number; tile: number; book: number; t: number }
  | { id: 'tesseract'; k: 'mpush'; by: string; book: number; t: number }                  // membrane book n (both worlds)
  | { id: 'tesseract'; k: 'mark'; by: string; slot: number; phrase: number; ribbon: number; username: string } // P2
```

Validate every field: integers in range, |cell| ≤ 40, `t` within 5 s of now, otherwise drop the event. A receiver
starts the animation on receipt. Sends are rate-limited to 4 a second, matching the push cooldown. Broadcast is
cosmetic, so a forged event can only move a book.

### The local "ghost" (both backends, so it always feels alive)

In the real reading room, the first ghost push comes 4 s after you enter the hall (once per visit). After that, a
random membrane book is pushed every 25–45 s while you're in the hall within 10 m of the back wall, with the shimmer
sprite drifting behind the books. The ghost stays quiet for 60 s after any real `mpush`. In the pocket, there are
the self-pushing books and the ghost lantern (section 3).

### Persistence

- **Notes found:** personal and cosmetic, so localStorage `codemas:tesseract:notes:<userId>` (sorted note numbers)
  in both backends. No server state. Cross-device sync isn't worth a table.
- **Pushes:** ephemeral (40 s), via broadcast only.
- **Bookmarks (P2):** one per player, a preset phrase on a slot of the home cell's "guest shelf". The guest shelf is
  the outer face of the home back wall, rows 1–3, outside the membrane and door zones: slots 0–239. Stored in
  Supabase as below; the local demo uses seeded fakes plus your own bookmark in localStorage.

```sql
-- Bookmarks behind the library's shelves: one short preset phrase per player, on one book of the guest shelf.
create table public.shelf_bookmarks (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  slot       int  not null check (slot between 0 and 239),
  phrase     int  not null check (phrase between 0 and 15),
  ribbon     int  not null default 0 check (ribbon between 0 and 3),
  placed_at  timestamptz not null default now()
);
create index shelf_bookmarks_slot_time on public.shelf_bookmarks (slot, placed_at desc);
alter table public.shelf_bookmarks enable row level security; -- no policies: only through the RPCs below

-- The newest bookmark on each slot, with its author's username (profiles are private, so this is definer).
create or replace function public.list_bookmarks()
returns table (slot int, phrase int, ribbon int, username text, placed_at timestamptz, mine boolean)
language sql stable security definer set search_path = public as $$
  select distinct on (b.slot) b.slot, b.phrase, b.ribbon, p.username::text, b.placed_at, b.user_id = auth.uid()
  from shelf_bookmarks b join profiles p on p.id = b.user_id
  order by b.slot, b.placed_at desc
$$;

-- Leave (or move) your one bookmark. Phrases are preset, so there's nothing to moderate.
create or replace function public.leave_bookmark(p_slot int, p_phrase int, p_ribbon int) returns void
language plpgsql security definer set search_path = public as $$
declare last timestamptz;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'NO_PROFILE'; end if;
  select placed_at into last from shelf_bookmarks where user_id = auth.uid();
  if last is not null and last > now() - interval '30 seconds' then raise exception 'RATE_LIMITED'; end if;
  insert into shelf_bookmarks (user_id, slot, phrase, ribbon) values (auth.uid(), p_slot, p_phrase, p_ribbon)
  on conflict (user_id) do update
    set slot = excluded.slot, phrase = excluded.phrase, ribbon = excluded.ribbon, placed_at = now();
end $$;

grant execute on function public.list_bookmarks() to anon, authenticated;
revoke execute on function public.leave_bookmark(int, int, int) from anon;
```

The Backend interface would add `listBookmarks(): Promise<Bookmark[]>` and
`leaveBookmark(slot, phrase, ribbon): Promise<void>`. Supabase calls the two RPCs. The local version returns seeded
fakes (frostbyte on slot 12 with "Merry Codemas!", red; vigenere_vibes on slot 40 with "Keep going. It clicks.",
green; patristocrat on slot 77 with "This place goes on forever.", gold; mistletoe_hill on slot 101 with "Snow day!",
blue; polybius_pat on slot 150 with "Hello from behind the shelves.", red; snowcipher on slot 188 with "I got lost.
Worth it.", green) plus `codemas:tesseract:bookmark:<userId>`. Fetch the list when the pocket mounts. After a
successful leave, broadcast `mark` so other people in the pocket see the new ribbon.

---

## 7. UI (Liquid Glass, from the perf-pass worktree)

Everything uses the existing material classes (`lg lg-thick lg-sheen lg-lens`), tokens (`--text`, `--text-2`,
`--accent-strong`, `--r-panel`, `--ease-panel`), `kbd` caps, `.prompt`, `.btn`/`.btn.primary`, `.close-btn` and toasts.

| Element | Where and how | Copy |
|---|---|---|
| Door prompt (walking) | the existing `.prompt` capsule | **E** Step behind the shelves |
| Activity capsule | top left, mirroring the menu button: `lg lg-thick lg-sheen lg-lens lg-capsule`, 36 px tall, padding 0 5px 0 12px, gap 8px. New `BookOpenGlyph` (16 px, lucide style), title 13px/500, detail 12px `--text-2`, then `.close-btn` 26 px with `CloseGlyph` 14 | Behind the shelves  ·  detail: "No notes yet" / "1 of 24 notes" … "24 of 24 notes". The × has aria-label and tooltip "Step out" |
| Controls hint | bottom centre (the `.play-hint` slot, bottom 40px), capsule with kbd caps. Shown on arrival, gone after 3 s of movement or 10 s | [W] Float  [Space] Rise  [Shift] Sink  [Esc] Step out. Touch: "Drag to look. Push the stick to float." |
| Prompts (floating) | `.prompt` | Push the book / Read the note / Read the note again / Step back into the library / (P2) Read frostbyte's bookmark / (P2) **E** Push the book **B** Leave a bookmark (two kbd groups, guest shelf only) |
| Crosshair on a target | `.crosshair.target`: a 14 px ring, 2px white stroke, 1px `rgb(0 0 0 / 0.3)` halo, 120 ms grow | (none) |
| Note card | bottom centre at 148px (above the prompt), `lg lg-thick lg-sheen lg-lens` with `--r-panel` corners, width min(440px, 100vw − 32px), padding 16px 20px 18px, `role="status"` + `aria-live="polite"`, the classic panel easing | Caption row: "Note 7 of 24" (12px `--text-2`) and a "New" pill (11.5px/500, `--accent-soft` fill, `--accent-strong` text). Plain note: Newsreader italic 400, 20px/1.4, opsz 24. Cipher note: Courier Prime bold 16px, letter-spacing 0.06em; under it the cipher's name (12px `--text-2`: "Atbash", "Caesar shift of 3", "Numbers for letters", "Morse code", "Written backwards"); after 5 s "It says" (12px) and the plain text in Newsreader italic 17px fade in (instantly for reduced motion; screen readers get it immediately via sr-only) |
| Paused sheet | bottom centre, `lg lg-thick lg-sheen lg-lens lg-panel`, padding 14px 16px. Focusable when the mouse is free | Title "You're floating behind the shelves" (13px/600). Buttons: **Step out** (`.btn.primary`), **Keep floating** (`.btn`). Fine print "Esc steps out." (12px `--text-2`). A click on the scene also resumes |
| Transition veil | full screen, `radial-gradient(circle at 50% 50%, #fff3d6 0%, #f3c98a 45%, #b07a42 100%)`, opacity only | If it waits more than 0.6 s for the chunk, a small glass capsule: "Opening the shelves…" |
| Toasts | existing | "The shelves won't open" / "Try again in a moment." · "The thread pulls you back" / "It always leads to the library door." · (gold, once) "Every note found" / "The library will remember you." · (P2) "Bookmark left" / "Others will see it on the guest shelf." · (P2) "Couldn't leave that" / "Try again in a moment." |
| Bookmark picker (P2) | anchored glass menu reusing `.menu-panel`/`.menu-item` styles, 16 rows plus 4 ribbon swatches. Frees the mouse; Esc closes it and returns you to floating | Title "Leave a bookmark", then the phrases in Appendix B |
| Touch controls | glass circles from the framework: stick bottom left; Float up/Float down (chevron glyphs) and the action button bottom right | aria-labels "Float up", "Float down", the current prompt label, "Step out" |

The menu button stays at the top right. While floating, the menu's key list could swap to the float keys (a framework
option). Text never sits straight on the scene: the bound and failure messages are toasts.

---

## 8. Audio (optional; sound is off by default)

All of this is WebAudio-synthesised with the `bell()` and noise helpers in `audio.ts`, behind `SOUND_ENABLED`.

- **Inside:** a warm drone (sines at 55 Hz and 82.5 Hz, 0.2 Hz tremolo, gain 0.03), with the music box ducked to 30%.
- **Entry:** a band-passed noise sweep from 200 to 2400 Hz over 0.45 s, then a C5–E5–G5 bell chord at the swap.
  Exit is the reverse sweep and one low bell.
- **Door:** a creak (noise through a resonant band-pass at about 700 Hz with pitch wobble) and the lever book's click.
- **Push:** a soft slide (low-passed noise, 0.2 s), then a muffled landing thump (about 120 Hz, 0.08 s). Rewind is a
  reversed-envelope whoosh.
- **Note:** a paper flutter (3 high-passed bursts) and a bell on A5.
- **Strings:** a harp-like `bell()` at a pentatonic pitch (C, D, E, G, A) picked by the string's position, so
  drifting through a curtain of strings plays a glissando.

---

## 9. Interfaces

### What I need from the shared activity framework (proposed signatures)

```ts
// src/lib/activity.ts
export type ActivityId = 'tesseract' /* | 'sled' | 'ski' | ... */
export type ActivityPhase = 'entering' | 'active' | 'paused' | 'exiting'

export interface ActivityEnv {
  hideWorld: boolean                                  // tesseract: true
  fog?: { color: string; density: number }            // { '#6e4b2c', 0.014 }
  background?: string                                 // '#6e4b2c'
  lights?: { hemiSky: string; hemiGround: string; hemiIntensity: number; sunIntensity: number } // warm the avatars: '#ffcf9a', '#5a3a24', 0.9, 0.6
  music?: 'duck' | 'normal'
}

export interface ActivityInput {
  move: { x: number; y: number }   // WASD/arrows or stick, -1..1 (y = forward)
  rise: number                     // Space/C/Shift or the up/down touch buttons, -1..1 (float remaps Space and Shift)
}

export interface ActivityModule {
  Scene: React.ComponentType                          // mounted in <group name="activity-tesseract">, outside the overworld group
  start(ctx: { entry: 'door' | 'dev'; at?: { pos: [number, number, number]; yaw: number; pitch: number } }): void
  update(dt: number, input: ActivityInput): void      // called once per frame while active (or the Scene's own single useFrame)
  camera(out: { position: THREE.Vector3; quaternion: THREE.Quaternion }): number   // returns the fov
  prompt(): { id: string; label: string; keys?: { key: string; label: string }[] } | null // aim-based, overrides proximity
  action(key?: 'E' | 'B'): void                       // E / action button; 'B' only for P2
  tap?(ndc: { x: number; y: number }): boolean        // touch tap on the world; true = consumed
  pause(): void
  resume(): void
  exitPose(): { pos: THREE.Vector3; yaw: number; pitch: number }   // world, for teleportPlayer
  hud?: React.ComponentType                           // feature slot (the note card, the bookmark picker)
  dispose(): void
}

export interface ActivityDef {
  id: ActivityId
  title: string                                       // 'Behind the shelves'
  detail?: () => string                               // '5 of 24 notes'
  hint: { keys: [string, string][]; touch: string }
  exitLabel: string                                   // 'Step out'
  env: ActivityEnv
  load(): Promise<ActivityModule>                     // lazy chunk
}

export function registerActivity(def: ActivityDef): void
export function preloadActivity(id: ActivityId): Promise<void>
export function startActivity(id: ActivityId, ctx?: Parameters<ActivityModule['start']>[0]): Promise<void> // runs the entry transition
export function stopActivity(reason: 'player' | 'escape' | 'cinematic' | 'error'): Promise<void>
export const useActivity: UseBoundStore<StoreApi<{ id: ActivityId | null; phase: ActivityPhase | null; hidesWorld: boolean; ownsMovement: boolean }>>
export function runTransition(o: { color: string; style: 'radial' | 'flat'; inMs: number; holdMs?: number; outMs: number; waitLabel?: string },
                              mid: () => Promise<void> | void): Promise<void>     // reduced-motion aware; blocks input
export function teleportPlayer(pos: THREE.Vector3, yaw: number, pitch?: number): void // non-dev; bumps PlayerState.tp
export function sendActivityEvent(e: { id: ActivityId } & Record<string, unknown>): void
export function onActivityEvent(id: ActivityId, cb: (e: Record<string, unknown>, from: string) => void): () => void
export function registerPresenceView(id: ActivityId, v: {
  remote(s: PlayerState, localAct: ActivityId | null, out: { visible: boolean; offset: THREE.Vector3; pose?: 'float' }): void
  map?(s: PlayerState): [number, number] | null       // tesseract: the library door's x/z
}): void
export function quality(): 'high' | 'low'             // expose World's PerformanceMonitor decision
```

In plain terms, the feature needs:

1. Movement and camera takeover. Player.tsx doesn't move the body, write `player.pos`, play footsteps or run the
   kill plane (y < −30) while `ownsMovement`. CameraDirector defers to `camera()`.
2. Mouse look keeps writing `player.yaw/pitch` during activities.
3. The environment override, applied at the transition's midpoint and restored on exit.
4. The fade transition, with a wait label.
5. A prompt system that runs every frame in every mode. Activity prompts take priority over proximity interactables;
   gift interactables are valid in every mode.
6. The glass activity HUD (capsule, hint, paused sheet, feature slot).
7. Esc semantics: the first Esc pauses, the second steps out instead of opening the menu. The × and the paused
   sheet's button step out too.
8. Pause on map, modal, menu or a hidden tab. When the map opens, the overworld comes back for the map camera.
9. Forced exit before a cinematic.
10. Presence: `PlayerState` gains the activity id, pitch and teleport counter, with a per-activity view hook for
    hiding, echo offsets and poses, plus a map override.
11. Activity events over the world channel.
12. A touch layer: stick, look drag, hold buttons, action button, tap ray.
13. POI discovery (and anything else keyed on `player.pos`) is ignored while `hidesWorld`.
14. Dev flags and dev-tool hooks (section 12).
15. A quality flag.

### Changes to shared files

- **World.tsx:** wrap Sky (and its Stars), Mountains, Snow, Ground, Forest, ChristmasTree, BranchPath, Presents,
  Spawn, Center, Details, Sectors and Pois in `<group name="overworld" visible={!hidesWorld}>`. Leave HiddenGifts,
  Player, Multiplayer and lights outside it. Mount the activity scene layer outside it. Drive `color`/`fogExp2` and
  the hemisphere/sun intensities from the env. Lights inside invisible groups (the library hearth) switch off on
  their own.
- **CameraDirector.tsx:** an activity camera branch. Fog density comes from the env (play: FOG_DENSITY). The dev
  camera's fog multiplier applies to the active env's base density, not always to FOG_DENSITY.
- **Player.tsx:** an early-out while `ownsMovement` (keep the body parked); a non-dev `teleportPlayer`; move the
  prompt resolution into the framework; `Interactable.modes?: 'walk' | 'any' | ActivityId[]` (default 'walk').
- **Players.tsx:** presence views (hide / echo / pose), snap on a `tp` change, and skip remotes more than 160 m away
  for performance. **Avatar.tsx:** a `pose="float"` prop. **MapView.tsx:** remote dots go through the presence
  view's map override.
- **types.ts:** `PlayerState` gains `act?: string`, `pitch?: number`, `tp?: number`. (P2) a `Bookmark` type. (Only
  with the optional spot:) `HidingSpot.pocket?: 'tesseract'` and `fallback?: {x, y, z, label}`.
- **backend.ts:** activity events on the `world` channel (Supabase broadcast event `act`; local BroadcastChannel
  type `act`). (P2) `listBookmarks` / `leaveBookmark` for both backends.
- **store.ts:** activity state, unless the framework keeps it in its own store.
- **Pois.tsx:** skip discovery while `hidesWorld`. (Library → ski/station is 170.8 m; the soft bound allows about
  140 m diagonally, so a false discovery would otherwise be possible.)
- **HiddenGifts.tsx:** gift interactables get `modes: 'any'`. (Only with the optional `stacks` spot:) pocket-aware
  `resolveSpot` with a fallback, and the recover flight starting from the fallback point.
- **Hud.tsx / App.tsx:** render the activity HUD and touch controls; key routing for activities (Esc, E, Space and
  Shift remapping, B for P2).
- **dev.ts / devflags.ts:** `?act=` flags; `partGroups` recognises `activity-<id>` groups; `ready()` waits for an
  active activity's chunk.
- **config.ts:** an optional blurb change for the library: "Warm windows, tall shelves, an armchair by the fire, and
  something behind the shelves." Plus a `TESSERACT_ENABLED` constant.
- **icons.tsx:** `BookOpenGlyph` (paths `M2 4.5h6a4 4 0 0 1 4 4V20a3 3 0 0 0-3-3H2z` and
  `M22 4.5h-6a4 4 0 0 0-4 4V20a3 3 0 0 1 3-3h7z`), plus chevron up/down if the framework doesn't add them.
  **index.css:** `.activity-capsule`, `.note-card`, `.activity-pause`, `.crosshair.target`, `.fade-veil`.
- **audio.ts:** the optional cues and music ducking.
- **supabase/migrations/:** (P2 only) the bookmarks table and RPCs above, in the next numbered migration (for example
  `0002_shelf_bookmarks.sql`), following `0001_init.sql`'s conventions. Append to `0001_init.sql` only if that schema
  has never been deployed.

---

## 10. Files

New files (paths assume the framework puts activities under `src/world/activities/`; adapt if it chooses otherwise):

| File | Loaded | What |
|---|---|---|
| `src/world/activities/tesseract/constants.ts` | eager | pocket offset, lattice numbers, door, poses, palette, tuning (section 4 tables) |
| `src/world/activities/tesseract/index.ts` | eager | `registerActivity` definition, preload trigger helper, dev API `__codemas.tess` |
| `src/world/activities/tesseract/Door.tsx` | eager (in the library POI) | door leaf swing, hairline, portal, spilling threads, motes, entry trigger and prompt, membrane books, shimmer, ghost; one `useFrame` that does nothing beyond 40 m |
| `src/world/activities/tesseract/push.ts` | eager (small) | the time-based push and rewind animation pool, shared by Door and Pocket |
| `src/world/activities/tesseract/sync.ts` | eager (small) | event send/receive with validation; the ghost schedule |
| `src/world/activities/tesseract/Pocket.tsx` | **lazy chunk** | the pocket scene and `ActivityModule`; one `useFrame` |
| `src/world/activities/tesseract/float.ts` | lazy | the integrator, collision, bound, Ariadne path (pure) |
| `src/world/activities/tesseract/lattice.ts` | lazy | cell maths, snapping, ray-to-book, hashes, note table, string positions |
| `src/world/activities/tesseract/books.ts` | lazy | book layout and the DataTexture atlas |
| `src/world/activities/tesseract/geometry.ts` | lazy | near cell, far wall/slab, impostor, home interior (via `sectors/library/asm.ts`) |
| `src/world/activities/tesseract/notes.ts` | lazy | the 24 notes (Appendix A) and localStorage |
| `src/world/activities/tesseract/bookmarks.ts` | lazy (P2) | phrases, local seed, backend calls |
| `src/ui/activities/TesseractHud.tsx` | lazy | note card, (P2) bookmark picker |

Existing files to change: `src/world/sectors/library/poi.ts` and `src/world/places/Library.tsx` (section 4), plus
the shared files in section 9.

---

## 11. Performance

| | Cost |
|---|---|
| Initial load | **None** from the pocket: it's a lazy chunk, about 40–60 KB gzipped. Door.tsx, push.ts and sync.ts are a few KB in the library chunk |
| Near the library, outside the pocket (within the 110 m Detail range) | about **6 draw calls** (door leaf solid and glow, portal, threads plus hairline, 2 membrane meshes), about 5k tris, 0 lights, 0 shadow casters, 1 conditional collider, no textures. One `useFrame` with an early-out beyond 40 m |
| Preload (within 45 m, on idle) | about 80 ms in total (atlas ~15 ms, geometry ~20 ms, the far-block line buffer ~30 ms), spread over `requestIdleCallback` |
| Inside the pocket | The overworld is hidden, so it costs nothing. The pocket draws about **24 calls** (near 4, far 2, lines 1, home 4, membrane 2, pushed books and holes 3, markers, highlight, slips 3, motes 1, thread 1, pulses 1, lantern 1) plus avatars. Triangles about 0.3M on the high tier (far 47k + lines ~180k + near ~50k + home ~10k), about 0.12M on the low tier |
| Low tier (`quality() === 'low'`) | far block 7 × 13 × 11 (1,001 cells), strings every 4th upright beyond ±1, fog 0.02, 300 motes, no alphaToCoverage |
| Per frame | integrator, 8 AABB tests, a raycast against ≤ 8 boxes, the snap check, ≤ 48 animated instance matrices, ≤ 16 pulse sprites, a 6-point thread update, 2 uniforms. **No allocations** (module-scope temps). Instance colour rewrites only on cell crossings |
| Memory | atlas 8 MB (+ mips, about 11 MB on the GPU), geometry about 2 MB, instance buffers about 0.3 MB, line buffer about 4 MB. Disposed after 60 s more than 150 m from the library |
| Transparency | motes (1 Points mesh) and ≤ 21 sprites. Walls are alpha-tested (opaque pass, no sorting) |

---

## 12. Testing (headless-friendly)

### Dev URL flags (dev builds only)

- `?act=tesseract`: once the world is ready, start inside at the arrival pose. Use it with `?as=ana` on the local
  backend.
- `?act=tesseract&at=x,y,z,yawDeg,pitchDeg`: start at a pocket-local pose. Yaw 0 means facing +Z.
- `?tess=0`: feature off. The door stays shut, the gap collider is on, and the daily flow is unaffected (the fallback
  test).
- `?tessnotes=all|none|1,5,7`: preset the found notes. `?tessq=low`: force the low tier.
- `?ghost=fast`: a membrane ghost push every 3 s (sync and animation test in the real room). `?tessdoor=open`: render
  the real door open (for shots with no player).
- With `?shot=1&focus=4&act=tesseract`, the pocket mounts statically (no player), the overworld is hidden and the env
  applies, so `scripts/shoot.mjs` can photograph it.

### Console API (`window.__codemas.tess`)

`enter()`, `exit()`, `pose(x, y, z, yawDeg, pitchDeg)` (pocket-local), `state()` → `{ phase, pos, vel, cell,
target, pushed, notesFound, bound }`, `pushAt()` (push whatever the crosshair hits), `push(cell, wall, row, tile,
book)`, `note(n)` (open card n), `ghost()`, `views`, `cam(name)` → `{ pos, look, fov, fog }`.

Scripted check:

```
await __codemas.tess.enter(); __codemas.tess.pose(0, 2, -15.2, 0, 0)
__codemas.tess.state().target     // a back-wall book about 1.8 m away
__codemas.tess.pushAt(); await __codemas.frames(90); __codemas.tess.state().pushed.length === 1
__codemas.tess.pose(0, 1.3, -14.0, 0, 0); __codemas.tess.state().phase   // 'exiting' (floated into the door gap)
```

### Shoot cameras (world coordinates; already computed)

The fog multiplier 16.47 applies while CameraDirector's dev camera still multiplies FOG_DENSITY. Use 1 once it
multiplies the active env's density.

```
node scripts/shoot.mjs --part 4 --query "act=tesseract" --views none --calls \
  --cam "abs:299.82,-398,173.1>292.72,-397.8,169,78,16.47"        # arrive: the home room from behind its shelves
  --cam "abs:305.64,-397,162.61>269.64,-397,224.96,72,16.47"      # corridor: rows of rooms receding along x
  --cam "abs:306.14,-398,161.74>305.71,-340,161.49,78,16.47"      # shaft: looking up a column of rooms and strings
  --cam "abs:306.14,-389.4,161.74>253.47,-410,180.98,78,16.47"    # diag: from a triple crossing across the lattice
  --cam "abs:298.55,-398.3,174.1>297.39,-398.7,171.7,70,16.47"    # door: the exit gap close up
  --cam "abs:302.75,-370,255.62>297.91,-398,172,72,16.47"         # far: three rooms out, the thread leading home
node scripts/shoot.mjs --part 4 --query "tessdoor=open" --views none \
  --cam "abs:288.56,1.7,166.6>296.96,1.6,171.45,72"               # room: the open secret door from the front door
  --cam "abs:280.59,1.7,162>296.96,1.6,171.45,66"                 # porch: the hairline of light seen from outside
node scripts/shoot.mjs --part 4 --spots --views none              # the three spots are unchanged
```

UI states (perf worktree's `scripts/ui-shot.mjs` after the merge): `--js "__codemas.tess.enter()"` for the capsule
and hint, `--js "__codemas.tess.enter(); __codemas.tess.note(2)"` for a cipher note card, and a forced pointer
unlock for the paused sheet.

### Checklist

- Door: opens at 7 m, closes past 9 m, the prompt shows at 2.6 m, walking in triggers, and `?tess=0` keeps it shut
  and solid.
- Entry and exit are under 2 s each. The walker lands at (295.23, 0.95, 170.45) facing into the room. There's no
  re-entry loop.
- You can't clip into rooms. The bound pulls at about 100 m and its toast fires once. The thread always reaches the
  door.
- Pushes animate, rewind at 40 s, and the pool caps at 24.
- Notes: all 24 reachable within the 27 home cells. They persist across a reload.
- Two tabs (`?as=ana` in the pocket, `?as=ben` in the room): ben sees membrane books fall and the shimmer; ana sees
  ben's echo; neither sees the other in the wrong world; entry and exit snap.
- `--calls`: the pocket stays under 40 calls without avatars. `__codemas.stats()` inside the pocket holds 60 fps on
  the dev laptop.
- No console errors. TypeScript is clean.

---

## 13. Risks and open questions

### Risks

- **Motion sickness:** view-relative 6-DoF movement can upset some players. Mitigations: no roll, damped
  acceleration, a top speed below walking, braking drag, and the reduced-motion path. If the owner wants it, a "level
  float" option (W stays horizontal) is a small switch in `float.ts`.
- **Touch isn't there yet.** Both checkouts' App.tsx show `DesktopOnly` to coarse pointers and narrow screens. The
  touch design here depends on the framework's touch layer.
- **Library files are mid-edit.** The door split, collider split, layout export and membrane export touch
  `poi.ts`, so coordinate with the finisher or land them after.
- **Esc behaviour differs between browsers.** Some deliver the Esc keydown that ends pointer lock and some don't.
  Hence "pointer lost = pause" and "Esc while free = step out".
- **400 m teleport streaks** for remote viewers unless the framework adds `tp` snapping.
- **Map while floating:** the framework must restore the overworld for the map camera. Without that, the map renders
  empty.
- **Low-end GPUs:** about 4k far instances plus about 90k line segments; the low tier cuts these about 4×. Alpha-
  tested walls alias without MSAA. Thin strings shimmer at distance unless they're screen-space lines (hence
  `LineSegments2`).
- **Bloom balance:** a dense field of HDR strings can over-bloom. Tune the string intensity between 1.4 and 2.2 and
  keep page edges ≤ 0.85.
- **Many avatars in the pocket:** each AvatarModel is about 15 meshes. That's a shared Players.tsx cost, worth
  instancing later.
- **Copyright:** the "bookshelf seen from behind" image is iconic. Our version keeps to the library's own room, harp
  strings, our own notes and no film motifs beyond a one-word overlap.

### Questions for the owner

1. The entrance: a secret bookcase door at the back of the reading room, framed by the front doors (recommended, keeps
   the gift flow safe), or the front door itself?
2. May I add one *new* hiding spot, `stacks`, inside the pocket (existing ids untouched, with a fallback) for a
   memorable "behind the shelves" day? If so, which day?
3. Do you want bookmarks (each player leaves one short preset message others can read)? Is the phrase list in
   Appendix B OK?
4. Are the 24 notes in Appendix A OK, about a third of them in easy ciphers?
5. Is "Behind the shelves" OK as the in-game name? "Tesseract" never appears on screen.
6. Should W follow your gaze in full 6-DoF (recommended, closest to the feeling you asked for), or should floating
   stay level, with Space and Shift for height? Level is gentler for motion-sensitive players and is a small switch in
   `float.ts`.

---

## Appendix A: the 24 notes (final copy)

| # | Note | Shown as |
|---|---|---|
| 1 | Every cipher is a letter someone hoped you would read. | plain |
| 2 | GSV YLLPH IVNVNYVI BLF → THE BOOKS REMEMBER YOU | Atbash |
| 3 | Someone on the other side of this shelf is smiling. | plain |
| 4 | Look up. There is always another floor. | plain |
| 5 | Time is a bookmark you can move. | plain |
| 6 | 13-5-18-18-25 3-15-4-5-13-1-19 → MERRY CODEMAS | Numbers for letters |
| 7 | Stay a while. The fire is warm. | plain |
| 8 | KHOOR IURP WKH URRP QHAW GRRU → HELLO FROM THE ROOM NEXT DOOR | Caesar shift of 3 |
| 9 | The answer is usually in the gaps. | plain |
| 10 | We left the light on for you. | plain |
| 11 | Every room here is the same room. Every visit is a different one. | plain |
| 12 | Read slowly. The snow is in no hurry. | plain |
| 13 | December 14 says hello to December 25. | plain |
| 14 | .-. . .- -.. / --- -. → READ ON | Morse code |
| 15 | Some books are doors. | plain |
| 16 | Whoever pushed this book: thank you. | plain |
| 17 | SEVLEHS EHT DNIHEB OLLEH → HELLO BEHIND THE SHELVES | Written backwards |
| 18 | This library has more rooms than it has walls. | plain |
| 19 | Every shelf is a staircase if you float. | plain |
| 20 | PVVK TLRMT → KEEP GOING | Atbash |
| 21 | The stars at the observatory are watching too. | plain |
| 22 | Twelve days. One tree. More shelves than anyone could count. | plain |
| 23 | 8-15-20 3-15-3-15-1 → HOT COCOA | Numbers for letters |
| 24 | Turn around. The door is where you left it. | plain |

Every cipher has been checked letter by letter.

## Appendix B: bookmark phrases (P2, final copy)

0 Merry Codemas! · 1 Hello from behind the shelves. · 2 You're doing great. · 3 Keep going. It clicks. ·
4 Look up. · 5 Stay a while. · 6 The fire's warm in there. · 7 See you on day 12. · 8 Happy holidays! ·
9 This place goes on forever. · 10 Thanks for the book. · 11 Hot cocoa break. · 12 Snow day! · 13 Back tomorrow. ·
14 I got lost. Worth it. · 15 Was here.

Ribbons: 0 red #b3203a, 1 green #2f5a3a, 2 gold #c9a23a, 3 blue #263b6b. None of the phrases mention places or
gifts, so they can't be used to give away a hiding spot.
