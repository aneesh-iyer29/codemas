# Gingerbread houses: build your own, see everyone's

Feature key `gingerbread`. Sector 10, Sugarplum Hollow, at the Gingerbread Bakery POI (hour 10).
This is a design document only.

**Frames.** Coordinates are POI-local unless marked *world*.
- Origin is the POI centre. +Z points toward the tree. +X is the clockwise side.
- The pad is flat at y = 0 within 44 m.
- Local to world: `x_w = −285.8 + 0.5·x + 0.866·z`, `z_w = −165.0 − 0.866·x + 0.5·z`.
- On the spoke centre line, local z ≈ 330 − r.

**House space** is in metres, life-size.
- Origin is the centre of the board top. +Y is up and +Z is the house front.
- A viewer facing the front sees +X on their right.

## At a glance

- **Where it lives.** There are two places:
  - The **Decorating Tent**: striped and open-sided, in the bakery's front-right yard, centred at about (15.4, 17.3).
  - **Gingerbread Lane**: 10 plots lining the caramel path between the bakery's gateway candies and the village-lane junction, at z 38 → 77.5 (r 292 → 252.5).
- **Build.** The player works at one of four stations in the tent.
  - A 1:12 model of their house sits on a turntable. Horizontal drag spins it; vertical drag tilts the view.
  - Pieces come from a glass tray. Click or tap a surface to stick a piece on, with snapping.
  - Tools: rotate, recolour, move, erase, undo/redo, start over, name, **Bake**.
- **Data.** One house per player, editable forever.
  - The format is `HouseV1`: compact JSON, about 2.5 KB typical.
  - Caps: 8 KB, 140 pieces, 120 "sugar".
  - Validated on the client (clamp and drop) and on the server (reject).
- **See everyone's.** The lane shows the houses life-size, each with a cookie name plate.
  - Plot 1 is yours, for you alone. Everyone else sees the lane's normal pick on that plot.
  - The rest are the 4 most loved, the 3 newest and 2–3 hourly spotlights.
  - Demo houses fill any gaps.
  - A **Gallery book** on a lectern opens a glass gallery panel: Newest, Most loved, Your hearts, plus search.
  - Selecting a house puts its model on the tent's **showcase cake stand**.
- **Hearts.** One per player per house, toggleable, given at a name plate (E) or in the gallery.
  - Reports auto-hide a house once 3 different players have reported it.
- **Backend.**
  - Supabase: 4 tables with RLS on and no policies, all access through security-definer RPCs.
  - Rate limits, plus a name trigger that reuses `banned_terms`.
  - Realtime is broadcast-only, on the existing `world` channel.
  - Local demo (what production runs today): localStorage, BroadcastChannel, and 12 handcrafted demo houses whose dates follow `?asof`.
- **Cost.**
  - Draws: about 38 typical and 50 worst case in play; about 60 in build mode, with the lane mostly frustum-culled.
  - Zero new lights, zero drei `Text`, one `useFrame`, lazy chunks, no new npm dependencies, no external assets.
  - About 60 builder hours.

---

## 1. Experience

**Arriving.**
- The player walks from the tree, past the wafer bridge. At r ≈ 252, two candy-striped gateposts carry a cookie sign: *Gingerbread Lane*.
- For the last 40 m the caramel path becomes a small high street. Five life-size gingerbread houses stand on frosted cake boards on each side.
- Each house has a cookie sign on a cane post, e.g. *Gumdrop Manor · by vigenere_vibes · ♥ 27*.
- At golden hour the windows glow amber, chimneys puff and fairy lights twinkle.
- The path's existing gumdrop borders and candy lamps frame the plots.
- At the bakery end the gateway candies and the plaza open up. To the right of the plaza stands a pink-and-cream striped tent strung with lights.
- Inside the tent:
  - a long gingerbread table with four turntables
  - shelves of candy jars and piping bags
  - a lectern with a large open book stamped *Gallery*
  - a tiered cake stand holding a small house

**Building.**
- At a turntable the prompt reads `E  Build a gingerbread house`, or `E  Decorate your gingerbread house` if the player already has one.
- The camera glides from first person down over the turntable in 1.1 s, the existing blend. A plain little cottage waits on a cake board. The pointer is freed.
- The glass HUD appears:
  - top-left, a slim capsule with **×** and "Your gingerbread house"
  - bottom, a candy tray
  - left, a small tool rail
- First visit only: three coach marks, then they never return.
- Pick a gumdrop and hover the roof. A translucent ghost shows where it will land, snapped to a grid. Click, and it sticks with a soft squish.
- Drag to spin the turntable; the turntable spins, not the world, so the backdrop of fountain, hall and lamps stays put.
- Things to try: switch the roof to Steep, the walls to piped bricks, the trim to scalloped icing. Add glowing windows, a smoking chimney, a snowman, a candy lamp, a ring of peppermints round the door.
- The **sugar meter** fills toward 120. It keeps houses charming and the lane fast.

**Baking.**
- **Bake** opens "Name your house", prefilled with a suggestion such as *Butterscotch Lodge*. A dice button offers another.
- **Bake it** plays an oven ding and a burst of sugar sparkles over the turntable, then a gold toast: *Baked. Butterscotch Lodge is on Gingerbread Lane.*
- The player can keep decorating, or leave with **×** or **Esc** at any moment. Unbaked changes stay on this device as a draft.

**Seeing it.**
- The first plot on the right, at the tent end of the lane, now holds the player's house at full size. Its plate says *Your house*.
- Players walk the lane and press **E** at a plate to give a heart.
- At the lectern, `E  Browse everyone's houses` opens the gallery. The camera frames the cake stand and a glass panel slides in.
- Picking a card puts that house on the stand, turning slowly.
- *Show me on the lane* takes the player there with a sugar-white fade, when the house is planted right now.

**Together.**
- Other players at the table show as avatars standing at their turntable, with a small *Decorating* badge.
- Their turntable shows their last baked house. When they bake again it refreshes with a puff of sugar.
- New bakes reach other players' lanes within about a minute, at the next hourly rotation, or when they next arrive.

**Safety rails.**
- Build mode is a pocket: you can't walk or interact in the world.
- Leaving never asks for confirmation and never loses work.
- The present and question modals always win: opening one ends the session and keeps the draft.
- The feature runs inside its own error boundary and lazy chunks. If anything fails, the tent and lane vanish and the daily puzzle is unaffected.

---

## 2. Controls

### Entering and leaving

| Where | Input | Effect |
|---|---|---|
| Tent station (radius 1.4 m round its stand spot) | E | Build mode at that station |
| Lectern (radius 1.6 m) | E | Gallery mode |
| Lane name plate (radius 2.0 m), not your own | E | Toggle your heart |
| Build or gallery | **×** in the top-left capsule (44×44 px target) | Leave at once. Draft kept; a toast only if there are unbaked changes |
| Build or gallery | Esc | If a sheet or popover is open, close it; otherwise leave |
| Build or gallery | Opening the menu's Map, Leaderboard, etc. | The framework ends the activity first. Draft kept |

### Build mode: mouse and keyboard

| Input | Effect |
|---|---|
| Hover a surface | Ghost of the current piece, snapped. Red tint and a short reason chip if it can't go there |
| Click a surface (Place tool) | Place the current piece |
| Click a piece (Place tool) | Select it. A mini bar appears above it: Rotate · Colour · Delete |
| Click empty air | Deselect |
| Click a piece (Erase tool) | Remove it |
| Drag that starts on the selected piece | Move it along the surfaces, snapped. It can hop to any surface its kind allows |
| Drag with a line tool (Piping, Licorice) that starts on the house | Draw a line: direction snaps to 8 angles, length to 0.25 m |
| Any other left drag, or right/middle drag | Horizontal spins the turntable (with inertia); vertical tilts the view |
| Wheel or trackpad pinch | Zoom |
| R / Shift+R | Rotate the selected piece, or the ghost, by +45° / −45° |
| Delete / Backspace | Delete the selected piece |
| Ctrl/Cmd+Z | Undo |
| Ctrl/Cmd+Shift+Z, Ctrl+Y | Redo |
| 1–9 | Pick tile n in the current tray tab |
| [ and ] | Previous / next tray tab |
| Arrow keys | With a selection: nudge one snap step along the surface (Alt = 0.125 m). Without: spin (←/→) and tilt (↑/↓) |
| + / − | Zoom |
| Enter | Keyboard placement: place the current piece where the centre reticle meets the house |
| Ctrl/Cmd+S | Open the Bake sheet |
| Alt (held) | Fine snapping, 0.125 m instead of 0.25 m |

**Click versus drag.** Under 6 px of movement before release is a click; more is a drag.

**Hotkeys during build mode.** E, M and L do nothing. The framework suspends global hotkeys.

### Build mode: touch

Pointer Events make this work today on touchscreen laptops, which pass the `DesktopOnly` gate.

| Input | Effect |
|---|---|
| Tap a surface | Place. There is no hover, so the ghost flashes in place for 250 ms |
| Tap a piece | Select it and show the mini bar |
| Long-press a piece (400 ms) | Select it and pick it up; drag to move. `navigator.vibrate(8)` where available |
| One-finger drag | Spin and tilt. A line tool draws instead if the drag starts on the house; moves the piece if it starts on the selected piece |
| Two-finger drag | Spin and tilt (always) |
| Pinch | Zoom |
| On screen | Tool capsule (Place/Erase · Undo/Redo · Rotate), mini bar, bottom-sheet tray |

All touch targets are at least 44 px. Invalid taps show the reason chip by the finger for 1.5 s.

### Gallery

| Input | Effect |
|---|---|
| Click/tap a card, or Enter on a focused card | Show it on the showcase and open its detail |
| Heart button | Toggle a heart (not on your own house) |
| *Show me on the lane* | End the gallery, fade-teleport to the path in front of that plot, facing the house |
| Drag on the 3D view | Spin the showcase model (the slow auto-spin pauses for 6 s) |
| Search field | Filter by house name or baker, debounced 250 ms |
| Esc / × | Close the report sheet if open; otherwise leave |

---

## 3. Mechanics and tuning

### 3.1 The shell (the house body)

The player picks the shell from the **House** tab. A piece sits on one of up to 10 **surfaces** of that shell.

| Field | Values | Notes |
|---|---|---|
| `plan` | `rect`, `round` | |
| `w` | 5–9 half-metres (2.5–4.5 m) | Width. The diameter for `round` |
| `d` | 5–9 half-metres | Depth (`rect` only) |
| `st` | 1, 2 | Wall height 2.4 m or 4.4 m. Two storeys get a piped band at 2.2 m |
| `roof` | rect: `gable` 40°, `steep` 58°, `hip` 35°, `flat` (wafer parapet 0.35 m) · round: `cone` 55°, `dome` (height 0.75 × radius) | Eaves overhang 0.25 m |
| `gf` | 0, 1 | "Turn the roof": the gable faces the front, so the ridge runs front to back |
| `wall` | 0–5 | GINGER palette |
| `wp` | `plain`, `bricks` (piped icing outlines), `timber` (dark gingerbread beams), `dots` (icing dots) | |
| `rt` | 0–7 | ROOF palette |
| `rp` | `smooth` (icing), `shingles` (scalloped rows), `wafers` (tile grid), `buttons` (rows of candy buttons in alternating colours) | |
| `ic` | `drips`, `scallops`, `beads`, `none` | Icing trim along eaves, roof edges, wall corners and the board edge |
| `icc` | 0–15 | CANDY palette |
| `snow` | 0, 1, 2 | None; light (ridge cap, eave lips, corner drifts); deep (roof blanket with rounded edges and icicle drips, drifts round the base) |
| `board` | `round` (r 3.5 m), `square` (7.0 m, corner radius 0.4) | |
| `bc` | 0–3 | BOARD palette |
| `lights` | 0, 1 | Fairy lights: bulbs every 0.35 m along all eaves |

The house footprint is centred at house z = −0.5. That leaves a 1.75 m front yard (path side) and 1.25 m behind, even at 4.5 m depth.

### 3.2 Surfaces

