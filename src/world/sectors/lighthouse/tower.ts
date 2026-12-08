import * as THREE from 'three'
import type { Part } from '../scatter'
import { ball, box, cone, cyl, glow, rod, torus, type V3 } from './geo'
import { COL } from './props'
import {
  DECK_R,
  DECK_Y,
  DOOR_H,
  DOOR_HALF,
  DOOR_W,
  FLOOR_Y,
  GDOOR_H,
  GDOOR_HALF,
  GDOOR_TH,
  LAND_SPAN,
  LENS_Y,
  NEWEL_R,
  PLINTH_R,
  RAIL_H,
  RAMP_T0,
  RAMP_T1,
  RISE,
  SOLID_TO,
  TOP,
  TREADS_PER_TURN,
  TX,
  TZ,
  T_R0,
  T_R1,
  WALL,
  WATCH_H,
  deckR,
  ptAt,
  rIn,
  rOut,
  rampY,
} from './towerPlan'

/*
 * What the climbable lighthouse looks like (its colliders are in towerPlan.ts). The outside is merged into the
 * POI's one building mesh; the inside (limewashed wall, the spiral stair of stone treads round a newel, the
 * handrail, sconces, the landing and the watch room's ceiling) is a separate list drawn near-to only.
 */

export const RED = '#c8323a'
export const WHITE = '#f4f1ea'
const LIME = '#efe4d0'
const SLATE = '#4c535b'
const RAIL = '#2b3035'
const TAU = Math.PI * 2

/** Flat-shaded triangles, each quad wound to face `want`. */
class Faces {
  private p: number[] = []
  quad(a: V3, b: V3, c: V3, d: V3, want: V3) {
    this.tri(a, b, c, want)
    this.tri(a, c, d, want)
  }
  tri(a: V3, b: V3, c: V3, want: V3) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    if (nx * want[0] + ny * want[1] + nz * want[2] >= 0) this.p.push(...a, ...b, ...c)
    else this.p.push(...a, ...c, ...b)
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.computeVertexNormals()
    return g
  }
}
const out = (t: number): V3 => [Math.sin(t), 0, Math.cos(t)]
const inn = (t: number): V3 => [-Math.sin(t), 0, -Math.cos(t)]
const UP: V3 = [0, 1, 0]
const DOWN: V3 = [0, -1, 0]

/** An open frustum about the tower axis from y0 (radius r0) to y1 (r1), optionally with a gap round angle `gap`. */
function shell(r0: number, r1: number, y0: number, y1: number, seg: number, gap?: { at: number; half: number }, inward = false) {
  const t0 = gap ? gap.at + gap.half : 0
  const len = gap ? TAU - 2 * gap.half : TAU
  const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, seg, 1, true, t0, len).toNonIndexed()
  g.translate(TX, (y0 + y1) / 2, TZ)
  if (inward) {
    const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute
    for (let i = 0; i < p.count; i += 3) {
      for (const a of [p, n]) {
        const x = a.getX(i + 1), y = a.getY(i + 1), z = a.getZ(i + 1)
        a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2))
        a.setXYZ(i + 2, x, y, z)
      }
    }
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
  }
  return g
}

