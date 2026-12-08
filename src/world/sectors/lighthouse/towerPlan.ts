/**
 * The climbable lighthouse tower's plan, in the lighthouse POI's local frame (metres; +Z toward the tree,
 * angles th measured from +Z toward +X, the tower axis at (TX, TZ)): radii and heights, the doorways, the
 * spiral stair's helix, the gallery deck, and the one trimesh that collides all of it (shell with its two
 * doorways, ground floor, solid stair foot, helical ramp, landing and its guard rail, watch-room ceiling,
 * newel, gallery deck and a railing band taller than anyone can jump).
 *
 * Pure (no imports), so the climb can be checked in a bare physics world as well as drawn.
 */

export const TOP = 6 // the knoll's flat top
export const TX = 4
export const TZ = -13
/** The tower's ground floor (and its threshold), on a 0.4 m plinth. */
export const FLOOR_Y = TOP + 0.4
export const T_R0 = 3.0 // outer radius at the foot
export const T_R1 = 2.3 // outer radius at the top of the shaft (and of the watch room)
export const WALL = 0.28
/** The gallery deck's walking surface: 24.7 m above the knoll top. */
export const DECK_Y = 30.7
/** The watch room (the stair's head, with the door onto the gallery) stands this high above the deck. */
export const WATCH_H = 2.6
/** The great lens (the beam's origin), 3.7 m above the deck: the beam clears every head on the gallery. */
export const LENS_Y = DECK_Y + 3.7
export const DECK_R = T_R1 + 1.6 // the deck is 1.6 m deep all round...
export const DECK_R_TREE = T_R1 + 2.4 // ...and 2.4 m on the tree side, round the spyglass patch
export const RAIL_H = 1.1 // the visible railing
/** The railing's collider stands well clear of a jump (≈1.56 m) so nobody vaults it. */
export const RAIL_COL = 2.5
export const NEWEL_R = 0.3

const TAU = Math.PI * 2
const DEG = Math.PI / 180

export const DOOR_W = 1.3
export const DOOR_H = 2.4
export const DOOR_HALF = Math.asin(DOOR_W / 2 / T_R0) // the ground door faces the tree (th = 0)
export const GDOOR_TH = Math.PI // the gallery door faces the sea
export const GDOOR_W = 1.2
export const GDOOR_H = 2.3
export const GDOOR_HALF = Math.asin(GDOOR_W / 2 / T_R1)

/** The ramp starts just right of the ground door and turns 7.3 times up to the landing by the gallery door. */
export const RAMP_T0 = 25 * DEG
export const LAND_SPAN = 100 * DEG
export const RAMP_T1 = GDOOR_TH - LAND_SPAN / 2 + 7 * TAU
export const PITCH = (DECK_Y - FLOOR_Y) / ((RAMP_T1 - RAMP_T0) / TAU) // ≈ 3.33 m a turn: ~22° on the walking line
export const TREADS_PER_TURN = 16
export const RISE = PITCH / TREADS_PER_TURN // ≈ 0.21 m a tread
/** The stair's first ~0.7 turn is built solid down to the floor (no wedge of low space under it). */
export const SOLID_TO = RAMP_T0 + 247.5 * DEG
const RAMP_THICK = 0.22

export const rOut = (y: number) => (y >= DECK_Y ? T_R1 : y <= FLOOR_Y ? T_R0 : T_R0 + ((T_R1 - T_R0) * (y - FLOOR_Y)) / (DECK_Y - FLOOR_Y))
export const rIn = (y: number) => rOut(y) - WALL
/** Height of the stair's walking surface at (unwrapped) angle th. */
export const rampY = (th: number) => FLOOR_Y + ((th - RAMP_T0) / TAU) * PITCH

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** |angle| from +Z, 0..π. */
export const fromFront = (th: number) => Math.abs(Math.atan2(Math.sin(th), Math.cos(th)))
/** Outer radius of the gallery deck at angle th (it bulges out on the tree side for the spyglass). */
export const deckR = (th: number) => DECK_R + (DECK_R_TREE - DECK_R) * (1 - smooth(38 * DEG, 62 * DEG, fromFront(th)))

/** POI-local [x, y, z] at angle th, radius r, height y. */
export const ptAt = (th: number, r: number, y: number): [number, number, number] => [TX + Math.sin(th) * r, y, TZ + Math.cos(th) * r]