Each surface has an analytic definition with no meshes involved.
- **Walls.**
  - u runs along the wall from its centre toward a viewer's right, standing outside: `uAxis = up × n`.
  - v runs up from the board.
  - On gable-end walls, v extends into the gable triangle.
- **Roof planes.**
  - u runs along the eave from its centre.
  - v runs up the slope from the eave edge, overhang included.

| id | rect | round |
|---|---|---|
| 0 | Board top: u = x, v = z | Same, inside r 3.5 |
| 1 | Front wall (+z) | The cylinder wall: u = arc length from the front, positive to the right |
| 2 | Right wall (+x) | — |
| 3 | Back wall (−z) | — |
| 4 | Left wall (−x) | — |
| 5 | Gable/steep: slope facing front (facing right if `gf`). Hip: front plane | Cone or dome: u = arc length along the eave circle, v = slant distance from the eave |
| 6 | Gable/steep: slope facing back (left if `gf`). Hip: back plane | — |
| 7 | Hip: right plane | — |
| 8 | Hip: left plane | — |
| 9 | Flat roof top: u = x, v = z − zc, inside the parapet | — |

**Bounds on hip roofs.** Each plane is a trapezoid or triangle. At slope distance v, the half-width is `halfEave − v·cos(pitch)`.

**Curved surfaces.** On the cylinder, cone and dome, a piece's frame comes from the local tangent and the normal at (u, v).

### 3.3 Pieces

Pieces are stored as `[kind, surface, u, v, rot, colour, extra?]`.
- u and v are integers in eighths of a metre.
- `rot` is 0–7, in steps of 45°.
- `colour` indexes the 16-colour CANDY palette.
- `extra` is a size, a variant or a line length.

**Kind ids are append-only and never change**, the same rule as spot ids.

| id | Kind | Sugar | Surfaces | Mount | `extra` | Cap | On the lane |
|---|---|---|---|---|---|---|---|
| 0 | Door | 0 | Walls | Flush, v fixed at 0 | Variant: arched, plank, round | 2 | Merged into the shell |
| 1 | Window | 1 | Walls and gables | Flush. Glowing pane | Variant: square, arched, round, bay | 12 | Merged into the shell (pane in the glow mesh) |
| 2 | Chimney | 2 | Roof planes, flat top | Upright. Its base sinks into the slope | Variant: brick, striped, stone | 2 | Merged into the shell, plus smoke puffs |
| 3 | Gumdrop | 1 | Any | Flush (upright on the board and top) | Size S/M/L (0.25 / 0.35 / 0.5 m) | — | Instanced |
| 4 | Peppermint | 1 | Walls, roof, board | Flush (flat on the board) | — | — | Instanced |
| 5 | Candy cane | 1 | Walls, roof (flush); board (upright, stuck in the snow) | Both | — | — | Instanced |
| 6 | Lollipop | 2 | Board, flat top | Upright | Size S/L (1.2 / 1.9 m) | — | Instanced |
| 7 | Piping line | 1 per started metre | Walls, roof, board | Line of icing beads | Length 1–16 quarter-metres | — | Merged into the shell |
| 8 | Licorice line | 1 per started metre | Walls, roof, board | Rope line | Length 1–16 | — | Merged into the shell |
| 9 | Sprinkles | 1 | Any | Flush patch of 14 sprinkles. Fixed rainbow; colour ignored | — | — | Instanced |
| 10 | Candy hearts | 1 | Walls, roof, board | Flush | — | — | Instanced |
| 11 | Candy buttons | 1 | Walls, roof | Flush row of 3; `rot` sets the direction | — | — | Instanced |
| 12 | Gingerbread friend | 2 | Board, top (upright); walls (flush, like a stuck-on cookie) | Both | — | — | Instanced |
| 13 | Snowdrift | 1 | Board, roof, top | Flush soft mound (colour tints the frosting) | Size S/M/L | — | Instanced |
| 14 | Little tree | 2 | Board, top | Upright frosted cone tree | Size S/L (1.2 / 2.0 m) | — | Instanced |
| 15 | Wreath | 1 | Walls | Flush; colour is the bow | — | — | Instanced |
| 16 | Candy lamp | 2 | Board, top | Upright. Cane post and glowing bulb | — | — | Instanced (solid + glow) |
| 17 | Snowman | 2 | Board, top | Upright marshmallow snowman; colour is the scarf | — | — | Instanced |

### 3.4 Placement rules (`canPlace`)

`canPlace` returns `{ ok: true }` or `{ ok: false, reason }`, where the reason is one of the copy strings in §7.

1. The surface exists for this shell and the kind allows that surface.
2. The piece's footprint radius lies fully inside the surface bounds, more than 0.08 m from the edges.
   - Chimneys need 0.35 m from the roof edges.
   - Board pieces need 0.1 m from the board rim.
3. Doors sit at v = 0 and must fit under the wall top (1.0 × 1.9 m).
   - Windows sit with v ≥ 0.3 m and must fit inside the wall or gable.
4. Openings (doors, windows) cannot overlap one another: rectangle test in (u, v) with a 0.1 m margin. Candies may overlap anything.
5. Upright board pieces must lie outside the house footprint plus 0.15 m.
6. No two pieces of the same kind closer than 0.12 m (stops z-fighting stacks).
7. Total sugar ≤ 120, pieces ≤ 140, and the per-kind caps (doors 2, windows 12, chimneys 2).

### 3.5 Snapping, picking, camera

**Picking.**
- Transform the screen ray into house space: the inverse of the turntable matrix, including the 1/12 scale.
- Intersect the analytic surfaces: planes, a cylinder, a cone, an ellipsoid.
- Then test pieces as bounding spheres, `radius[kind] × size`.
- The nearest *t* wins. Pieces sit on surfaces, so they win ties.
- This costs about 10 surfaces plus at most 140 spheres per pointer move, with no three.js raycast and no per-frame work.

**Snapping.**
- u and v snap to 0.25 m; hold Alt for 0.125 m.
- Doors snap to v = 0. Windows snap their bottom edge to the grid.
- Lines snap their direction to 8 angles and their length to 0.25 m.

**Camera.** The turntable rotates; the camera stays on the builder's side.

| Setting | Value |
|---|---|
| Spin rate | 0.0065 rad/px |
| Inertia | Decays at e^(−4t). Reduced motion: none |
| Tilt | 8°–70°, default 28°, at 0.004 rad/px |
| Distance from the target | 0.55–1.8 m in world units (6.6–21.6 m at house scale), default 1.05 m |
| Zoom curve | Exponential, `dist *= 1.0012^deltaY` |
| Target | Model centre, at mid-height of the shell |
| FOV | 40° |
| Idle spin | After 20 s with nothing selected, eases into 0.08 rad/s until the next input. Off under reduced motion |

### 3.6 Editing, undo/redo and drafts

**Operations.** All edits are one of:
- `add`
- `remove`
- `set`: move, rotate or recolour
- `shell`: a shell change, plus the pieces it removed, with their indices
- `replace`: start over, a starter, or loading a draft

**Undo and redo.** Both stacks hold up to 200 operations. A move is one `set`, committed on release.

**Shell changes** (size, storeys, roof, plan, turn the roof) run `remapPieces`:
- A piece still inside the new bounds keeps its (u, v). Wall and roof u are centre-origin, so centred pieces survive shrinking.
- A piece within 0.25 m of the new bounds is clamped.
- Any other piece is removed. The whole change is one undoable `shell` operation.
- Toast: "4 pieces didn't fit, so they came off. Undo puts them back."

**Recolouring.** With a piece selected, a tray swatch recolours it as one undoable `set`. With nothing selected, it sets the colour for new pieces.

**Start over** replaces the house with the plain cottage starter (undoable).

**Starters** sit in the House tab, each costing 6 sugar or less:
- *Cottage*: rect 3.5×3.0, gable, drips
- *Tower*: round 3.0, two storeys, cone, scallops
- *Chalet*: rect 3.5×3.5, steep, roof turned, timber

**Autosave.**
- The draft goes to `localStorage['codemas:gb:draft:<uid>']` 500 ms after the last change, holding `{house, baseRev}`.
- On entry, if a draft differs from the baked house, the player gets a choice: keep editing it, or use the baked house.

### 3.7 Saving and identity

**One house per player**, keyed by the user id. It is editable forever, and each Bake replaces it.
- Each Bake increments `rev`; `created_at` never changes.
- So editing never re-features a house in "Newest", which means re-baking can't be used to spam the lane.

**The Bake flow.**
- `parseHouse(serialize(h))` runs as a round-trip check.
- Then `houseNameProblem(name)`, then `api.save`.
- On success:
  - store the baked hash
  - broadcast a `gb` event
  - rebuild plot 1 locally
  - toast

**Limits.**
- Server: at most 1 Bake per 10 s and 60 per day per player.
- Client: Bake is disabled for 10 s after a success, and the button reads *Baked* until the next change.

**Leaving mid-save is allowed.** The request finishes in the background and its toast still shows.

**Two tabs, one account:** the last Bake wins. Drafts are per device and per account.

### 3.8 The lane: which houses, when

Ten plots in a fixed order: R1, L1, R2, L2, … R5, L5. See §4 for positions.

| Plot | Holds |
|---|---|
| R1 (nearest the tent) | **Your own house**, if you've baked one: local to you, hidden-but-yours included. Otherwise the next house in the list |
| Next 4 | **Most loved**: hearts ≥ 1, ordered by hearts descending then oldest first |
| Next 3 | **Newest**, by `created_at` |
| Rest | **Spotlight**: rotates hourly, ordered by `md5(user_id ‖ yyyymmddhh)` on the server and FNV-1a(owner ‖ hour) locally |

**Selection rules.**
- The server returns up to 11 rows (4 loved, 3 new, 4 spotlight), de-duplicated, with no hidden houses. The spare row lets plot R1 be yours without leaving a hole.
- The client composes 10 plots. Missing plots are filled from the demo set in a fixed order.

**When the lane refreshes.**
- On the first approach: within 250 m of the bakery, once the lane chunk has loaded.
- At every hour boundary of `now()`.
- On a `gb` broadcast, debounced 30 s.
- After your own Bake, immediately and locally.

**Swapping a plot.**
- A plot never swaps while you are within 9 m of it. The swap waits until you walk away.
- The old house sinks into a puff of icing sugar (0.4 s) and the new one rises (0.6 s, overshooting 1.04). Under reduced motion the swap is instant.

**Under `?shot=1`** the lane always uses the demo set, so headless shots are deterministic.

### 3.9 Hearts, reports and moderation

**Hearts.**
- One per player per house, and a player can take theirs back. Not allowed on your own house.
- On demo houses: local-only in local mode. In Supabase mode demo houses show no hearts at all.
- The server allows 30 heart toggles a minute.
- The UI updates optimistically and rolls back on error.

**Reports.**
- Found in gallery detail → *Report…*.
- Reasons: name, design, other.
- One report per player per house, with a server limit of 10 reports a day.
- At **3 distinct reporters** the house becomes `hidden`:
  - It drops out of the lane and the gallery for everyone but its owner.
  - The owner sees a note in build mode and the gallery.
  - It stays hidden until an admin clears it in the dashboard: `hidden = false`, and delete its reports.
  - Editing a hidden house does not unhide it.

**Names.**
- 1–32 characters after trimming and collapsing spaces.
- Allowed: letters, digits, spaces and `' - . , ! & ?`.
- Not allowed: links, `@`, emoji.
- The client runs `houseNameProblem()`:
  - the obscenity matcher, on the raw name and on a version with spaces and punctuation removed
  - a URL check
- The server is the real enforcement. A trigger reuses `normalize_handle` and `banned_terms`, exactly like usernames, plus a link regex.
- Generated suggestions are `{Adjective} {Noun}` from 20 × 20 curated words. A unit test checks that all 400 pass both filters.

**Designs.** Grid snapping, the sugar cap, 4 m lines and only 8 line directions limit expressiveness. Reports, auto-hide and the admin flag are the backstop (§13).

### 3.10 Tuning constants (`format.ts` / `tuning.ts`)

