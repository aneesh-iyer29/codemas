# Lake: ice fishing for gifts that pile under the tree

Feature key `lake`. This is a design for builders. The owner's request, verbatim: "for the lake, have a feature that allows them to fish up gifts that pile under the tree (just to an extent they can max it out so they don't have too much stuff under there)".

## At a glance

- **Where you fish.** There are 11 fishable holes, each marked the same way: a lantern pole with a blue-and-cream pennant, a seat, and a rod resting on a forked stick.
  - 3 are in the POI's ice-fishing corner (`poi-1..3`).
  - 5 are at the Long Lake fishing camp (`long-1..5`).
  - 3 are at the Tarn camp (`tarn-1..3`), with double golden odds as a reward for the trek.
- **The loop (12–20 s).**
  1. Sit with E.
  2. Hold to drop the line and let go inside the glint.
  3. Wait for the bobber to dive and strike.
  4. Hold to reel, letting go whenever the catch tugs.

  Skill makes the loop faster and raises golden odds. Two misses in a row turn on a gentler assist until the next catch.
- **What you catch.** About 80% are gifts, in 48 wraps (12 papers × 4 patterns) with a ribbon in the catcher's coat colour; a few are golden. The rest are old boots and little fish, which go back.
- **The pile.** One shared pile sits under the tree, with a hard cap of 120.
  - Below the cap, a gift takes the next slot in a fixed fill order.
  - At the cap, a new gift replaces the oldest gift of whoever has the most gifts under the tree.
  - One keen player can max it out. Anyone's first gift stays all season unless 120 different people fish.
- **Who caught it.** You can tell from the ribbon colour, and looking at a gift shows a glass tag: "Caught by frostbyte" over "Fished up Dec 16".
- **Placement.** The heap sits at r 3.75–5.9 m around the trunk, inside the recovered gifts (r 8.0) and the presents (r ≥ 10.4). It leaves a lane for the segment-0 branch strut, and it has no colliders and no E action.
- **Data.**
  - With Supabase: one table (at most 120 rows), one security-definer RPC, and realtime.
  - In production, which runs the local demo: a localStorage pile shared by every tab, using the same pure rules. Fake classmates seed it and keep topping it up, and a fake fisher sits at Long Lake.

---

## 1. Experience

It is golden hour at Glacier Lake. In the POI's fishing corner, past the red windbreak, three lanterns glow over three holes. A chalkboard by the rope fence reads "Ice fishing / Catch a gift for the tree / 87 of 120 under the tree". Out on Long Lake, the same lanterns burn beside the five painted shanties around their fire barrel. Someone sits at one of them, rod bent.

You walk up, and the prompt says **E  Fish for gifts**. The view eases down onto the bucket seat. In the frame:
- the hole at your feet, with a red-and-white bobber;
- your mittened hand on the rod;
- the lantern and shanties higher up.

A depth gauge on the right shows a soft gold shimmer at 7 m. That is the glint, where the gifts are tonight.

You hold, and the line sinks with a soft hiss while the gauge's dot slides down; you let go inside the shimmer. The bobber settles. It twitches once, a nibble you shouldn't strike at, and then it dives. **Strike!** You click and the rod bows.

From here it's a rhythm.
- Hold to reel: the ratchet ticks and the line hums higher as it tightens.
- When the rod shakes, a tug is coming. Let go before the meter reaches red, then hold again.

About eight seconds later a frosted box bursts out of the water and hangs in front of you. The frost shatters off: teal paper with polka dots, tied with a ribbon in your own coat red. "A gift in teal polka dots. Off to the tree!" It streaks up over the ice toward the tree's star.

On your first catch ever, the camera cuts away for two seconds to show the gift dropping into the pile under the boughs. Then you're back on the bucket with a slack line, ready to drop again.

Sometimes the fight feels different, and that tells you what's on the line:
- No tugs and a heavy, slow reel means an old boot. You toss it back.
- Quick, frantic little tugs mean a small arctic char. You let it go.

A clean reel raises your chance of a golden gift.

Back at the tree, the pile has grown from a sparse ring into a heap against the trunk. Your gifts carry your coat colour, and looking at one brings up a small glass tag: "Your catch".

When the pile reaches 120, everyone online gets a gold toast: "The tree is full of gifts!" From then on, each new catch takes the place of an older gift from whoever has the most. The old gift lifts off the pile in a sparkle as the new one lands.

Design rules this follows:
- **Short.** One loop takes 12–20 s, and you can skip the reveal after 0.8 s.
- **Readable on a phone.** The bobber, rod bend and line are big, and there is one action button.
- **Slightly skill-based.** There are three small skills, and each one only speeds you up or raises golden odds:
  - letting go inside the glint;
  - striking the real bite, not a nibble;
  - letting go on telegraphed tugs.
- **Never punishing.** After a miss, the next bite comes in 1.5–3 s, and assist starts after two misses in a row.
- **Never trapped.** Esc, E, any movement key, or the Stop fishing button stands you up at any moment.
- **Never in the puzzle's way.**
  - Puzzle prompts outrank fishing prompts.
  - The pile stays clear of the presents, the recovered gifts, the ramp and the hiding spots.
  - Spot ids don't change.

## 2. Controls

| Action | Keyboard and mouse | Touch |
|---|---|---|
| Sit down | E at "Fish for gifts" | Tap the prompt capsule (the framework makes prompts tappable) |
| Drop the line | Hold the left mouse button or Space | Hold the round action button ("Drop line") |
| Set the depth | Let go | Let go |
| Strike | Click or press Space when the bobber dives | Tap the action button ("Strike") |
| Reel | Hold, and let go when the rod shakes | Hold the action button ("Reel"), and let go on the shake |
| Look around | Mouse (pointer locked): yaw ±60° around the hole, pitch −70° to +10° | Drag anywhere off the buttons |
| Skip the reveal | Any press after 0.8 s | Tap |
| Stop fishing | Esc (it frees the pointer, which ends fishing), E, or W/A/S/D/arrows | "Stop fishing" button, top left |

Rules:
- **Fresh press.** A hold that began before you sat down doesn't count: Space, the mouse button, or the finger that tapped the prompt. The action needs a new press.
- **Movement grace.** Movement keys only stand you up once you've been seated for 0.6 s, so a W still held from walking up doesn't throw you out.
- **Leaving mid-catch.** If you stop during the reel, the catch escapes. If you stop during the reveal, you keep the gift: it was sent to the server the moment it left the water.
- **Automatic stops.** Fishing also ends by itself when:
  - a modal, the menu or the map opens;
  - the tab is hidden;
  - the world phase leaves 'ready';
  - a cinematic starts;
  - 90 s pass with no input.
- **Desktop without pointer lock** (for example, after entering through the dev flag): the first click captures the pointer and is swallowed. Esc stops fishing instead of opening the menu.
- **Haptics.** Where supported (Android), `navigator.vibrate` gives 25 ms on the bite and 12 ms on a tug telegraph. iOS ignores it.

## 3. Mechanics and tuning

Every number lives in one `TUNING` object in `sim.ts`. That file is a pure, import-free state machine, stepped with `(hold, pressed, dt, rand)`. It allocates nothing per step and raises one-shot event bits that the view and audio react to.

**Phases.**
- The normal loop is DROP → WAIT → BITE → REEL → LANDED, then the reveal, then back to DROP.
- An early strike or a late one returns to WAIT.
- An escape returns to WAIT.
- A snapped line returns to DROP.