/** The clear 2 × 2 m patch on the gallery's tree side (for a spyglass on a stand), POI-local; y = deck. */
export const SPY = { x: TX, y: DECK_Y, z: TZ + T_R1 + 1.1, yaw: 0 }

const inGround = (th: number) => fromFront(th) < DOOR_HALF - 1e-6
const inGallery = (th: number) => fromFront(th - GDOOR_TH) < GDOOR_HALF - 1e-6

/*
 * Every wall a player can press against leans a few degrees over them. The character controller counts any
 * contact whose normal tilts even slightly upward as ground, and a vertical trimesh wall throws off such normals
 * (checked in a bare Rapier world with the game's controller settings: a held jump rode a capsule up and over a
 * vertical 2.5 m band, and up the outside of the tapering shaft, but never up a wall leaning 2-7 degrees over).
 */
/** The outside of the shaft's foot: a skirt from the knoll top to well above any jump, leaning out ~3 degrees. */
export const SKIRT_Y0 = TOP - 0.05
export const SKIRT_Y1 = FLOOR_Y + 3.6
export const PLINTH_R = T_R0 + 0.1 // the visible plinth round the tower's foot
const skirtR = (y: number) => T_R0 + 0.02 + (0.21 * (y - SKIRT_Y0)) / (SKIRT_Y1 - SKIRT_Y0)
/** The watch room's walls are collided this high above the deck (out of reach of a jump onto its roof). */
const WATCH_COL = 3.6
/** The watch room's outer face leans out, its inner face in, the railing band in, over their walkers. */
const watchOut = (y: number) => T_R1 + (0.25 * (y - DECK_Y)) / WATCH_COL
const watchIn = (y: number) => rIn(DECK_Y) - (0.2 * (y - DECK_Y)) / WATCH_H
const RAIL_LEAN = 0.3

/**
 * Rapier trimesh flags for the tower (FIX_INTERNAL_EDGES): contact normals on a mesh's internal edges are
 * otherwise tilted, and a tilt upward reads as ground, which lets a held jump climb any wall. With the flag
 * set, faces collide one-sided by their winding, so every face below is wound to face where the player is.
 */
export const TOWER_TRIMESH_FLAGS = 144

type Vec = readonly [number, number, number]
const OUT = (t: number): Vec => [Math.sin(t), 0, Math.cos(t)]
const IN = (t: number): Vec => [-Math.sin(t), 0, -Math.cos(t)]
const UP: Vec = [0, 1, 0]
const DOWN: Vec = [0, -1, 0]
/** The tangent toward increasing th. */
const CCW = (t: number): Vec => [Math.cos(t), 0, -Math.sin(t)]