/** A block between angles th0..th1, radii ri..ro and heights y0..y1 (split into pieces of at most `maxSpan`). */
function wedge(f: Faces, th0: number, th1: number, ri: number, ro: number, y0: number, y1: number, maxSpan = 0.42) {
  const n = Math.max(1, Math.ceil((th1 - th0) / maxSpan))
  for (let k = 0; k < n; k++) {
    const a = th0 + ((th1 - th0) * k) / n, b = th0 + ((th1 - th0) * (k + 1)) / n, m = (a + b) / 2
    const ia0 = ptAt(a, ri, y0), ib0 = ptAt(b, ri, y0), oa0 = ptAt(a, ro, y0), ob0 = ptAt(b, ro, y0)
    const ia1 = ptAt(a, ri, y1), ib1 = ptAt(b, ri, y1), oa1 = ptAt(a, ro, y1), ob1 = ptAt(b, ro, y1)
    f.quad(ia1, oa1, ob1, ib1, UP)
    f.quad(ia0, ib0, ob0, oa0, DOWN)
    f.quad(oa0, ob0, ob1, oa1, out(m))
    f.quad(ia0, ia1, ib1, ib0, inn(m))
    if (k === 0) f.quad(ia0, oa0, oa1, ia1, [Math.cos(a + Math.PI), 0, -Math.sin(a + Math.PI)])
    if (k === n - 1) f.quad(ib0, ib1, ob1, ob0, [Math.cos(b), 0, -Math.sin(b)])
  }
}

/** A box standing radially at angle th (local +Z points out from the axis). */
const radial = (th: number, r: number, y: number, w: number, h: number, d: number, color: string): Part => box(w, h, d, color, ptAt(th, r, y), [0, th, 0])

/** Windows up the shaft, following the stair (a little above each passing tread): [angle, sill height]. */
export const TOWER_WINDOWS: [number, number][] = (() => {
  const list: [number, number][] = []
  for (let k = 0; ; k++) {
    const th = RAMP_T0 + 0.55 * TAU + k * 1.18 * TAU
    const y = rampY(th) + 1.15
    if (y > DECK_Y - 2.2) break
    list.push([th % TAU, y])
  }
  return list
})()

