# Sector 1 (1 o'clock) — Frozen Lake: "Glacier Lakelands"

**You own**: `src/world/sectors/biomes/lake.ts`, `src/world/sectors/LakeSector.tsx`,
`src/world/places/Lake.tsx`, new files under `src/world/sectors/lake/`.
**Shoot as**: `--part 1`. **Neighbours**: 12 o'clock Rushmore granite badlands (counter-clockwise side,
negative off), 2 o'clock Riverlands farmstead with a frozen river (clockwise side, positive off).

## Identity
A chain of frozen lakes and ponds in a shallow glacial basin under a glacier. Everything here is about ice:
clear blue-green ice sheets with cracks and trapped bubbles, pressure ridges of shattered tilted slabs,
snow-dusted reed beds and cattails, white-barked birches along the shores, glacial erratic boulders, and a
cheerful ice-fishing community out on the ice. Calm, wide, airy — big open ice sheets contrast with busy
shorelines.

Palette: ice `#9fd4e6`, deep ice `#5fa9c4`, frosted ice `#d8f0f7`, crack lines `#3d7f99`, snow `#f4f8fc`,
reed gold `#c9a560`, cattail brown `#6b4a2e`, birch white `#ece8df` with black marks `#2b2b30`, willow
twigs red `#9a3b2c`, shanty paints (faded red `#b5483a`, mustard `#d1a23c`, teal `#3f8f8c`, sky `#6b9ed6`),
moraine gravel `#9a958d`.

## Terrain (biome)
- Carve 4–5 lake basins outside the POI pad (the POI has its own rink lake): e.g. **Long Lake** (elongated,
  r 150–240, off −6…−12°), **Mirror Pond** (small round, r 120–150, off +8°), **Twin Ponds** (r 250–290,
  off +10°), **Upper Tarn** (r 440–520, off −3°…+6°, under the icefall). Basin floors 1.5–3 m below the
  shore with gentle (≤ 20°) shore slopes so nothing is a pit; a flat ice surface (`groundDisc` with
  `flatY` = water level, lifted ~0.05 m above the basin floor) shows on each.
- Between lakes: rolling moraine ridges 2–4 m and a sinuous esker ridge; the outer edge rises toward a
  glacier: from r 470 the land climbs ~6–10 m into the hills where the glacier tongue begins.
- Colour: snow with blue-tinted hollows (lower = bluer), pale gold reed patches near shores, grey gravel
  on ridge crests, darker blue-green where basins are (under the ice sheets).
- Forest: `pines` low (≈ 0.2) and 0 on/near lakes (function); `rocks` 0.6 (you add erratics yourself).
  Your own trees: birches along shores and in small groves, red-twig willow shrubs.

## Landmarks
1. **The Icefall** (r 520–620, off ≈ +2°): a frozen waterfall pouring off the glacier into Upper Tarn — huge
   blue icicle curtains and columns 25–40 m tall on the hill face, seracs above, frozen spray mounds below.
   Visible from the clearing; the signature of the sector.
2. **The Pressure Ridge** across Long Lake: a long jagged line of tilted ice slabs (some 3–4 m tall) with
   gaps you can walk through.
3. **The Old Boathouse** on Long Lake's shore: weathered timber boathouse with a dock frozen in, canoe rack,
   upturned rowboats, a lantern.
4. **The Giant Erratic** (r ≈ 380, off −10°): a lone 12–15 m boulder with a snow cap, a cairn and a little
   wooden ladder; smaller erratics trail away from it.
5. **The Frozen Pier**: a line of old pier posts marching across Twin Ponds, half sunk, with a rowboat
   frozen in mid-pond.

## Prop families (aim for all, instanced)
Tilted ice slabs and shards; cut ice blocks stacked by an ice-house; reed and cattail clumps; birch trees
(white trunks, sparse bare branches, black marks); willow shrubs (red twigs); shoreline boulders & erratics;
ice-fishing holes (dark disc + ice ring) with tip-up flags (orange flag on a bent stick); ice-fishing
shanties on skids (several colours, chimney pipes with smoke); sleds with gear; benches; snow-covered docks
and piers; skate tracks (white scratch lines as groundStrips on the ice); hockey goals; lantern poles;
fish-drying racks; buoys frozen in; ring-buoy posts; "THIN ICE" signs; beaver lodges (stick domes).

## Vignettes
An ice-fishing camp of 4–5 shanties around a fire barrel with stools; a pond hockey rink (cleared ice
rectangle, snowbank boards, two goals, sticks and a puck); a fox staring into a fishing hole; a cracked
thin-ice patch with a warning sign and a ring buoy; a snowman fisherman with a rod over a hole; skates
hanging on a post by a bench; a beaver lodge and dam on Mirror Pond; a sled loaded with cut ice blocks.

## Critters (animated, cheap)
Arctic foxes trotting loops along shores; ducks/geese paddling in one small open-water hole (dark water
disc) near the icefall; a heron standing in reeds; otters sliding on the ice; dark fish shapes drifting
slowly under a clear ice patch (transparent ice disc over a darker floor). Birds: `air-` geese V passing.

## Backdrop (r 552–860)
The glacier tongue flowing down the hills: blue ice terraces, crevasse lines, seracs, ice cliffs, scattered
erratics, sparse frosted pines low on the slopes. It should read as a glacier from the clearing and from the
landing camera.

## POI: `places/Lake.tsx` (Frozen Lake)
Grow it to fill the 44 m pad: a big skating rink lake (radius ~22–26 m, `flatY` ice with skate marks), the
warming hut (bigger, glowing windows, chimney smoke), a skate-rental booth, a ring of benches, string lights
on poles around the rink, an ice-fishing corner, an ice resurfacer machine parked by the hut, snowbanks, a
little pier or bridge. Keep spot ids `fishing-hole`, `hut-bench`, `skate-rack` (move them only if your
rebuild requires it; verify with `--spots`).

## Border notes
Toward 12 (negative off): granite boulders and a few warm-grey rocks creep in. Toward 2 (positive off):
reeds, willows and marshy ground hint at the neighbouring river valley.