/** Every collider of the tower as one triangle mesh (POI-local), faces wound toward the walkable side. */
export function towerCollider() {
  const V: number[] = []
  const I: number[] = []
  const P = (th: number, r: number, y: number) => {
    V.push(TX + Math.sin(th) * r, y, TZ + Math.cos(th) * r)
    return V.length / 3 - 1
  }
  /** A quad a-b-c-d, wound so that its normal points along `w`. */
  const quad = (a: number, b: number, c: number, d: number, w: Vec) => {
    const ax = V[a * 3], ay = V[a * 3 + 1], az = V[a * 3 + 2]
    const ux = V[b * 3] - ax, uy = V[b * 3 + 1] - ay, uz = V[b * 3 + 2] - az
    const vx = V[c * 3] - ax, vy = V[c * 3 + 1] - ay, vz = V[c * 3 + 2] - az
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    if (nx * w[0] + ny * w[1] + nz * w[2] >= 0) I.push(a, b, c, a, c, d)
    else I.push(a, c, b, a, d, c)
  }
  /** Quads between angles a0..a1 and two (r, y) edges given as functions of the angle, facing want(th). */
  const band = (a0: number, a1: number, n: number, e0: (t: number) => [number, number], e1: (t: number) => [number, number], want: (t: number) => Vec) => {
    for (let k = 0; k < n; k++) {
      const t0 = a0 + ((a1 - a0) * k) / n, t1 = a0 + ((a1 - a0) * (k + 1)) / n
      const [r00, y00] = e0(t0), [r01, y01] = e0(t1), [r10, y10] = e1(t0), [r11, y11] = e1(t1)
      quad(P(t0, r00, y00), P(t1, r01, y01), P(t1, r11, y11), P(t0, r10, y10), want((t0 + t1) / 2))
    }
  }

  // ---- the shell, with its two doorways cut out ----
  const cuts = [DOOR_HALF, TAU - DOOR_HALF, GDOOR_TH - GDOOR_HALF, GDOOR_TH + GDOOR_HALF]
  const angles = [...cuts]
  for (let i = 0; i < 48; i++) {
    const a = (i * TAU) / 48
    if (cuts.every((c) => Math.abs(c - a) > 1.5 * DEG)) angles.push(a)
  }
  angles.sort((a, b) => a - b)
  angles.push(angles[0] + TAU)
  const D1 = FLOOR_Y + DOOR_H
  // outside: the skirt (with the ground door), its top, the tapering wall above, the watch room (with the gallery door)
  const outer: [number, number, (y: number) => number][] = [
    [SKIRT_Y0, D1, skirtR],
    [D1, SKIRT_Y1, skirtR],
    [SKIRT_Y1, DECK_Y, rOut],
    [DECK_Y, DECK_Y + GDOOR_H, watchOut],
    [DECK_Y + GDOOR_H, DECK_Y + WATCH_COL, watchOut],
  ]
  // inside: the shaft (with the ground door) and the watch room (with the gallery door)
  const inner: [number, number, (y: number) => number][] = [
    [FLOOR_Y - 0.1, D1, rIn],
    [D1, DECK_Y, rIn],
    [DECK_Y, DECK_Y + GDOOR_H, watchIn],
    [DECK_Y + GDOOR_H, DECK_Y + WATCH_H, watchIn],
  ]
  for (let i = 0; i + 1 < angles.length; i++) {
    const a0 = angles[i], a1 = angles[i + 1], am = (a0 + a1) / 2
    outer.forEach(([y0, y1, rf], j) => {
      if ((j === 0 && inGround(am)) || (j === 3 && inGallery(am))) return
      quad(P(a0, rf(y0), y0), P(a1, rf(y0), y0), P(a1, rf(y1), y1), P(a0, rf(y1), y1), OUT(am))
    })
    inner.forEach(([y0, y1, rf], j) => {
      if ((j === 0 && inGround(am)) || (j === 2 && inGallery(am))) return
      quad(P(a0, rf(y0), y0), P(a1, rf(y0), y0), P(a1, rf(y1), y1), P(a0, rf(y1), y1), IN(am))
    })
    // the skirt's top, back to the wall
    quad(P(a0, rOut(SKIRT_Y1), SKIRT_Y1), P(a1, rOut(SKIRT_Y1), SKIRT_Y1), P(a1, skirtR(SKIRT_Y1), SKIRT_Y1), P(a0, skirtR(SKIRT_Y1), SKIRT_Y1), UP)
  }
  // jambs (facing into the opening), lintels (facing down) and the gallery threshold
  const jamb = (c: number, y0: number, y1: number, ri: (y: number) => number, ro: (y: number) => number, into: Vec) =>
    quad(P(c, ri(y0), y0), P(c, ro(y0), y0), P(c, ro(y1), y1), P(c, ri(y1), y1), into)
  jamb(DOOR_HALF, FLOOR_Y - 0.1, D1, rIn, skirtR, CCW(DOOR_HALF + Math.PI))
  jamb(-DOOR_HALF, FLOOR_Y - 0.1, D1, rIn, skirtR, CCW(-DOOR_HALF))
  jamb(GDOOR_TH - GDOOR_HALF, DECK_Y, DECK_Y + GDOOR_H, watchIn, watchOut, CCW(GDOOR_TH - GDOOR_HALF))
  jamb(GDOOR_TH + GDOOR_HALF, DECK_Y, DECK_Y + GDOOR_H, watchIn, watchOut, CCW(GDOOR_TH + GDOOR_HALF + Math.PI))
  band(-DOOR_HALF, DOOR_HALF, 4, () => [rIn(D1), D1], () => [skirtR(D1), D1], () => DOWN)
  {
    const yl = DECK_Y + GDOOR_H
    band(GDOOR_TH - GDOOR_HALF, GDOOR_TH + GDOOR_HALF, 4, () => [watchIn(yl), yl], () => [watchOut(yl), yl], () => DOWN)
  }
  band(GDOOR_TH - GDOOR_HALF - 2 * DEG, GDOOR_TH + GDOOR_HALF + 2 * DEG, 4, () => [rIn(DECK_Y) - 0.06, DECK_Y], () => [T_R1 + 0.06, DECK_Y], () => UP)

  // ---- the ground floor (to the wall's outer face, inside the skirt) and the watch-room ceiling (fans) ----
  const fan = (r: number, y: number, n: number, w: Vec) => {
    for (let k = 0; k < n; k++) {
      const c = P(0, 0, y)
      const a = P((k * TAU) / n, r, y), b = P(((k + 1) * TAU) / n, r, y)
      quad(c, a, b, c, w)
    }
  }
  fan(T_R0, FLOOR_Y, 32, UP)
  fan(T_R1 + 0.05, DECK_Y + WATCH_H, 24, DOWN)

  // ---- the newel ----
  band(0, TAU, 12, () => [NEWEL_R, FLOOR_Y - 0.05], () => [NEWEL_R, DECK_Y + WATCH_H], OUT)

  // ---- the helical ramp under the treads: a closed ribbon (solid down to the floor at its foot) ----
  const segs = Math.ceil((RAMP_T1 - RAMP_T0) / (15 * DEG))
  const ring: number[][] = []
  for (let k = 0; k <= segs; k++) {
    const th = RAMP_T0 + ((RAMP_T1 - RAMP_T0) * k) / segs
    const y = rampY(th)
    const yb = th <= SOLID_TO + 1e-6 ? FLOOR_Y - 0.05 : y - RAMP_THICK
    const ri = NEWEL_R - 0.03, ro = rIn(y) + 0.05
    ring.push([P(th, ri, y), P(th, ro, y), P(th, ro, yb), P(th, ri, yb)])
  }
  for (let k = 0; k < segs; k++) {
    const [a0, a1, a2, a3] = ring[k], [b0, b1, b2, b3] = ring[k + 1]
    const tm = RAMP_T0 + ((RAMP_T1 - RAMP_T0) * (k + 0.5)) / segs
    quad(a0, a1, b1, b0, UP) // walking surface
    quad(a3, b3, b2, a2, DOWN) // underside
    quad(a1, a2, b2, b1, OUT(tm)) // against the wall
    quad(a0, b0, b3, a3, IN(tm)) // against the newel
  }
  // the solid foot's end face, toward the door
  {
    const [a0, a1, a2, a3] = ring[0]
    quad(a0, a1, a2, a3, CCW(RAMP_T0 + Math.PI))
  }

  // ---- the landing at deck height, its guard rail over the stairwell, out through the gallery door ----
  const rl = rIn(DECK_Y) + 0.05
  band(RAMP_T1, RAMP_T1 + LAND_SPAN, 10, () => [NEWEL_R - 0.03, DECK_Y], () => [rl, DECK_Y], () => UP)
  band(RAMP_T1, RAMP_T1 + LAND_SPAN, 10, () => [NEWEL_R - 0.03, DECK_Y - RAMP_THICK], () => [rl, DECK_Y - RAMP_THICK], () => DOWN)
  {
    // up to the ceiling, its top leaning back over the landing
    const g = RAMP_T1 + LAND_SPAN, gt = g - 0.08, yt = DECK_Y + WATCH_H
    quad(P(g, NEWEL_R, DECK_Y - RAMP_THICK), P(g, rl, DECK_Y - RAMP_THICK), P(gt, rl, yt), P(gt, NEWEL_R, yt), CCW(g + Math.PI))
  }

  // ---- the gallery: deck (top, underside, rim) and the railing band, taller than a jump ----
  const DN = 72
  band(0, TAU, DN, () => [T_R1 - 0.04, DECK_Y], (t) => [deckR(t), DECK_Y], () => UP)
  band(0, TAU, DN, () => [T_R1 - 0.04, DECK_Y - 0.25], (t) => [deckR(t), DECK_Y - 0.25], () => DOWN)
  band(0, TAU, DN, (t) => [deckR(t), DECK_Y - 0.25], (t) => [deckR(t), DECK_Y], OUT)
  band(0, TAU, DN, (t) => [deckR(t) - 0.05, DECK_Y - 0.05], (t) => [deckR(t) - 0.05 - RAIL_LEAN, DECK_Y + RAIL_COL], IN)

  return { vertices: new Float32Array(V), indices: new Uint32Array(I) }
}