/** The tower's outside: plinth, banded shaft with its doorway and windows, gallery, watch room, lantern, cap. */
export function towerExteriorParts(): Part[] {
  const P: Part[] = []
  const D1 = FLOOR_Y + DOOR_H
  P.push(cyl(PLINTH_R, PLINTH_R + 0.1, 0.42, COL.graniteD, [TX, TOP + 0.2, TZ], [0, 0, 0], 32))
  // the shaft: seven red and white bands; the first is cut for the door
  const top = DECK_Y - 0.7
  const bands = 7, bh = (top - FLOOR_Y) / bands
  for (let i = 0; i < bands; i++) {
    const y0 = FLOOR_Y + i * bh, y1 = y0 + bh, color = i % 2 ? WHITE : RED
    if (i === 0) {
      P.push({ geo: shell(rOut(y0), rOut(D1), y0, D1, 40, { at: 0, half: DOOR_HALF }), color })
      P.push({ geo: shell(rOut(D1), rOut(y1), D1, y1, 40), color })
    } else P.push({ geo: shell(rOut(y0), rOut(y1), y0, y1, 40), color })
  }
  // the door's stone surround and its reveals through the wall
  for (const s of [-1, 1]) {
    const th = s * (DOOR_HALF + 0.045)
    P.push(radial(th, T_R0 - WALL / 2 + 0.03, FLOOR_Y + DOOR_H / 2, 0.26, DOOR_H + 0.04, WALL + 0.16, COL.granite))
  }
  P.push(radial(0, T_R0 - WALL / 2 + 0.03, D1 + 0.17, DOOR_W + 0.62, 0.34, WALL + 0.16, COL.granite))
  // windows climbing with the stair: glowing panes through the wall, stone sills and heads
  for (const [th, y] of TOWER_WINDOWS) {
    const r = rOut(y + 0.4) - WALL / 2
    P.push(glow(radial(th, r, y + 0.42, 0.44, 0.78, WALL + 0.1, '#ffd79a'), 1.7))
    P.push(radial(th, r + 0.06, y - 0.02, 0.66, 0.1, WALL + 0.16, WHITE), radial(th, r + 0.04, y + 0.88, 0.62, 0.1, WALL + 0.12, WHITE))
  }
  // corbel and dentils under the gallery, the deck slab (wider on the tree side) and its railing
  P.push({ geo: shell(rOut(top), DECK_R - 0.15, top, DECK_Y - 0.25, 40), color: WHITE })
  for (let i = 0; i < 36; i++) {
    const th = (i / 36) * TAU
    P.push(radial(th, rOut(top) + 0.45, DECK_Y - 0.62, 0.16, 0.34, 0.9, WHITE))
  }
  {
    const f = new Faces()
    const N = 96, ri = T_R1 - 0.05
    for (let k = 0; k < N; k++) {
      const a = (k / N) * TAU, b = ((k + 1) / N) * TAU, m = (a + b) / 2
      const ra = deckR(a) + 0.06, rb = deckR(b) + 0.06
      f.quad(ptAt(a, ri, DECK_Y), ptAt(b, ri, DECK_Y), ptAt(b, rb, DECK_Y), ptAt(a, ra, DECK_Y), UP)
      f.quad(ptAt(a, ri, DECK_Y - 0.25), ptAt(b, ri, DECK_Y - 0.25), ptAt(b, rb, DECK_Y - 0.25), ptAt(a, ra, DECK_Y - 0.25), DOWN)
      f.quad(ptAt(a, ra, DECK_Y - 0.25), ptAt(b, rb, DECK_Y - 0.25), ptAt(b, rb, DECK_Y), ptAt(a, ra, DECK_Y), out(m))
      // the kick plate along the railing's foot
      const ka = deckR(a) - 0.06, kb = deckR(b) - 0.06
      f.quad(ptAt(a, ka, DECK_Y), ptAt(b, kb, DECK_Y), ptAt(b, kb, DECK_Y + 0.14), ptAt(a, ka, DECK_Y + 0.14), inn(m))
      f.quad(ptAt(a, ka + 0.04, DECK_Y), ptAt(b, kb + 0.04, DECK_Y), ptAt(b, kb + 0.04, DECK_Y + 0.14), ptAt(a, ka + 0.04, DECK_Y + 0.14), out(m))
    }
    P.push({ geo: f.geometry(), color: SLATE })
  }
  {
    const N = 120
    const rail = (y: number, r: number) =>
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: N }, (_, k) => new THREE.Vector3(...ptAt((k / N) * TAU, deckR((k / N) * TAU) - 0.06, y))), true), N, r, 5, true)
    P.push({ geo: rail(DECK_Y + RAIL_H, 0.05), color: RAIL }, { geo: rail(DECK_Y + 0.6, 0.028), color: RAIL })
    const posts = 44
    for (let i = 0; i < posts; i++) {
      const th = (i / posts) * TAU, r = deckR(th) - 0.06
      P.push(rod(ptAt(th, r, DECK_Y + 0.1), ptAt(th, r, DECK_Y + RAIL_H), 0.03, RAIL, 4))
      if (i % 4 === 0) P.push(ball(0.06, 0.06, 0.06, COL.brass, ptAt(th, r, DECK_Y + RAIL_H + 0.05), [0, 0, 0], true))
    }
  }
  // the watch room (its door opens seaward onto the gallery) with portholes on the landward side
  const G1 = DECK_Y + GDOOR_H, W1 = DECK_Y + WATCH_H
  P.push({ geo: shell(T_R1, T_R1, DECK_Y, G1, 36, { at: GDOOR_TH, half: GDOOR_HALF }), color: WHITE })
  P.push({ geo: shell(T_R1, T_R1, G1, W1, 36), color: WHITE })
  for (const s of [-1, 1]) P.push(radial(GDOOR_TH + s * (GDOOR_HALF + 0.04), T_R1 - WALL / 2 + 0.03, DECK_Y + GDOOR_H / 2, 0.2, GDOOR_H, WALL + 0.12, RAIL))
  P.push(radial(GDOOR_TH, T_R1 - WALL / 2 + 0.03, G1 + 0.1, GDOOR_HALF * 2 * T_R1 + 0.5, 0.2, WALL + 0.12, RAIL))
  for (const th of [-1.05, -0.35, 0.35, 1.05]) {
    P.push(glow({ geo: new THREE.CylinderGeometry(0.2, 0.2, WALL + 0.08, 12), color: '#ffd79a', pos: ptAt(th, T_R1 - WALL / 2, DECK_Y + 1.55), rot: [Math.PI / 2, 0, 0] }, 1.6))
    P.push(torus(0.22, 0.045, COL.brass, ptAt(th, T_R1 + 0.01, DECK_Y + 1.55), [0, th, 0], TAU, 12))
  }
  // the lantern: a red roof ring, the base, glazing round the great lens, mullions, the cap and the vane
  P.push(cyl(T_R1 + 0.2, T_R1 + 0.2, 0.16, RED, [TX, W1 + 0.08, TZ], [0, 0, 0], 36))
  P.push(cyl(1.5, 1.56, 0.5, RED, [TX, W1 + 0.41, TZ], [0, 0, 0], 20))
  const g0 = W1 + 0.66, g1 = W1 + 2.5
  P.push(glow(cyl(1.42, 1.42, g1 - g0, '#fff1c8', [TX, (g0 + g1) / 2, TZ], [0, 0, 0], 20), 1.25))
  for (let i = 0; i < 10; i++) P.push(radial((i / 10) * TAU, 1.45, (g0 + g1) / 2, 0.09, g1 - g0 + 0.04, 0.09, RAIL))
  P.push(torus(1.46, 0.04, RAIL, [TX, (g0 + g1) / 2, TZ], [Math.PI / 2, 0, 0], TAU, 24))
  P.push(glow(ball(0.62, 0.78, 0.62, '#ffe2a0', [TX, LENS_Y, TZ]), 4.5))
  P.push(cyl(1.66, 1.66, 0.16, RAIL, [TX, g1 + 0.08, TZ], [0, 0, 0], 20))
  P.push(cone(1.72, 1.35, RED, [TX, g1 + 0.84, TZ], [0, 0, 0], 20))
  P.push(ball(0.24, 0.24, 0.24, RAIL, [TX, g1 + 1.6, TZ]), rod([TX, g1 + 1.6, TZ], [TX, g1 + 2.9, TZ], 0.035, RAIL, 4))
  P.push(box(1.0, 0.05, 0.05, RAIL, [TX, g1 + 2.55, TZ]), box(0.05, 0.05, 1.0, RAIL, [TX, g1 + 2.55, TZ]))
  P.push(cone(0.13, 0.38, COL.brass, [TX + 0.6, g1 + 2.8, TZ], [0, 0, -Math.PI / 2], 4), box(0.55, 0.03, 0.24, COL.brass, [TX - 0.22, g1 + 2.8, TZ]))
  return P
}

