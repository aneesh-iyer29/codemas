/**
 * The great hall's shared numbers: the hall's box, the six snow pillars and their colliders, and the snow pile at the
 * end of the line with its hole, its collider compound and its soft-lump body. Pure numbers, no geometry: fortress.ts
 * draws from them, IceCastle.tsx collides with them, and the castle feature (src/features/castle) and tests/castle read
 * them without the geometry builders.
 *
 * Castle-local metres (fortress.ts's frame: origin at the POI centre, ground at y = 0, +Z toward the tree, +X to the
 * right as seen from the tree). Heights in this file are above the hall's floor (HALL.F) unless they say otherwise.
 */

/** the great hall: inside x ±HX, z Z0…Z1, floor at F, walls T thick, the vault springs H above the floor */
export const HALL = { HX: 15, Z0: -23.6, Z1: -4.6, T: 1.4, F: 1.8, H: 10.5, DOOR: 2.6, DOOR_H: 6.8, RISE: 3.4 }

/** the snow pillars (crowns 1–6 m above the hall floor, 3.3 m apart: a 1 m step and a 1.3 m gap each) */
export const PILLARS = [1, 2, 3, 4, 5, 6].map((h, i) => ({ x: -12.4 + i * 3.3, z: -20.2, h, r: 1.0 }))
/**
 * Each pillar collides as a flat cylinder `inset` narrower than its drawn body, its top `crown` under the domed crown
 * (palace.ts snowPillar's dome rises 0.34 over the body, so a player on top stands 0.14 into it at the middle).
 */
export const PILLAR_COL = { inset: 0.04, crown: 0.14 }
/** Pillar i's collider: its radius and its top (above the hall floor). */
export const pillarCol = (i: number) => ({ r: PILLARS[i].r - PILLAR_COL.inset, top: PILLARS[i].h - PILLAR_COL.crown })

/** The tallest pillar: the pile's hole faces it. */
const P6 = PILLARS[PILLARS.length - 1]

/**
 * The snow pile past the tallest pillar, with a child-shaped hole punched into its face (springs.md §14).
 *
 * Pile-local frame: origin on the hall floor under the face, +Z out of the face toward P6, +Y up the face. The frame is
 * turned by `yaw` and the face leans back by `tilt`: three.js's Euler (−tilt, yaw, 0) in order YXZ. The face's front
 * plane is z = `ZF`. The slot is the colliders' opening (nothing collides inside it), `slot.d` deep; the drawn hole
 * (palace.ts pileFace, the child with arms up) sits in it with its feet `holeY` up the face.
 *
 * Tuned with tests/castle/sim.ts (build-castle.md 4c) so that a walk off P6's top at walking speed meets the face
 * inside the slot and a jump off it lands on the pile's top: `D` is the face's front plane, horizontal metres from P6's
 * centre at the slot's floor, along a line turned `phi` from the pillar line (+X) toward the doors (+Z).
 */
export const PILE = (() => {
  const phi = (6 * Math.PI) / 180, D = 6.0, tilt = 0.2
  const ZF = 0.6
  const slot = { y: 0.8, hw: 0.85, h: 2.7, d: 0.9 }
  // the pile's origin, so that the front plane passes D from P6's centre at the slot's floor
  const L = D - slot.y * Math.sin(tilt) + ZF * Math.cos(tilt)
  const x = P6.x + L * Math.cos(phi), z = P6.z + L * Math.sin(phi)
  return { x, z, yaw: Math.atan2(P6.x - x, P6.z - z), tilt, ZF, slot, holeY: slot.y + 0.3, D, phi, L }
})()

export type V3 = [number, number, number]

/**
 * Pile-local → castle-local (y above the hall floor). `tilted` false reads the point in the frame turned by yaw only
 * (the pile's body, which doesn't lean).
 */
export function pileToCastle(lx: number, ly: number, lz: number, out: V3 = [0, 0, 0], tilted = true): V3 {
  const t = tilted ? PILE.tilt : 0
  const c = Math.cos(t), s = Math.sin(t)
  const y = ly * c + lz * s, z = -ly * s + lz * c
  const cy = Math.cos(PILE.yaw), sy = Math.sin(PILE.yaw)
  out[0] = PILE.x + lx * cy + z * sy
  out[1] = y
  out[2] = PILE.z - lx * sy + z * cy
  return out
}

/** Castle-local (y above the hall floor) → pile-local (the face's leaning frame, or the yaw-only one). */
export function castleToPile(x: number, y: number, z: number, out: V3 = [0, 0, 0], tilted = true): V3 {
  const dx = x - PILE.x, dz = z - PILE.z
  const cy = Math.cos(PILE.yaw), sy = Math.sin(PILE.yaw)
  const lx = dx * cy - dz * sy, z0 = dx * sy + dz * cy
  const t = tilted ? PILE.tilt : 0
  const c = Math.cos(t), s = Math.sin(t)
  out[0] = lx
  out[1] = y * c - z0 * s
  out[2] = y * s + z0 * c
  return out
}