| Parameter | Value | Assist |
|---|---|---|
| Prompt range (player to seat) | 2.2 m | |
| Sit / stand ease | 0.6 s / 0.4 s (a cut under reduced motion) | |
| Seated eye | 1.15 m above the ice, 1.3 m from the hole centre, pitch −32° | |
| Sink speed | 3.0 m/s | 2.2 m/s |
| Max depth | 12 m (11–12 m counts as the bottom) | |
| Glint band | 2.0 m tall, centre uniform in 4.5–10.5 m, re-rolled each cast | 3.0 m |
| Wait before the bite | in the band 1.2–2.6 s; within 1.5 m of it 2.5–4.5 s; elsewhere 4–7 s | |
| Nibbles before the bite | 0 (35%), 1 (45%), 2 (20%); each a 0.25 s dip, at least 0.6 s apart, the last at least 0.5 s before the bite | |
| Strike window | 0.9 s (2.0 s on the first catch ever) | 1.4 s |
| Early strike (during a nibble or before the bite) | "Too early, it swam off", then re-wait 1.5–3 s at the same depth | |
| Late strike | "It got away", then re-wait 1.5–3 s | |
| Catch odds at the bite (gift / boot / fish) | in the band 88/6/6; near it 80/10/10; elsewhere 72/16/12; at the bottom 50/35/15; the first catch ever is always a gift | |
| Reel speed | 2.0 m/s (boot 1.2 m/s) | |
| Line paid out | 0.9 m/s if released during a tug; 0.3 m/s if released otherwise | |
| Escape | the line grows longer than the set depth + 3 m | |
| Tension | dT/dt = k·(target − T), with k 3.0 rising and 4.0 falling | |
| Tension targets | holding 0.5; holding during a tug 1.2·s; released during a tug 0.55·s; released 0.08 | |
| Snap | T ≥ 0.9 continuously for 0.45 s | 0.8 s |
| Tugs (gift) | gap 1.1–2.4 s, length 0.6–1.0 s, strength s 1.0, telegraphed 0.45 s ahead; the first comes no sooner than 0.8 s after hooking | telegraph 0.7 s |
| Tugs (fish) | gap ×0.6, length ×0.6, s 0.9 | |
| Tugs (boot) | none (heavy and slow) | |
| Reel quality | perfect: never in the red; great: under 0.2 s in the red in total; ok: landed otherwise | |
| Golden odds (rolled by the server) | 3% ok, 6% great, 12% perfect; ×2 at `tarn-*`; caps of 12 golden in the pile and 3 per player | |
| Reveal | frost beat of at least 0.6 s (it waits for the server, up to 2.5 s), then a 2.8 s card, skippable after 0.8 s | |
| Assist | turns on after 2 failures in a row (early, late, snap, escape); turns off after landing anything | |
| Idle | stand up after 90 s with no input | |

**Expected loop for an average player.**

| Step | Time |
|---|---|
| Drop | ≈ 2.5 s |
| Wait | ≈ 2 s |
| Strike | ≈ 0.35 s |
| Reel (net ≈ 1.1 m/s at 2.0 m/s) | ≈ 7 s |
| Frost beat | 0.6 s |
| Card | 2.8 s |
| **Total** | ≈ 15 s (≈ 13 s if you skip the card) |

The fastest possible gift loop is about 7 s, safely above the server's 6 s rate limit.

**Why holding through a tug fails.**
- Tension climbs from 0.5 toward 1.2 and reaches red (0.9) about 0.28 s into the tug. The line snaps 0.45 s after that.
- So from the telegraph you have about 0.7 s to let go.
- Holding through any tug longer than about 0.73 s snaps the line.
- Letting go between tugs costs line at 0.3 m/s, so keeping the rhythm is the skill.

**Each catch fights differently,** so the player can guess what's coming:
- gifts tug steadily;
- fish tug quickly and frantically;
- boots don't tug and reel in slowly.

**Wraps.** The client picks `wrap = paper × 4 + pattern`.
- Paper is one of the 12 paper colours of `WRAPS` in Presents.tsx, excluding any paper within OKLab distance 0.1 of the catcher's coat.
- Pattern is one of 4: stripes, polka dots, plaid, zigzags.

Golden is a separate flag, set by the server.

## 4. Layout

### Fishable holes

Positions are given in the frame of the file that owns them. World coordinates are approximate and only for cameras.

| id | Where | Hole | Seat | World (approx) |
|---|---|---|---|---|
| `poi-1` | POI corner, the existing hole `FISH` | local (12, −19) | the existing stool, local (13.0, −18.65) | (184.9, −296.2) |
| `poi-2` | POI corner, the old tip-up hole at FISH + (3.2, 1.6) | local (15.2, −17.4) | bucket, local (16.4, −17.0) | (186.9, −293.3) |
| `poi-3` | POI corner, the old tip-up hole at FISH + (−2.4, −2.8) | local (9.6, −21.8) | bucket, local (8.4, −21.5) | (184.2, −299.9) |
| `long-1..5` | Long Lake camp, `camp(long, 35.5, −1.2, 5, 6.6, 1)`: the hole beside shanty k (k = 0..4 in construction order) | as built today | hole + 1.25 m away from the fire | fire ≈ (92.1, −222.2), ice y ≈ −1.82 |
| `tarn-1..3` | Tarn camp, `camp(tarn, −13, −14, 3, 4.8, 2)` | as built today | same rule | fire ≈ (233.3, −406.0), ice y ≈ 0.48 |

**Camp holes.** Each camp hole sits 1.9–2.5 m to the side of its shanty, along the shanty's local +X (tangential to the camp), and within ±0.8 m radially. The shanty's local +Z faces the fire.
- So the seat, at 1.25 m outward from the fire, lands 0.8–1.4 m clear of the shanty's side, whose box half-width is 1.08.
- Seated, you look inward across the hole at the fire and the other shanties.

**Station layout per hole.** Let u be the unit vector from the hole to the seat, and w the unit vector perpendicular to it.
- **Seat:** hole + 1.25u. At poi-1 the existing stool is 1.06 m from the hole; the camera makes up the difference.
- **Forked rod rest:** hole + 0.75u − 0.4w. Keep poi-1's existing stick at F(0.75, −0.4).
- **Resting rod:** runs from rest + 0.6u − 0.15w, at a height of 0.12 m, to a tip 1.05 m above hole + 0.1u. This copies poi-1's current static rod.
- **Lantern pole:** hole − 0.9u ± 0.9w, on the side away from any hiding spot, so it stands beyond the hole and in view from the seat.
  - At poi-1 that is the windbreak side, local ≈ (11.4, −20.1). That keeps it 2.3 m from the `fishing-hole` spot at (11.05, −17.9).
- **Stand-up spot:** seat + 0.9u. If that fails a collider check, use seat ± 0.9w.
- **Bucket collider:** each bucket gets a cylinder collider (r 0.22, half-height 0.2).
- **Keep-out:** each seat gets a 1.6 m keep-out in layout.ts so reeds and drifts don't land on it.

**POI corner (Lake.tsx).**
- These stay decorative:
  - the refrozen marks at FISH + (5.6, −2.2) and (1.2, 4.4);
  - the tip-up at FISH + (5.6, −2.2).
- **The `fishing-hole` spot is untouched.** No new prop comes within 1.2 m of it.
  - On a day when a locked gift is hidden there, its prompt (priority 10, radius 3.4) beats "Fish for gifts" (priority 0, radius 2.2 around the seat).
  - Fishing at poi-1 comes back once the gift is recovered.
- **Chalkboard.** Place it at local (6.2, −12.6), just inside the rope fence by the pole at (7.4, −14.4), facing the rink. Builders may nudge it after a screenshot.

### The pile under the tree

**Measured constraints.**

| Item | Value |
|---|---|
| Trunk radius at the ground | 2.99 (2.6 × 1.15) |
| Hollow floor | flat at −1.1 out to r 5 (−1.097 at r 5.45); the red skirt lies on it at +0.06 |
| Recovered gifts | r 8.0 / 10.2, 0.75 m each |
| Daily presents | r 10.4 / 12.6, 1.3–1.8 m |
| Ramp base | r ≈ 22.3 |
| Anything else under r 22 | only hides |