/** The ground door, swung open into the tower against the wall, with a wreath on its face. */
export function towerDoorParts(): Part[] {
  const hinge = ptAt(-DOOR_HALF, rIn(FLOOR_Y) + 0.05, FLOOR_Y)
  const swing = (125 * Math.PI) / 180
  const dx = Math.cos(swing), dz = -Math.sin(swing)
  const c: V3 = [hinge[0] + (dx * DOOR_W) / 2, FLOOR_Y + DOOR_H / 2 - 0.03, hinge[2] + (dz * DOOR_W) / 2]
  const ry = Math.atan2(-dz, dx)
  const P: Part[] = [box(DOOR_W - 0.04, DOOR_H - 0.08, 0.08, '#2f4a3c', c, [0, ry, 0])]
  for (const y of [-0.8, 0, 0.8]) P.push(box(DOOR_W - 0.1, 0.07, 0.1, '#263d31', [c[0], c[1] + y, c[2]], [0, ry, 0]))
  // the wreath and its bow on the face toward the doorway and the room
  const nx = -dz, nz = dx
  P.push(torus(0.3, 0.09, '#2c5a3c', [c[0] + nx * 0.09, c[1] + 0.3, c[2] + nz * 0.09], [0, ry, 0], TAU, 14))
  P.push(box(0.22, 0.14, 0.05, RED, [c[0] + nx * 0.13, c[1] + 0.02, c[2] + nz * 0.13], [0, ry, 0]))
  return P
}