/** The face's top (leaning frame, at its middle): its colliders end here, and a jump off P6 clears it. */
export const FACE_TOP = PILE.slot.y + PILE.slot.h + 0.65

/**
 * The face's drawn slab (palace.ts pileFace): its outline `W` half-wide at its base and `H` tall from it, the base
 * `SINK` under the leaning frame's origin, `T` thick about its middle (front at FACE_Z = 0.59). Its colliders follow the
 * outline `SOFT` inside it: soft snow, as on the pillars, and enough to cover the drawn outline's wobble.
 */
export const FACE = { W: 3.3, SINK: 0.15, SOFT: 0.2, H: FACE_TOP + 0.15 + 0.2, T: 1.18 }

/**
 * The face's outline as palace.ts draws it (x, y from the slab's base; right foot, over the top, to the left foot): a
 * rounded superellipse with a slight wobble (up to 4 % across and 3 % up), or without it when `smooth`.
 */
export function faceOutline(n = 28, smooth = false): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i <= n; i++) {
    const t = Math.PI * (i / n), c = Math.cos(t), s = Math.sin(t)
    const wx = smooth ? 1 : 1 + 0.04 * Math.sin(i * 1.7), wy = smooth ? 1 : 1 + 0.03 * Math.sin(i * 2.3)
    out.push([Math.sign(c) * Math.pow(Math.abs(c), 0.7) * FACE.W * wx, Math.pow(s, 0.8) * FACE.H * wy])
  }
  return out
}

/** The smooth outline pulled `m` in along its normals, in the leaning frame (its base at −SINK). */
function insetOutline(m: number, n = 96): [number, number][] {
  const p = faceOutline(n, true)
  return p.map(([x, y], i) => {
    const [x0, y0] = p[Math.max(0, i - 1)], [x1, y1] = p[Math.min(n, i + 1)]
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy)
    // the outline runs counter-clockwise, so inward is to its left
    return [x - (dy / l) * m, y + (dx / l) * m - FACE.SINK]
  })
}
/** Where the right side of an outline (x falling along it) crosses height y. */
function crossAt(q: [number, number][], y: number): number {
  for (let i = 0; i + 1 < q.length; i++) {
    const [xa, ya] = q[i], [xb, yb] = q[i + 1]
    if (ya <= y && yb >= y) return xa + ((xb - xa) * (y - ya)) / (yb - ya || 1)
  }
  return 0
}

/**
 * The pile's body: soft lumps (ellipsoids) behind, beside and above the face, each [x, y, z, rx, ry, rz] in the
 * yaw-only frame (y is the centre, above the hall floor). None comes in front of the slot's back (the hole shows only
 * its back plate) and none reaches the east wall's pilasters. They collide as one mesh, each lump `LUMP_SOFT` inside
 * what's drawn (one collider for the whole body keeps the castle under its 180).
 */
export const PILE_LUMPS: readonly (readonly [number, number, number, number, number, number])[] = [
  // the body: one broad mound behind the face, falling away toward the wall
  [0, 0.9, -2.05, 3.8, 3.3, 1.3],
  // a rim of snow round the face's edge, behind it, that buries the slab's sides: its crest over the slot, its shoulders
  [0, 3.95, -1.41, 1.0, 0.55, 0.85],
  [-1.15, 3.85, -1.39, 1.0, 0.65, 0.9],
  [1.15, 3.85, -1.39, 1.0, 0.65, 0.9],
  // the rim's flanks down the face's sides (the −x one stops short of the hall's back wall)
  [-2.45, 2.3, -1.2, 1.15, 1.9, 1.1],
  [2.5, 2.3, -1.2, 1.2, 1.9, 1.1],
  // banks on the floor beside the face
  [-2.8, 0.3, -0.9, 0.9, 0.9, 1.2],
  [3.0, 0.3, -0.9, 1.1, 0.9, 1.2],
]
export const LUMP_SOFT = 0.15

/** Lump i's collider surface (yaw-only frame): its ellipsoid LUMP_SOFT inside, 12 round and 8 rings pole to pole. */
export function lumpPoints(i: number): Float32Array {
  const [x, y, z, rx, ry, rz] = PILE_LUMPS[i]
  const a = rx - LUMP_SOFT, b = ry - LUMP_SOFT, c = rz - LUMP_SOFT
  const pts = [x, y - b, z]
  for (let j = 1; j < 8; j++) {
    const lat = -Math.PI / 2 + (j * Math.PI) / 8
    for (let k = 0; k < 12; k++) {
      const lon = (k * Math.PI) / 6
      pts.push(x + a * Math.cos(lat) * Math.cos(lon), y + b * Math.sin(lat), z + c * Math.cos(lat) * Math.sin(lon))
    }
  }
  pts.push(x, y + b, z)
  return new Float32Array(pts)
}
/** The triangles of one lump's surface (lumpPoints' order: the bottom pole, 7 rings of 12, the top pole). */
const LUMP_TRIS: number[] = (() => {
  const t: number[] = [], ring = (j: number, k: number) => 1 + (j - 1) * 12 + (k % 12)
  for (let k = 0; k < 12; k++) t.push(0, ring(1, k + 1), ring(1, k), 85, ring(7, k), ring(7, k + 1))
  for (let j = 1; j < 7; j++) for (let k = 0; k < 12; k++) t.push(ring(j, k), ring(j, k + 1), ring(j + 1, k + 1), ring(j, k), ring(j + 1, k + 1), ring(j + 1, k))
  return t
})()