**The segment-0 strut.** BranchPath's support for segment 0 runs from (r 0.6, y −0.02) to (r 20.9, y 2.10) at 143.6° (about 4.8 o'clock). Its radius tapers from 0.75 to 0.35, and over the pile it is only 0.72–0.93 m above the floor.
- **The pile leaves a lane.** No slot may sit within 1.3 m of the strut's line in plan view. That is a half-angle of 20° at r 3.75 and 14° at r 5.45.
- **Compute the lane** from `rampPoint(0.5 / RAMP.segments)` with the same formula as BranchPath, so it follows the ramp if the ramp ever changes.

**Slots.** `buildSlots(ground, strutAngle)` (pure) generates the slots deterministically. Rings are listed in fill order:

| Ring | Layer | r (m) | Slots | Gift footprint | Rests on |
|---|---|---|---|---|---|
| A | 0 | 3.75 | 19 | 0.55–0.85 m | the skirt |
| B | 0 | 4.60 | 23 | 0.50–0.80 m | the skirt |
| D | 1 | 4.15 | 20 | 0.45–0.65 m | the two nearest A and B gifts |
| F (crown) | 2 | 4.00 | 14 | 0.40–0.55 m | D, leaning a little toward the trunk |
| C | 0 | 5.45 | 28 | 0.50–0.80 m | the skirt |
| E | 1 | 5.00 | the first 16 of 25 | 0.45–0.60 m | B and C |

- **Total.** There are 120 slots in a fixed list. The slot number is the storage key, so changing the generator re-lays the pile but never loses gifts.
- **Order within a ring.** Slots fill in van der Corput order over the ring's angular index (0, 1/2, 1/4, 3/4, ...), starting at 180° so the first gift faces spawn. Early gifts spread around the whole trunk.
- **Per-slot data** (all deterministic from `rng(9100 + slot)`):
  - shape: cube, tall, flat, hatbox or long;
  - jitter: ±0.08 m radial, ±(gap/2 − 0.05) tangential;
  - yaw: long axis tangential, ±25°;
  - tilt: up to 8° toward the lower support, on layers 1–2.
- **Heights.**
  - Layer 0 sits at groundHeight + 0.065.
  - Upper layers sit on the highest top among their supports, computed once.
- **Missing supports.** If a support slot is empty (a transient hole after an account deletion), the gift renders on the skirt at its own x, z. The next catch always fills the lowest free slot, which closes the hole.
- **Silhouettes.**

  | Gifts | Look |
  |---|---|
  | 12 | a sparse ring |
  | 40 | a two-deep floor ring |
  | 76 | a three-tier heap against the trunk |
  | 120 | a full heap about 1.6 m tall at the trunk (2.1 m at worst), tapering to the floor at r ≈ 5.9 |

  Even full, the outer edge stays 1.7 m inside the recovered gifts and 3.8 m inside the presents.
- **Hide rule** (for the owner and puzzle authors): keep `{ poi: 'tree' }` hides at r ≥ 7.5. A locked gift inside the pile would be unfair to find, so HiddenGifts logs a dev warning otherwise. Today's demo hides are at r 13.5 and 14.
- **No interaction.** The pile has no colliders (the presents have none either) and no E action.

## 5. Art

Everything is smooth low-poly, using vertex colours or a small `onBeforeCompile` tweak. There are no downloaded textures and no new dependencies. The look is generic storybook ice fishing, with no likenesses from any film or book.

**Fishing station.** This is static: one merged prop per hole, built by `makeFishStation()` with `buildProp` and the lake kit.
- **Lantern pole:**
  - pole: birch '#e8e2d4', 1.9 m tall, with an iron hook '#3a3d46';
  - lantern: a dark frame '#2b2b30' around a warm glow core (`glowMaterial` '#ffc76a', above the bloom threshold).
  - It is the hole's beacon from far away.
- **Pennant:** a small two-tone triangle, blue '#2b4f9e' over cream '#f4e9d0'. With the lantern, it is the one "you can fish here" sign used at all 11 holes.
- **Bucket seat:** an upturned galvanised bucket '#7d8a97' with a rim ring. poi-1 keeps its stool instead.
- **Forked rod rest:** '#7a5236'.
- **Snow:** a little on the bucket top, none on the pole.
- **Shadows:** casts none.

**Open holes at poi-2 and poi-3.** Use the open-hole look poi-1 already has: a dark polygon of r 0.5 (as at Lake.tsx line 184), plus a slush torus and cut chunks (as in `makeFishing`). The camp holes are already open.

**Dynamic hole dressing.** FishingRoot draws these only within 120 m of a hole cluster.
- **Resting rods.** One InstancedMesh with 11 instances. Each has:
  - a rod blank '#2b2b30', a cork grip '#c9a07a' and a small reel '#9aa6b2';
  - a white line;
  - a red-and-white bobber floating in the hole.

  An instance hides while its hole is in use, because the fisher holds the rod.
- **Water discs.** One InstancedMesh: discs of r 0.46, sitting 1 cm above the hole polygon, with a tiny shader.
  - The colour runs from deep teal '#0c2f3c' at the centre to '#1d5566' at the rim.
  - Two to four gold glints '#ffd98a' drift across it, brighter while your line is in the band.
  - Drawn for occupied holes and for holes within 25 m.
- **Ripple rings.** One InstancedMesh.
  - At idle holes within 25 m, a faint ring expands every 3 s, offset per hole.
  - A stronger ring plays when the bobber dips or plunges.

**First-person rig.** This exists only while you fish.
- **Rod.**
  - 1.25 m long, world-anchored in your hands at the seat, so it doesn't swing when you look around.
  - Four tapered segments that bend by 0.15 + 0.55·T rad.
  - A mitten on the grip in your coat colour, and a reel that spins while you reel.
- **Line.** One `THREE.Line` from the rod tip to the bobber. It is taut while you reel and trembles by 0.004·T.
- **Bobber.** r 0.07, with a red top '#d23a3a' and a white bottom.
  - Idle: bobs ±1 cm at 0.8 Hz.
  - Nibble: dips 4 cm.
  - Bite: plunges and vanishes with a splash ring.
- **Catches.**
  - Gift: the shared gift box with a white frosted look and sparkle. It pops from the hole and hangs 0.9 m in front of the camera. When the server answers, the frost bursts off in 24 glow particles to reveal the wrap and ribbon, or the gold foil.
  - Boot: brown '#5a3a28', dripping, about 60 triangles.
  - Little char: silver-blue '#8fb3c8' with a pink belly '#e8a0a8', about 80 triangles. It flips twice.
- **Sending a gift off.** The gift streaks up and away toward the tree's star. From the lake corner, the tree lies toward (−0.53, 0.85) in xz.

**The pile.**
- **Shapes.** There are five, each drawn by one InstancedMesh for paper and one for ribbon and bow, so 10 draws:
  - cube, a box with a lid band;
  - tall, 0.62 × 1 × 0.62;
  - flat, 1 × 0.4 × 0.8;
  - hatbox, a 12-sided cylinder with a lid ring;
  - long, 0.35 × 0.35 × 1.

  Ribbons are two crossing bands, plus a bow made of two low-poly loops and a knot. That comes to about 160 triangles per gift, or about 20k for a full pile.
- **Paper material.** `MeshStandardMaterial` (roughness 0.55) with an `onBeforeCompile` pattern.
  - A per-instance float attribute `aWrap` picks the paper colour and the pattern colour. These are the `WRAPS` pairs, passed as uniforms.
  - It also picks one of four procedural patterns, computed from local position × instance scale so pattern density stays constant in metres:
    - diagonal stripes every 0.12 m;
    - polka dots every 0.15 m;
    - plaid;
    - zigzags.
  - `aWrap = 48` means golden foil: '#e9b949', metalness 0.55, roughness 0.32, emissive '#ffcf6a' at 0.18. Only its specular glints bloom.