/** The door leaf's collider: [halfW, halfH, halfD, x, y, z, yaw]. */
export const DOOR_LEAF_COL = (() => {
  const hinge = ptAt(-DOOR_HALF, rIn(FLOOR_Y) + 0.05, FLOOR_Y)
  const swing = (125 * Math.PI) / 180
  const dx = Math.cos(swing), dz = -Math.sin(swing)
  return [DOOR_W / 2, DOOR_H / 2, 0.05, hinge[0] + (dx * DOOR_W) / 2, FLOOR_Y + DOOR_H / 2, hinge[2] + (dz * DOOR_W) / 2, Math.atan2(-dz, dx)] as const
})()

/** The inside: limewashed wall, floor, stone treads round the newel, handrail, sconces, landing, ceiling. */
export function towerInteriorParts(): Part[] {
  const P: Part[] = []
  const D1 = FLOOR_Y + DOOR_H, G1 = DECK_Y + GDOOR_H, W1 = DECK_Y + WATCH_H
  const ri = rIn(DECK_Y)
  P.push({ geo: shell(rIn(FLOOR_Y), rIn(D1), FLOOR_Y, D1, 40, { at: 0, half: DOOR_HALF + 0.02 }, true), color: LIME })
  P.push({ geo: shell(rIn(D1), ri, D1, DECK_Y, 40, undefined, true), color: LIME })
  P.push({ geo: shell(ri, ri, DECK_Y, G1, 36, { at: GDOOR_TH, half: GDOOR_HALF + 0.02 }, true), color: LIME })
  P.push({ geo: shell(ri, ri, G1, W1, 36, undefined, true), color: LIME })
  // the jambs' reveals (the wall's thickness), floor, ceiling and newel
  for (const s of [-1, 1]) {
    const f = new Faces(), th = s * DOOR_HALF
    f.quad(ptAt(th, rIn(FLOOR_Y), FLOOR_Y), ptAt(th, rOut(FLOOR_Y), FLOOR_Y), ptAt(th, rOut(D1), D1), ptAt(th, rIn(D1), D1), [Math.cos(th + (s > 0 ? Math.PI : 0)), 0, -Math.sin(th + (s > 0 ? Math.PI : 0))])
    P.push({ geo: f.geometry(), color: LIME })
    const g = new Faces(), tg = GDOOR_TH + s * GDOOR_HALF
    g.quad(ptAt(tg, ri, DECK_Y), ptAt(tg, T_R1, DECK_Y), ptAt(tg, T_R1, G1), ptAt(tg, ri, G1), [Math.cos(tg + (s > 0 ? Math.PI : 0)), 0, -Math.sin(tg + (s > 0 ? Math.PI : 0))])
    P.push({ geo: g.geometry(), color: LIME })
  }
  P.push(cyl(rIn(FLOOR_Y) + 0.02, rIn(FLOOR_Y) + 0.02, 0.06, '#6c7178', [TX, FLOOR_Y - 0.026, TZ], [0, 0, 0], 32))
  P.push(cyl(ri + 0.02, ri + 0.02, 0.05, '#6b5a48', [TX, W1 - 0.02, TZ], [0, 0, 0], 32))
  P.push(cyl(NEWEL_R, NEWEL_R + 0.04, W1 - FLOOR_Y, '#8a8f96', [TX, (FLOOR_Y + W1) / 2, TZ], [0, 0, 0], 12))
  // the treads: stone blocks on the helix (solid to the floor for the first part), a landing at deck height
  const step = TAU / TREADS_PER_TURN
  const light = new Faces(), dark = new Faces()
  for (let k = 0; ; k++) {
    const a = RAMP_T0 + k * step
    if (a >= RAMP_T1 - 1e-6) break
    const b = Math.min(a + step, RAMP_T1)
    const y1 = rampY(a) + RISE / 2
    const y0 = b <= SOLID_TO + 1e-6 ? FLOOR_Y : y1 - 0.32
    wedge(k % 2 ? dark : light, a, b, NEWEL_R - 0.02, rIn(y1) + 0.07, y0, y1)
  }
  wedge(light, RAMP_T1, RAMP_T1 + LAND_SPAN, NEWEL_R - 0.02, ri + 0.07, DECK_Y - 0.25, DECK_Y, 0.35)
  P.push({ geo: light.geometry(), color: '#8d9299' }, { geo: dark.geometry(), color: '#7b8189' })
  // the landing's balustrade over the stairwell
  {
    const g = RAMP_T1 + LAND_SPAN - 0.04
    for (const r of [NEWEL_R + 0.12, 0.85, 1.4, ri - 0.12]) P.push(rod(ptAt(g, r, DECK_Y), ptAt(g, r, DECK_Y + 1.0), 0.03, '#5a4636', 4))
    P.push(rod(ptAt(g, NEWEL_R, DECK_Y + 1.0), ptAt(g, ri, DECK_Y + 1.0), 0.04, '#7a5636', 5), rod(ptAt(g, NEWEL_R, DECK_Y + 0.5), ptAt(g, ri, DECK_Y + 0.5), 0.025, '#7a5636', 4))
  }
  // the handrail up the wall, on brackets
  {
    const N = 240, a0 = RAMP_T0 + 0.25, a1 = RAMP_T1 + 0.2
    const at = (t: number) => {
      const th = a0 + (a1 - a0) * t
      const y = Math.min(rampY(th), DECK_Y) + 0.95
      return ptAt(th, rIn(y) - 0.11, y)
    }
    const pts = Array.from({ length: N + 1 }, (_, k) => new THREE.Vector3(...at(k / N)))
    P.push({ geo: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N * 2, 0.035, 5, false), color: '#7a5636' })
    const nB = Math.floor((a1 - a0) / 0.9)
    for (let k = 0; k <= nB; k++) {
      const t = k / nB, th = a0 + (a1 - a0) * t
      const p = at(t)
      P.push(rod(p, ptAt(th, rIn(p[1]) + 0.02, p[1] - 0.08), 0.015, RAIL, 3))
    }
  }
  // sconces between the windows
  for (let k = 0; k < 6; k++) {
    const th = RAMP_T0 + (k + 0.15) * 1.18 * TAU
    const y = rampY(th) + 2.0
    if (y > DECK_Y + 1.6) break
    const r = rIn(y) - 0.09
    P.push(glow(box(0.14, 0.22, 0.14, '#ffcf7a', ptAt(th, r, y), [0, th, 0]), 2.6))
    P.push(box(0.2, 0.05, 0.2, RAIL, ptAt(th, r, y - 0.14), [0, th, 0]), box(0.05, 0.05, 0.14, RAIL, ptAt(th, r + 0.08, y - 0.14), [0, th, 0]))
  }
  // the watch room: a lamp on the wall and the log book's shelf
  P.push(glow(box(0.16, 0.24, 0.16, '#ffcf7a', ptAt(GDOOR_TH - 0.9, ri - 0.1, DECK_Y + 1.9), [0, GDOOR_TH - 0.9, 0]), 2.6))
  P.push(box(0.9, 0.05, 0.3, '#6b5a48', ptAt(GDOOR_TH + 0.85, ri - 0.16, DECK_Y + 1.1), [0, GDOOR_TH + 0.85, 0]), box(0.3, 0.06, 0.22, '#7a3a30', ptAt(GDOOR_TH + 0.85, ri - 0.16, DECK_Y + 1.16), [0, GDOOR_TH + 0.95, 0]))
  return P
}