/**
 * One piece of the pile's collider compound, about the pile's origin on the hall floor: a hull (its points, x y z flat),
 * a box (centre and half sizes) or a triangle mesh, in the face's leaning frame (`lean`) or the yaw-only one.
 */
export type PilePiece = { name: string; lean: boolean } & (
  | { kind: 'hull'; points: Float32Array }
  | { kind: 'box'; c: V3; h: V3 }
  | { kind: 'mesh'; points: Float32Array; index: Uint32Array }
)

/**
 * The pile's colliders, never inside the slot: the face's sill (a box under the slot), its jambs and lintel (hulls
 * following the drawn outline SOFT inside it) and the pocket behind the slot, all leaning with the face; then one mesh
 * of the body's lumps, each inside what's drawn.
 */
export function pilePieces(): PilePiece[] {
  const { ZF, slot } = PILE
  const zb = ZF - FACE.T + 0.03 // the slab's back, just inside the drawn one
  const yS = slot.y, yT = slot.y + slot.h, hw = slot.hw
  const q = insetOutline(FACE.SOFT)
  const xS = crossAt(q, yS), xT = crossAt(q, yT)
  const slab = (pts: [number, number][]) => new Float32Array(pts.flatMap(([x, y]) => [x, y, zb, x, y, ZF]))
  const side = [[hw, yS], [xS, yS], ...q.filter(([x, y]) => x > 0 && y > yS && y < yT), [xT, yT], [hw, yT]] as [number, number][]
  const out: PilePiece[] = [
    { name: 'sill', lean: true, kind: 'box', c: [0, (yS - 0.8) / 2, (zb + ZF) / 2], h: [xS, (yS + 0.8) / 2, (ZF - zb) / 2] },
    { name: 'jamb-r', lean: true, kind: 'hull', points: slab(side) },
    { name: 'jamb-l', lean: true, kind: 'hull', points: slab(side.map(([x, y]) => [-x, y])) },
    { name: 'lintel', lean: true, kind: 'hull', points: slab([[xT, yT], ...q.filter(([, y]) => y > yT), [-xT, yT]]) },
    { name: 'pocket', lean: true, kind: 'box', c: [0, (yS + yT) / 2, (zb + ZF - slot.d) / 2], h: [hw, slot.h / 2, (ZF - slot.d - zb) / 2] },
  ]
  const verts: number[] = [], index: number[] = []
  PILE_LUMPS.forEach((_, i) => {
    const base = verts.length / 3
    verts.push(...lumpPoints(i))
    for (const v of LUMP_TRIS) index.push(base + v)
  })
  out.push({ name: 'body', lean: false, kind: 'mesh', points: new Float32Array(verts), index: new Uint32Array(index) })
  return out
}

/**
 * The top of the pile's colliders over a yaw-only frame point (x, z), above the hall floor (0 off the pile): the face's
 * top, leaning back with it, or a lump's (taken as its ellipsoid, a hair over its hull).
 */
export function pileTop(x: number, z: number): number {
  const t = PILE.tilt, c = Math.cos(t), s = Math.sin(t)
  let top = 0
  // the face: the inset outline's top at x, its top surface over the slab's depth
  const q = insetOutline(FACE.SOFT)
  for (let i = 0; i + 1 < q.length; i++) {
    const [xa, ya] = q[i], [xb, yb] = q[i + 1]
    if (xa >= x && xb <= x && ya > 0 && yb > 0) {
      const Y = ya + ((yb - ya) * (xa - x)) / (xa - xb || 1)
      const zl = (z + Y * s) / c
      if (zl >= PILE.ZF - FACE.T + 0.03 && zl <= PILE.ZF) top = Math.max(top, Y / c + z * Math.tan(t))
      break
    }
  }
  for (const [lx, ly, lz, rx, ry, rz] of PILE_LUMPS) {
    const k = 1 - ((x - lx) / (rx - LUMP_SOFT)) ** 2 - ((z - lz) / (rz - LUMP_SOFT)) ** 2
    if (k > 0) top = Math.max(top, ly + (ry - LUMP_SOFT) * Math.sqrt(k))
  }
  return top
}