- **Ribbon material.** `instanceColor` is the catcher's coat. Roughness 0.35, with an emissive lift of 0.08 so ribbons still read in shade. It is not a glow material.
- **Golden halos.** One Points draw: a soft additive sprite 0.6 m above each golden gift, twinkling. There are 12 at most.
- **Shadows.** The pile casts none but receives them.
- **Brightness check.** The trunk's point light (260 cd at 2.6 m) lights the pile much more than it lights the presents.
  - Keep paper albedo at or below 0.75.
  - Confirm in a shot that the tops of cream ('#f1ece1') gifts stay under the bloom threshold.

**Arrival effects at the tree.** These play when the camera is within 120 m; otherwise the change applies at once.
- **Streak.** A glow head with a 10-quad trail, all in one InstancedMesh, with at most 6 in flight; the rest queue 0.4 s apart.
  - It starts at sky point (30, 46, −52), the lake's direction at 1 o'clock.
  - It follows a quadratic Bézier with control point (15, 64, −26) to the slot, over 1.6 s with ease-in.
- **Landing.** The gift scales 0 → 1.12 → 1 over 0.35 s (back-out easing), with a 24-particle sparkle burst.
- **Replacement.** A gift being replaced first lifts 1.2 m over 0.8 s and shrinks into a sparkle, as if it had been delivered.
- **Reduced motion.** Fades replace the streak and the bounce.

**Chalkboard (POI).**
- A slate board '#26343a', 1.1 × 0.8 m, in a birch frame on two legs.
- One drei Text in `FONT_DISPLAY`, colour '#f4efe2', size 0.11, three lines:
  - "Ice fishing"
  - "Catch a gift for the tree"
  - "87 of 120 under the tree", live from the pile store. When the pile is full it reads "The tree is full of gifts".
- No arrow glyphs (`FONT_DISPLAY` lacks them).

**Remote fishers.**
- They sit on the seat (the Avatar 'sit' pose from the framework) and hold a rod in the right-hand item slot.
- The rod bends with the tension they broadcast, and the bobber dips on their bite.
- On their reveal, a gift box in their wrap pops up from the hole and streaks off. A boot or a fish flips and falls back.
- All remote rods share one InstancedMesh and one LineSegments.

## 6. Multiplayer

**Presence.**
- The local fisher broadcasts `act: { id: 'fish', spot, ph, v, since }` inside the 8 Hz PlayerState, and sends immediately on every phase change.
  - `ph`: 0 drop, 1 wait, 2 bite, 3 reel, 4 reveal.
  - `v` during the reel: tension 0–1, two decimals.
  - `v` during the reveal: the wrap 0–47, or 48 golden, 49 boot, 50 fish.
- `p` is the seat, and `yaw` faces the hole.
- As today, remotes go stale after 6 s, which frees their hole.

**Occupancy.**
- A hole is taken while any fresh remote has `act.spot` equal to it.
- The prompt then reads "frostbyte is fishing here": disabled, with no key shown.
- **Seat race.** If a remote shows up on your spot while you're seated, whoever has the later `since` stands up (ties go to the lower id), with the callout "frostbyte just sat down here". No server is involved.
- Holes sit close together: poi-1..3 are 3.7 m apart, and camp holes 2–8 m apart. Friends can fish side by side.

**Pile sync with Supabase.**
- **Load:** `select * from lake_gifts` after worldReady.
- **Live updates:** a postgres_changes channel on `lake_gifts` (INSERT / UPDATE / DELETE). The client already holds each slot's previous gift, so it knows what was replaced without REPLICA IDENTITY FULL.
- **Refetch:** on re-SUBSCRIBED, and when a tab becomes visible after more than 60 s.
- **Fallback:** if realtime errors, poll every 20 s while within 300 m of the tree or seated.
- **Ordering:** the advisory lock in the RPC serialises simultaneous catches. Every catch gets a distinct slot, and the server's order is the truth.

**Pile sync in the local demo (production today).**
- One localStorage record, `codemas:lake-pile`, is shared by every tab and every test account in the browser.
- Writes run inside `navigator.locks.request('codemas-lake')` when available.
- Other tabs learn of writes from the `storage` event and diff by slot.
- Fake classmates keep it alive (see section 9).
- Real players on different machines don't share a pile until Supabase is configured, just like presence today.

**Shared moments.**
- **Arrivals:** everyone near the tree sees a gift arrive, whoever caught it.
- **Pile full:** each client shows "The tree is full of gifts!" when it sees the count go from 119 to 120 live. Loading a pile that is already full shows nothing.

**Local fisher bot** (local demo only; `?bots=0` turns it off).
- The feature injects a synthetic remote, `bot:frostbyte` (coat '#3b6fb6'), seated at `long-2`.
- It loops through drop, wait and reel, ending in boots and fish.
- When a fake gift from hole `long-2` lands, it plays a gift reveal.
- Ids starting with `bot:` are left out of the online count.

## 7. UI

All UI is Liquid Glass DOM in the perf worktree's language:
- **Materials:** `.lg` with `.lg-thick`, `.lg-clear`, `.lg-sheen` or `.lg-lens`, and `.lg-capsule` or `.lg-panel`.
- **Type:** system/Inter for UI, Newsreader `.display` for titles, SF Display light tabular numbers for figures.
- **Accents:** #0a84ff and #0071e3.
- **Copy:** sentence case, with no all caps, no middle-dot strings and no emoji.
- **Icons:** lucide-style at stroke 1.75.
- **Motion:** `--ease-panel` easing.

While you fish, the crosshair, play hint and walk prompt hide, and the framework's activity HUD slot shows `FishingHud`.

**Desktop layout.**
- **Top left: stop capsule.** `.act-stop lg lg-thick lg-capsule`, 36 px tall: `<kbd>Esc</kbd> Stop fishing`. It's a hint while the pointer is locked and a real button once the pointer is free.
- **Below it: count chip.** `.fish-count lg lg-clear lg-capsule`, with a gift glyph and "87 of 120 under the tree" (at the cap, "120 of 120 under the tree"). Hovering adds a second line, "6 are yours".
- **Right edge, centred: depth gauge.** `.fish-gauge lg lg-clear lg-capsule`, 30 × 220 px.
  - Ticks every 4 m, labelled 0, 4, 8, 12 in 11 px tabular figures.
  - The glint band: a soft gold gradient with a slow shimmer. It is static under reduced motion and gets a dashed outline under higher contrast.
  - The bobber dot moves with the line, with a 15 px SF Display light readout beside it, such as "6.4 m".
  - During the reel, the band hides and a faint red tick marks the escape depth.
- **Bottom centre: instruction capsule.** `.act-hint`, reusing `.prompt` at bottom 92 px. It pairs `<kbd>Space</kbd>` with a small mouse glyph, meaning "Space or click".
- **Above it, reel only: tension meter.** `.fish-meter lg lg-clear lg-capsule`, 260 × 16 px, at bottom 144 px.
  - The fill runs white, then accent blue, then amber '#ff9f0a' above 0.7, then red '#ff453a' in a hatched zone at 0.9 and above.
  - The rim glows amber during a telegraph.
  - Beside it, the distance left: "3.1 m to go".
- **Centre: callout.** `.fish-callout lg lg-thick lg-lens lg-capsule`.
  - "Strike!" in Newsreader 28 px pops in over 120 ms.
  - Misses show in 15 px for 1.6 s.
- **Centre: reveal card.** `.fish-card lg lg-thick lg-sheen lg-panel`, 320 px wide (max 88vw), sitting slightly above the middle. It has:
  - a title (`.display`, 24 px);
  - a body (14 px);
  - a meta line (13 px, text-2).
- **First-session tips** (first two casts only): one line under the instruction capsule (`.act-tip`, 13 px, text-2).

**Touch layout (coarse pointer).**
- **Top left:**
  - the Stop button, 44 px tall, with an X glyph and "Stop fishing";
  - the count chip below it.