```ts
export const LIMITS = { pieces: 140, sugar: 120, bytes: 8192, doors: 2, windows: 12, chimneys: 2, name: 32 } as const
export const GRID = 0.25, FINE = 0.125, UNIT = 0.125           // u, v stored in UNITs
export const BOARD = 7.0, HOUSE_Z = -0.5, OVERHANG = 0.25
export const WALL_H = [0, 2.4, 4.4] as const
export const PITCH = { gable: 40, steep: 58, hip: 35, cone: 55 } as const // degrees
export const DUP_R = 0.12, UNDO_MAX = 200, AUTOSAVE_MS = 500
export const MODEL_SCALE = 1 / 12, SHOWCASE_SCALE = 1 / 10
export const CAM = { dist: [0.55, 1.8], dist0: 1.05, tilt: [8, 70], tilt0: 28, fov: 40, spin: 0.0065, tiltRate: 0.004, inertia: 4, idleAfter: 20, idleSpin: 0.08 }
export const LANE = { plots: 10, swapGuard: 9, decoLod1: 45, decoHide: 90, laneHide: 170, plateHide: 40, refreshDebounce: 30_000 }
export const BAKE_COOLDOWN = 10_000, HEART_RATE = 30, REPORT_HIDE = 3
```

---

## 4. Layout

The tent sits in the bakery's front-right yard. The lane flanks the spoke path from the gateway candies out to the junction with the village lane.

Nudge these positions ±1 m to fit the builders' final art. All of them avoid the existing hiding spots, which sit inside the hall.

### 4.1 Decorating Tent (POI-local)

| Element | Position | Notes |
|---|---|---|
| Footprint | x 12.6–18.2, z 12.4–22.2 (centre 15.4, 17.3; world −263.2, −169.7) | Long axis along z. Canopy peak 3.7 m, eaves 2.5 m, scalloped valance, 6 cane poles |
| Open sides | −X (toward the fountain and hall) and +Z (toward the path) | Striped curtains, tied back, on +X and −Z |
| Work table | x 13.6–14.8, z 13.0–20.4, top at 0.92 m | Gingerbread planks, icing drips |
| Turntables (stations 1–4) | (14.2, 13.9), (14.2, 15.8), (14.2, 17.7), (14.2, 19.6) | Disc 0.66 m. The model sits on it at 1:12 (board 0.58 m) |
| Stand spots | (15.7, z_i), facing −X | Interactable radius 1.4 m. The build camera looks across the turntable at the plaza and hall |
| Pantry shelves | Along x 17.6, z 13–20 | Candy jars, cane bundles, piping bags (static art) |
| Gallery lectern | (17.0, 21.3), facing the aisle | Large open book. Interactable radius 1.6 m |
| Showcase cake stand | (14.2, 21.5) | Three tiers, 0.95 m. The model at 1:10 (board 0.7 m). Visible from the path |
| Walk-in | From the path at z ≈ 24, or from the plaza through the new side gate (§4.4), into the aisle x 14.8–18.2 | |

**Idle turntables** hold a flat "wall kit": unbaked gingerbread panels and a bowl of gumdrops, as static art.

**Occupied turntables** show the builder's house: yours in build mode, or remote builders' baked houses.

**The showcase** shows the gallery selection while you browse. Otherwise it shows your house, or else the most loved house on the lane.

### 4.2 Gingerbread Lane plots

| Item | Value |
|---|---|
| Plot board centres | x = ±8.0; z = 41.6, 49.2, 56.8, 64.4, 72.0 (pitch 7.6 m; boards 7.0 m) |
| Boards span | Laterally ±4.5 to ±11.5. The path is ±2.6, gumdrop borders sit at ±3.05–3.3, path lamps at ±3.9 |
| Facing | Every house front faces the path: left plots face +X, right plots face −X. The house sits 0.5 m back on its board |
| Plot order | R1 (8, 41.6), L1 (−8, 41.6), R2, L2, R3, L3, R4, L4, R5 (8, 72.0), L5 (−8, 72.0) |
| Name plates | At the path edge of each board, lateral ±4.9, angled 20° toward the tree. Right plates at z_c + 2.3, left plates at z_c − 2.3, which keeps them clear of the path lamps at (3.9, 71) and (−3.9, 50) |
| Board height | y = max of ground height over 9 samples + 0.03. A frosting skirt drops to (min − 0.25). Autostep (0.7 m) lets players walk up |
| Gateposts | (±4.4, 77.5): candy-striped pillars with lanterns (glow). The left one carries the *Gingerbread Lane* sign |
| Tent signpost | (4.4, 37.0): a cookie arrow, *Decorating Tent* |
| World check | Lane near end r 292, far end r 252.5. R1 is at world (−245.8, −151.1). L5 is at world (−227.4, −122.1) |
| Clearances | R5's outer corner is 2.2 m from the village fence (R 25.5 round the village centre (36.8, 86.8)). Left boards end 5.5 m before the river valley edge (lateral 17). The gateway candies (7.5, 33.5) and (−7.5, 32) are at least 4 m from the first boards. The village lane meets the path at z ≈ 84, beyond the gateposts |

### 4.3 Colliders

- **Tent** (static, built once): 6 pole cylinders, a table box, a shelf box, a lectern box, a stand cylinder.
- **Lane**, rebuilt on swaps as one `StaticColliders`:
  - per house: a box (`w/2 + 0.1`, height, `d/2 + 0.1`) or a cylinder for round plans
  - a board box
  - upright yard pieces at least 1 m tall: cylinder r 0.22, at most 12 per house, largest first
  - plate posts: cylinder r 0.12
  - gateposts: cylinder r 0.3
- Low candies have no collider.

### 4.4 Changes needed in sector and POI files

The POI is mid-edit by its builder; these are small, explicit asks.

**`bakery/poi.ts`**
- Move the BIG lollipop `['lolly', 16.5, 21.0, 1.2, '#9b6bff']` out of the tent, to about (21.5, 25.0). Its collider follows automatically.
- Add two rectangles to `clear()`:
  - `x 11.6–19.2, z 11.4–23.4` (the tent)
  - `4.0 < |x| < 12.2 && z > 37.5` (the lane)
- Trim `FENCE_ARCS[2]` from [−20°, 72°] to [−20°, 38°]. This opens a side gate from the plaza to the tent; the fence colliders follow.

