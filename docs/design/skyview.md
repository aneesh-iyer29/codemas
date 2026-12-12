# Skyview: the lighthouse lookout and observatory stargazing

Key: `skyview`. Sectors 8 (Lighthouse) and 9 (Observatory). This is a design only. It depends on the shared activity framework (section 9.1) and on the climbable lighthouse with its top gallery, which the sector 8 finisher is building now.

Two quiet activities that share one framework and one code folder:

- **The lookout.** A brass spyglass on the lighthouse gallery. Through it you see the whole world with glass labels and distances on every place, the beam sweeping the land, and other players as coat-coloured dots.
- **Stargazing.** Lie back on a blanket on the observatory's star plaza, or look through the great telescope. Your sky alone goes to deep night. A convincing star field fills it, and above the Christmas tree a constellation portrait of the owner's face reveals itself: stars fade in, a shooting star falls, and faint lines draw themselves star to star.

Coordinates use each POI's local frame: +Z points to the tree, and +X is to your right when you stand at the POI facing the tree. Angles are in degrees unless marked rad.

---

## 1. Experience walkthrough

### 1.1 The lookout (sector 8)

1. **Arrive.** You climb the lighthouse's spiral stair and step out onto the gallery, more than 24 m above the knoll, at golden hour. On the tree-facing side stands a brass spyglass on a cast-iron pedestal, its objective lens holding a small warm glint. From within 2.2 m the usual glass prompt appears: `E  Look through the spyglass`.
2. **Look in.** Press E (on touch, tap the prompt). Over 0.9 s the camera glides from your eyes to the eyepiece. The screen edges close in like an iris to a brass-rimmed circle, the zoom settles at 2.2× on the tree, the falling snow thins, and the haze clears a little.
3. **Read the world.** Inside the circle every place you can see carries a small glass label: its hour badge, its name (or `???` if you haven't been there, as on the map) and its distance. At the opening view, the tree is centred, with the Frozen Lake label near the left rim and the Ski Lodge label near the right. The Old Mill is dimmed, because it sits directly behind the tree from here. Other players are small coat-coloured dots.
4. **Sweep and zoom.** Move the mouse to sweep the view and scroll to zoom from 1× to 10×. The label nearest the centre mark grows into a small card with the place's one-line blurb (or "Not found yet") and "Click to zoom in". Click, and the view glides 0.7 s to centre that place at a zoom that frames it (Mount Rushmore, 580 m away, lands at about 8×).
5. **The beam.** Every 7 s the lighthouse beam swings past: a long, faint cone of warm light running out across the land. Labels it crosses brighten for a moment, and when it passes your shoulder the eyepiece rim flushes warm.
6. **Leave.** Esc, E, or the "Leave the spyglass" button. The iris opens, the camera glides back to your eyes, and you are standing where you stood, facing the tree.
7. **What others see.** You lean at the spyglass, its tube turning with your aim, with "At the spyglass" under your name.

### 1.2 Stargazing on the star plaza (sector 9)

1. **Arrive.** On the star plaza two tartan blankets with bolster cushions lie on the star tiles, both facing east toward the tree, each with a small brass star set into the tile at its foot. Standing beside one shows `E  Lie back and stargaze`.
2. **Lie back.** The camera sinks and tips back over 1 s until you are lying on the blanket, looking up and east over the tree. The Christmas tree sits low in the frame with the arrival arch framing it.
3. **Night falls.** Over 3 s your sky drains from golden hour through indigo to near-black. Lamps, windows and the tree's lights stay lit (they are emissive), the snow stops, and the haze turns navy. The bright stars prick through first, then the faint ones, then the Milky Way rises overhead.
4. **The constellation.** A patch of sky above the tree is noticeably richer in stars. At 6.5 s a shooting star streaks toward it, and from 7 s faint cyan lines draw themselves from star to star, each led by a tiny spark: the jaw, the crown, the hairline, the brows, the eyes, the nose, the mouth. It is a constellation portrait of the puzzlemaker, gazing down over the tree.
5. **Caption, then a wink.** A caption fades in low on the screen: "The Puzzlemaker", with "A constellation for Codemas" beneath it (copy to be confirmed by the owner). A moment later the face winks.
6. **Linger.** Look around freely. Now and then a shooting star crosses the sky, and it is the same one for everyone stargazing at that moment.
7. **Get up.** Esc, E, or "Stop stargazing". The night lifts over 1.5 s as the camera sits you up, and you are standing beside the blanket.
8. **What others see.** Others see golden hour. You are lying on the blanket, with "Stargazing" under your name.

### 1.3 Through the great telescope

Inside the dome, at the foot of the observing ladder, the prompt reads `E  Look through the telescope`. The screen fades through dark into a brass eyepiece view of the same night sky at 2× (night falls while you look). Zooming from 1.5× to 8× makes the stars grow a little and reveals fainter ones, so the portrait gains stipple detail as you zoom in on an eye. At 4× and above, two small extras hide in the sky for the curious: a ringed planet near the portrait's ear and a smudge of a spiral galaxy. Leave the same way. Others see you leaning at the ladder with "At the telescope" under your name.

The first full reveal plays once per session; later visits use a 3 s quick reveal (section 3.7). Nothing here touches the daily puzzle. Undiscovered places stay `???`, today's gift is never marked, and every exit returns you to normal play.

---

## 2. Controls

In every state an exit is one action away: Esc, E, or the on-screen button. Each of these also ends the activity:

- a modal opening;
- M (map) or L (leaderboard), which leave first and then open;
- the cinematic or recovery camera starting;
- sign-out;
- an error inside the activity.

The framework guarantees all of these (section 9.1).

| State | Keyboard and mouse | Touch |
|---|---|---|
| Near a station | E starts. The prompt capsule shows `E  Look through the spyglass`. | Tap the prompt capsule, which is a 44 px button on touch. |
| Lookout | **Mouse** aims (pointer locked).<br>**Wheel** or **+ / −** zooms.<br>**Arrows or WASD** aim at 40°/s ÷ z^0.6, for keyboard-only players.<br>**Click or Space**: zoom in on the focused label, or step through zoom presets if none is focused.<br>**Tab / Shift+Tab** cycles visible labels, and **Enter** zooms in on one.<br>**R** recentres on the tree.<br>**E or Esc** leaves. | **Drag** with one finger aims (the scene follows the finger).<br>**Pinch** zooms.<br>**Tap a label** to zoom in on it.<br>**Double-tap** steps zoom presets.<br>**+ / −** buttons on the right edge.<br>**Done** leaves. |
| Stargazing (blanket) | **Mouse** looks.<br>**Wheel** zooms 1–2.5×.<br>**Space or click** skips the reveal.<br>**E or Esc** gets up. | **Drag** looks.<br>**Pinch** zooms.<br>**Tap** skips the reveal.<br>**Done** gets up. |
| Telescope | **Mouse** aims.<br>**Wheel or + / −** zooms 1.5–8×.<br>**Space or click** skips the reveal.<br>**E or Esc** steps back. | **Drag**, **pinch**, **tap** to skip.<br>**Done** steps back. |

**Pointer lock.** Activities ask for pointer lock on entry. Pressing E is a user activation, and a player who was already locked stays locked. Any loss of pointer lock ends the activity, whether from Esc, Alt-Tab or a click outside, so Esc always leaves in one press, matching what players expect. After an Esc exit the mouse is free and the usual "Click to play" capsule returns, exactly as after Esc in play. After an E exit the lock is kept and you can walk straight away.

**Mouse not locked.** If the lock is refused, or you entered with the mouse free, dragging with the left button looks around, and the bar's button and the labels can be clicked. With the mouse free:

- if the menu is open, Esc closes the menu first;
- otherwise, Esc leaves the activity.

**Station guards.** A station's prompt appears only when you are grounded and not in a modal or the map. The spyglass prompt also needs you to be on the gallery deck: `player.pos.y > deckY + 0.8` and outside the lamp-room radius. This stops it showing through the wall from the stair.

---

## 3. Mechanics and tuning

### 3.1 Lookout camera

| Constant | Value |
|---|---|
| Prompt radius | 2.2 m from the spyglass pivot (deck + 1.32) |
| Eye | spyglass spot + (0, 1.45, −0.30), local to the spot's yaw |
| Near plane | 1.0 m while looking (restored to 0.1 on exit). This clips the railing and spyglass in front of the eye and gives 10× more depth precision for distant surfaces at high zoom. |
| Far plane | 7000, unchanged. The world ends at about 900 m, so nothing is ever far-clipped. |
| Yaw window | ±100° around the bearing to the tree, with a 6° rubber band at the ends (every POI is within ±72°) |
| Pitch | −25° to +35° (every label anchor is between −8.3° and +4.9°) |
| Zoom | 1–10×, entering at 2.2× (which puts the Frozen Lake and Ski Lodge labels just inside the rim). Presets: 1, 2.5, 5, 10. |
| Field of view | `fov(z) = 2·atan(tan 36° / z)`: 72° at 1×, 32.3° at 2.5×, 16.5° at 5×, 8.3° at 10× |
| Mouse | 0.0022 rad/px ÷ z^0.9. At 1× this matches walking. |
| Touch drag | 0.0045 rad/px ÷ z^0.9 |
| Keys (aim) | 40°/s ÷ z^0.6 |
| Wheel | `z *= exp(−deltaY · 0.0011)` (deltaY × 16 when deltaMode is lines). One notch is about ×1.12. |
| Keys (zoom) | ×1.8 per second held |
| Pinch | `z *= d / d0` |
| Smoothing | aim τ 0.07 s, zoom τ 0.12 s in log z, both as `k = 1 − exp(−dt/τ)` |
| Focus | the label nearest the view centre within max(1.5°, 0.12 · fov/2), with 250 ms hysteresis |
| Zoom-in glide | 0.7 s cubic in-out of yaw, pitch and log z, to `clamp(distance / 70, 2, 10)`. For example: observatory 2.4×, tree 4.9×, castle 6.7×, Rushmore 8.3×, mill 9.6×. |
| Fog | density × `1 / (1 + 0.22 (z − 1))`, so at 10× it is ×0.34. At 670 m that leaves 3.6% fog, against 28% at 1×. The spyglass "cuts the haze". |
| Level-of-detail bias | `ambience.lodScale = 1 / min(z, 4)` once z ≥ 1.5, else 1. It applies only to `Detail` (kit.tsx) and `InstancedProps` chunk culling, and not to `Forest`, whose near and mid levels cast shadows. |
| Snow | ×0.3 while looking |
| Memory | aim and zoom are remembered for the session and restored on the next look |

Why the near plane and fog behave this way: with near 0.1 and far 7000, distant coplanar surfaces shimmer once a 10× zoom magnifies the depth error, and near 1.0 fixes that for free. Fog scaling keeps the 580–670 m places legible. Without it the far ring sits under 27% haze, and zoom alone doesn't help. The far plane already covers the world.

**Level-of-detail bias.** At 4× and above, a place 440 m away counts as 110 m to `Detail`, so its doors, signs and props appear when you zoom in. The cost is bounded because a 4–10× view has a 20–8° field of view, so frustum culling removes almost everything else. The directional shadow box follows the player (±85 m), so far details never enter the shadow pass. Measure it as in section 12. If it adds more than 60 draw calls, clamp to `1 / min(z, 2.5)` or switch it off. The feature works without it.

### 3.2 Labels, occlusion and player dots

**Targets.** The targets are the 10 POIs other than the Lighthouse, plus spawn and the tree, for 12 labels. Anchors sit at the POI centre (`clockPos(hour)`) at a height above the pad. These heights are tunable, and each POI may later export a `LABEL_Y`.

| lake | mill | ski | library | station | springs | observatory | bakery | castle | rushmore | spawn | tree |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 6 | 8 | 14 | 10 | 10 | 6 | 16 | 10 | 24 | 30 | 10 | 61 |

**Content matches the map exactly.** A label shows its name only if `visited.includes(id)`, and otherwise `???`. It gets the blue hour badge (`has-q`) only when the map would show it (`known && hasQ`, using MapView's rule). The spyglass never reveals more than the map does.

**Projection.** One pass per frame inside the activity's `frame()`, with no allocations:

1. Project the anchor and convert it to CSS px.
2. Hide the label if it is behind the camera or outside the eyepiece circle minus 12 px.
3. Fade it over the last 24 px before the rim.

DOM writes happen only when a label moves 0.5 px or more, using `transform: translate3d(...)`. Text changes at 4 Hz at most. Distances are horizontal from the eye to the place's centre, rounded to 5 m below 100 m and to 10 m above.

**Overlap.** Labels are sorted by distance. When two boxes intersect, the farther one is nudged down by its height + 4 px. With at most 16 labels that is fewer than 256 checks.

**Occlusion** runs at 4 Hz. For each label, sample the ray from the eye to the anchor at 24 points:

- inside the tree if `hypot(x, z) < treeEnvelope(y)` and `y < TREE.height`;
- under the land if `y < groundHeight(x, z) + 1.5`.

That is 12 × 24 × 4 ≈ 1,150 cheap calls a second. Occluded labels drop to 45% opacity. Their focus card says "Behind the tree from here" or "Over the hill from here". From the gallery this always applies to the Old Mill, which is 0.3° from the tree's axis at 670 m.

**Player dots.** Up to 24 remote players between 25 m and 800 m (players on the gallery are visible directly). Each is a 10 px coat-coloured dot in the `.map-other` style, anchored at head height and occlusion-tested on the same 4 Hz tick. The focused dot shows their name, their distance, and their activity if they have one ("Stargazing"). At 10× a player 600 m away is about 24 px tall anyway, so the dot fades out at zoom ≥ 6 for players within 400 m.

**Screen readers.** A visually hidden `aria-live="polite"` region announces focus changes, debounced to 600 ms, for example "Ice Castle, 470 metres. Glassy towers, a throne and a frozen fountain."

### 3.3 The beam

- **Shared phase.** The beam angle comes from the wall clock: `beamAngle(now) = ((now / 1000) · 0.45) mod 2π`, exported by the lighthouse. Every client then sees the beam pointing the same way. Today it accumulates per-client `dt` in `Animated()`, so the phases differ. With two opposite cones, a given direction is swept every 7.0 s.
- **The long beam.** It is lazy and mounted only during a local lookout. Two additive cones share the lens origin and the beam angle:
  - 640 m long, radius 0.6 m at the lens to 22 m at the end, open-ended, double-sided;
  - colour `#ffe3a8`, alpha `0.10 · (1 − s)^1.6 · |N·V|^1.5 · (0.75 + 0.25 · dust)`, where s is the distance along the cone from 0 to 1 and dust is a 3D value noise drifting at 0.4 m/s;
  - alpha also × `smoothstep(2, 6, distance to camera)`, so the eye is never inside a bright apex;
  - scene fog applied, depth test on, depth write off, renderOrder 10, like the existing 'air-beam'.

  The existing 30 m cones stay. Near the lens the two overlap, which reads as "brightest at the source".
- **Lit labels.** When the beam's bearing from the lens is within 3° of a label's bearing, the label gets `.is-lit` (a warm inner glow) for 700 ms.
- **Shoulder flush.** When the beam's direction is within 6° of the view direction, the eyepiece rim gets a warm radial flush (opacity 0 → 0.22 → 0 over 0.5 s).

### 3.4 Stargazing rigs

| Constant | Value |
|---|---|
| Blanket prompt | 1.6 m from (blanket.x, 0.9, blanket.z) |
| Blanket eye | blanket centre + (0, 0.42, −0.70), local: head on the bolster |
| Blanket look | starts facing east (local +Z = world +X) at pitch 40°. Pitch 15–88°, yaw ±120° from east with a soft edge. |
| Blanket zoom | 1–2.5× (fov 72° to 32°), wheel and pinch as in 3.1 |
| Blanket glide | 1.0 s using the director's blend (moves 1.2 m down and back, pitching up to 40°) |
| Telescope prompt | 1.8 m from the ladder foot (section 4.2) |
| Telescope eye | POI-local (0, 30, −9), a virtual eye above the dome so nothing is in the near field, with near 1.0. The eyepiece mask hides that the eye isn't at the real eyepiece. |
| Telescope entry | framework fade (0.35 s out, 0.45 s in, with the iris opening) instead of a glide, because a glide would pass through the dome |
| Telescope aim | starts on the portrait centre. Azimuth ±60° around east, elevation 12–88°. |
| Telescope zoom | 1.5–8×, entering at 2×. Sensitivity and smoothing as in 3.1. |
| Faint stars with zoom | every star has a reveal zoom `zr`: 1 for naked-eye stars, 1.6–6 for telescope-only stars by brightness rank. It fades in over z from zr to 1.25·zr. Point size × z^0.35. |

Stargazing has no near-plane or fog-scale change at the blankets. The telescope sets near 1.0.

### 3.5 Night ambience (local only)

The framework's ambience service (section 9.1) eases these targets. Stargazing sets `night` to 1 on entry and 0 on exit. Every value lerps with `night` (eased with smoothstep). Duration in is 3.0 s for the first reveal and 1.5 s for a quick reveal; duration out is 1.5 s.

| Setting | At night = 1 |
|---|---|
| Hemisphere light | × 0.25 |
| Sun (`Sunlight`) | × 0.12, colour lerps to `#a8b8ff` (moonlight). Shadows stay as moon shadows. |
| `scene.environmentIntensity` | × 0.3 |
| Fog colour and `scene.background` | `#1a2142`, the night horizon colour, so the land melts into the sky |
| Fog density | × 0.8 |
| Snow | × 0 |
| drei `<Stars>` in Sky.tsx | hidden once night > 0.25 |
| Sky.tsx dome | untouched. The night dome draws over it (3.6). |
| Bloom and tone mapping | unchanged. Emissive lamps, windows and the tree glow brighter against the dark, which is the night look. |
| HUD glass | `data-ambience="night"` on `<html>` once night > 0.55 (removed below 0.45), switching the glass tokens to the dark set (section 7) |

### 3.6 The sky

The sky is one lazy `NightSky` group, portaled to the scene root. It copies the camera position every frame, so the sky has no parallax. Every vertex shader writes `gl_Position.z = gl_Position.w` (Sky.tsx's far-plane trick). All materials are `transparent`, `depthTest` on, `depthWrite` off and `fog: false`. Because three draws transparent objects after opaque ones, these pass only where the depth buffer is still 1.0, which is the sky. Draw order:

| Draw | renderOrder | What |
|---|---|---|
| Night dome | −9 | Alpha = night (smoothstep). Zenith `#05070f`, horizon `#1a2142`. Airglow (green-blue, +0.02) between 2° and 12° elevation. A faint warm glow within ±25° of east on the horizon (the tree's lights, ×0.5). Milky Way (below). ±0.5/255 triangular dither against banding. |
| Field stars | −8 | One `Points` with ~7,000 stars (below) |
| Portrait stars | −8 | One `Points` with ~900 stars, reveal and wink uniforms |
| Constellation lines | −7 | Screen-space quads, about 50 segments |
| Sparks | −7 | One `Points` with 8 points: the line-drawing heads, used only during the reveal |
| Shooting stars | −6 | One mesh with 2 streak quads |
| Moon and extras | −6 | One mesh: crescent quad, ringed-planet quad, galaxy quad (optional) |

That is about 8 draw calls in all.

**Milky Way.** A band along a great circle through the north and south horizon, tilted 20° west of the meridian so that it passes 10–20° west of the zenith. That keeps it clear of the face in the east, at least 40° away. It is drawn in the dome shader:

- brightness `exp(−d² / (2·8°²))`, where d is the angular distance from the circle;
- × fbm (4 octaves) for clumps, minus a darker rift where a second fbm > 0.6;
- peak colour linear (0.10, 0.11, 0.14).

If the dome costs more than 0.5 ms of GPU time, bake it once into a 512×256 render target on first mount.

**Field stars.** Generated once, seeded (`mulberry32(0xC0DE5)`), into typed arrays:

- 3,200 naked-eye stars, uniform over the sky above −5° elevation;
- 1,800 Milky Way stars (Gaussian, σ 6° around the band), magnitudes 4.5–7;
- 2,000 telescope-only stars (magnitudes 6.5–8.5, reveal zoom 1.6–6).

Magnitudes for the naked-eye set follow the real count law, N(< m) ∝ 10^0.47m, by inverse sampling `m = 6.5 + log10(u) / 0.47` for `u ∈ [3e−4, 1]`. That gives a few stars near magnitude −1 and most near 5–6.

| Property | Rule |
|---|---|
| Flux | `F = 10^(−0.4 (m − 1))` |
| Intensity | `clamp(F, 0.04, 3)^0.75`. Values above 1 bloom (threshold 0.9), giving bright stars a soft halo. |
| Size | `(1.0 + 1.8 · clamp(F, 0, 3)^0.4) · DPR` px |
| Colour | from a colour index drawn on [−0.3, 1.8], peaked near 0.6, through a 5-stop ramp: `#cad7ff`, `#f4f6ff`, `#fff4ea`, `#ffe2b8`, `#ffc29a` |
| Twinkle | intensity × `1 + 0.22 · sin(t · (2.1 + 3.7 h1) + 6.28 h2) · (0.4 + 0.6 (1 − el/90°))`, so it is stronger near the horizon |
| Extinction | × `smoothstep(0°, 12°, el)` |
| Inside the portrait's ellipse | field stars are kept with probability 0.25 so the face reads |

**Portrait placement.** `PORTRAIT_CENTER` is azimuth 90° (world +X, east, toward the tree) at elevation 46°, and `PORTRAIT_SPAN_DEG` is 44 (chin at 24°, crown at 68°). The mapping is gnomonic:

```
C = (cos 46°, sin 46°, 0)    R = (0, 0, 1)    U = (−sin 46°, cos 46°, 0)
dir(x, y) = normalize(C + tan(22°) · (x · R + y · U))
```

Image right maps to R (south), so the face appears as it does in the photo, not mirrored. From the blankets the tree's star sits at about 10° elevation, 14° below the chin. The great telescope is already built tilted to about 45° toward local +Z, so it physically points at the face, a detail worth keeping.

**Portrait stars.** Brightness `b` runs from 0 to 1.

| Property | Rule |
|---|---|
| Intensity | `0.35 + 1.9 · b^1.2` |
| Size | `(1.4 + 3.2 · b^1.5) · DPR · z^0.35` px |
| Colour | the field ramp, biased 10% toward warm white, so the face belongs to the sky rather than looking pasted on |
| Visibility | the first `nNaked` stars (360) are naked-eye. The rest (540) reveal with zoom (3.4). |
| Reveal | per-star `aReveal` is its rank from 0 to 1. Alpha = `smoothstep(aReveal, aReveal + 0.15, uStarReveal)`. |

**Constellation lines.** Quads expanded in screen space in the vertex shader, because WebGL lines are 1 px:

- both endpoints are projected, then offset along the screen-space perpendicular by `1.5 px · DPR / 2` with a 1 px soft edge;
- colour `#8ff3ff` (the observatory's star-crystal cyan), alpha 0.28;
- while a segment draws, alpha starts at 0.42 and decays to 0.28 over 0.6 s;
- each end is shortened by 0.35° (classic star-chart gaps at the stars).

Per vertex there is `aAlong` (0 to 1) and per segment `aStart` and `aDur`. The fragment discards where `aAlong > clamp((uT − aStart) / aDur, 0, 1)`. Sparks are the current head of each drawing segment, at most one per group (7). The CPU writes them into the 8-point buffer only during the reveal. `three/addons/lines/LineSegments2` is an acceptable fallback, using dashes for the draw-in.

**Shooting stars.** The schedule is deterministic, so co-stargazers see the same ones:

- time is cut into 12 s slots, `k = floor(Date.now() / 12000)`, with `rng = mulberry32(hash(k))`;
- a slot has a meteor with probability 0.35 (about 1.75 a minute);
- start offset 0–10 s into the slot; start azimuth within east ±70°, elevation 35–75°;
- angular length 8–14°, duration 0.6–0.9 s;
- head `#fff2c8` at intensity 2.2 (it blooms), tail fading to cyan-white;
- a pool of 2.

The scripted reveal meteor (3.7) uses the same mesh.

**Optional dressing.**

- A slim crescent moon low in the north-east (elevation 12°, 1.6° across, lit limb toward the north-west where the sun went down), `#fff1d6`, with a faint halo. It is storybook rather than astronomy, and a toggle.
- At telescope zoom 4× and above: a 0.25° ringed planet near the portrait's ear (image left, 0.9 face units out) and a 0.6° spiral-galaxy smudge at azimuth 120°, elevation 58°.

**The wink.** The JSON lists the upper-lid stars of one eye and that eye's centre star. The star and line shaders both read `aWink` (lid drop in face units, otherwise 0) and offset the position by `−U · tan(22°) · aWink · uWink`. `uWink` runs 0 → 1 → 0 over 280 ms (ease-in-out), and the eye star dims to 30% at the closed point. When the owner toggles it on, it plays once at the end of the first reveal and afterwards with probability 0.25 every 40 s.

### 3.7 Reveal timeline

| Time (s) | First reveal in a session |
|---|---|
| 0.0–1.0 | Camera glide (blanket) or fade (telescope) |
| 0.0–3.0 | Night 0 → 1 |
| 1.0–4.5 | Field stars fade in by brightness, brightest first. Twinkle starts. |
| 2.0–6.0 | Portrait stars fade in by rank (`uStarReveal` 0 → 1) |
| 4.0–6.0 | Milky Way fades in |
| 6.5–7.3 | Scripted shooting star from upper left, ending at the crown |
| 7.0–11.0 | Lines draw by group, overlapping: jaw 7.0–7.9, crown 7.6–8.3, hairline 8.0–8.7, brows 8.6–9.3, eyes 9.1–9.9, nose 9.6–10.3, mouth 10.1–11.0. Within a group, segments draw in polyline order, each led by a spark that fades 0.3 s after its segment completes. |
| 11.3 | Caption rises in (0.8 s), holds 6 s, fades out over 0.6 s |
| 12.5 | Wink, if enabled |
| from 2.0 | Skip hint, until skipped or 11 s |

- **Skip** (Space, click or tap): everything jumps to its end state over 0.4 s, and the caption still shows.
- **Quick reveal** (later visits in the session, tracked in `sessionStorage['codemas-skyview-seen']`):
  - night falls over 1.5 s;
  - field and portrait stars fade in over 0.5–2.0 s;
  - all groups draw at once from 1.5 to 3.0 s;
  - there is no scripted meteor and no caption, and the wink has a 25% chance.
- **Reduced motion:**
  - fade cut instead of the camera glide;
  - stars and lines fade in rather than draw;
  - no sparks, no wink, no shooting stars;
  - the caption fades without rising.
- **Hidden tab:** the timeline pauses while `document.hidden`.

### 3.8 The portrait pipeline

**Photo requirements.** Send these to the owner verbatim:

- facing the camera, head level, eyes open, looking into the lens;
- a neutral expression or a closed-mouth smile;
- soft, even light from the front (window light or overcast outdoors), no hard side shadows;
- a plain background that contrasts with your hair, such as a light wall for dark hair;
- the whole head and the tops of the shoulders in frame, with the face 40–60% of the picture's height;
- at least 800 px on the short side (1500 px is ideal), JPEG or PNG (not HEIC), shot at eye level from at least 1 m away;
- no hat; ideally no glasses, and no hair over the eyes.

The photo stays on the owner's machine in `scripts/portrait/input/` (gitignored) and is never committed or shipped. Only a JSON of star coordinates ships.

**Script.** `scripts/portrait/make_portrait.py`, Python 3 with Pillow 12 and numpy 2 only. Usage goes in its docstring.

```
python3 scripts/portrait/make_portrait.py PHOTO --out src/activities/skyview/portrait.json
        [--debug scripts/portrait/out/portrait.png] [--stars 360] [--extra 540] [--seed 7]
        [--eye-left X,Y] [--eye-right X,Y] [--mouth X,Y] [--chin X,Y] [--crown X,Y]   # photo px; image left/right
        [--crop X,Y,W,H] [--no-bg] [--name "The Puzzlemaker"] [--subtitle "A constellation for Codemas"]
python3 scripts/portrait/make_portrait.py --placeholder --out src/activities/skyview/portrait.placeholder.json [--debug ...]
python3 scripts/portrait/make_portrait.py --preview src/activities/skyview/portrait.json --debug out.png   # after hand edits
```

**Steps:**

1. **Load.** Apply `ImageOps.exif_transpose`. Apply `--crop` if given, otherwise auto-crop to the silhouette's head and shoulders with a 6% margin. Resize to 512 px tall.
2. **Silhouette.** Take the median colour of the outer 4% ring. Compute RGB distance from it and threshold by Otsu. Clean up with Pillow `MinFilter(5)` then `MaxFilter(7)`. Flood-fill the background from the border (`ImageDraw.floodfill` on the mask). The subject is everything not connected to the border, which also fills holes. `--no-bg` skips this step, for busy backgrounds; the user then supplies `--crop`.
3. **Face region.** Skin mask by the YCbCr rule (Cb 77–127, Cr 133–173) inside the silhouette. Take the largest blob in the top 70%, and cut the neck where the blob's width falls below 70% of its maximum, below the widest row.
4. **Anchors.**
   - **Eyes:** a difference-of-Gaussians band-pass of the luminance. The darkest horizontal band 30–55% down the face box, excluding the brow band above it. Within ±4% of that row, the two darkness peaks left and right of the midline. Accept only if the inter-ocular distance (IOD) is 0.30–0.55 of the face width; otherwise use template positions and print a warning.
   - **Mouth:** the darkest band 65–85% down, centred on the eye midline.
   - **Chin:** the bottom of the skin blob on the midline.
   - **Crown:** the top of the silhouette above the midline.
   - Any CLI flag overrides detection.
5. **Template.** In IOD units from the eye midpoint, y down:

   | Feature | Points |
   |---|---|
   | Eyes | (±0.5, 0) |
   | Brows | arcs (±0.25, −0.32) → (±0.55, −0.40) → (±0.85, −0.30) |
   | Nose | (0, 0.15) → (0, 0.78), nostril wings (±0.25, 0.85) |
   | Mouth | corners (±0.40, 1.18), upper lip (0, 1.10), lower lip (0, 1.30) |
   | Chin | (0, 1.80) |
   | Jaw | (±1.10, 0.30) → (±1.00, 1.10) → (±0.60, 1.65) → chin |
   | Hairline | (±1.00, −0.60) → (0, −1.10) |
   | Crown | (±1.10, −0.60) → (±0.90, −1.60) → (0, −1.90) |

   Each eye is a closed loop: an upper lid (3–4 points) and a lower lid (2–3 points).
6. **Fit.** An anisotropic similarity: x scale from the measured IOD; y scale by least squares on eye-to-mouth (template 1.18) and eye-to-chin (1.80); rotation from the eye line; translation at the eye midpoint.
7. **Snap.** Move each template vertex along its normal to the strongest gradient (Sobel of the luminance, blur σ 1.5) within 3% of the face height. The jaw snaps to the skin-mask boundary, the hairline to the skin mask's top edge, and the crown to the silhouette's top edge.
8. **Tone and detail.**
   - Tone T: luminance stretched between its 2nd and 98th percentiles.
   - Detail D: `|DoG(σ 1.2, σ 3.5)| + 0.6 |∇L|`, divided by its 99th percentile, gamma 0.7.
   - Gaussians use separable numpy convolution or `np.fft.rfft2`.
9. **Density.** `ρ = silhouette · (0.12 + 0.88 D) · (0.75 + 0.5 faceOval)`, where faceOval is a soft ellipse around the face box. Below the chin ρ is ×0.35 and fades to 0 at y = −1.3 face units, for a hint of shoulders.
10. **Stippling.** Weighted Lloyd relaxation (Secord-style) on a 256 × 256·aspect grid with N = stars + extra (900):
    - initialise by sampling proportional to ρ with jitter;
    - run 40 iterations, each assigning every pixel to its nearest point (chunked numpy broadcasting, 4,096 px × N per chunk) and moving each point to the ρ-weighted centroid of its cell;
    - reseed empty cells at random high-ρ pixels.

    It takes about 10–20 s.
11. **Brightness.** `b = 0.55 T + 0.45 D`, averaged over each star's cell, then rank-mapped:
    - the top 6% to 0.85–1;
    - the next 24% to 0.55–0.85;
    - the remaining 70% to 0.10–0.55.

    The brightest `--stars` become naked-eye. The rest get reveal zooms 1.6–6 by rank.
12. **Lines.**
    - Snap each line vertex to the nearest star within 0.03 face units with b ≥ 0.5. If there is none, insert a star there with b 0.7 (naked-eye).
    - Eye-centre stars get b = 1.
    - Simplify each feature with Douglas–Peucker (tolerance 0.02) to 3–8 vertices, for about 45–60 segments in all: jaw 8, crown 6, hairline 5, brows 6, eyes 12, nose 5, mouth 8.
    - Order the segments for drawing by group, then along each polyline.
13. **Normalise.** y = +1 at the crown and −1 at the chin (y up). x uses the same scale, centred on the midline, so x spans ±aspect. Round coordinates to 3 decimals and b to 2.
14. **Debug PNG.**
    - Left panel: the photo in grey at 40%, with stars as white dots sized by b, lines in cyan, anchors as magenta crosses, and a 0.25-unit grid.
    - Right panel: a "sky preview" on black, with stars drawn as they will look (sizes, a soft glow) and lines at the game's alpha. This is the panel for judging the likeness.

**JSON format.** About 14 KB raw and 6 KB gzipped. It contains no image data.

```json
{
  "version": 1,
  "name": "The Puzzlemaker",
  "subtitle": "A constellation for Codemas",
  "aspect": 0.78,
  "nNaked": 360,
  "stars": [[0.012, 0.457, 1], [-0.204, 0.181, 0.97]],
  "zr": [1, 1],
  "lines": [[12, 40, 0], [40, 41, 0]],
  "groups": ["jaw", "crown", "hairline", "brows", "eyes", "nose", "mouth"],
  "anchors": { "eyeL": [-0.21, 0.18], "eyeR": [0.21, 0.18], "mouth": [0, -0.42], "chin": [0, -1], "crown": [0, 1] },
  "wink": { "eye": "R", "lid": [51, 52, 53], "star": 50, "drop": 0.05 },
  "source": { "tool": "make_portrait.py 1", "seed": 7 }
}
```

`stars` are ordered naked-eye first, each part by b descending, so the first `nNaked` are the naked-eye set. `zr` gives the reveal zoom per star. `eyeL` and `eyeR` are image left and right (the viewer's), not the subject's. Lines are hand-editable: edit the indices, then rerun with `--preview` to see the result.

**Placeholder.** `--placeholder` draws a snowman in a top hat with Pillow: a round head, a hat whose brim is the "hairline" and whose top is the "crown", coal brows, coal eyes, a carrot nose and a coal smile, shaded with a soft radial gradient. It runs the same stippling, and builds the lines straight from the drawn geometry (no detection). Its name is "The Snowman" and its subtitle "A placeholder constellation". It is committed as `portrait.placeholder.json`.

**Loader.** `portrait.ts` uses `import.meta.glob('./portrait*.json')`. It picks `portrait.json` when present and falls back to the placeholder; `?portrait=placeholder` forces the placeholder. If both fail, stargazing still works, with stars only and no lines or caption, plus one `console.warn`.

---

## 4. Layout

Neither feature needs terrain changes.

### 4.1 Lighthouse, hour 8

**Frame.** POI centre c = (−285.79, 0, 165.00), yaw θ = 120°:

`world = (−285.79 − 0.5·x + 0.866·z,  y,  165.00 − 0.866·x − 0.5·z)`

**Gallery.** From the brief to the finisher:

- deck at least 24 m above the knoll top (the knoll top is at local y = 6, so `deckY ≥ 30`);
- deck at least 1.5 m deep all round, with a railing about 1.05 m high;
- a clear 2 × 2 m spot on the tree-facing side (local +Z from the tower axis);
- requested here: the lens, which is the beam origin, at least 2.4 m above the deck, so the beam clears heads and the spyglass eye. In today's model the lens is 1.37 m above the deck.

**Spyglass.**

- Centred in the spot, 0.55 m in from the railing, facing local +Z. Pivot at deck + 1.32.
- Foot plate 0.72 m across.
- Collider: a cylinder r 0.2, half-height 0.55, on the column.
- Prompt anchor at the pivot.
- Eye at spot + (0, 1.45, −0.30).
- Until the finisher exports `SPYGLASS_SPOT`, use today's tower geometry, with the tower axis at local (4, −13):

| | Local | World |
|---|---|---|
| Spot | (4.0, 30.4, −10.1) | (−296.5, 30.4, 166.6) |
| Eye | (4.0, 31.9, −10.4) | (−296.8, 31.9, 166.7) |

**Field of regard.** Looking straight down the tree bearing from the eye is bearing 60.7°, so "Facing north-east". The lamp room stays out of the ±100° window: at 100° the line of sight passes 2.5 m from the tower axis.

**Bearings from the eye.** Left and right are relative to the tree; "elev" is the elevation of the label anchor.

| Target | Bearing | Distance | Elev | Zoom-in |
|---|---|---|---|---|
| Observatory | 72° left | 170 m | −5.3° | 2.4× |
| Gingerbread Bakery | 59° left | 332 m | −3.8° | 4.7× |
| Ice Castle | 44° left | 471 m | −1.0° | 6.7× |
| Mount Rushmore | 30° left | 579 m | −0.2° | 8.3× |
| Frozen Lake | 15° left | 647 m | −2.3° | 9.2× |
| The Tree | 0° | 340 m | +4.9° | 4.9× |
| The Old Mill | 0.3° right (behind the tree) | 670 m | −2.0° | 9.6× |
| Ski Lodge | 14° right | 649 m | −1.6° | 9.3× |
| Cozy Library | 29° right | 583 m | −2.2° | 8.3× |
| Train Station | 44° right | 477 m | −2.6° | 6.8× |
| Spawn | 59° right | 342 m | −3.7° | 4.9× |
| Hot Springs | 71° right | 178 m | −8.3° | 2.5× |

**Gift spot.** The lamp-room hiding spot may move up to the gallery. Ask the finisher to keep it at least 4 m from the spyglass spot, ideally on the seaward side. The prompt-priority rule (9.1) protects the gift prompt either way.

**Optional later.** A second spyglass spot on the seaward side, aimed at the shipwreck, reusing the same activity with a different yaw window. The finisher would need to leave room for it.

### 4.2 Observatory, hour 9

**Frame.** Centre (−330, 0, 0), θ = 90°:

`world = (−330 + z,  y,  −x)`

Local +Z is world east, toward the tree.

**Blankets.** Two, on the star plaza at plaza angles ±40° (the plaza's own convention: `x = sin a · R`, `z = 7 + cos a · R`) and R = 8.0:

| | Local | World |
|---|---|---|
| Blanket A | (+5.14, 0.08, 13.13) | (−316.87, 0.08, −5.14) |
| Blanket B | (−5.14, 0.08, 13.13) | (−316.87, 0.08, +5.14) |

- Each is 1.0 × 2.0 m with its long axis along local Z, facing +Z (east), with the bolster at the −Z end.
- They have no colliders (they are flat).
- Clearances:
  - walk centreline 5.1 m;
  - orrery's outer orbit about 2.6 m;
  - nearest lamp (48°) 3.9 m from the blanket's corner;
  - visitor telescope (the 'tripod' gift spot) 6.8 m;
  - benches at least 8 m.
- **Reserve:** plaza angles ±(30–50)°, R 6.8–9.6, free of props and colliders.

**Telescope station.**

- The ladder is at local (0.25, −12.9) with yaw 0.15 and a 2.1 m platform (poi.ts). Its foot is at about (0.34, −12.31).
- Station anchor at local (0.40, 1.2, −11.6), radius 1.8.
- The 'telescope' gift spot at (−1.5, −7.5) is 4.5 m away. Prompt priority covers any overlap.

**Telescope virtual eye.** Local (0, 30, −9), world (−339, 30, 0). The drum and dome top out at 15.3 m.

**Sightline.** From the blankets, the arrival arch crown sits at 10.3° elevation (it frames the tree), the walk lamps at about 14°, and the tree's star at 10.3°. The portrait's chin is at 24°. Ask the observatory builder to keep the east sky from the plaza clear above 18° elevation.

---

## 5. Art

Storybook low-poly, vertex colours, no textures except the existing glow sprite, and no shadow casters.

**Spyglass.** About 1.4k triangles in 3 draws: pedestal, head, and glint. It sits inside `Detail range={140}`.

| Part | Spec |
|---|---|
| Foot plate | r 0.36, 0.05 m, cast iron `#2e3238` with a `#4a5058` bevel ring and 4 bolt heads |
| Column | octagonal, r 0.13 → 0.09, 1.05 m tall, iron, with a small brass compass-rose plate (thin crossed boxes) facing the gallery |
| Collar and yoke | brass collar r 0.11 (yaw bearing). Two brass yoke plates 0.03 × 0.22 × 0.12 at ±0.09, up to the pivot at 1.32. |
| Tube | brass `#c9a23a` with `#8a6a22` bands, 1.15 m long: 0.35 m behind the pivot, 0.80 m in front. Three draw-tube sections, r 0.075, 0.062 and 0.05. A leather grip `#6b3e26` on the middle section. A sunshade ring r 0.088 at the front, a dark lens `#1a2230`, and a black eyepiece cup r 0.035. |
| Glint | 0.18 m additive sprite (`useGlowTexture`) at the objective, `#ffe3a8`, opacity 0.6, with a slow ±15% shimmer |
| Pose | rests aimed at the tree, pitch −1° |

**Blankets.** One merged mesh (1 draw, about 300 triangles) inside the POI's `Detail`.

| Part | Spec |
|---|---|
| Blanket A | 1.0 × 0.03 × 2.0 m tartan, red `#a8443a` base with navy `#2e3466` stripes (3 lengthwise at 0.08 m, 4 crosswise at 0.05 m), matching the lawn blanket |
| Blanket B | navy base with cream `#efe3c8` and red stripes |
| Bolsters | cylinders r 0.12 × 0.75 m, cream, across the −Z end |
| Foot marker | a flattened brass octahedron star, 0.25 m, set into the tile 0.25 m past each blanket's foot, glow `#ffd27a` at 1.8 (as the plaza's band stars). It marks the station at night. |
| Mug | one enamel mug `#3b5f8a` beside blanket A |

**Night sky.** Section 3.6. The whole palette:

| Element | Colour |
|---|---|
| Zenith | `#05070f` |
| Horizon and fog | `#1a2142` |
| Airglow | +0.02 green-blue |
| Milky Way | cream-blue (0.10, 0.11, 0.14) with dark rifts |
| Star ramp | blue-white to orange (3.6) |
| Lines | `#8ff3ff` at 0.28 |
| Meteors | `#fff2c8` heads |
| Moon | `#fff1d6` |

The world at night: snow lit in moonlight blue, warm windows, the observatory's cool lamps, and the tree glowing on the eastern horizon under the face.

**Eyepiece (DOM, diegetic).**

- The circle has radius `min(46vh, 46vw)`.
- Outside it: rgb(8 10 18) at 0.90 at the rim, rising to 0.97 over 60 px.
- A 1.5 px brass ring, `#c9a23a` at 0.6.
- A soft lens vignette inside: transparent at 70% of the radius, rgb(0 0 0 / 0.18) at the rim.
- The reticle is four 9 px ticks around a 10 px gap, 1 px white at 0.75 with a 0.5 px dark halo. It is a range-finder mark, not a crosshair.

The telescope uses the same eyepiece.

**Long beam.** See 3.3: warm, faint and dusty, never a solid cone.

**Avatar poses** (Players.tsx, rigid transforms of the existing meshes):

- **lean-scope:** body pitched forward 0.12 rad at the hips, head down 0.1 rad.
- **recline:** rotated −1.25 rad about the hip pivot (0.9 m above the feet), with the back on the blanket and the head on the bolster. Broadcast `p` = (blanket.x, 0.93, blanket.z), which puts the hips 0.15 m above the blanket at its centre. Tune with section 12.

---

## 6. Multiplayer and persistence

**What others see.**

- **Lookout:** your avatar stands at the spyglass in the lean-scope pose, with a second name-tag line "At the spyglass".
  - The spyglass head follows your `act.aim` at 8 Hz, lerped with τ 0.25 s.
  - With several users it follows the most recent; with none it returns to the tree.
  - The local user's own spyglass head is hidden while they look, since the camera sits in it.
  - There is no exclusivity. A second user gets the side slot, 0.9 m to the right, in the stand pose.
- **Stargazing:** your avatar reclines on the blanket, with "Stargazing" beneath your name.
  - Seats are advisory: you take the nearest free blanket.
  - If both are taken you lie on the tiles 1.2 m beside the nearest one.
  - Simultaneous entry can overlap briefly, which is acceptable.
- **Telescope:** lean-scope at the ladder foot, facing the ladder, with "At the telescope".
- **Night is personal.** Your sky goes dark, and the people next to you stay in golden hour. Two people stargazing together each see night, see each other reclining, and see the same shooting stars (UTC slots) and the same constellation.
- **Shared beam.** The wall-clock beam phase means everyone sees the beam pointing the same way, both from the ground and through the spyglass.

**Presence.** `PlayerState` gains an optional `act`:

```ts
act?: { id: string; seat?: string; pose?: AvatarPose; aim?: [number, number]; zoom?: number }
```

- It costs about 40 bytes per message.
- `aim` is quantised to 0.02 rad and `zoom` to 0.1.
- Players.tsx adds `act` to its dedupe key, so changes go out within the existing 8 Hz cap and 2 s heartbeat.
- While a seat is active, the broadcast `p` and `yaw` are the seat's `avatarAt` and yaw; the local physics capsule never moves.
- When the activity ends, `act` is cleared and `p` goes back to the real position.
- The local backend's BroadcastChannel and Supabase realtime both carry the extra field unchanged.

**Persistence, core: none.**

- The night is local.
- The beam and meteors come from the wall clock.
- Aim and zoom are kept in memory for the session.
- Whether you've seen the full reveal is in `sessionStorage`.

There is no schema change, no RPC and no `backend.ts` change.

**Optional Phase 2: your star.** After the reveal, stargazers can place one star of their own in the night sky. Others see it in their coat colour, with the name shown when the centre mark is near it. Ship it only if the owner wants it.

```sql
-- supabase/migrations/000N_sky_stars.sql
create table public.sky_stars (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  az         real not null check (az >= 0 and az < 2 * pi()),            -- compass bearing, 0 = north (−Z), π/2 = east
  el         real not null check (el between radians(8) and radians(86)),
  updated_at timestamptz not null default now()
);
alter table public.sky_stars enable row level security; -- no policies: read and written only through the functions below
revoke all on public.sky_stars from anon, authenticated;

create or replace function public.place_star(p_az real, p_el real) returns void
language plpgsql security definer set search_path = public as $$
declare v_last timestamptz; v_az real := (p_az - 2 * pi() * floor(p_az / (2 * pi())))::real;
        v_el real := greatest(radians(8), least(radians(86), p_el));
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'no profile'; end if;
  select updated_at into v_last from sky_stars where user_id = auth.uid();
  if v_last is not null and v_last > now() - interval '10 seconds' then raise exception 'too soon'; end if;
  -- keep the constellation clear: nothing within 26° of its centre (az 90°, el 46°)
  if acos(greatest(-1, least(1, sin(v_el) * sin(radians(46)) + cos(v_el) * cos(radians(46)) * cos(v_az - radians(90))))) < radians(26)
    then raise exception 'inside the constellation'; end if;
  insert into sky_stars (user_id, az, el) values (auth.uid(), v_az, v_el)
  on conflict (user_id) do update set az = excluded.az, el = excluded.el, updated_at = now();
end $$;

create or replace function public.list_sky_stars() returns table (username citext, coat text, az real, el real)
language sql stable security definer set search_path = public as $$
  select p.username, p.avatar ->> 'coat', s.az, s.el
  from sky_stars s join profiles p on p.id = s.user_id
  order by s.updated_at desc limit 500
$$;

grant execute on function public.list_sky_stars() to anon, authenticated;
grant execute on function public.place_star(real, real) to authenticated;
revoke execute on function public.place_star(real, real) from anon;
```

**Phase 2 client changes.**

- `backend.placeStar(az, el)` and `backend.listSkyStars()`, fetched once on entering stargazing and cached for 60 s.
- Local fallback: your own star in `localStorage['codemas-sky-star']`, plus 12 deterministic demo stars (seeded names and coats) so the feature can be demoed offline.
- UI: a bar button "Place your star" (key P). The centre mark shows; a click places the star; a toast reads "Your star is in the sky". Afterwards the button reads "Move your star".
- Your own star is labelled "Your star" when focused.

---

## 7. UI and copy

All chrome uses the perf-pass Liquid Glass classes and tokens (`.lg`, `.lg-thick`, `.lg-sheen`, `.lg-lens`, `.lg-capsule`, `--text`, `--ease-panel`), Inter/SF for UI text, and Newsreader for the caption. Copy is sentence case: no all-caps, no middle-dot strings, and kbd chips where keys are named. Hit targets are at least 44 px on touch. Following the minimal-by-default rule, nothing appears while you play except the existing prompt.

**Layers, from back to front.**

1. Eyepiece mask and reticle (lookout and telescope), pointer-events none.
2. Labels and player dots (lookout).
3. Caption, skip hint and first-time hint.
4. The framework's activity bar.

The menu button and toasts stay above everything as today.

**Eyepiece.** An `@property --sv-r` (`<length>`) drives the iris. In: from `100vmax` to `min(46vh, 46vw)` over 0.6 s with `--ease-panel`. Out: the reverse over 0.35 s, via `usePresence`. Browsers without `@property` get an opacity fade. Under reduced motion it is instant.

**Labels** (`.sv-label lg lg-thick lg-capsule`):

- metrics from `.map-label`: 26 px tall, `.map-hour` badge 18 px, 600 12px text;
- the distance in `--text-2` with `font-variant-numeric: tabular-nums` and 6 px of space before it;
- the label hangs above its anchor (`translate: -50% calc(-100% - 6px)`);
- to keep 12 backdrop filters cheap, unfocused labels use `--lg-blur: 0px` with the thick tint, and only the focused card blurs (14 px).

**States.**

| State | Treatment |
|---|---|
| Focused (`.is-focus`) | Grows into a card: radius 14 px, padding 8 × 12 px, max width 260 px, 0.18 s `--ease-panel` from the capsule. Row 1: badge, name, distance. Row 2: the blurb or state line in 12 px `--text-2`. Row 3: "Click to zoom in" in 11 px `--text-3`. |
| Occluded (`.is-hidden`) | Opacity 0.45, and the card's state line explains why |
| Lit (`.is-lit`) | Inset warm glow `inset 0 0 0 1px rgb(255 227 168 / 0.7), 0 0 18px rgb(255 210 140 / 0.45)` for 700 ms |
| Player dot | The `.map-other` style. Focused, it shows a capsule with name, distance and activity. |

**Activity bar** (framework shell, contents from this feature): one capsule `.lg .lg-thick .lg-sheen .lg-lens .lg-capsule`, bottom-centre at 40 px, 44 px tall.

- **Left:** status: the zoom (`2.5×`, `10×`) in 600 14px tabular figures, then the heading in `--text-2` ("Facing north-east").
- **Right:** a `.lg-control` button with a 24 px kbd chip, `[Esc] Leave the spyglass`. On touch it reads "Done" with a close glyph, at least 44 × 44.
- Touch zoom buttons sit as two 44 px glass circles on the right edge, vertically centred: `+` labelled "Zoom in" and `−` labelled "Zoom out".

**Night glass.** The same shapes and the same classes, under `[data-ambience='night']`. The tokens cross-fade over 600 ms with a `background-color, color` transition on `.lg`.

```css
[data-ambience='night'] {
  --lg-tint: rgb(20 24 44 / 0.52); --lg-tint-thick: rgb(20 24 44 / 0.66);
  --lg-rim: rgb(255 255 255 / 0.22); --lg-rim-soft: rgb(255 255 255 / 0.12); --lg-edge: rgb(0 0 0 / 0.35);
  --text: rgb(255 255 255 / 0.92); --text-2: rgb(255 255 255 / 0.68); --text-3: rgb(255 255 255 / 0.42);
  --fill: rgb(255 255 255 / 0.08); --fill-2: rgb(255 255 255 / 0.14); --solid: #1b2038; --solid-2: #232945;
}
[data-ambience='night'] .lg-lens::after { opacity: 0.5; }
```

Contrast is at least 12:1 for `--text` and at least 7:1 for `--text-2` over the night sky.

- **Reduced transparency:** solid `--solid`.
- **More contrast:** solid, with a 1 px `--text-2` ring (the existing rules work unchanged through the tokens).

**Caption.** `.sv-caption`: bottom 64 px, Newsreader. The title is 30 px, and the sub-line beneath it is 17 px italic at 0.75 opacity. This is the night variant of `.cinematic-caption`: ink `#f4f1ea` with a dark halo (0.5 px rgb(10 12 24 / 0.5) offsets plus `0 0 14px rgb(10 12 24 / 0.7)`). It rises in over 0.8 s and is aria-live.

**Final copy.**

| Where | Desktop | Touch |
|---|---|---|
| Prompt, spyglass | `E` Look through the spyglass | Look through the spyglass |
| Prompt, blanket | `E` Lie back and stargaze | Lie back and stargaze |
| Prompt, telescope | `E` Look through the telescope | Look through the telescope |
| Bar button, lookout | `Esc` Leave the spyglass | Done |
| Bar button, blanket | `Esc` Stop stargazing | Done |
| Bar button, telescope | `Esc` Step back from the telescope | Done |
| Bar status | 2.2×  Facing north-east (telescope: zoom only) | same |
| First-time hint, lookout | Move the mouse to look around. Scroll to zoom. | Drag to look around. Pinch to zoom. |
| First-time hint, blanket (after the reveal) | Move the mouse to look around. | Drag to look around. |
| First-time hint, telescope | Scroll to zoom. Fainter stars appear as you zoom in. | Pinch to zoom. Fainter stars appear as you zoom in. |
| Skip hint | Press Space to skip | Tap to skip |
| Label, known | `11` Ice Castle 470 m | same |
| Label, unknown | `11` ??? 470 m | same |
| Label, tree | The Tree 340 m | same |
| Label, spawn | `6` Spawn 340 m | same |
| Card line, unknown | Not found yet | same |
| Card line, tree | One branch grows for every day solved. | same |
| Card line, spawn | Where everyone arrives. | same |
| Card line, occluded | Behind the tree from here / Over the hill from here | same |
| Card footer | Click to zoom in | Tap to zoom in |
| Player dot, focused | Holly 520 m, with Stargazing on a second line if in an activity | same |
| Caption | The Puzzlemaker, then A constellation for Codemas (from the JSON; owner to confirm) | same |
| 3D name-tag line | At the spyglass / Stargazing / At the telescope | same |
| Live region | Looking through the spyglass. Facing north-east. / Ice Castle, 470 metres. Glassy towers, a throne and a frozen fountain. / A constellation appears: The Puzzlemaker. | same |

Known labels and blurbs come from `POIS` in config.ts; the tree, spawn and state lines are owned by this feature. Headings use eight winds (north, north-east, east, and so on) from the camera bearing (0° is −Z). Hints show for 6 s, once per session per activity (`sessionStorage`).

---

## 8. Audio (optional)

`SOUND_ENABLED` is false today. If sound is turned on, every cue goes through the existing audio module, synthesised with no files, at quiet levels.

| Cue | Sound |
|---|---|
| Spyglass in or out | a brass "clack": a 40 ms noise burst through a 2.2 kHz band-pass, plus a 180 Hz thump |
| Zoom | a soft tick every 0.5× step (900 Hz, 15 ms) |
| Lookout wind | filtered noise loop at gain 0.06 while looking |
| Night falls | a slow pad swell (two detuned sines at C4 and G4, 3 s attack) |
| Lines complete | a 4-note music-box arpeggio, a variation on `chime('discover')` |
| Shooting star | a 0.6 s high noise shimmer, panned with the streak |
| Wink | a single glass "ting" |

---

## 9. Interfaces

### 9.1 What this feature needs from the shared activity framework

Proposed signatures. The framework owner can rename them, but each capability is required.

```ts
// src/activities/framework.ts (framework, not this feature)
import type * as THREE from 'three'

export type ActivityId = string
export type EndReason = 'user' | 'pointer-unlock' | 'modal' | 'map' | 'cinematic' | 'signout' | 'error' | 'replaced'
export type AvatarPose = 'stand' | 'lean-scope' | 'recline'

export interface ActivityInput {
  lookDx: number; lookDy: number          // px this frame: locked mouse movement, or a drag (mouse or one finger)
  zoomLog: number                         // signed log-zoom delta this frame (wheel, +/− keys, buttons)
  pinch: number                           // multiplicative pinch this frame, 1 when none
  aim: { x: number; y: number }           // held aim keys (arrows/WASD), −1..1
  primary: boolean                        // click, tap or Space pressed this frame (edge)
  tap: { x: number; y: number } | null    // CSS px of that click or tap, null if from Space
  cycle: -1 | 0 | 1                       // Tab / Shift+Tab
  confirm: boolean                        // Enter
  recentre: boolean                       // R
  touch: boolean                          // the last input came from touch
  pointerLocked: boolean
}

export interface CameraRig {               // written by the activity each frame
  position: THREE.Vector3
  quaternion: THREE.Quaternion
  fov: number
  near: number                            // default 0.1; restored on exit
  fogScale: number                        // multiplies the scene fog density; default 1
}

export interface SeatDef { id: string; avatarAt: [number, number, number]; yaw: number; pose: AvatarPose }

export interface StationDef {
  id: string                              // 'lookout-spyglass'
  activity: ActivityId
  params?: unknown
  pos: [number, number, number]           // world, prompt anchor
  radius: number
  available?: () => boolean               // extra guard (e.g. on the deck, grounded)
  seats?: SeatDef[]                       // first free seat is taken; overflow handled by the activity
  priority?: number                       // prompt priority; stations 0, gifts and puzzle prompts 10
  prefetchRadius?: number                 // call def.load() during idle time within this range (default 120 m)
}

export interface ActivityContext {
  station: StationDef
  seat: SeatDef | null
  enterPos: THREE.Vector3; enterYaw: number; enterPitch: number   // the player's eye when it started
  reducedMotion: boolean
  ambience: AmbienceTargets               // write targets; the framework eases them
  setPresence(act: PresenceAct | null): void
  setStatus(text: string): void           // bar status slot
  fade(outMs: number, inMs: number): Promise<void>   // fade through dark; resolves at full dark
  end(reason?: EndReason): void
}

export interface ActivityDef<P = unknown> {
  id: ActivityId
  label: (station: StationDef) => string  // prompt text
  exitLabel: string                       // bar button text on desktop
  pointerLock: 'want' | 'none'
  load?: () => Promise<void>              // lazy chunk
  enter(params: P, ctx: ActivityContext): void | Promise<void>
  frame(dt: number, input: ActivityInput, rig: CameraRig): void   // from the framework's single useFrame
  exit(reason: EndReason): { standAt?: THREE.Vector3; yaw?: number } | void   // default: enterPos, facing the view
  Hud?: React.ComponentType               // full-screen DOM layer under the bar
  Scene?: React.ComponentType             // R3F content, portaled to the scene root while active
}

export interface PresenceAct { id: ActivityId; seat?: string; pose?: AvatarPose; aim?: [number, number]; zoom?: number }
export interface AmbienceTargets { night: number; snow: number; fogScale: number; lodScale: number }

export const ambience: { target: AmbienceTargets; current: AmbienceTargets; durIn: number; durOut: number }
export function registerActivity(def: ActivityDef): void
export function registerStation(def: StationDef): () => void       // returns unregister
export function startActivity(stationId: string, opts?: { teleport?: boolean }): Promise<boolean>
export function endActivity(reason?: EndReason): void
export function useActivity(): { id: ActivityId; station: string; since: number } | null
```

**Behaviour this feature relies on.**

- **Mode.** A store mode `'activity'`:
  - Player.tsx stops walking and mouse-look and keeps the capsule still;
  - the crosshair, the prompt and "Click to play" are hidden;
  - Hud renders the activity bar and `def.Hud`.
- **Camera.** CameraDirector gets a key `'activity'`. It blends from the play camera to the rig over its usual 1.1 s cubic, then copies the rig exactly: no `fov` lerp lag, the rig's `near` with `updateProjectionMatrix`, and the rig's `fogScale` times the ambience fog. On exit it blends back.
- **Exit guarantees.** Each of these ends the activity, restores near 0.1, fog and ambience, clears presence, and returns the player to `enterPos` unless `exit()` says otherwise:
  - pointer-lock loss;
  - E or Esc;
  - the bar button;
  - a modal opening;
  - M or L;
  - mode `cinematic` or `recover`;
  - sign-out;
  - an exception in `enter` or `frame`.
- **Prompt priority.** Gift and puzzle interactables win over stations within range. This also makes Player.tsx's nearest-interactable pick priority-aware.
- **Touch.**
  - A tappable prompt.
  - One-finger drag maps to `lookDx`/`lookDy`, pinch to `pinch`, and a tap to `primary` + `tap`.
  - The bar's Done button is at least 44 px, with zoom buttons when the activity asks for them.
  - Both checkouts currently show a desktop-only page on touch; when touch opens up, this feature is ready.
- **Presence.** `PlayerState.act`. While a seat is held, `p` and `yaw` are overridden. Remote poses and a second name-tag line come from `act`.
- **Ambience service.** One `useFrame` eases `current` toward `target`, with smoothstep timing set by `durIn`/`durOut`, and toggles `data-ambience` on `<html>`.
- **Scene slot.** An `<ActivityLayer/>` in World mounts the active `def.Scene`, lazily.
- **Dev flags and hooks.**
  - `?activity=<station id>` teleports to the station (with a fade) and starts it. Shortcuts: `lookout`, `stargaze`, `telescope`.
  - `window.__codemas.activity.start(id)` / `.end()`.

### 9.2 Shared files, as this feature needs them

```ts
// src/lib/types.ts
export type PlayerState = { /* existing */ id: string; username: string; avatar: Avatar; p: [number, number, number]; yaw: number; moving: boolean; t: number
  act?: PresenceAct }

// src/world/places/kit.tsx (Detail), and the same idea in sectors/scatter.tsx (cull)
g.visible = tmp.distanceToSquared(camera.position) * ambience.current.lodScale ** 2 < range * range

// src/world/places/Lighthouse.tsx (sector 8 finisher): all POI-local
export const GALLERY: { x: number; z: number; deckY: number; rIn: number; rOut: number; railTop: number }
export const SPYGLASS_SPOT: { x: number; y: number; z: number; yaw: number }   // y = deck surface
export const LENS: { x: number; y: number; z: number }
export function beamAngle(nowMs = Date.now()): number                          // ((nowMs / 1000) * 0.45) % TAU

// src/world/sectors/observatory/poi.ts (sector 9 builder): POI-local
export const LADDER: { x: number; z: number; yaw: number; top: number }        // { x: 0.25, z: -12.9, yaw: 0.15, top: 2.1 } today
export const TELESCOPE_AIM: { tilt: number; axisY: number }                    // optional: TILT, AXIS_Y
```

### 9.3 Feature modules

```ts
// src/activities/skyview/targets.ts
export interface LookTarget {
  id: string; kind: 'poi' | 'tree' | 'spawn'; hour?: number
  name: string; blurb: string; known: boolean; hasQ: boolean
  anchor: THREE.Vector3                    // world
  // per-frame scratch, written by the lookout
  sx: number; sy: number; onScreen: boolean; occluded: 'tree' | 'hill' | null; dist: number
}
export function buildTargets(from: THREE.Vector3): LookTarget[]                // excludes the POI you stand in
export function occlusion(eye: THREE.Vector3, t: LookTarget): 'tree' | 'hill' | null

// src/activities/skyview/lookout.ts
export const LOOKOUT: {
  eye: [number, number, number]; yawLimit: number; pitchMin: number; pitchMax: number
  zMin: number; zMax: number; zEnter: number; presets: number[]
  mouse: number; touch: number; keyRate: number; aimTau: number; zoomTau: number
  fogK: number; lodMax: number; glideS: number; focusDeg: number
}
export const lookoutActivity: ActivityDef<{ spot: { x: number; y: number; z: number; yaw: number } }>
export const fovForZoom = (z: number) => 2 * Math.atan(Math.tan((36 * Math.PI) / 180) / z) * (180 / Math.PI)

// src/activities/skyview/portrait.ts
export interface PortraitJSON {
  version: 1; name: string; subtitle: string; aspect: number; nNaked: number
  stars: [number, number, number][]        // x, y (+1 crown, −1 chin), b; sorted by b desc
  zr: number[]                             // reveal zoom per star
  lines: [number, number, number][]        // i, j, group; drawing order
  groups: string[]
  anchors: Record<'eyeL' | 'eyeR' | 'mouth' | 'chin' | 'crown', [number, number]>   // image left/right
  wink?: { eye: 'L' | 'R'; lid: number[]; star: number; drop: number }
}
export const PORTRAIT_CENTER: { az: number; el: number }                       // { az: π/2, el: 46° }
export const PORTRAIT_SPAN_DEG = 44
export function loadPortrait(): Promise<PortraitJSON | null>
export function portraitDir(x: number, y: number, out: THREE.Vector3): THREE.Vector3

// src/activities/skyview/starfield.ts
export interface StarBuffers { pos: Float32Array; mag: Float32Array; col: Float32Array; phase: Float32Array; zr: Float32Array; count: number }
export function makeStarfield(seed: number, portraitMask: (dir: THREE.Vector3) => boolean): StarBuffers

// src/activities/skyview/NightSky.tsx
export interface SkyState { night: number; t: number; starReveal: number; fieldReveal: number; milky: number
  lineT: number; wink: number; zoom: number; sparks: Float32Array; meteorT: [number, number] }
export const skyState: SkyState            // written by the stargaze activity's frame(), read as uniforms
export function NightSky(): JSX.Element    // also mounted by ?night=1 without an activity

// src/activities/skyview/stargaze.ts
export const stargazeActivity: ActivityDef<{ mode: 'blanket' | 'telescope' }>
export const REVEAL: { night: number; field: [number, number]; stars: [number, number]; milky: [number, number]
  meteor: number; groups: Record<string, [number, number]>; caption: number; wink: number }

// src/activities/skyview/Spyglass.tsx
export function Spyglass(props: { x: number; y: number; z: number; yaw: number; deckY: number; towerR: number }): JSX.Element
// src/activities/skyview/StarBlankets.tsx
export function StarBlankets(props: { ladder: { x: number; z: number; yaw: number } }): JSX.Element

// dev, when devflags allow
window.__codemas.skyview = {
  reveal(t: number | 'done'): void                       // freeze the timeline
  aim(yawDeg: number, pitchDeg: number, zoom?: number): void   // relative to the station's centre bearing, positive = right
  seats(): Record<string, { eye: number[]; look: number[] }>   // world coordinates for shoot --cam
  check(): { activity: string | null; night: number; fieldStars: number; portraitStars: number; lines: number
             draws: number; labels: { id: string; on: boolean; occluded: string | null; px: [number, number] }[] }
}
```

---

## 10. Files to create or change

**Create**, all owned by this feature:

| File | Purpose |
|---|---|
| `src/activities/skyview/index.ts` | Registers both activities with `load()`. Exports `Spyglass` and `StarBlankets`, the small eager parts. |
| `src/activities/skyview/Spyglass.tsx` | Art, collider, station registration, head following remote aim (one `useFrame` that returns early when nobody is using it) |
| `src/activities/skyview/StarBlankets.tsx` | Merged blanket mesh. Registers 2 blanket stations and the telescope station. |
| `src/activities/skyview/lookout.ts` | Lookout `ActivityDef` (lazy) |
| `src/activities/skyview/LookoutHud.tsx` | Eyepiece, reticle, labels, dots, live region, status (lazy) |
| `src/activities/skyview/LongBeam.tsx` | Long beam cones (lazy) |
| `src/activities/skyview/targets.ts` | Targets, anchors, occlusion |
| `src/activities/skyview/stargaze.ts` | Stargaze `ActivityDef`, rigs, reveal timeline, wink scheduler (lazy) |
| `src/activities/skyview/NightSky.tsx` | Dome, field, portrait, lines, sparks, meteors, moon and extras (lazy) |
| `src/activities/skyview/skyShaders.ts` | GLSL for the dome, stars, lines, meteors |
| `src/activities/skyview/starfield.ts` | Seeded star generation |
| `src/activities/skyview/portrait.ts` | Loader, types, sky mapping |
| `src/activities/skyview/StargazeHud.tsx` | Skip hint, caption, eyepiece for the telescope, hints (lazy) |
| `src/activities/skyview/skyview.css` | `.sv-*` styles and night tokens. These could live in index.css if the UI owner prefers. |
| `src/activities/skyview/portrait.placeholder.json` | Snowman constellation, generated by the script and committed |
| `src/activities/skyview/portrait.json` | Generated from the owner's photo when it exists. Committed; contains no image data. |
| `scripts/portrait/make_portrait.py` | Offline pipeline, Pillow and numpy |

**Change: sector files.**

| File | Change |
|---|---|
| `src/world/places/Lighthouse.tsx` (sector 8 finisher) | Exports (9.2). Keep the 2×2 spot clear. Lens at least 2.4 m above the deck. Beam from `beamAngle()`. Mount `<Spyglass/>` in the POI group. Keep the lamp-room spot at least 4 m from the spyglass. |
| `src/world/sectors/observatory/poi.ts` and `src/world/places/Observatory.tsx` (sector 9 builder) | Export `LADDER`, and optionally the telescope aim. Reserve the blanket ring. Keep the east sky clear above 18°. Mount `<StarBlankets/>` in the POI group. |

**Change: shared files.** The framework owner's changes are marked F.

| File | Change |
|---|---|
| `src/lib/types.ts` | `act?` on `PlayerState` (F) |
| `src/lib/store.ts` | mode `'activity'` and activity state (F); nothing else |
| `src/lib/runtime.ts` or `src/activities/framework.ts` | `ambience`, registries (F) |
| `src/world/CameraDirector.tsx` | `'activity'` key, rig copy, near, fog scale (F) |
| `src/world/World.tsx` | `AmbienceDriver`: hemisphere and sun intensity, sun colour, `environmentIntensity`, fog colour, background. Plus `<ActivityLayer/>`. (F, using this feature's night table) |
| `src/world/Sky.tsx` | Hide the drei `<Stars>` when `ambience.current.night > 0.25` (a ref plus one line in its existing `useFrame`) |
| `src/world/Snow.tsx` | Intensity × `ambience.current.snow` |
| `src/world/places/kit.tsx` (`Detail`) and `src/world/sectors/scatter.tsx` (cull) | Distance² × `lodScale²` |
| `src/world/Players.tsx` | Send `act` (in the dedupe key). Pose transforms. Name-tag second line. Reuse one `Vector3` instead of `new` per frame (optional fix while there). |
| `src/world/Avatar.tsx` | Optional `pose` prop, if poses are better done inside the model |
| `src/lib/devflags.ts` | `activity`, `seat`, `night`, `portrait`, `reveal`, `zoom`, `aim`, `lodscale` |
| `src/ui/Hud.tsx` and `src/App.tsx` | Activity bar shell, key routing in activity mode, touch prompt button (F) |
| `src/index.css` | Night token block (or keep it in skyview.css) |
| `.gitignore` | `scripts/portrait/input/` and `scripts/portrait/out/` |

**No change:** `src/lib/config.ts`, `src/world/shape.ts` (read only: `groundHeight`, `treeEnvelope`), `src/world/sectors/frame.ts`, `src/lib/backend.ts` and `supabase/migrations` (core), `src/world/HiddenGifts.tsx`, `src/world/Center.tsx`, `src/world/Tree.tsx`, `src/world/MapView.tsx`.

**Phase 2 only:** `supabase/migrations/000N_sky_stars.sql`, `backend.ts` (`placeStar`, `listSkyStars`, local fallback), and a bar button in `StargazeHud.tsx`.

**Build order.**

1. The framework hooks.
2. The ambience wiring with `?night=1`.
3. NightSky with the placeholder.
4. The stargaze activity and HUD.
5. The spyglass art and lookout.
6. Labels and occlusion.
7. The long beam.
8. Poses and presence.
9. The portrait script on the real photo.
10. Tuning shots.

---

## 11. Performance

| State | Added cost |
|---|---|
| **Idle (anywhere)** | Spyglass: 3 draws, about 1.4k triangles, inside `Detail(140)`, so 0 draws beyond 140 m from the camera. Blankets: 1 draw, about 300 triangles, inside the POI's `Detail`. No shadow casters. 1 cylinder collider. 4 interactables in the existing nearest-pick loop. About 5 KB of eager JS. One `useFrame` (Spyglass) that returns at once unless a remote is using it. The lookout and stargaze chunks are not loaded. |
| **Near a station (120 m or closer)** | During idle time the framework calls `load()`: about 18 KB for the lookout, about 30 KB plus about 6 KB of gzipped JSON for stargazing. NightSky's materials compile ahead with `gl.compileAsync(group, camera)` on an invisible group, so the first night has no hitch. |
| **Lookout** | Long beam: 2 additive draws, about 400 triangles, filling a large area only while it passes (every 7 s). DOM: at most 13 labels and 24 dots, transform writes only on movement, text at 4 Hz. Only the focused label uses a backdrop blur. Snow at 0.3 saves points. The level-of-detail bias is the one variable cost (3.1): budget at most +60 draws at any aim and zoom, otherwise clamp or disable. JS at most 0.5 ms a frame (12 projections, 24 dots, a 4 Hz occlusion tick of about 1,150 samples). |
| **Stargazing** | NightSky: about 8 draws, about 7.9k points (each 1–6 px, additive), about 50 line quads, and one full-screen dome pass with 4-octave fbm (at most 0.5 ms GPU at 1440p × 1.5 DPR on an M1-class GPU; otherwise bake the Milky Way to a 512×256 target). Saved: snow off (26k points) and drei Stars hidden (1 draw, 1.8k points). Net, night costs less than day. JS at most 0.3 ms a frame. |
| **Memory** | Star buffers about 250 KB, built once on the first stargaze and kept for the session. Portrait JSON about 14 KB. |

**Rules followed.**

- No per-frame allocations: temporary vectors live at module level; label screen positions go into a preallocated `Float32Array`; strings are formatted only when a rounded value changes.
- One `useFrame` per mounted component, all returning early when idle. While an activity runs, its `frame()` (from the framework's loop) computes the state, and NightSky and LongBeam each have one `useFrame` that copies it into uniforms and follows the camera.
- No new lights: night only scales the existing ones.
- No shadow casters added.

---

## 12. Headless testing

Run these once the machine is free. None were run for this design. The `--cam` positions use section 4's fallback numbers; once the finisher exports `SPYGLASS_SPOT`, take exact ones from `__codemas.skyview.seats()`. `fog` in `--cam` is a multiplier on the normal fog.

```bash
# Idle cost: compare draws before and after (expect +3 within 140 m of the spyglass, +1 for the blankets)
node scripts/shoot.mjs --part 8 --census --calls --views none
node scripts/shoot.mjs --part 9 --census --calls --views none

# The spyglass on the gallery, from 2.5 m outside the railing
node scripts/shoot.mjs --part 8 --cam "abs:-294.2,32.5,166.7>-296.5,31.6,166.6,45"

# Through the spyglass (world only; the eyepiece is DOM): 2.5x on the tree, 6.7x castle, 8x station, 10x mill (behind the tree)
node scripts/shoot.mjs --part 8 --with 11,5,2 \
  --cam "abs:-296.8,31.9,166.7>0,30,0,32.3,0.75" \
  --cam "abs:-296.8,31.9,166.7>-165,24,-285.8,12.4,0.44" \
  --cam "abs:-296.8,31.9,166.7>165,10,285.8,10.4,0.39" \
  --cam "abs:-296.8,31.9,166.7>285.8,8,-165,8.3,0.34"

# Level-of-detail bias cost at 4x (compare --calls with and without)
node scripts/shoot.mjs --part 8 --with 11 --calls --query "lodscale=0.25" --cam "abs:-296.8,31.9,166.7>-165,24,-285.8,20.6,0.6"

# Night sky from blanket A: finished, mid-line-draw, placeholder; then the telescope at 6x
node scripts/shoot.mjs --part 9 --query "night=1&reveal=done" --cam "abs:-317.6,0.5,-5.1>-248,72.4,-5.1,72"
node scripts/shoot.mjs --part 9 --query "night=1&reveal=8.5" --cam "abs:-317.6,0.5,-5.1>-248,72.4,-5.1,72"
node scripts/shoot.mjs --part 9 --query "night=1&reveal=done&portrait=placeholder" --cam "abs:-317.6,0.5,-5.1>-248,72.4,-5.1,72"
node scripts/shoot.mjs --part 9 --query "night=1&reveal=done" --cam "abs:-339,30,0>-269.5,101.9,0,13.8"

# The world at night from the plaza edge (lamps, windows, tree glow, fog colour match)
node scripts/shoot.mjs --part 9 --with center --query "night=1" --cam "abs:-312,3,0>0,25,0,60"
```

**HUD states** use the perf-pass `scripts/ui-shot.mjs` once merged, in the full app:

```bash
node scripts/ui-shot.mjs --js "__codemas.activity.start('lookout-spyglass')" --size 1440x900
node scripts/ui-shot.mjs --js "__codemas.activity.start('lookout-spyglass'); __codemas.skyview.aim(-44, -1, 6.7)" --size 1440x900
node scripts/ui-shot.mjs --js "__codemas.activity.start('stargaze-blanket-a'); __codemas.skyview.reveal(4)" --size 1440x900
node scripts/ui-shot.mjs --js "__codemas.activity.start('stargaze-blanket-a'); __codemas.skyview.reveal(11.8)" --size 1440x900
node scripts/ui-shot.mjs --js "__codemas.activity.start('stargaze-telescope'); __codemas.skyview.reveal('done')" --size 1440x900
node scripts/ui-shot.mjs --js "__codemas.activity.start('lookout-spyglass')" --size 390x844   # touch layout, once allowed
```

**Script checks.**

```bash
python3 scripts/portrait/make_portrait.py --placeholder --out src/activities/skyview/portrait.placeholder.json \
        --debug scripts/portrait/out/placeholder.png
```

The run should print, and assert:

- 900 or more stars, of which `nNaked` are naked-eye;
- 40–60 lines, with every index valid;
- |x| at most `aspect` and y within [−1.3, 1];
- a file under 16 KB;
- all seven groups present;
- the wink lid indices valid.

The debug PNG's sky panel should read clearly as a snowman. For the real photo, the owner checks the sky panel for likeness before committing `portrait.json`.

**`__codemas.skyview.check()` assertions** (from ui-shot `--js`, or the console):

- the activity id is set;
- night is 1 after the reveal;
- `portraitStars` is 900 or more;
- `lines` is 40 or more;
- `draws` minus the baseline is 8 or less while stargazing;
- from the gallery the mill label has `occluded: 'tree'`, and the castle label is on screen at aim (−44°, −1°).

**Manual checklist.** Run two local tabs (BroadcastChannel) for presence.

- Enter and exit by every route: Esc, E, the button, a modal, M, L, Alt-Tab, and the cinematic (`__codemas` day-advance in dev).
- Night always lifts.
- The other tab shows the lean and recline poses, the name-tag lines, the spyglass head following, and the same shooting stars.
- Reduced motion, reduced transparency and more contrast all behave.
- A gift hidden near a station still gets its own prompt.

**Type-check** with the repo's usual command for every touched file; never `npm run build` while builders share the machine.

---

## 13. Risks and open questions

**Risks.**

1. **Final gallery geometry is unknown.** The finisher is building it now. Mitigation: the design keys off the exported `GALLERY` and `SPYGLASS_SPOT`, with fallbacks in section 4. If the lens stays near deck height, the gallery visitor stands in the beam. The lens is now requested at deck + 2.4 m or higher, and the long beam fades within 6 m of the camera regardless.
2. **Automatic landmark detection is fragile.** Glasses, beards, side light and dark skin against the YCbCr rule all hurt it. Mitigations: CLI anchor overrides, the debug PNG with its sky preview, hand-editable lines with `--preview`, and template fallbacks with warnings. Expect one or two manual passes, and allow 30 minutes of the owner's time.
3. **Likeness with a few hundred stars.** Stipple portraits normally need thousands of dots. The likeness here rests on the lines and on brightness from tone. Mitigations: 360 naked-eye stars plus 540 telescope-only stars, `--stars` up to 600, and an owner check of the sky panel. If the face doesn't read, raise the counts first, then the line alpha (0.28 → 0.35).
4. **Level-of-detail bias cost.** It could add draws in some aims; it is measured and capped (3.1). A related hitch risk: materials that were never visible may compile on first show. Most POIs share vertex-colour materials, but a first zoom could stutter; check in a dev run.
5. **Backdrop-filter cost** of up to 13 glass labels over a moving canvas. Mitigated by blurring only the focused label.
6. **Touch is not yet supported in the app.** The touch controls here go dormant until the framework opens touch.
7. **Local night next to shared presence.** It may surprise players: a friend beside you stays in golden hour. This is intentional, and the "Stargazing" tag explains it.
8. **The beam could annoy or wash out the view.** Its alpha is low (0.10) and fades with distance. Tune it, or drop it to a lit-label-only effect if testers dislike it.
9. **A gift could be seen through the spyglass.** At 10× a 0.75 m locked gift 400 m away is about 16 px tall if it sits in the open (its glint depends on player distance, so it won't sparkle). This is acceptable scouting in my view, and the map still won't mark it. If the owner disagrees, cap zoom at 6× (about 10 px). This is listed as an owner question.
10. **Pointer-lock edge cases.** Alt-Tab ends the activity because any lock loss does. Re-entry is one key, and later reveals are quick. Safari's lock behaviour should be checked.
11. **Tone mapping and bloom on faint stars.** ACES may swallow the faintest stars. Tune the intensity floor (0.04) and `PORTRAIT` intensities with the night shots.
12. **Day rollover mid-stargaze.** The cinematic ends the activity and night eases out over 1.5 s while the cinematic camera starts. Check that it looks acceptable.

**Questions for the owner.**

1. The constellation's caption: title (placeholder "The Puzzlemaker") and sub-line (placeholder "A constellation for Codemas").
2. The wink: on or off, and should it repeat now and then (25% every 40 s)?
3. Should seeing a place through the spyglass count as discovering it, revealing its name on the map? The default is no.
4. Is a gift visible through the spyglass fine, or should zoom be capped at 6×?
5. Phase 2 "your star": wanted?
6. If no photo arrives by launch, ship the snowman constellation, or hide the portrait and keep just the stars?
7. Is the storybook crescent moon in the north-east wanted, given that a real crescent would sit by the sunset in the west?
8. The "arthur armaing" reference. A web search found no such site; please send the link. When it arrives, look for the following, each mapped to a constant here so matching it is a tuning job, not a rewrite:
   - Dots against lines: whether every star joins up or only feature contours do (line alpha, groups, Douglas–Peucker tolerance).
   - Star count, size spread and density contrast between face and sky (`--stars`, `--extra`, the brightness rank split, the field thinning of 0.25).
   - Whether it is a recognisable photo stipple or a stylised stick-figure constellation (detail weight 0.88, line count).
   - The reveal choreography: order, timing, easing, sparks, any sound (the `REVEAL` table).
   - Colour, glow and twinkle (`#8ff3ff`, intensity curve, twinkle 0.22).
   - Interaction: parallax with the mouse, hover highlights, stars repelled by the cursor. The spyglass and telescope aim could add a gentle hover glow to lines near the centre mark.
   - Background treatment: Milky Way, gradient, noise (dome constants).
   - Caption typography and placement.
   - How it renders (canvas 2D or WebGL), in case a technique is worth borrowing.