- **Bottom right: action button.** An 84 px circle, `.act-action lg lg-thick lg-lens`, inside the safe area. It shows an icon with a 13 px label below:

  | Phase | Label | Icon |
  |---|---|---|
  | Drop | "Drop line" | arrow-down-to-line |
  | Wait | "Wait", dimmed | bobber glyph |
  | Bite | "Strike", pulsing | zap |
  | Reel | "Reel" | rotate-cw |

- **Tension ring.** It replaces the meter on touch. It is the framework's progress ring around the action button (4 px stroke, same colour states).
- **Gauge.** It moves to the right edge under the menu button (top 72 px, height min(200 px, 40vh)) so it never meets the action button.
- **Instruction capsule.** It drops the kbd keys.
- **Look.** Drag anywhere else to look around.

**Copy.**

| Moment | Text |
|---|---|
| Prompt | Fish for gifts |
| Prompt, hole taken | frostbyte is fishing here |
| DROP | Hold to drop the line, let go in the glint |
| WAIT | Wait for the bobber to dive |
| BITE | Strike! (callout); Strike now (hint) |
| REEL | Hold to reel, let go when it tugs |
| Tip 1 | The glint is where the gifts are |
| Tip 2 | Let go when the rod shakes, or the line snaps |
| Miss callouts | Too early, it swam off / It got away / The line snapped / frostbyte just sat down here |
| Gift card | A gift in teal polka dots / Off to the tree! / 88 of 120 under the tree |
| Gift card, pile full | A gift in teal polka dots / Off to the tree! / The tree is full, so it takes the place of an older gift |
| Gift card, pile full, your own oldest | ... / The tree is full, so it takes the place of your oldest gift |
| Golden card | A golden gift! / Off to the tree! |
| Boot card | An old boot. / You toss it back. |
| Fish card | A little arctic char. / You let it go. (also: A speckled trout. / A tiny perch.) |
| Server failed | A gift in teal polka dots / The tree couldn't take it just now. Keep fishing. |
| First-catch cutaway caption | Your gift is under the tree |
| Toast, pile full (gold) | The tree is full of gifts! / New catches take the place of older ones. |
| Toast, once, at a non-empty pile, never fished (plain) | Gifts from the frozen lake / Fish one up at the ice-fishing holes. |
| Pile tag | Caught by frostbyte / Fished up Dec 16 (your own: Your catch; golden: Golden, fished up Dec 16) |

- **Paper names,** in `WRAPS` order: cranberry, holly green, cobalt, snow white, plum, ginger, teal, honey, berry red, fir green, midnight blue, pale gold.
- **Pattern names:** stripes, polka dots, plaid, zigzags.
- **Card title format:** "A gift in {paper} {pattern}".

**Pile tag at the tree (`GiftTag`, rendered in Hud).**
- **When it shows:** in play mode, within 14 m of the trunk axis.
- **Which gift:** every 0.1 s, pick the gift whose centre is closest to the screen centre, within 5° and 9 m.
- **Appearance:** after 250 ms of dwell, `.gift-tag lg lg-clear lg-capsule` fades in 14 px above the projected top. It has:
  - a dot in the catcher's coat colour;
  - a 13 px strong line;
  - a 12 px text-2 line.
- **Positioning:** set through `style.transform` from the feature's frame loop, with no React render per frame.
- **Hidden** in modals, the menu, the map and cinematics.

