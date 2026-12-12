# Sector 2 (2 o'clock) — The Old Mill: "Riverlands Farmstead"

**You own**: `src/world/sectors/biomes/mill.ts`, `src/world/sectors/MillSector.tsx`,
`src/world/places/Mill.tsx`, new files under `src/world/sectors/mill/`.
**Shoot as**: `--part 2`. **Neighbours**: 1 o'clock Glacier Lakelands (counter-clockwise, negative off),
3 o'clock Alpine ski slopes (clockwise, positive off).

## Identity
A pastoral river valley asleep under snow: a winding frozen river from the hills down to the mill pond,
patchwork fields bounded by dry-stone walls and hedgerows, round hay bales and haystacks, a red barn and
silo farmstead, a bare orchard, a windmill turning on a knoll. Warm, rustic, lived-in — the sector that
smells of woodsmoke.

Palette: warm snow `#f6f4ef`, straw gold `#d8b36a`, stubble `#c49a55`, plowed earth `#7a5a44`, hedgerow
green `#3c5a3a`, stone wall grey `#8c8a86`, barn red `#a33b2f`, weathered wood `#8a6440`, river ice
`#a8cfdc`, willow yellow-green `#b6b26a`.

## Terrain (biome)
- **The river**: a channel 10–16 m wide, 2–3 m deep, meandering from the hills (enter around r 600, off
  ≈ −6°) down the sector to a **mill pond** just outside the POI pad (r ≈ 380, off −4°; the POI's waterwheel
  sits by the pond/pad edge — you own both, align them), then a smaller stream continues from the mill
  toward the clearing (r 330 → 110, wandering off ≈ +4…+10°) under the spoke path (stone bridge there).
  Banks ≤ 25°. Ice surface via `groundStrip(... { flatY })` segments or a carved bed + strip that follows it.
- Gentle field terraces (steps 0.8–1.5 m) on the slopes, a couple of low knolls (one carries the windmill),
  hedgerow banks. Overall gentle (≤ 15° except banks).
- Colour: fields as large patches with directional stripes — straw stubble showing through snow in furrow
  lines, darker plowed fields, white meadows; darker damp ground along the river; trodden farm lanes.
- Forest: `pines` ≈ 0.15 (copses only); `rocks` 0.3. Your own trees: bare oaks, a fruit orchard, river
  willows.

## Landmarks
1. **The windmill** on a knoll (r ≈ 450, off +8°): tall tapered tower, cap, 4 lattice sails slowly turning.
2. **The farmstead** (r ≈ 210, off −9°): big red barn (open doors with hay inside), silo, farmhouse with
   glowing windows and chimney smoke, yard with carts.
3. **The covered bridge** over the river (r ≈ 480): red timber covered bridge with a snowy roof.
4. **The stone arch bridge** where the spoke path crosses the stream (r ≈ 170–230): walkable, low parapets.
5. **The orchard**: a grid of 20–30 bare gnarled apple trees with a few red apples and a ladder.
6. **The scarecrow field**: a scarecrow in a scarf with crows around it.

## Prop families
Dry-stone walls (instanced segments along polylines, with gates and stiles); hedgerows (rounded dark-green
bushy runs with snow tops); round hay bales and haystacks; hay carts and wagons; wooden post-and-rail
fences; water troughs; wheelbarrows; bare oak trees; apple trees; river willows (drooping); cattails at the
river; beehives under snow; chicken coop; woodpiles; ploughs; milk churns; a well; field gates; stepping
stones across the stream; signposts; an old tractor; sheep pens; fence posts with snow caps.

## Vignettes
Sheep huddled in a pen around a hay feeder; a snowed-in hay cart with a broken wheel; a scarecrow with crows;
a fishing spot on the river (stool, rod, bucket, hole in the ice); a broken fence with two sheep wandering
out; a pumpkin/squash pile left from autumn under snow; a woodcutter's stump with an axe and split logs;
a hay-bale maze or fort.

## Critters
Sheep (grazing bob), crows (`air-` landing/circling at the scarecrow), a horse in a paddock (head bob),
ducks on an open patch of the mill pond, chickens by the coop.

## Backdrop (r 552–860)
Rolling snowy downs with the field-and-hedgerow patchwork continuing up the hills, a distant church
spire, a second small windmill on the ridge, the river emerging from a gap in the hills.

## POI: `places/Mill.tsx` (The Old Mill)
Grow it: stone mill building + big waterwheel (frozen mid-turn or turning very slowly) on the millrace, the
mill pond edge, a sluice gate, granary, stacked flour sacks, a loading dock with a cart, the miller's
cottage with a garden, fences and lamps. Keep spot ids `wheel`, `sacks`, `cart` (verify with `--spots`).

## Border notes
Toward 1: reeds and marsh along the river edge, birches. Toward 3: the fields give way to the start of the
ski slopes (rising ground, a first fir glade).

## Owner change (added during the build): the POI becomes the house from *The Giver*

The owner re-themed this POI after the build started. **Reviewer: treat this section as part of the spec.
Finisher: build it** (it outranks the old POI paragraph above wherever they conflict).

- The POI centre is no longer a mill. It is **the house at the bottom of the hill** from the ending of
  Lois Lowry's *The Giver*: a warm, welcoming cottage in deep snow with every window glowing amber, strings
  of coloured Christmas lights (red, green, gold, blue) along the eaves, porch and fence, a decorated
  Christmas tree with coloured lights visible through a big front window and a second lit tree in the
  yard, a wreath on the door, chimney smoke, a lantern at the gate, a picket-fenced snowy yard, a sled
  leaning by the porch. From 100 m it must read as *the one warm, colourful, joyful place*: the lights are
  the point (glow materials + bloom; ≤ 1 point light for the POI, no shadow).
- **It must be enterable** (the game is first person): a real doorway (≥ 1.4 m wide, ≥ 2.4 m tall, no
  door leaf blocking it) into one cosy main room (~8 × 10 m, ceiling ≥ 3 m): a fireplace with a glowing
  fire, the decorated tree, an armchair, a table with a lamp, a rug, shelves, a window seat. Colliders on
  walls and big furniture (doorway open), none on small clutter.
- Keep spot ids `wheel`, `sacks`, `cart`, but **move all three inside the house** (e.g. beside the
  fireplace, under the tree, on the window seat) and update their labels to say truthfully where they
  are. Verify with `--spots`.
- The old mill building may survive elsewhere in the sector as a landmark on the river (not at the POI),
  or go: your call.
- **Later (not you)**: a feature builder will add a sled course coming down from the hills *behind* the
  house (outward side: roughly r 380 → 552 and up onto the backdrop hill, within about ±8° of the centre
  line) into the house's yard. Keep buildings and landmarks out of that strip; trees and small scattered
  props there are fine (they'll become the course's obstacles). Don't build the course yourself.
- The POI's display name changes outside your files; don't edit config.