**`bakery/layout.ts`**
- Before the "ring of canes, lollipops and gumdrops" loop, `keep()` the 10 plot discs, r 5.4, in world coordinates. Import `LANE_PLOTS_WORLD` from `features/gingerbread/plots.ts`, a pure module with no three.js, so there is one source of truth. `freeKeep()` and `free()` then skip them.
- Optional: skip path sprinkles with |lat| > 4.3 for 252 ≤ r ≤ 294 (they'd be hidden under the boards anyway).

**`biomes/bakery.ts`**
- In `pinesAt()`, return 0 when `248 < r < 296 && |sin(off)·r| < 14`. Beyond 66 m from the POI, `blocked()` no longer protects the outer plots.

**`places/Bakery.tsx`**
- Mount the lazy feature (§10). Spots, Text and the light stay unchanged.

Path lamps and gumdrop borders stay; they frame the lane.

**Hiding spots.** No new spots are added. Player houses change, so they must never be hiding spots. If a puzzle author ever wants one here, the tent's pantry shelf at about (17.4, 1.2, 16.0) is stable static art.

---

## 5. Art

Storybook winter at golden hour, the same family as Sugarplum Hollow: vertex colours, soft glow and bloom, and no textures except the plate atlas. All designs are original and generic: gingerbread cottages, candy and cookie figures, with no recognisable characters or brands.

### Palettes (in `format.ts`)

Hexes echo the bakery's `COL`/`PAL`.

- **CANDY (16)**, piece colours and icing:

  | # | Name | Hex |
  |---|---|---|
  | 0 | Cherry | `#e8344e` |
  | 1 | Bubblegum | `#ff6fa8` |
  | 2 | Raspberry | `#ff4f86` |
  | 3 | Tangerine | `#ff8a2a` |
  | 4 | Lemon | `#ffd23f` |
  | 5 | Apple | `#7be07b` |
  | 6 | Spearmint | `#2fb36a` |
  | 7 | Wintergreen | `#3fc6b8` |
  | 8 | Blue raspberry | `#5cc8ff` |
  | 9 | Blueberry | `#2f9be0` |
  | 10 | Lavender | `#b98cff` |
  | 11 | Grape | `#9b6bff` |
  | 12 | Icing white | `#fff6f8` |
  | 13 | Vanilla | `#ffe7c2` |
  | 14 | Chocolate | `#6b3a24` |
  | 15 | Licorice | `#2a1d22` |

- **GINGER (6)**, walls: Gingerbread `#c8803e`, Molasses `#a3602b`, Honey `#e0a45e`, Cocoa `#7a4528`, Shortbread `#f0dcb4`, Strawberry wafer `#eba2b0`.
- **ROOF (8)**: Gingerbread `#b9733a`, Cocoa `#6e3d25`, Icing `#fff6f8`, Pink frosting `#ffb3cf`, Mint frosting `#b8f0d8`, Lilac frosting `#d9b8ff`, Caramel `#d99a4e`, Licorice red `#c22a3a`.
- **BOARD (4)**: Snow frosting `#fff6f8`, Mint `#c9f2df`, Pink `#ffd6e4`, Chocolate `#5a321f`.

### Materials

No new shader programs, except one tiny thumbnail shader (§11). The feature reuses `sectors/bakery/mats.ts`:
- **`plain()`** for shells: vertex colours with no forced icing. The bakery's `frost()` would ice every slope under about 49° and hide the player's roof colour.
- **`candy()`** for candy pieces: glossy, a sugar dusting only on flat tops, glints up close.
- **`glowMaterial()`** from `scatter.tsx` for window panes, bulbs, lamps and lanterns.
- **`puff()`** for chimney smoke.

The bakery's magenta accent trick (vertices with g = 0 and b > 0 take `instanceColor`) already works under `USE_INSTANCING_COLOR`. So instanced pieces are authored with magenta wherever the player's colour goes:
- cane stripes, a lollipop swirl, a window frame, a wreath bow, a snowman's scarf, buttons

In merged shells, the colour is baked into the vertices at build time.

### Shells (procedural, `shell.ts`)

**Hand-made feel.** Walls are slightly bowed, and roof edges and drip lengths vary. Both come from deterministic noise seeded by `hash(owner)`, so no two houses are perfectly straight and a house looks identical everywhere.

**Baked look.** Gingerbread vertices are darker at edges and bases and lighter mid-panel (±12%).

**Patterns, roofs and trims.**
- Wall patterns are thin raised geometry in icing colour, since vertex colours can't draw crisp lines:
  - `bricks`: piped outlines
  - `timber`: dark gingerbread beams
  - `dots`: little domes
- Roof patterns:
  - `shingles`: scalloped wafer rows
  - `wafers`: a grid of tiles with grooves
  - `buttons`: rows of 0.14 m candy buttons in two alternating CANDY colours
- Icing trims:
  - `drips`: teardrop chains along every eave and the board rim
  - `scallops`: half-disc rows
  - `beads`: piped bead lines along eaves and corners

**Snow** is soft frosting, never blue-white:
- light: rounded caps
- deep: roof blankets that hug the planes, with soft rolled edges and short icicle drips

**Fairy lights.** Glowing octahedra in 5 alternating CANDY colours, with a thin licorice wire.

**Board.** A thick cake board with a frosting edge in the trim style, a frosting skirt on the lane, and 6–10 sugar crumbs.

### Pieces (`pieces.ts`)

- Built once from the bakery helpers `gumdropGeo`, `caneGeo`, `swirlDisc`, `mintBall`, `lathe` and `paintFaces`.
- Two detail levels: LOD0 within 45 m, and LOD1 at about 35% of the triangles.
- Windows:
  - a frame with a cross mullion (accent colour)
  - a sill with a drip of icing
  - an inset pane in warm `#ffcf8a` × 2.2 on the glow mesh, so bloom picks it up
- Doors: chocolate planks with grooves, a gumdrop knob and an accent frame.
- The gingerbread friend and the snowman are simple, original cookie and marshmallow figures with dot faces.

### Tent and lane dressing

- **Canopy**: cream `#fff2e0` and bubblegum `#ffb3cf` stripes, a scalloped valance with a cherry edge, and cane poles.
- **String lights**: glow bulbs, 3 sagging catenaries.
- **Pantry**: jars as low-poly glass-tinted cylinders, opaque with highlight bands.
- **Lane**: cane gateposts, lantern glow and cookie signs.
- **Name plates**: rounded gingerbread cookies with an icing border on cane posts. The text is on the atlas quad (below).
- **Shadows**: none from the tent, so the canopy never darkens the table. The sun lights the model directly, which is physically wrong but looks right. Lane shells cast shadows; candies and pieces don't.
- **Lights**: none added. The bakery's single point light stays at the hall; the tent and lane glow through emissive and bloom only.

### Name-plate atlas (`plates.ts`)

- **Canvas**: one 1024×768 canvas holding 12 cells of 512×128 (10 plates plus 2 signs). It is drawn with Canvas 2D into a `CanvasTexture` (mipmaps, anisotropy 4) and shown on instanced quads with a per-instance UV rect, in one draw.
- **Fonts**: the project's own local woff files from `src/world/fonts.ts`, loaded through the FontFace API under private family names, so the plates work offline and in headless shots:
  - `/fonts/newsreader-latin-600-normal.woff` for the house name: 44 px, up to 2 lines, then ellipsis
  - `/fonts/inter-latin-500-normal.woff` for "by username": 26 px
  - `inter-latin-600` for the heart count: 26 px, with a drawn heart path rather than an emoji glyph
- **Colours**: text in dark chocolate `#4a2414` on cream `#fff4e2`.
- **Font loading**: redraw a cell when its font finishes loading. Until then, fall back to Georgia and system-ui.
- **Distance**: plates fade out beyond 40 m.

---

## 6. Multiplayer

### 6.1 Presence (via the framework)

**While building**, `PlayerState.activity = { id: 'gingerbread-build', s: station, o: ownerUserId, r: bakedRev }`. `o` is explicit because local-mode player ids are suffixed per tab.

**Remote builder avatars.**
- They stand where they really are: entering build mode moves the player to the stand spot.
- They show a *Decorating* badge drawn from the framework's sprite atlas, not drei `Text`.
- Their turntable shows `api.get(o)` at revision `r`, cached by `owner:rev`, at 1:12.
- With no baked house it shows the flat wall kit.

**In the gallery**, presence is `{ id: 'gingerbread-gallery' }` and the badge reads *Browsing houses*.

**Live building is phase 2** (behind an owner question). It would mean broadcasting the draft, at most 8 KB every 4 s while dirty, to players within 40 m of the tent. The cost is realtime quota.

### 6.2 Events

- On a successful Bake, the client calls `sendActivityEvent('gb', { o: owner, r: rev })`.
  - Supabase: a broadcast on the existing `world` channel.
  - Local: a message on the `codemas-world` BroadcastChannel.
- Receivers drop that owner's cached body.
  - If the player is within 250 m of the bakery or the gallery is open, the lane and gallery refetch, debounced 30 s.
  - A remote turntable showing that owner refetches at once.
- There is no `postgres_changes` subscription and no table publication.

### 6.3 Supabase schema

Append this section to `supabase/migrations/0001_init.sql`, which has never been applied. All tables have RLS enabled with **no policies**: nothing is readable or writable from the API directly, and every path goes through the RPCs. This follows the `answers` and `attempts` pattern.

```sql
-- ---------------------------------------------------------------------------
-- Gingerbread houses (the Decorating Tent at the bakery, sector 10)
-- ---------------------------------------------------------------------------
-- One house per player as compact JSON (src/features/gingerbread/format.ts). Read and written only
-- through the security-definer RPCs below. The name lives in its own column (the body never holds it).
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
create index gingerbread_houses_new   on public.gingerbread_houses (created_at desc) where not hidden;
create index gingerbread_houses_loved on public.gingerbread_houses (hearts desc, created_at) where not hidden;
alter table public.gingerbread_houses enable row level security; -- no policies: RPCs only

create table public.gingerbread_hearts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  house   uuid not null references public.gingerbread_houses (user_id) on delete cascade,
  at      timestamptz not null default now(),
  primary key (user_id, house),
  check (user_id <> house)
);
create index gingerbread_hearts_house on public.gingerbread_hearts (house);
alter table public.gingerbread_hearts enable row level security;

create table public.gingerbread_reports (
  user_id uuid not null references public.profiles (id) on delete cascade,
  house   uuid not null references public.gingerbread_houses (user_id) on delete cascade,
  reason  text not null check (reason in ('name', 'design', 'other')),
  rev     int not null,
  at      timestamptz not null default now(),
  primary key (user_id, house)
);
alter table public.gingerbread_reports enable row level security;

-- Rate limits for bakes, hearts and reports (like attempts: only visible in the dashboard).
create table public.gingerbread_log (
  id      bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind    text not null check (kind in ('bake', 'heart', 'report')),
  at      timestamptz not null default now()
);
create index gingerbread_log_recent on public.gingerbread_log (user_id, kind, at desc);
alter table public.gingerbread_log enable row level security;

-- House names get the username check (leetspeak and punctuation folded by normalize_handle), plus no links.
create or replace function public.enforce_clean_house_name() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n text := normalize_handle(new.name);
  squeezed text := regexp_replace(normalize_handle(new.name), '(.)\1+', '\1', 'g');
begin
  new.name := btrim(regexp_replace(new.name, '\s+', ' ', 'g'));
  if new.name ~* '(https?:|www\.|\.(com|net|org|io|gg|xyz)\M|@)'
     or exists (select 1 from banned_terms where n like '%' || term || '%' or squeezed like '%' || term || '%') then
    raise exception 'NAME_NOT_ALLOWED' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger gingerbread_clean_name
  before insert or update of name on public.gingerbread_houses
  for each row execute function public.enforce_clean_house_name();

-- Mirrors parseHouse()/sugarOf() in format.ts (a unit test keeps COST and the limits in step).
-- Pieces are [kind, surface, u, v, rot, colour(, extra)], all small integers.
create or replace function public.gingerbread_valid(b jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  cost constant int[] := array[0,1,2,1,1,1,2,0,0,1,1,1,2,1,2,1,2,2]; -- by kind id; 7, 8 are lines (per metre)
  e jsonb; k int; sugar int := 0; doors int := 0; windows int := 0; chimneys int := 0;
begin
  if jsonb_typeof(b) is distinct from 'object' or b->>'v' is distinct from '1'
     or jsonb_typeof(b->'shell') is distinct from 'object' or jsonb_typeof(b->'pieces') is distinct from 'array'
     or octet_length(b::text) > 8192 or jsonb_array_length(b->'pieces') > 140
     or exists (select 1 from jsonb_object_keys(b) key where key not in ('v', 'shell', 'pieces', 'name'))
     or exists (select 1 from jsonb_each(b->'shell') s
                where s.key not in ('plan','w','d','st','roof','gf','wall','wp','rt','rp','ic','icc','snow','board','bc','lights')
                   or jsonb_typeof(s.value) not in ('string', 'number') or length(s.value::text) > 12) then
    return false;
  end if;
  for e in select value from jsonb_array_elements(b->'pieces') loop
    if jsonb_typeof(e) <> 'array' or jsonb_array_length(e) not between 6 and 7
       or exists (select 1 from jsonb_array_elements_text(e) x where x !~ '^-?[0-9]{1,3}$') then
      return false;
    end if;
    k := (e->>0)::int;
    if k not between 0 and array_length(cost, 1) - 1 or (e->>1)::int not between 0 and 9
       or (e->>2)::int not between -64 and 96 or (e->>3)::int not between -64 and 96
       or (e->>4)::int not between 0 and 7 or (e->>5)::int not between 0 and 15
       or coalesce((e->>6)::int, 0) not between 0 and 16 then
      return false;
    end if;
    sugar := sugar + case when k in (7, 8) then (coalesce((e->>6)::int, 4) + 3) / 4 else cost[k + 1] end;
    doors := doors + (k = 0)::int; windows := windows + (k = 1)::int; chimneys := chimneys + (k = 2)::int;
  end loop;
  return sugar <= 120 and doors <= 2 and windows <= 12 and chimneys <= 2;
end $$;

-- Bake (create or replace) the caller's house.
create or replace function public.save_gingerbread(p_name text, p_body jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r public.gingerbread_houses;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not exists (select 1 from profiles where id = uid) then raise exception 'NO_PROFILE'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 32 then raise exception 'BAD_NAME'; end if;
  if not gingerbread_valid(p_body) then raise exception 'BAD_HOUSE'; end if;
  if exists (select 1 from gingerbread_log where user_id = uid and kind = 'bake' and at > now() - interval '10 seconds')
     or (select count(*) from gingerbread_log where user_id = uid and kind = 'bake' and at > now() - interval '1 day') >= 60 then
    raise exception 'RATE_LIMITED';
  end if;
  insert into gingerbread_log (user_id, kind) values (uid, 'bake');
  insert into gingerbread_houses as h (user_id, name, body)
  values (uid, p_name, p_body - 'name')
  on conflict (user_id) do update set name = excluded.name, body = excluded.body, rev = h.rev + 1, updated_at = now()
  returning * into r;
  return jsonb_build_object('rev', r.rev, 'created_at', r.created_at, 'hidden', r.hidden);
end $$;

create or replace function public.delete_gingerbread() returns void
language sql security definer set search_path = public as $$
  delete from gingerbread_houses where user_id = auth.uid()
$$;

-- The gallery: newest, most loved, or the caller's hearts; optional search on house name or baker.
create or replace function public.gingerbread_gallery(p_sort text default 'new', p_query text default null,
                                                      p_limit int default 24, p_offset int default 0)
returns table (user_id uuid, username text, name text, hearts int, rev int, created_at timestamptz,
               body jsonb, mine boolean, hearted boolean, hidden boolean, total bigint)
language sql stable security definer set search_path = public as $$
  with q as (select nullif(lower(btrim(left(coalesce(p_query, ''), 40))), '') as s)
  select h.user_id, p.username::text, h.name, h.hearts, h.rev, h.created_at, h.body,
         h.user_id = auth.uid(),
         exists (select 1 from gingerbread_hearts g where g.user_id = auth.uid() and g.house = h.user_id),
         h.hidden,
         count(*) over ()
  from gingerbread_houses h join profiles p on p.id = h.user_id cross join q
  where (not h.hidden or h.user_id = auth.uid())
    and (p_sort <> 'hearted' or exists (select 1 from gingerbread_hearts g where g.user_id = auth.uid() and g.house = h.user_id))
    and (q.s is null or strpos(lower(h.name), q.s) > 0 or strpos(lower(p.username::text), q.s) > 0)
  order by (case when p_sort = 'loved' then h.hearts end) desc nulls last, h.created_at desc
  limit least(greatest(coalesce(p_limit, 24), 1), 48) offset greatest(coalesce(p_offset, 0), 0)
$$;

-- One house (a remote builder's turntable, a deep link).
create or replace function public.gingerbread_house(p_user uuid)
returns table (user_id uuid, username text, name text, hearts int, rev int, created_at timestamptz,
               body jsonb, mine boolean, hearted boolean, hidden boolean)
language sql stable security definer set search_path = public as $$
  select h.user_id, p.username::text, h.name, h.hearts, h.rev, h.created_at, h.body, h.user_id = auth.uid(),
         exists (select 1 from gingerbread_hearts g where g.user_id = auth.uid() and g.house = h.user_id), h.hidden
  from gingerbread_houses h join profiles p on p.id = h.user_id
  where h.user_id = p_user and (not h.hidden or h.user_id = auth.uid())
$$;

-- Gingerbread Lane right now: 4 most loved, 3 newest, 4 hourly spotlights (one spare, so a client can put
-- its own house on the first plot and still fill the rest).
create or replace function public.gingerbread_lane()
returns table (user_id uuid, username text, name text, hearts int, rev int, created_at timestamptz,
               body jsonb, hearted boolean, reason text)
language sql stable security definer set search_path = public as $$
  with v as (
    select h.user_id, p.username::text as uname, h.name, h.hearts, h.rev, h.created_at, h.body,
           md5(h.user_id::text || to_char(date_trunc('hour', now()), 'YYYYMMDDHH24')) as spin
    from gingerbread_houses h join profiles p on p.id = h.user_id
    where not h.hidden
  ),
  loved  as (select v.*, 'loved'::text as reason, 1 as grp from v where hearts > 0 order by hearts desc, created_at limit 4),
  newest as (select v.*, 'new'::text, 2 from v where v.user_id not in (select user_id from loved)
             order by created_at desc limit 3),
  spot   as (select v.*, 'spotlight'::text, 3 from v
             where v.user_id not in (select user_id from loved union all select user_id from newest)
             order by spin limit 4),
  picked as (select * from loved union all select * from newest union all select * from spot)
  select user_id, uname, name, hearts, rev, created_at, body,
         exists (select 1 from gingerbread_hearts g where g.user_id = auth.uid() and g.house = picked.user_id),
         reason
  from picked order by grp
$$;

create or replace function public.heart_gingerbread(p_house uuid, p_on boolean) returns int
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if p_house = uid then raise exception 'OWN_HOUSE'; end if;
  if (select count(*) from gingerbread_log where user_id = uid and kind = 'heart' and at > now() - interval '1 minute') >= 30 then
    raise exception 'RATE_LIMITED';
  end if;
  insert into gingerbread_log (user_id, kind) values (uid, 'heart');
  if p_on then
    insert into gingerbread_hearts (user_id, house)
    select uid, p_house where exists (select 1 from gingerbread_houses where user_id = p_house and not hidden)
    on conflict do nothing;
  else
    delete from gingerbread_hearts where user_id = uid and house = p_house;
  end if;
  update gingerbread_houses set hearts = (select count(*) from gingerbread_hearts where house = p_house)
  where user_id = p_house returning hearts into n;           -- recount: self-healing, no trigger drift
  return coalesce(n, 0);
end $$;

-- Three different reporters hide a house until an admin looks (dashboard: set hidden = false, delete its reports).
create or replace function public.report_gingerbread(p_house uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if p_house = uid then raise exception 'OWN_HOUSE'; end if;
  if (select count(*) from gingerbread_log where user_id = uid and kind = 'report' and at > now() - interval '1 day') >= 10 then
    raise exception 'RATE_LIMITED';
  end if;
  insert into gingerbread_log (user_id, kind) values (uid, 'report');
  insert into gingerbread_reports (user_id, house, reason, rev)
  select uid, p_house, p_reason, h.rev from gingerbread_houses h where h.user_id = p_house
  on conflict do nothing;
  select count(*) into n from gingerbread_reports where house = p_house;
  update gingerbread_houses set reports = n, hidden = hidden or n >= 3 where user_id = p_house;
end $$;

revoke execute on function public.save_gingerbread(text, jsonb)                 from public, anon;
revoke execute on function public.delete_gingerbread()                          from public, anon;
revoke execute on function public.gingerbread_gallery(text, text, int, int)     from public, anon;
revoke execute on function public.gingerbread_house(uuid)                       from public, anon;
revoke execute on function public.gingerbread_lane()                            from public, anon;
revoke execute on function public.heart_gingerbread(uuid, boolean)              from public, anon;
revoke execute on function public.report_gingerbread(uuid, text)                from public, anon;
revoke execute on function public.gingerbread_valid(jsonb)                      from public, anon, authenticated;
grant  execute on function public.save_gingerbread(text, jsonb), public.delete_gingerbread(),
       public.gingerbread_gallery(text, text, int, int), public.gingerbread_house(uuid), public.gingerbread_lane(),
       public.heart_gingerbread(uuid, boolean), public.report_gingerbread(uuid, text) to authenticated;
```

**Notes.**
- **`revoke … from public, anon`.** Postgres grants EXECUTE on new functions to PUBLIC by default, so the file's existing `revoke … from anon` lines don't actually stop anon. That should be fixed throughout the file while it is still unapplied (§13).
- **Error codes for `friendlyError`.** Add `NAME_NOT_ALLOWED`, `BAD_NAME`, `BAD_HOUSE` and `OWN_HOUSE` to its known list. `RATE_LIMITED`, `NOT_SIGNED_IN` and `NO_PROFILE` are already there.
- **Scale.** At hundreds of houses, `strpos` search and the window `count(*)` are cheap, so no `pg_trgm` is needed.

### 6.4 Local demo backend (what production runs today)

`localGingerbread(read, write, user, profileOf)` uses the local backend's `read`/`write` helpers, which already prefix `codemas:`.

| Key | Holds |
|---|---|
| `gb:pool` | `Record<uid, { username, name, body, rev, created_at, updated_at, hidden, reports: uid[] }>`: every account baked in this browser, so `?as=alice` and `?as=bob` in two tabs see each other's houses |
| `gb:hearts:<uid>` | Owner ids the account has hearted (real and demo) |
| `gb:draft:<uid>` | The editor draft (both backends; device-local by design) |

**Demo houses** live in `demo.ts`, a lazy chunk.
- There are 12 handcrafted `HouseV1` bodies. Author them in the editor itself (`__codemas.gingerbread.export()`), not by hand.
- Each has a baker, a name, base hearts, a heart tick period and a `created_at`.
- Local mode credits them to fake bakers. Supabase mode credits them to *the bakers* and shows no hearts, so no fake usernames appear as real players in production.

| # | Name | Local baker | Shape | Signature details |
|---|---|---|---|---|
| 1 | Peppermint Palace | frostbyte | Rect 4.5×3.5, 2 storeys, steep, white roof with cherry button rows | Peppermints round every window, cane door frame, twin lollipops |
| 2 | Gumdrop Manor | vigenere_vibes | Rect 4×3.5, hip, gumdrop-shingled roof | Piped bricks, wreath, 8 glowing windows |
| 3 | Butterscotch Lodge | patristocrat | Rect 4×3, gable turned, caramel wafers | Timber walls, smoking brick chimney, snowman |
| 4 | Mistletoe Cottage | mistletoe_hill | Round 3.5, mint cone | Icing dots, candy hearts, little trees |
| 5 | Toffee Tower | nutcracker_nora | Round 3, 2 storeys, lilac dome | Licorice spiral lines, candy lamp |
| 6 | Snowdrop Chalet | cipher_snowfox | Rect 3.5×3, steep, deep snow | Shortbread walls, blue icing, drifts |
| 7 | Sugarplum Villa | jinglebytes | Rect 4.5×4.5, flat roof | Rooftop garden of little trees, pink walls |
| 8 | Cinnamon Nook | polar_pixel | Rect 2.5×2.5, gable | One round window, gingerbread friend by the door |
| 9 | Marshmallow Hideaway | cocoa_cat | Round 4, white dome, deep snow | A family of three snowmen |
| 10 | Jellybean Cabin | tinsel_tom | Rect 4×3, gable | Rainbow button roof, licorice trim, fairy lights |
| 11 | Frosted Hall | snowglobe_sam | Rect 4.5×4, 2 storeys, hip | Scallops, 10 lit windows, 2 chimneys |
| 12 | Cipher Cottage | ginger_gus | Rect 3.5×3.5, gable | Candy buttons and piping dashes above the door spell JOY in Morse: a quiet nod to the theme |

**Dates and hearts.**
- `created_at[k] = releaseAt(1) + (k − 5) × 9 h`, so houses 1–4 exist before Day 1. Houses with `created_at > now()` are "not baked yet", so with `?asof` the lane grows day by day.
- Hearts are `base[k] + floor(hours since created / period[k])`, capped at 99.
  - Bases: 31, 27, 24, 22, 19, 17, 15, 12, 10, 8, 6, 4.
  - So "most loved" drifts believably and deterministically.

**Rules.** The local API applies the same rules as the server:
- validation and caps
- the 10 s bake cooldown
- a heart limit of 30 a minute
- reports: auto-hide at 3, which in practice means 3 local accounts
- lane composition, including the hourly spotlight from the shared `now()`

`gb` events go out on BroadcastChannel `codemas-world` as `{ type: 'gb', o, r }`.

---

## 7. UI copy

All UI is Liquid Glass (`.lg .lg-thick .lg-sheen .lg-lens` with `.lg-capsule` / `.lg-panel` / `.lg-window`). Copy is in sentence case and uses `kbd` for keys.

### Prompts

| Context | Copy |
|---|---|
| Station, no house yet | `E  Build a gingerbread house` |
| Station, has a house | `E  Decorate your gingerbread house` |
| Chunk still loading after the press | `Opening the decorating table…` (prompt text, ≤ 1 s typical) |
| Lectern | `E  Browse everyone's houses` |
| Plate, not hearted | `E  Give {name} a heart` |
| Plate, hearted | `E  Take back your heart` |
| Plate, your own or a demo house in Supabase mode | No prompt |

### Build HUD

**Title capsule.** "Your gingerbread house", followed by a muted status: *Not baked yet* · *Draft saved* · *Baking…* · *Baked*.
- Close button: aria-label "Leave the decorating table"; tooltip "Leave (Esc)".

**Tool rail.** Place · Erase · Undo · Redo · Rotate · Start over.
- Start-over popover: "Start over with a plain cottage? You can undo this." [Start over] [Cancel]

**Tray tabs.** House · Icing · Windows and doors · Candy · Yard.

**House tab.**

| Group | Options |
|---|---|
| Starters | Cottage, Tower, Chalet |
| Shape | Rectangle, Round |
| Size | Width, Depth (or Diameter): steppers with "3.5 m" |
| Storeys | One, Two |
| Roof | Gable, Steep, Hip, Flat (or Cone, Dome) |
| Toggle | Turn the roof |
| Walls | Colour swatches |
| Wall pattern | Plain, Piped bricks, Timber, Icing dots |
| Roof colour | Swatches |
| Roof pattern | Smooth icing, Shingles, Wafers, Candy buttons |
| Board | Round, Square |
| Board colour | Swatches |
| Snow | None, Light, Deep |
| Toggle | Fairy lights |

**Icing tab.** Trim: Drips, Scallops, Beads, None · Icing colour · Piping · Licorice.

**Windows and doors tab.**
- Doors: Arched door, Plank door, Round door
- Windows: Square window, Arched window, Round window, Bay window
- Chimneys: Brick chimney, Striped chimney, Stone chimney
- Wreath

**Candy tab.** Gumdrop (Small, Medium, Large) · Peppermint · Candy cane · Candy hearts · Candy buttons · Sprinkles.

**Yard tab.** Lollipop (Small, Large) · Little tree (Small, Large) · Snowman · Gingerbread friend · Candy lamp · Snowdrift (Small, Medium, Large).

**Tiles.** Each tile's aria-label names the piece, its size and its cost, e.g. "Gumdrop, medium, 1 sugar".

**Sugar meter.** "Sugar 64 of 120" (aria: "64 of 120 sugar used").
- When full: "Out of sugar. Erase something to add more."

**Reason chips** (invalid placement):
- "Doors go at the bottom of a wall"
- "Windows go on walls"
- "Chimneys go on the roof"
- "That goes on the board"
- "Too close to the edge"
- "Openings can't overlap"
- "That spot's inside the house"
- "Already one there"
- "Out of sugar"
- "Two doors is the most"
- "Twelve windows is the most"
- "Two chimneys is the most"

**Mini bar.** Rotate · Colour · Delete.

**Bake button.** States: *Bake* → *Baking…* → *Baked* (disabled until the next change).

### Name sheet

| Element | Copy |
|---|---|
| Title | Name your house |
| Field label | House name |
| Placeholder | Peppermint Palace |
| Dice button aria-label | Suggest a name |
| Helper | Everyone can see this name. |
| Error: empty | Give your house a name. |
| Error: too long | At most 32 characters. |
| Error: blocked | Try a different name. (never names the word) |
| Buttons | [Bake it] [Cancel] |

### Draft card and coach marks

**Draft card.** "You have unbaked changes from last time." [Keep editing] [Use my baked house]

**Coach marks**, first visit only, with a [Got it] button:
1. "Pick a piece from the tray."
2. "Click the house to stick it on. Drag to turn the table." On touch: "Tap the house to stick it on. Drag to turn the table."
3. "Happy with it? Bake it to put it on Gingerbread Lane."

### Toasts

Toasts are top-centre capsules (`useGame.toast`).

| Event | Title | Body | Tone |
|---|---|---|---|
| Bake | Baked | {name} is on Gingerbread Lane. | gold |
| First bake | Baked | Walk down Gingerbread Lane to see {name} full size. | gold |
| Left with unbaked changes | Draft saved | Your changes are kept on this device. Bake them to update the lane. | plain |
| Shell change dropped pieces | {n} pieces didn't fit, so they came off. | Undo puts them back. | plain |
| Network failure | Couldn't bake that | Check your connection and try again. Your draft is safe. | plain |
| Rate limited | You just baked | Try again in a few seconds. | plain |
| House hidden | Your house is hidden for now | We're checking a report. Only you can see it. | plain |
| Report sent | Thanks | We'll take a look. | plain |
| Feature error | The decorating table needs a moment | Try again in a bit. | plain |

Lane and gallery load failures are silent; the lane falls back to the demo set.

### Gallery panel

**Header.**
- Title "Gingerbread houses".
- Subtitle "{total} baked so far". Local mode: "Baked by visitors and the bakers".

**Controls.**
- Segments: Newest · Most loved · Your hearts.
- Search placeholder: "Search houses or bakers".

**Cards.**
- Each card shows the name, "by {username}", a heart button and its count.
- Heart button aria-label: "Give {name} a heart" / "Take back your heart from {name}".
- Your own card carries a "Yours" badge.

**Detail.**
- Status: "On the lane now" / "Not on the lane right now".
- Buttons: [Show me on the lane] [Heart], plus an overflow menu with "Report…".
- On your own house: "Decorate" (in the tent) and "Remove my house…".

**Report sheet.** "What's wrong with this house?"
- Options: Rude or hurtful name · Rude or hurtful design · Something else
- Buttons: [Report] [Cancel]

**Remove confirm.** "Remove {name} from the gallery and the lane? Your draft stays on this device." [Remove] [Keep it]

**Empty and error states.**

| State | Copy |
|---|---|
| Newest, empty | No houses yet. Be the first to bake one. |
| Your hearts, empty | Houses you give a heart to show up here. |
| No search results | No houses match "{q}". |
| Error | Couldn't load houses. Check your connection. [Try again] |
| More to load | [Show more] |

### Signs and plates (atlas)

| Item | Text |
|---|---|
| Lane sign | "Gingerbread Lane", subtitle "Baked by visitors. Make yours in the Decorating Tent." |
| Tent signpost | "Decorating Tent" |
| Plate | "{name}" / "by {username}" / ♥ {n} |
| Your plate | "{name}" / "Your house" / ♥ {n} |
| Demo plate (Supabase mode) | "{name}" / "by the bakers" |

### Live region

The live region is `aria-live="polite"` and announces things like:
- "Placed gumdrop on the roof. Sugar 64 of 120."
- "Removed window."
- "Undid placing peppermint."
- Reason chips, read aloud.

---

## 8. Audio

`SOUND_ENABLED` is `false` today. These sounds are specified so they can be switched on.
- Everything is synthesized with WebAudio in the style of `audio.ts`: no files.
- Everything respects mute.
- Peak level is about −18 dB relative to the music box.

| Event | Sound |
|---|---|
| Place | A soft "tock": a short low-passed noise burst plus a sine blip. Pitch varies by kind: gumdrop 220 Hz squish, peppermint 880 Hz click, cane 660, yard pieces 330. Icing and lines get a filtered-noise squeeze sweep |
| Erase | A quick pop: sine sweep 600 → 200 Hz, 80 ms |
| Invalid | A muted double tick at 180 Hz |
| Rotate | A tiny ratchet click |
| Undo / redo | A soft reverse swish / forward swish |
| Bake | An oven-door thunk, the existing `bell()` at 1318 Hz (the ding), then a C6–E6–G6 sparkle arpeggio |
| Heart | Two soft bell notes, rising |
| Gallery open, page change | A paper flip: shaped noise |
| Lane swap | A faint sugar-puff hiss, only within 25 m |

---

## 9. Interfaces

### 9.1 Data (`format.ts`: pure, imports nothing at runtime)

```ts
export const GB_VERSION = 1
/** Index = id stored in JSON. APPEND-ONLY: never reorder or remove (old houses must keep rendering). */
export const KINDS = ['door', 'window', 'chimney', 'gumdrop', 'peppermint', 'cane', 'lollipop', 'piping', 'licorice',
  'sprinkles', 'hearts', 'buttons', 'friend', 'drift', 'tree', 'wreath', 'lamp', 'snowman'] as const
export type Kind = (typeof KINDS)[number]
export const COST: readonly number[] /* by kind id, lines priced per metre */ = [0, 1, 2, 1, 1, 1, 2, 0, 0, 1, 1, 1, 2, 1, 2, 1, 2, 2]

export type Plan = 'rect' | 'round'
export type RoofStyle = 'gable' | 'steep' | 'hip' | 'flat' | 'cone' | 'dome'
export type WallPattern = 'plain' | 'bricks' | 'timber' | 'dots'
export type RoofPattern = 'smooth' | 'shingles' | 'wafers' | 'buttons'
export type Trim = 'drips' | 'scallops' | 'beads' | 'none'

export interface ShellV1 {
  plan: Plan; w: number; d: number; st: 1 | 2; roof: RoofStyle; gf: 0 | 1
  wall: number; wp: WallPattern; rt: number; rp: RoofPattern; ic: Trim; icc: number
  snow: 0 | 1 | 2; board: 'round' | 'square'; bc: number; lights: 0 | 1
}
/** [kind, surface, u, v, rot, colour, extra?]: u, v in eighths of a metre in the surface frame. */
export type PieceV1 = [number, number, number, number, number, number, number?]
export interface HouseBody { v: 1; shell: ShellV1; pieces: PieceV1[] }
export interface HouseV1 extends HouseBody { name: string }

export const LIMITS: { pieces: 140; sugar: 120; bytes: 8192; doors: 2; windows: 12; chimneys: 2; name: 32 }
export const CANDY: readonly string[]; export const GINGER: readonly string[]
export const ROOF: readonly string[];  export const BOARD_COLORS: readonly string[]

/** Untrusted input → a safe house: clamps every field, drops bad or unknown pieces, null if unusable. */
export function parseHouse(raw: unknown, name?: string): HouseV1 | null
/** Stable key order, no whitespace; the server strips `name`. */
export function serializeHouse(h: HouseBody): string
export function sugarOf(h: HouseBody): number
export function starter(kind: 'cottage' | 'tower' | 'chalet'): HouseBody
export function houseHash(h: HouseBody): string                     // FNV-1a of serializeHouse, for "baked?" checks
```

### 9.2 Geometry and rules (`surfaces.ts` pure; `shell.ts`, `pieces.ts`, `batcher.ts` use three)

```ts
export type Reason = 'surface' | 'edge' | 'door-bottom' | 'overlap' | 'inside' | 'dup' | 'sugar' | 'cap-doors' | 'cap-windows' | 'cap-chimneys' | 'pieces'
export type PlaceCheck = { ok: true } | { ok: false; reason: Reason }
export interface SurfaceHit { surface: number; u: number; v: number; t: number }  // u, v in metres (unsnapped)

/** Ray in HOUSE space (metres). Analytic: planes, cylinder, cone, ellipsoid. No allocation (writes `out`). */
export function hitSurface(shell: ShellV1, ro: Vec3, rd: Vec3, out: SurfaceHit): boolean
export function hitPiece(h: HouseBody, ro: Vec3, rd: Vec3): { index: number; t: number } | null
export function snap(hit: SurfaceHit, kind: number, fine: boolean): [u: number, v: number]  // → integer UNITs
export function canPlace(h: HouseBody, p: PieceV1, ignore?: number): PlaceCheck
/** Writes the piece's house-space transform (and returns false if it can't exist on this shell). */
export function pieceMatrix(shell: ShellV1, p: PieceV1, out: Float32Array /* 16 */, offset?: number): boolean
export function remapPieces(prev: ShellV1, next: ShellV1, pieces: PieceV1[]): { pieces: PieceV1[]; removed: [number, PieceV1][] }

// shell.ts
export interface HouseMeshes { solid: THREE.BufferGeometry; glow: THREE.BufferGeometry | null; colliders: Shape[]; smoke: [number, number, number][] }
/** fixtures: doors, windows, chimneys and lines merged in (lane, showcase, thumbnails). The editor passes false. */
export function buildHouse(h: HouseBody, o: { fixtures: boolean; seed: number }): HouseMeshes

// batcher.ts: one per-kind InstancedMesh set shared by every house the feature shows
export class PieceBatcher {
  constructor(lod0: Map<number, PieceGeo>, lod1: Map<number, PieceGeo>)
  /** Rebuild instance buffers: houses with their world matrices (lane 1:1, tent copies 1:10 and 1:12). */
  set(entries: { house: HouseBody; matrix: THREE.Matrix4; skipFixtures: boolean }[]): void
  setLod(level: 0 | 1 | 'hidden'): void
  readonly group: THREE.Group
  dispose(): void
}
```

### 9.3 Editor (`editor.ts`: zustand, lazy chunk)

```ts
export type Tool = 'place' | 'erase'
export type Op =
  | { t: 'add'; i: number; p: PieceV1 } | { t: 'remove'; i: number; p: PieceV1 }
  | { t: 'set'; i: number; before: PieceV1; after: PieceV1 }
  | { t: 'shell'; before: ShellV1; after: ShellV1; removed: [number, PieceV1][] }
  | { t: 'replace'; before: HouseBody; after: HouseBody }

export interface EditorState {
  station: number; house: HouseBody; name: string
  baked: { rev: number; hash: string } | null; status: 'new' | 'draft' | 'baking' | 'baked'
  tool: Tool; kind: number; extra: number; color: number; selected: number | null
  undo: Op[]; redo: Op[]; sheet: null | 'name' | 'draft' | 'startOver' | 'colour'
  open(station: number): Promise<void>            // loads draft and/or baked house, decides the draft card
  close(): void                                   // flushes the draft
  place(hit: SurfaceHit): PlaceCheck
  move(i: number, hit: SurfaceHit): PlaceCheck    // live preview; commit() on release
  commitMove(): void
  rotate(dir: 1 | -1): void; recolor(color: number): void; remove(i: number): void
  setShell(patch: Partial<ShellV1>): { removed: number }
  applyStarter(kind: 'cottage' | 'tower' | 'chalet' | 'blank'): void
  undoOp(): void; redoOp(): void
  bake(name: string): Promise<{ ok: true; rev: number } | { ok: false; error: string }>
  /** Esc: closes the open sheet/popover and returns true, else false (the framework then ends the activity). */
  escape(): boolean
}
```

### 9.4 Backend API (`api.ts`; exposed as `backend.gingerbread`)

```ts
export type GbSort = 'new' | 'loved' | 'hearted'
export interface GbRow {
  owner: string; username: string; name: string; hearts: number; rev: number; created_at: string
  body: HouseBody; mine: boolean; hearted: boolean; hidden: boolean; demo?: boolean
}
export interface GbLaneRow extends GbRow { reason: 'yours' | 'loved' | 'new' | 'spotlight' | 'demo' }
export interface GbPage { rows: GbRow[]; total: number }
export interface GingerbreadApi {
  mine(): Promise<GbRow | null>
  lane(): Promise<GbLaneRow[]>                                      // raw server picks (≤ 11)
  gallery(q: { sort: GbSort; query?: string; limit?: number; offset?: number }): Promise<GbPage>
  get(owner: string): Promise<GbRow | null>
  save(name: string, house: HouseBody): Promise<{ rev: number; created_at: string; hidden: boolean }>
  remove(): Promise<void>
  heart(owner: string, on: boolean): Promise<number>
  report(owner: string, reason: 'name' | 'design' | 'other'): Promise<void>
}
export function supabaseGingerbread(sb: SupabaseClient): GingerbreadApi
export function localGingerbread(io: { read<T>(k: string, d: T): T; write(k: string, v: unknown): void },
  user: () => AuthUser | null, profileOf: (id: string) => Profile | null): GingerbreadApi

// lane.ts (pure)
export function composeLane(raw: GbLaneRow[], mine: GbRow | null, demo: GbRow[], slots?: number): GbLaneRow[]
// plots.ts (pure, also imported by sectors/bakery/layout.ts)
export const PLOTS: readonly { id: string; x: number; z: number; front: 1 | -1; plate: [number, number] }[]
export const LANE_PLOTS_WORLD: readonly [x: number, z: number][]
// types.ts: interface Backend { …; gingerbread: GingerbreadApi }
```

### 9.5 Components and helpers

```ts
export default function GingerbreadPlace(): JSX.Element  // lazy; mounted in Bakery's POI frame: tent + lane + its ONE useFrame
export function BuildView(): JSX.Element                 // in-canvas editor bits: ghost, selection ring, editor meshes
export function BuildHud(): JSX.Element                  // DOM, lazy; rendered in the framework's activity HUD slots
export function GalleryPanel(p: { mode: '3d' | 'menu' }): JSX.Element
export class PlateAtlas { constructor(cells: number); set(i: number, title: string, by: string, hearts: number | null): void; readonly texture: THREE.CanvasTexture; dispose(): void }
export function renderThumb(gl: THREE.WebGLRenderer, h: HouseBody, key: string, size?: [number, number]): Promise<string> // object URL, LRU 60
export function suggestName(seed: number): string
// moderation.ts
export function houseNameProblem(name: string): string | null   // 'Give your house a name.' | 'At most 32 characters.' | 'Try a different name.'
```

### 9.6 What this feature needs from the shared activity framework

These are precise requirements, written as the framework API the feature expects. Names are suggestions.

```ts
export interface ActivityDef<P> {
  id: string                                       // 'gingerbread-build' | 'gingerbread-gallery'
  label: string                                    // remote badge: 'Decorating' | 'Browsing houses'
  load?: () => Promise<unknown>                    // lazy HUD/logic chunk; prompt shows a pending label meanwhile
  enter(params: P): void | Promise<void>
  exit(reason: 'button' | 'escape' | 'modal' | 'map' | 'teleport' | 'signout' | 'error'): void
  camera?(out: { pos: THREE.Vector3; look: THREE.Vector3; fov: number }, dt: number): void // per frame, in CameraDirector
  exitPose?(): { pos: THREE.Vector3; yaw: number; pitch: number }  // first-person pose to blend back to
  onEscape?(): boolean                             // true = consumed (closed an inner sheet)
  presence?(): { id: string; s?: number; o?: string; r?: number } | null
  Hud: React.ComponentType<{ params: P }>          // rendered into the glass activity HUD shell
}
export function registerActivity<P>(def: ActivityDef<P>): () => void
export function startActivity<P>(id: string, params: P): void
export function endActivity(reason?: string): void
export function movePlayerTo(pos: THREE.Vector3, yaw: number): void            // short hop, hidden by the camera blend
export function fadeTeleport(pos: THREE.Vector3, yaw: number): Promise<void>   // sugar-white fade ≤ 600 ms; instant if reduced motion
export function sendActivityEvent(name: string, payload: unknown): void        // Supabase broadcast / BroadcastChannel
export function onActivityEvent(name: string, cb: (payload: unknown) => void): () => void
export const canvasGestures: GestureBus  // tap / drag(start target) / longpress / pinch / wheel / two-finger drag + screenRay()
```

1. **Lifecycle and state.** A store field `activity: { id, params } | null` and `mode: 'activity'`. Only one activity runs at a time.
   - Entering releases pointer lock. Exiting returns to play with the mouse free; the existing "Click to play" flow takes over.
   - The framework guarantees an exit on:
     - the HUD **×**
     - Esc, after the `onEscape` veto
     - any modal or the map opening (present, question, leaderboard, profile, board)
     - sign-out
     - an error in the feature's boundary
2. **Camera.** `CameraDirector` reads the activity's per-frame pose and reuses its existing 1.1 s cubic blend on entry and exit. On exit it blends back to `exitPose()`, facing the table.
3. **Input capture.** While an activity runs, suspend Player movement and jump, E interactions, prompts and the M and L hotkeys. Keep Esc. Route key events to the activity, except while a text field has focus.
4. **Gestures.** One Pointer Events layer over the canvas, for mouse, touch and pen:
   - tap
   - drag, with info about the start target
   - long-press
   - pinch
   - wheel
   - two-finger drag
   - `screenRay(x, y)`
   - Events that start on HUD DOM never reach it.
5. **Glass activity HUD shell.**
   - Slots:
     - a top-left title capsule with **×**
     - a left rail
     - a bottom dock, which becomes a bottom sheet on a coarse pointer or below 900 px
     - a right panel, top 60 / right 16 / bottom 16, matching the map panel
   - The menu button stays at top right.
   - Focus moves into the HUD on entry and back to the canvas on exit. Never a focus trap.
   - Reduced transparency, more contrast and reduced motion are respected.
6. **Prompts.** Interactables get `enabled()` and are ignored during activities. Many nearby interactables (4 stations, the lectern, 10 plates) keep nearest-wins. A prompt label can show a pending state while a chunk loads.
7. **Transitions.** `movePlayerTo` and `fadeTeleport`, as above.
8. **Presence.**
   - `PlayerState.activity?: { id, s?, o?, r? }`, sent with position updates.
   - Remote avatars render the activity's badge from a shared sprite atlas (no drei `Text`).
   - Remote avatars face the direction they report.
9. **Activity events** over the world channel for both backends: payloads ≤ 1 KB, throttled to 1 per second per name.
10. **Dev flags.**
    - `?activity=<id>&station=1` starts the activity once `worldReady`, moving the player to its entry spot.
    - Feature flags are passed through: `?gb=demo:3`, `?gbLane=demo|max|empty`.
    - A `window.__codemas.activity` hook.
11. **Lazy loading.** A helper to prefetch a feature chunk by distance: the lane chunk within 450 m of the bakery, the editor chunk within 40 m of the tent.
12. **Error boundaries.** One per feature, for both the world part and the HUD part. On error: end the activity, unmount the feature, show one toast.
13. **Audio.** Optional: an `sfx(name)` helper that respects `SOUND_ENABLED` and mute.
14. **Puzzle guard.** Modals always win over activities. Ending an activity must never discard feature state such as drafts.

---

## 10. Files

### New (feature folder `src/features/gingerbread/`, or wherever the framework puts features)

| File | Purpose | Chunk |
|---|---|---|
| `format.ts` | Schema types, KINDS (append-only), COST, palettes, LIMITS, parse, serialize, sugar, starters, hash | lane |
| `surfaces.ts` | Analytic surfaces, hit tests, snap, `canPlace`, `pieceMatrix`, `remapPieces` | lane |
| `plots.ts` | PLOTS, LANE_PLOTS_WORLD, tent anchors (pure; imported by `layout.ts`) | main (tiny) |
| `lane.ts` | `composeLane`, hourly spotlight hash (pure) | lane |
| `shell.ts` | `buildHouse`: walls, roofs, patterns, trims, snow, board, lights, fixtures, lines, colliders | lane |
| `pieces.ts` | Piece templates, LOD0/LOD1, magenta accents, built from `bakery/geo.ts` helpers | lane |
| `batcher.ts` | `PieceBatcher` | lane |
| `plates.ts` | `PlateAtlas` (FontFace and Canvas 2D) | lane |
| `place.tsx` | `GingerbreadPlace`: tent art, stations, lectern, showcase, lane plots, plates, smoke, colliders, interactables, LOD and swaps, the one `useFrame` | lane |
| `api.ts` | `supabaseGingerbread`, `localGingerbread` | main (small; imports demo lazily) |
| `demo.ts` | 12 demo houses, bakers, heart ticks | demo (lazy) |
| `names.ts` | Name suggestions | editor |
| `editor.ts` | Editor store, operations, undo/redo, autosave, bake | editor |
| `BuildView.tsx` | Ghost, selection ring, editor meshes, camera pose provider, gesture handlers | editor |
| `BuildHud.tsx` | Glass HUD: rail, tray, sheets, mini bar, coach marks, live region | editor |
| `GalleryPanel.tsx` | Glass gallery list, detail, report and remove sheets | editor |
| `thumbs.ts` | Offscreen thumbnail and tile-icon renderer, LRU of object URLs | editor |
| `activity.ts` | `registerActivity` for build and gallery; dev hooks `__codemas.gingerbread` | lane |
| `gingerbread.css` | HUD and gallery styles on the existing glass tokens (`--r-panel`, `--ease-panel`, …) | editor |
| `gingerbread.test.ts` | `node --test` unit tests | — |

### Shared file changes

| File | Change |
|---|---|
| `supabase/migrations/0001_init.sql` | Append §6.3 (4 tables, trigger, validator, 8 RPCs, grants). Also fix `revoke … from anon` → `from public, anon` throughout |
| `src/lib/types.ts` | `Backend.gingerbread: GingerbreadApi`; re-export the Gb types. The framework adds `PlayerState.activity` |
| `src/lib/backend.ts` | `gingerbread: supabaseGingerbread(sb)` / `localGingerbread(…)`. Add `NAME_NOT_ALLOWED`, `BAD_NAME`, `BAD_HOUSE`, `OWN_HOUSE` to `friendlyError` |
| `src/lib/moderation.ts` | `houseNameProblem()` |
| `src/world/places/Bakery.tsx` | `const GingerbreadPlace = lazy(() => import('../../features/gingerbread/place'))`, mounted in the POI frame **outside** `bakery-near`, behind a one-way latch set in the existing `useFrame` once the player is within 450 m. Suspense plus the feature boundary. No change to SPOTS, Text or the light |
| `src/ui/icons.tsx` | Undo, Redo, Rotate, Eraser, Heart (outline and filled), Flag, Dice, Search, MapPin, Sparkles, Candy, House: drawn in the existing 1.75-stroke style |
| `src/ui/Menu.tsx` + `src/lib/store.ts` | *Optional, owner's call*: a "Gingerbread houses" item opening `GalleryPanel mode="menu"` (Modal kind `{ kind: 'gingerbread' }`) |
| `src/lib/audio.ts` | Synthesized gingerbread sounds, gated by `SOUND_ENABLED` |
| `README.md` | Moderation how-to: unhide a house, `banned_terms` applies to house names |
| Framework-owned | `CameraDirector.tsx`, `Player.tsx`, `Hud.tsx`, `Players.tsx`/`Avatar.tsx`, `devflags.ts` (per §9.6) |
| No change | `HiddenGifts.tsx`, `config.ts`, `shape.ts`, `frame.ts`, `Center.tsx`/tree, `index.css` (styles ship in the lazy chunk) |

### Sector and POI changes

As in §4.4:
- `bakery/poi.ts`: move the lollipop, add two `clear()` rectangles, trim the fence arc.
- `bakery/layout.ts`: `keep()` the plots; optionally trim the sprinkles.
- `biomes/bakery.ts`: zero pines in the lane strip.
- `places/Bakery.tsx`: the mount.

---

## 11. Performance

### Draw calls (main pass)

| Item | Draws |
|---|---|
| Lane shells: 10 houses × (solid + glow if any) | ≤ 20 |
| Pieces, instanced per kind (one set for lane and tent copies; LOD by swapping geometry): 13 solid + 1 glow | 14 |
| Tent static art (solid + glow) | 2 |
| Tent copies: showcase + occupied turntables, sharing the house geometries (typical 1–2 copies, max 5) | 2–10 |
| Lane static: posts, gateposts, signs (solid + glow) | 2 |
| Plates atlas | 1 |
| Smoke puffs (instanced) | 1 |
| **Total** | about 38 typical, ≤ 50 worst case |

**Build mode** adds about 12 draws: editor shell, editor fixtures instanced per variant, lines, ghost, selection ring. In build mode the camera looks −X down at the turntable, so most of the lane is frustum-culled; the total stays at about 60 or below.

**Why merged shells plus instanced pieces.**
- Fixtures and lines are static per house, so they merge into the shell at no draw cost.
- Instanced candies keep draws constant however many houses are shown, and share code with the editor, which must update one instance per edit.
- `BatchedMesh` was rejected: three 0.187 falls back to one draw per instance without `WEBGL_multi_draw`.

### Triangles

| Item | Budget |
|---|---|
| Shell, per house | ≤ 8k worst case, about 5k typical |
| Pieces at LOD0, per house | ≤ 18k at the 120-sugar cap (about 150 per sugar), about 6k typical |
| Lane total at LOD0 | ≤ 260k worst case, about 110k typical |
| Pieces at LOD1 (45 m and beyond) | About 35% |
| Lane beyond 90 m | Pieces hidden; the lane is ≤ 80k |
| Lane beyond 170 m from its centre (0, 57.8) | Hidden entirely |
| Tent | About 14k |

**Tent copies** cost 1/12–1/10 the screen area but the same triangles: up to 5 × 26k worst case. They are only drawn within 40 m of the tent.

**Other limits.**
- **Lights**: 0 new.
- **drei `Text`**: 0 (one canvas atlas).
- **Shadows**: lane shells only.
- **useFrame**: one, in `GingerbreadPlace`. It covers culling, LOD, swaps, smoke, plate fade, turntable spin and remote turntables. The editor camera runs inside `CameraDirector`. Picking runs on pointer events, not per frame.

**No allocations per frame.**
- Vectors and matrices are preallocated.
- Instance buffers are rewritten only on change: lane swaps, LOD flips, edits.
- Smoke updates at most 80 instance matrices, only within 60 m.

**Build cost.**
- `buildHouse` takes about 3–6 ms on a mid laptop. The lane is built one house per idle slice (`requestIdleCallback`, falling back to one per frame), so there is no hitch on arrival.
- Swaps rebuild a single house.
- Old geometries are disposed. A test checks there are no leaks after 50 swaps.

**Thumbnails.**
- Rendered with the main renderer into a 384×288 target.
- One tiny unlit thumbnail shader (vertex colour × baked lambert plus rim), so they never depend on the world's lights or shadow programs.
- At most 2 per frame, only while the gallery is open.
- Render state (target, viewport, clear colour) is saved and restored.
- Results are cached as object URLs in an LRU of 60, keyed `owner:rev`, and revoked on eviction.
- Tray icons use the same path once per session at 96×96.

**Memory.**

| Item | Size |
|---|---|
| House geometry | About 220 KB each (about 2.2 MB for the lane) |
| Instance buffers | About 110 KB |
| Plate atlas | 1024×768 RGBA with mips, about 4 MB GPU |
| Thumbnails | ≤ 60 × 384×288 |

**Bundle.**

| Chunk | Size (gz, approx.) |
|---|---|
| Lane | ~40 KB |
| Editor and gallery | ~30 KB |
| Demo data | ~8 KB |
| `api.ts` and `plots.ts` in main | < 4 KB |

None of these load until the player is near the bakery.

**Network.**
- Lane: about 11 × 2.6 KB ≈ 29 KB on approach and hourly.
- Gallery: about 62 KB a page (24 houses).
- One small broadcast per Bake.
- The presence payload grows by about 20 bytes while in an activity.

---

## 12. Testing

**Unit tests** run with `node --test` and Node's built-in type stripping: zero new dependencies. The pure modules (`format`, `surfaces`, `lane`, `names`, the local half of `api`) import only types, which are erased.

- **`parseHouse`**
  - round-trips every demo house and every starter
  - rejects non-objects, wrong `v`, oversize input, more than 140 pieces
  - clamps out-of-range shell fields
  - drops unknown or invalid pieces rather than throwing
  - fuzz: 10k random JSON blobs never throw
- **`sugarOf`, caps and `canPlace`.** One case per reason string: door off the bottom, overlapping windows, upright inside the footprint, duplicate within 0.12 m, out of sugar, the three per-kind caps.
- **`hitSurface`**
  - rays at the centre and edges of every surface for all 6 roof styles, both `gf` values, the round plan and the board
  - misses outside bounds
  - nearest-*t* ordering against pieces
- **`remapPieces`**
  - shrinking keeps centred pieces and clamps within 0.25 m
  - gable → hip drops pieces on vanished planes
  - undo restores the exact pieces at their exact indices
- **`composeLane`**
  - yours on R1
  - quotas and de-duplication
  - demo fill when there are 0, 3 or 10 real houses
  - hidden houses excluded except your own
  - the hourly spotlight changes exactly at hour boundaries and is stable within an hour
- **`localGingerbread`**
  - save and get
  - the 10 s cooldown
  - heart toggles and recount; no hearting your own house
  - three local reporters hide a house; the owner still sees it
  - `?asof` changes which demo houses exist and their hearts
- **Names.** All 400 suggestions pass `houseNameProblem`. Obscene names, leetspeak, URLs and `@` are rejected.
- **Server parity.** Parse the `cost constant int[]` literal and the limits out of `0001_init.sql` and assert they equal `COST` and `LIMITS`.

**Dev hooks and flags.**
- Flags:
  - `?activity=gingerbread-build&station=1` starts at a station
  - `?activity=gingerbread-gallery`
  - `?gb=demo:3` loads demo house 3 into the editor
  - `?gbLane=demo|max|empty`, where `max` fills all 10 plots with the heaviest legal house
- `window.__codemas.gingerbread`:
  - `load(jsonOrIndex)`, `export()` (copies the JSON)
  - `place(kind, surface, u, v, rot?, color?, extra?)`
  - `undo()`, `redo()`, `bake(name)`
  - `lane(mode)`, `thumb(owner)`, `state()`

**Shots.** Builders run these when the machine is free; none were run for this design.

| View | Command |
|---|---|
| Lane overview from the junction | `node scripts/shoot.mjs --part 10 --cam "244,0,7>292,0,2"` |
| Lane at eye level | `--cam "252,0,1.7>290,0,2.2"` |
| Plot L3 close-up | `--cam "274,0.3,1.7>281,-1.6,2"` |
| Tent from the plaza side gate | `--cam "305,1.3,2.2>313,2.8,1.1"` |
| Aerial | `--cam "220,0,45>300,0,0"` |
| Worst case | Add `--query "gbLane=max"` with `--census --calls --views none`. Targets: added draws ≤ 50, added triangles ≤ 260k |
| Build mode | `--query "activity=gingerbread-build&station=1&gb=demo:3"`, after the framework makes `?shot` honour activity cameras |
| HUD states | The perf branch's UI screenshot script with `--js` hooks: tray tabs, sheets, the draft card, coach marks, the gallery list, detail and report sheet, touch layout at 820 px |
| Plates | Shot after `document.fonts` has resolved (§13) |

**Manual checklist.**
- **Keyboard only:**
  - Tab into the HUD; arrows spin
  - Enter places at the reticle; arrows nudge the selection
  - R rotates, Delete removes, Ctrl+Z undoes
  - Ctrl+S opens the bake sheet, then bake
  - Esc closes the sheet, Esc again leaves
- **Touch** (Chrome device emulation, then a real touch laptop): tap, drag, long-press-move, pinch, line drawing.
- **Esc and × in every state**, including mid-save and with the name sheet open.
- **Puzzle guard.** Fake a noon release while building: a modal opening must end the session with the draft kept.
- **Two tabs** (`?as=alice` and `?as=bob`):
  - the presence badge
  - the remote turntable refreshes when the other bakes
  - the lane picks up the new house within the debounce
  - hearts across accounts
  - reports hiding a house
- **Failures.** Offline Bake shows the toast and keeps the draft. Garbage written into `codemas:gb:pool` causes no crash.
- **Accessibility settings.** Reduced motion (no idle spin, inertia or swap animation), reduced transparency, more contrast, text over bright snow and dark pines.
- **Daily puzzle.** Present and question flows still work while the gingerbread chunk is missing (simulate a failed import).

---

## 13. Risks and open questions

### Owner questions

1. **Lane placement.** Is it OK to flank the last 40 m of the approach path (z 38–77) with 10 houses? The alternatives are taking over the sector village's six cottage slots, or a crescent on the pad's right side.
2. **Scale.** Life-size houses on the lane, as designed, or tabletop models on tables?
3. **Houses per player.** One, as designed, or up to 3?
4. **Moderation.**
   - Who reviews reports, and how fast?
   - Is auto-hide at 3 reporters right?
   - Should new or edited houses wait for a short review, or a delay, before appearing in "Newest"?
5. **Hearts.** Show counts publicly, as designed? Any prize or leaderboard tie-in (designed: none)?
6. **Menu entry.** A "Gingerbread houses" item to browse the gallery from anywhere, thumbnails only?
7. **Touch and mobile.** Touch is designed and works on touch laptops, but `DesktopOnly` blocks phones. Is phone support planned?
8. **Live building.** Should others see in-progress builds live (phase 2; realtime quota)?
9. **Dates.** Open before Day 1? The spawn fence (`VITE_LOCK_SPAWN`) blocks the walk there anyway. Do houses persist after Dec 25?
10. **When Supabase goes live.**
    - Keep the demo houses as lane filler credited to "the bakers"?
    - Confirm the fake bakers (frostbyte, …) never appear in production.
    - In local mode today nobody else sees your house. Say so in the gallery copy?
11. **Emoji.** Allow emoji in house names (designed: no)?
12. **Hiding spot.** A stable spot in the tent for a future puzzle day (optional)?
13. **POI edits.** Sign off on moving one lollipop and opening a side gate in the plaza fence.

### Risks and mitigations

- **Offensive names and designs.** Lines and candy can draw symbols or letters.
  - Mitigations: name filters on client and server, grid and direction limits, the sugar cap, reports, auto-hide, the admin `hidden` flag.
  - Residual risk remains: a design can't be fully filtered.
  - Bait-and-switch, where a loved house is edited into something bad, is caught only by reports (see owner question 4).
- **Layout collisions with builders mid-edit.** `poi.ts` (BIG list, fence arcs), `layout.ts` (ring scatter) and the pine scatter may shift.
  - The asks are small and explicit, and the plots come from one pure module.
  - Re-check with shots after the sectors settle. Coordinate with any train halt or other feature that wants r 250–300 on the hour-10 spoke.
- **Worst-case triangles on low-end GPUs.**
  - The sugar cap, LOD1 at 45 m, hiding at 90 and 170 m, and a `gbLane=max` census gate.
  - If needed: lower the cap to 100, or merge shells per side.
- **No touch in the app today.** The touch path is designed but untested on real devices; test on a touch laptop first.
- **Realtime quota.** Phase 1 sends one broadcast per Bake. Phase 2 live previews are the expensive part, so they're gated by distance and throttled.
- **Canvas fonts in headless runs.** If FontFace loads late, plates draw in fallback fonts. Redraw on load, and make the shoot wait on `document.fonts.ready`.
- **Coupling to bakery materials.** Reusing `mats.ts` (accent instancing, `plain()`, `candy()`) ties the feature to that sector's shader patches. Pin them with a visual check in the shots.
- **Undo complexity.** Shell remaps store the removed pieces with their indices; unit tests cover undo and redo across remaps.
- **Schema evolution.**
  - Kind ids are append-only.
  - `v` gets bumped with a migration path in `parseHouse`.
  - The server validator and the TS tables are kept in sync by the parity test.
- **Existing migration grants.** `revoke … from anon` leaves PUBLIC's default EXECUTE in place. Fix it throughout `0001_init.sql` while it is still unapplied.
- **Production is a local demo.** Players may assume others see their house. Copy and an owner decision are needed (question 10).
- **GPU state from thumbnails.** Render state is saved and restored, and thumbnails only render while the gallery is open.
- **Memory leaks on swaps.** Geometries are disposed explicitly; the leak test covers 50 swaps.