**Optional (the owner's call).**
- A menu status line: "Gifts under the tree: 87 of 120".
- A small hook glyph on the map at the three clusters, if the map supports minor markers.

**Accessibility.**
- **Buttons:** real `<button>` elements with labels such as "Stop fishing" and "Reel".
- **Announcements:** the callout and card announce through an `aria-live="polite"` region.
- **Not colour alone:** the red zone is hatched, states are labelled, and Strike pulses.
- **Hit targets:** at least 44 px.
- **Reduced motion:** no shimmer, no camera eases (cuts instead), no shake and no cutaway; callouts fade.
- **Reduced transparency and higher contrast:** handled by the `.lg` classes.

## 8. Audio

`SOUND_ENABLED` is false today. The cues are synthesised in `audio.ts`, using the existing master gain, `bell()` and `chime()`, so they cost nothing until sound is turned on.

| Cue | Synthesis |
|---|---|
| Line in | sine 520 → 180 Hz over 120 ms, plus a short low-passed noise burst |
| Sinking | band-passed noise hiss at gain 0.02; pitch follows sink speed |
| Nibble | a wooden tok: triangle 900 Hz, 40 ms |
| Bite | a plunk: sine 300 → 120 Hz over 180 ms, plus splash noise |
| Strike | a quick high-passed noise whoosh |
| Reel | a ratchet click every 55 ms while reeling |
| Line hum | triangle at 180 + 260·T Hz, gain 0.03·T; a creak (light FM) above 0.9 |
| Tug warning | a soft low thump at the telegraph |
| Snap | a 1.2 kHz pluck decaying over 250 ms, plus a noise tick |
| Escape | a small splash |
| Landed | a splash, plus a `bell()` arpeggio at 660, 880 and 1320 Hz |
| Gift reveal | `chime()`; golden adds a four-note rising `bell()` shimmer |
| Boot | sine 200 → 90 Hz over 300 ms, plus two drip ticks |
| Pile arrival | a soft `bell()` at the tree, gain by distance, silent beyond 60 m |

## 9. Interfaces

### Shared types (`src/lib/types.ts`)

```ts
export type LakeGift = {
  slot: number; userId: string; username: string; coat: string
  wrap: number; golden: boolean; hole: string; caughtAt: number // ms epoch
}
export type CatchInput = { wrap: number; quality: 0 | 1 | 2; hole: string }
export type CatchResult = { gift: LakeGift; replaced: LakeGift | null; count: number }
export type PileChange = { slot: number; gift: LakeGift | null; replaced: LakeGift | null; source: 'me' | 'remote' | 'fake' }

export type ActPresence = { id: string; spot: string; ph: number; v?: number; since: number }
export type PlayerState = { /* existing fields */ act?: ActPresence }

export interface Backend {
  // ...existing
  lakePile(): Promise<(LakeGift | null)[]>          // length PILE_CAP, index = slot
  catchGift(c: CatchInput): Promise<CatchResult>   // rejects with friendlyError codes
  onLakePile(cb: (c: PileChange) => void): () => void
}
```

### Pure pile rules (`src/lib/lakePile.ts`)

This file has type-only imports, so Node can run it directly.

```ts
export const PILE_CAP = 120, GOLDEN_CAP = 12, GOLDEN_PER_PLAYER = 3
export const GOLDEN_ODDS = [0.03, 0.06, 0.12] as const        // by quality; x2 for tarn-*
export const PAPERS: readonly { hex: string; name: string }[]  // the WRAPS paper colours, named
export const PATTERNS = ['stripes', 'polka dots', 'plaid', 'zigzags'] as const
export const FAKE_FISHERS: readonly { id: string; username: string; coat: string; weight: number }[]
export function chooseSlot(pile: readonly (LakeGift | null)[]): { slot: number; replaced: LakeGift | null }
export function rollGolden(pile: readonly (LakeGift | null)[], userId: string, quality: 0 | 1 | 2, hole: string, r: number): boolean
export function pickWrap(coat: string, r1: number, r2: number): number
export function wrapName(wrap: number): string                 // 'teal polka dots'
export function seedPile(day: number, now: number): (LakeGift | null)[] // deterministic
export function fakeDelay(k: number): number                   // 75..150 s, deterministic in k
```

`chooseSlot` takes the lowest empty slot if there is one. If there isn't, it takes the oldest gift of the player with the most gifts. On a tie, that player is the one whose oldest gift is oldest. The SQL below mirrors this exactly.

### Fishing sim (`src/world/activities/fishing/sim.ts`, no imports)

```ts
export const TUNING = { /* section 3 */ } as const
export const PH = { DROP: 0, WAIT: 1, BITE: 2, REEL: 3, LANDED: 4 } as const
export const KIND = { GIFT: 0, BOOT: 1, FISH: 2 } as const
export const EV = { SET: 1, NIBBLE: 2, BITE: 4, HOOKED: 8, EARLY: 16, LATE: 32, WARN: 64,
  TUG: 128, SNAP: 256, ESCAPE: 512, LANDED: 1024 } as const
export type FishState = {
  phase: number; t: number; depth: number; line: number; bandLo: number; bandHi: number
  waitFor: number; nibbles: number; nextNibble: number
  tension: number; red: number; redTotal: number
  tugAt: number; tugEnd: number; tugging: boolean; strength: number
  kind: number; quality: 0 | 1 | 2; assist: boolean; fails: number; firstEver: boolean
  events: number                                       // EV bits raised by the last step
}
export function createFish(o: { assist?: boolean; firstEver?: boolean }, rand: () => number): FishState
export function stepFish(s: FishState, hold: boolean, pressed: boolean, dt: number, rand: () => number): void
export function nextCast(s: FishState, rand: () => number): void  // after the reveal, back to DROP
```

### Holes (`src/world/activities/fishing/holes.ts`)

```ts
export type FishHole = {
  id: string; cluster: 'poi' | 'long' | 'tarn'
  x: number; y: number; z: number          // world, hole centre on the ice
  seat: [number, number]; face: number     // world xz; yaw toward the hole
  stand: [number, number]; golden: number  // golden multiplier (tarn 2)
}
export const POI_FISH_HOLES: readonly { id: string; x: number; z: number; seat: [number, number] }[] // POI-local; Lake.tsx imports it
export function fishingHoles(): FishHole[] // POI holes through the POI frame + lakeLayout().fishHoles
export const CLUSTERS: readonly { id: 'poi' | 'long' | 'tarn'; x: number; z: number }[] // for the 150 m lazy-load check
```

### What the feature needs from the activity framework (proposed shape)

```ts
export type ExitReason = 'esc' | 'key' | 'button' | 'move' | 'modal' | 'mode' | 'hidden' | 'afk' | 'bumped' | 'error'
export type ActivityInput = { hold: boolean; pressed: boolean; released: boolean } // LMB, Space, touch action; fresh-press rule
export type CameraRig = {
  pose(eye: THREE.Vector3, yaw: number, pitch: number): void
  limits(yaw0: number, yawRange: number, pitchMin: number, pitchMax: number): void
}
export type ActivityDef = {
  id: string
  canEnter(spot: string): string | true                  // the reason text when not allowed
  enter(spot: string): { eye: THREE.Vector3; yaw: number; pitch: number; seat: THREE.Vector3; stand: THREE.Vector3 }
  update(dt: number, input: ActivityInput, rig: CameraRig): void // called from the framework's frame step
  exit(reason: ExitReason): void                         // must hand back control at once
  presence(): ActPresence | null
  touch(): { label: string; icon: string; ring?: number; tone?: 'calm' | 'warn' | 'danger'; disabled?: boolean } | null
  Hud: React.ComponentType
  Remote?: React.ComponentType<{ state: PlayerState }>
}
export function registerActivity(def: ActivityDef): () => void
export function startActivity(id: string, spot: string): boolean
export function exitActivity(reason: ExitReason): void
export function activityOccupant(id: string, spot: string): PlayerState | null
export function cutaway(shot: { eye: THREE.Vector3; target: THREE.Vector3; seconds: number; caption?: string }): Promise<void>
// skippable by any press; resolves at once under reduced motion

// runtime.ts
export type Interactable = {
  id: string; pos: THREE.Vector3; radius: number; priority?: number // higher wins, then nearest
  label: () => string | { text: string; disabled?: boolean } | null
  action: () => void
}
```

`canEnter` returns a reason, and entering is refused, while any of these hold:
- `recovering` or `growing` is set;
- a modal, menu or map is open;
- mode is not play;
- the hole is occupied.

### Supabase

Add a new migration, `supabase/migrations/0002_lake_pile.sql`, which depends only on `profiles`. If the lead wants a single file, append it to 0001 instead.

```sql
-- Lake gift pile: at most 120 gifts, one row per slot. Writes only through catch_gift().
create table public.lake_gifts (
  slot       smallint primary key check (slot between 0 and 119),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  username   text not null,
  coat       text not null check (coat ~ '^#[0-9a-fA-F]{6}$'),
  wrap       smallint not null check (wrap between 0 and 47),
  golden     boolean not null default false,
  hole       text not null check (hole ~ '^(poi|long|tarn)-[1-9]$'),
  caught_at  timestamptz not null default now()
);
create index lake_gifts_user_time on public.lake_gifts (user_id, caught_at);
alter table public.lake_gifts enable row level security;
create policy "anyone can see the pile" on public.lake_gifts for select to anon, authenticated using (true);
-- no insert / update / delete policies

create table public.lake_stats (
  user_id  uuid primary key references public.profiles (id) on delete cascade,
  gifts    int not null default 0,
  golden   int not null default 0,
  last_at  timestamptz not null default now()
);
alter table public.lake_stats enable row level security;
create policy "read own lake stats" on public.lake_stats for select to authenticated using (auth.uid() = user_id);

create or replace function public.catch_gift(p_wrap int, p_quality int, p_hole text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_prof   public.profiles;
  v_coat   text;
  v_old    public.lake_gifts;
  v_new    public.lake_gifts;
  v_slot   int;
  v_odds   numeric;
  v_golden boolean := false;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  select * into v_prof from profiles where id = v_uid;
  if not found then raise exception 'NO_PROFILE'; end if;
  if p_wrap is null or p_wrap not between 0 and 47 or p_quality is null or p_quality not between 0 and 2
     or p_hole is null or p_hole !~ '^(poi|long|tarn)-[1-9]$' then raise exception 'BAD_CATCH'; end if;
  if exists (select 1 from lake_stats where user_id = v_uid and last_at > now() - interval '6 seconds') then
    raise exception 'RATE_LIMITED';
  end if;

  perform pg_advisory_xact_lock(hashtext('codemas.lake_gifts'));

  v_coat := case when v_prof.avatar->>'coat' ~ '^#[0-9a-fA-F]{6}$' then v_prof.avatar->>'coat' else '#c8324a' end;
  v_odds := (array[0.03, 0.06, 0.12])[p_quality + 1] * case when p_hole like 'tarn-%' then 2 else 1 end;
  if random() < v_odds
     and (select count(*) from lake_gifts where golden) < 12
     and (select count(*) from lake_gifts where golden and user_id = v_uid) < 3 then
    v_golden := true;
  end if;

  select s into v_slot from generate_series(0, 119) s
   where not exists (select 1 from lake_gifts g where g.slot = s) order by s limit 1;
  if v_slot is null then
    -- full: replace the oldest gift of whoever has the most (ties: whose oldest gift is oldest)
    select g.* into v_old from lake_gifts g
      join (select user_id from lake_gifts group by user_id
            order by count(*) desc, min(caught_at) asc limit 1) top using (user_id)
     order by g.caught_at asc limit 1;
    v_slot := v_old.slot;
  end if;

  insert into lake_gifts (slot, user_id, username, coat, wrap, golden, hole, caught_at)
  values (v_slot, v_uid, v_prof.username, v_coat, p_wrap, v_golden, p_hole, now())
  on conflict (slot) do update set
    user_id = excluded.user_id, username = excluded.username, coat = excluded.coat, wrap = excluded.wrap,
    golden = excluded.golden, hole = excluded.hole, caught_at = excluded.caught_at
  returning * into v_new;

  insert into lake_stats (user_id, gifts, golden, last_at) values (v_uid, 1, v_golden::int, now())
  on conflict (user_id) do update set
    gifts = lake_stats.gifts + 1, golden = lake_stats.golden + v_golden::int, last_at = now();

  return jsonb_build_object(
    'gift', to_jsonb(v_new),
    'replaced', case when v_old.slot is null then null else to_jsonb(v_old) end,
    'count', (select count(*) from lake_gifts));
end $$;
revoke execute on function public.catch_gift(int, int, text) from public, anon;
grant execute on function public.catch_gift(int, int, text) to authenticated;

-- keep names and ribbon colours on the pile current when a player edits their profile
create or replace function public.lake_gifts_follow_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update lake_gifts set username = new.username,
    coat = case when new.avatar->>'coat' ~ '^#[0-9a-fA-F]{6}$' then new.avatar->>'coat' else coat end
  where user_id = new.id;
  return new;
end $$;
create trigger profiles_lake_follow after update of username, avatar on public.profiles
  for each row execute function public.lake_gifts_follow_profile();

alter publication supabase_realtime add table public.lake_gifts;
```

**Client error handling** (`friendlyError`):
- NOT_SIGNED_IN, NO_PROFILE and BAD_CATCH show the card line "The tree couldn't take it just now. Keep fishing."
- RATE_LIMITED is retried once after 1.5 s.
- For a season reset, an admin runs `truncate lake_gifts, lake_stats;`.

### Local backend (`backend.ts`, local implementation)

- **Record:** `codemas:lake-pile` = `{ v: 1, seededAt, fakes, lastFakeAt, gifts: (LakeGift | null)[120] }`.
- **Seeding** (first read): `seedPile(day)` fills min(60, 12 + 8·day) slots, which is 36 on the demo's Day 3.
  - Fake catchers, with weights:

    | Name | Coat | Weight |
    |---|---|---|
    | frostbyte | '#3b6fb6' | 12 |
    | vigenere_vibes | '#7a4fb0' | 10 |
    | patristocrat | '#2f8f6f' | 8 |
    | mistletoe_hill | '#d0743c' | 6 |

  - Catch times spread from the Day 1 release to 10 minutes before now, on the `clock.ts` clock, so `?asof` works.
  - At most 3 seeded gifts are golden.
- **`catchGift`:**
  1. Wait about 120 ms, so the frost beat matches Supabase.
  2. Apply `chooseSlot` and `rollGolden` under the lock.
  3. Write, emit to local listeners, and resolve.
- **Fake arrivals.** While the page is visible, every 5 s, check whether `lastFakeAt + fakeDelay(fakes)` has passed. If it has, there are fewer than seed count + 12 fakes, and a slot is free, add one fake gift.
  - Holes rotate through long-2, tarn-1 and poi-2.
  - Fakes never replace anything, and they stop at the cap.
- **`onLakePile`:** local listeners, plus the `storage` event diffed by slot.
- **`?pile=N`:** swaps in a deterministic pile of N gifts, held in memory and never saved, for screenshots. This includes `?shot` mode, which doesn't wait for the backend.

## 10. Files

### New files

- **`src/lib/lakePile.ts`:** the pure pile rules, wrap names, seeding and fake schedule. The local backend, the renderer and the sim script all use it.
- **`src/world/activities/fishing/index.ts`:** a small stub, mounted after worldReady. It:
  - owns the feature's single `useFrame` (`FishingClock`), which ticks the hole effects, remote rods, the pile and the bot;
  - checks the distance to each cluster at 2 Hz, and lazy-loads `FishingRoot` within 150 m (or on `?act=fish`);
  - registers the activity.
- **`src/world/activities/fishing/sim.ts`:** the pure state machine and `TUNING`.
- **`src/world/activities/fishing/holes.ts`:** hole data and world assembly.
- **`src/world/activities/fishing/FishingRoot.tsx`:**
  - the 11 interactables;
  - resting rods, water discs and ripples;
  - the first-person rig (rod, line, bobber, catch props);
  - remote fisher rendering;
  - session glue: backend calls, assist, local stats, the first-catch cutaway.
- **`src/world/activities/fishing/FishingHud.tsx`:** the desktop and touch HUD, the card, callouts, gauge, meter and tips.
- **`src/world/activities/fishing/GiftPile.tsx`:** slots, instanced meshes, the pattern material, halos and arrival effects. It feeds GiftTag.
- **`src/world/activities/fishing/GiftTag.tsx`:** the DOM tag, rendered from Hud.
- **`src/world/activities/fishing/pileStore.ts`:** a zustand store holding the gifts, count, mine, full and the arrival queue. It also fires the pile-full and first-visit toasts.
- **`src/world/activities/fishing/slots.ts`:** the pure `buildSlots(ground, strutAngle)`.
- **`src/world/activities/fishing/art.ts`:**
  - `makeFishStation()`;
  - rod, bobber, boot and fish geometry;
  - gift shapes;
  - the pattern material.
- **`supabase/migrations/0002_lake_pile.sql`.**
- **`scripts/fish-sim.mjs`:** print-only balance and invariant checks.

### Changed files

- **`src/lib/types.ts`:** the types in section 9.
- **`src/lib/backend.ts`:**
  - Supabase: select, RPC, realtime channel and polling fallback.
  - Local: the pile, seeding, fakes, storage sync and `?pile`.
  - Error codes.
- **`src/lib/runtime.ts`:** `Interactable.priority` and the disabled label (framework).
- **`src/world/Player.tsx`:** pick the prompt by priority, then distance; disabled prompts can't be actioned (framework).
- **`src/world/HiddenGifts.tsx`:**
  - priority 10 on the locked gift;
  - a dev warning for 'tree' hides at r < 7.5.
- **`src/world/Presents.tsx`:** priority 10 on presents. No layout change.
- **`src/world/World.tsx`:** mount the stub, and lazy-mount `<GiftPile/>` beside `<Presents/>`.
- **Perf worktree:**
  - `src/ui/Hud.tsx`: activity HUD slot and `<GiftTag/>`.
  - `src/index.css`: the new classes.
  - `src/ui/icons.tsx`: glyphs arrow-down-to-line, zap, rotate-cw, gift, x and hook, if missing.
- **`src/world/Avatar.tsx`:** the sit pose and held-item slot (framework).
- **`src/world/Players.tsx`:** the remote `act` renderer, and dropping `bot:` ids from the online count.
- **`src/lib/audio.ts`:** the cues in section 8.
- **`src/lib/devflags.ts` and `src/world/dev.ts`:** flags, helpers and VIEWS.
- **Lake files:** `src/world/places/Lake.tsx`, `src/world/sectors/lake/layout.ts` and `src/world/sectors/LakeSector.tsx` (section 4, and the sector changes in the summary).

## 11. Performance

| Item | Cost | When |
|---|---|---|
| Far from the lake and the tree | 0 draws; one `useFrame` that exits early after 4 distance checks | always |
| Pile | ≤ 12 draws (10 InstancedMeshes, 1 Points, 1 effects mesh), ~20k triangles, no shadow casting; frustum-culled by one bounding sphere (centre (0, −0.4, 0), r 7.5); hidden beyond 300 m | camera within 300 m of the tree |
| Pile updates | instance matrices and attributes written only for changed slots; arrivals animate at most 6 instances using `addUpdateRange` | on change |
| Gift tag | at most 120 dot products at 10 Hz, plus one DOM transform write | within 14 m of the trunk |
| POI static art | merged into `makeFishing` (0 new draws; lantern cores join its glow mesh), plus the chalkboard (1 draw, 1 Text, now 5 of 6) and 2 bucket colliders | POI in view |
| Sector static art | one `fish-stations` family (solid + glow = 2 draws, cull 220, no shadows), plus 8 bucket colliders | sector in view |
| Hole dynamics | resting rods 1, water discs 1, ripples 1, remote rods 2: ≤ 5 draws | within 120 m of a cluster |
| Active session | rod 1, line 1, bobber 1, catch prop 1, particles 1: 5 draws | while fishing |
| Lights | none added (lantern cores are unlit glow) | |
| Allocations | none per frame: vectors, matrices and colours are preallocated, and the sim mutates in place | |
| Code | the GiftPile chunk loads after worldReady; the FishingRoot and HUD chunk loads on approach within 150 m | |

**Budget fit.**

| Part | Added |
|---|---|
| POI | +1 draw, +1 Text (5 of 6), +3 colliders |
| Sector | +2 draws, +8 colliders, 0 Text |
| Centre | ≤ 12 draws (confirm with `--census`) |

Nothing new casts shadows.

## 12. Testing

1. **`node scripts/fish-sim.mjs`.** It needs Node ≥ 23.6 (type stripping), imports the pure `.ts` files directly, and only prints.
   - **Balance:** 10k casts for each of three bot profiles.

     | Profile | Behaviour |
     |---|---|
     | sloppy | reaction 450 ± 150 ms, strikes at 30% of nibbles, misses 40% of telegraphs |
     | average | reaction 300 ± 80 ms |
     | sharp | reaction 200 ± 40 ms |

     - It prints:
       - landed per bite and mean loop time;
       - gift, boot and fish shares;
       - snap and escape rates;
       - perfect, great and ok shares;
       - time spent in assist.
     - Targets:
       - the average bot lands 80–90%, with a mean loop of 13–18 s;
       - the sloppy bot lands at least 55% (with assist);
       - the sharp bot lands at least 95%, about 60% of them perfect;
       - gifts make up 78–84% of catches.
   - **Pile:** three simulated players fish for 2 hours at different rates, and a newcomer joins at 1 h 45 m. Assertions:
     - the count never exceeds 120;
     - slots are unique;
     - golden gifts stay at or under 12, and at or under 3 per player;
     - the newcomer's first gift lands and survives;
     - only the top holder's gifts get replaced;
     - replays are deterministic, and so are `seedPile` and `fakeDelay`.
   - **Slots:** `buildSlots` gives exactly 120 slots. None:
     - is within 1.3 m of the strut line;
     - is inside r 3.3 (the trunk) or outside r 5.95;
     - has a layer-0 footprint overlapping another by more than 5 cm.
2. **Dev hooks.**
   - `?act=fish&hole=poi-1` seats you at load, and works together with `?shot`.
   - `?pile=N`.
   - `__codemas.fish.start(id)`.
   - `__codemas.fish.set({ phase, depth, tension, kind })` freezes the sim for screenshots.
   - `__codemas.fish.auto(true)` lets a bot play, for soak tests.
   - `__codemas.pile.fill(n)`, `.arrive()` and `.reset()`.
3. **Scene shots** (only when the machine is free).
   - **The pile from outside the presents:**
     - `node scripts/shoot.mjs --part center --query "pile=120" --cam "abs:18,2.2,14>0,-0.6,0"`.
     - Repeat with pile=12, 40 and 88.
   - **The pile from other angles:**
     - under the boughs: `abs:8,0.8,6>0,-0.4,0`;
     - from spawn's side: `abs:0,1.4,24>0,-0.5,0`;
     - along the strut lane: `abs:-9,0.6,13>0,-0.3,0`.
   - The demo hide at (−7, 0, 11.5) must still read clearly.
   - **Holes:**
     - POI corner: `--part 1 --cam "abs:189,2.5,-291>184.9,0,-296.2"`;
     - Long camp: `abs:84,1,-212>92,-1.8,-222`;
     - Tarn: `abs:226,3,-398>233,0.5,-406`.
   - **Seated view:** `--query "act=fish&hole=poi-1"`.
   - **Budgets and spots:**
     - `--census` for part 1 and for center;
     - `--spots` to confirm the `fishing-hole` spot is unobstructed.
4. **UI shots** (perf `scripts/ui-shot.mjs --js ...`).
   - States to capture:
     - DROP with the band, WAIT, BITE;
     - REEL at T 0.5, 0.82 and 0.95 with a telegraph;
     - every reveal card, the full pile and the error card;
     - the tag at the tree.
   - Capture each at desktop size and at 375 × 812 touch.
   - Repeat under reduced motion, reduced transparency and more contrast.
5. **Manual checklist.**
   - **Exits:**
     - Esc at every phase;
     - E, and movement keys after the grace period;
     - L, M and a tab switch;
     - the touch Stop button.
   - **Priority:** a hidden gift at `fishing-hole` outranks fishing.
   - **Local multiplayer:**
     - two tabs at one hole (the seat race);
     - two tabs sharing the pile (the `storage` event);
     - the bot and fake arrivals;
     - `?asof` dates on tags.
   - **First-catch cutaway:** plays once, can be skipped by key, and doesn't play under reduced motion.
   - **Full pile:** the toast appears once, and the replacement animation plays.

## 13. Risks and open questions

**Risks.**
- **The framework has to land first.**
  - Today there are no touch controls (both checkouts send phones to `DesktopOnly`), no activity mode, no prompt priority and no sit pose.
  - Fishing can be built against a stub, but can't ship to phones until the framework's touch layer lands.
- **Esc and pointer lock.** The Esc that frees the pointer never reaches the page. So the exit has to hang off `pointerlockchange`, without also opening the menu; the existing `unlockedAt` guard handles that.
- **The Supabase path isn't tested in production.** The SQL and realtime can drift from the local rules.
  - Mitigation: keep one pure rules module, mirror it line for line in SQL, and run the sim's pile tests.
- **The minigame runs on the client,** so a scripted client could skip it.
  - The 6 s rate limit, server-rolled golden with caps, and the fairness rule all bound the damage.
  - Once anyone else fishes, a cheater's gifts are the first to be replaced.
- **The segment-0 strut crosses the area under the tree.** The pile leaves a lane for it.
- **Pre-existing issue to flag (not in this feature's files).** That strut passes 3.7° (0.8 m) from day 11's present at r 12.6, about 1.3 m up, and probably clips the present's top.
- **The trunk light may over-brighten the tops of the gifts,** causing bloom. Check this in shots.
- **A busy pile could compete with the daily present.**
  - Mitigation: gifts are smaller and their ribbons don't glow.
  - Check with a shot from outside the ring of presents.
- **The lake sector files are mid-edit.**
  - Keep the rng call order in layout.ts: still draw the tip-up's `Rc()` at fishable holes.
  - Coordinate with the lake builder on the poi-2 and poi-3 conversion and the chalkboard Text (5 of 6).
- **In the local demo, the pile is per browser.** Classmates on different machines won't see each other's gifts until Supabase is configured. The seeded fakes and the bot make it feel alive, but it is still single-browser.
- **The tuning numbers are first guesses.** The sim gives a fast loop for adjusting them; phone feel still needs a hands-on pass.

**Open questions for the owner.**
1. **The cap.** A fixed 120 (recommended), or a cap that grows with the calendar (24 + 8 × day, reaching 120 on Day 12)?
2. **The full-pile rule.** Replace the oldest gift of whoever has the most (recommended, and fair), or just the oldest gift?
3. **Tags.** Is it OK to show the catcher's username? Usernames are already public on the leaderboard.
4. **Rewards.** Decoration only (recommended, since it keeps the puzzle leaderboard pure), or also a small profile or menu stat such as "Gifts fished: 14"?
5. **The local demo.** Is it OK to seed gifts under the fake leaderboard names and show a fake fisher at Long Lake?
6. **Sound.** Turn sound on for fishing? The cues exist, but `SOUND_ENABLED` is false.
7. **The first-catch cutaway.** Keep the one-time cutaway to the tree?
8. **The end of the season.** Reset the pile then? On Supabase that is an admin `truncate lake_gifts, lake_stats`; locally, `__codemas.pile.reset()`.
