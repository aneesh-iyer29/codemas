# Sector 4 (4 o'clock) — Cozy Library: "Lantern Woods"

**You own**: `src/world/sectors/biomes/library.ts`, `src/world/sectors/LibrarySector.tsx`,
`src/world/places/Library.tsx`, new files under `src/world/sectors/library/`.
**Shoot as**: `--part 4`. **Neighbours**: 3 o'clock Alpine ski slopes (counter-clockwise, negative off),
5 o'clock Rail Valley (clockwise, positive off).

## Identity
An ancient, enchanted old-growth forest of colossal trees with warm lanterns along winding paths — the
reading forest. Giant gnarled trunks 5–8 m wide, moss and ferns showing through thin snow under the
canopy, mushroom rings (a few softly glowing), **cipher stones** carved with Codebusters-style glyphs, the
ruins of an old scriptorium, whimsical book motifs (giant book stacks, a book bridge), reading nooks with
benches and lamps, owls. Deep blue-violet shadows and pools of amber lantern light. Hushed and magical.

Palette: moss green `#3d6b4f`, teal shade `#2c4f52`, bark brown `#5a4033` / red-brown `#7a4a36`, lantern
amber glow `#ffb347`, mushroom caps red `#c8463a` / glowing teal `#7fffd4`, thin bluish snow `#e6edf5`,
parchment `#e9dcc0`, book leathers (maroon `#6b2737`, navy `#263b6b`, forest `#2f5a3a`), stone `#8a8a80`.

## Terrain (biome)
- A hummocky forest floor: soft mounds and hollows (±1.5 m), raised root ridges around giant trees (you can
  bump the terrain under where your giant trees will stand), a gentle **ravine** in the outer part (r 400–
  480, 4–5 m deep, walkable sides ≤ 28°) with a frozen stream and the book bridge over it, a mound for the
  ruins. Keep the path corridor gentle.
- Colour: mossy green-teal patches showing through thin snow under the canopies (noise + proximity to tree
  clusters), rusty leaf-litter patches, packed-snow paths, darker damp ravine floor.
- Forest: shared `pines` ≈ 0.3 with a slightly teal `pineTint`; your giant trees and younger broadleaf
  trees are the real forest. `rocks` 0.4.

## Landmarks
1. **The Great Tree** (r ≈ 450, off +2°): a colossal ancient oak, 28–32 m tall, trunk 7 m wide with huge root
   flares and a hollow you can step into, broad snow-capped canopy masses, lanterns hanging from its
   branches (`air-` named), a ring of benches around it. Visible from the clearing.
2. **The Scriptorium ruins** (r ≈ 220, off −9°): broken stone arches and walls, a rose-window frame,
   fallen columns, scattered stone blocks with carved letters, a lectern with a stone book.
3. **The Book Bridge**: giant stacked books forming a bridge (and steps) across the ravine.
4. **The Cipher Stones** (r ≈ 300, off +10°): a ring of 9–12 standing runestones engraved with geometric
   cipher glyphs (pigpen-like marks, dots, bars) that glow faintly; a flat centre stone.
5. **The Hollow Log**: a fallen giant tree trunk you can walk through as a tunnel.

## Prop families
Giant trees (thick trunk, root flares, broad canopy blobs with snow tops — 2–3 variants); younger broadleaf
trees; ferns (instanced fronds); mushroom clusters (some glowing); wrought-iron lantern posts with amber
glow along paths; hanging lanterns; stone benches; book piles; scattered pages (few, thin white quads);
owl boxes; mossy logs and stumps; toadstool fairy rings; ivy-covered pillars; signposts with library names
("Fiction →", "Atlas Hollow", "Poetry Glade"); a wishing well; a little free-library box on a post; leafy
snowberry shrubs with white berries.

## Vignettes
A reading nook: an armchair under a tree with a reading lamp (glow) and a stack of books; a fox curled on a
stump; a fairy ring of glowing mushrooms; a chessboard on a stump with two stools; a snail-mail post box;
an owl on a perch beside a little brass telescope; a tea set on a mossy stump; a lost umbrella and hat.

## Critters
Owls perched (slow head turns), deer grazing in a clearing (head bob), drifting golden glow motes like
fireflies over the ravine (`air-motes`, instanced, slow drift), squirrels on logs.

## Backdrop (r 552–860)
The hills covered in giant canopy silhouettes rising in tiers, scattered lantern lights dotting the slopes,
a second great tree on the ridge.

## POI: `places/Library.tsx` (Cozy Library)
Grow it: a bigger library with a reading garden, a gazebo, lamp posts, a book cart, benches, outdoor
shelves under eaves, a small stone bridge, a reading tower or bay window glowing. Keep spot ids `shelf`,
`armchair`, `book-return` (verify with `--spots`).

## Border notes
Toward 3: dark alpine firs mingle with your giants. Toward 5: the forest thins to birch scrub and an old
fence line near the railway.
