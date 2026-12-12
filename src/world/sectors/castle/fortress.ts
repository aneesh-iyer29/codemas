/**
 * The Ice Castle (the Frost Kingdom's point of interest): an ice palace of faceted aqua crystal, modelled once in
 * its own local frame: origin at the POI centre, ground at y = 0, +Z toward the tree (the gate side), +X to the
 * right as seen from the tree.
 *
 *   forecourt    a curtain wall of crystal plates (x ±15.7, z −2…16) with a wall walk, stairs, crystal battlements,
 *                a gatehouse round a 4.6 m arch, the great frozen fountain caught mid-splash, ice knights, lanterns
 *   great hall   across the back (inside 30 × 19 m, floor raised 1.8 m, vault from 10.5 m): a grand ice staircase
 *                with curling banisters up to 10 m doors under a gable bearing a 7 m snowflake; inside, a snowflake
 *                inlaid in the floor, a fallen and shattered chandelier, a line of six soft snow pillars from 1 to
 *                6 m (each a jump from the last) ending at a snow pile with a child-shaped hole punched in it, and
 *                the ice throne on its dais
 *   spires       slender faceted spires on every tower and the roof, the tallest 46 m with a see-through tip
 *   outside      a frozen moat (34–38 m) with three little ships iced into it, a bridge with ice bears, ice spikes
 *                bursting from the west wall, a silver tiara dropped in the snow, crystal clumps round the yards
 *
 * Everything is merged by material into a handful of meshes; colliders are listed for IceCastle.tsx.
 */
import * as THREE from 'three'
import type { Item, Prop } from '../scatter'
import { bag, type Bag, block, box, column, cone, crystal, cyl, dome, extrude, lathe, octa, plane, sphere, sweep, torus } from './geo'
import { bench, flowersBig, PAL, sculptBear, sculptOwl, sculptStar } from './props'
import { OUT, rng, uv } from './util'
import { WIND } from '../biomes/castle'
import { POI_RING } from '../../../lib/config'
import { railBlocked } from '../../rail/route'
import { railClear } from '../../rail/clear'
import { crystalCrown, crystalWall, Facets, frozenShip, hipRoof, PAL2, pileFace, shaft, snowflake, snowPillar, spire } from './palace'
import { crystalCore } from './landmarks'
import { FACE, HALL, PILE, PILE_LUMPS, pilePieces, pileToCastle, pillarCol, PILLARS } from './hall'

export { HALL, PILLARS } from './hall'

type V3 = [number, number, number]
/**
 * A collider for IceCastle.tsx (y is the centre): a box turns by ry about Y, then leans by rx about its own X (Euler
 * order YXZ); a hull is its points (x y z flat) about (x, y, z), turned the same way, and a mesh its triangles.
 */
export type Collider =
  | { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; rx?: number; ry?: number }
  | { kind: 'cyl'; x: number; y: number; z: number; r: number; hh: number }
  | { kind: 'hull'; x: number; y: number; z: number; rx?: number; ry: number; points: Float32Array }
  | { kind: 'mesh'; x: number; y: number; z: number; ry: number; points: Float32Array; index: Uint32Array }

export const CASTLE = { WH: 7, T: 1.6, X: 15.7, ZF: 16, GATE: 2.3, TOWER_R: 2.4, TOWER_H: 12, GT_X: 5.2, GT_R: 2.2, GT_H: 11.5, MOAT0: 34, MOAT1: 38 }
/** where the hiding spots are (IceCastle.SPOTS uses these) */
export const ALCOVE = { x: 9.0, z: CASTLE.ZF + 0.42, sill: 0.5 }
export const THRONE = { x: 12.9, z: -11, y: HALL.F + 0.6 }
export const FOUNTAIN = { z: 9.0, water: 0.42, R: 2.78 }
/** the hall's one light (castle-local) */
export const HALL_LIGHT: V3 = [0, HALL.F + 8.0, -13.4]

const C = (c: string) => new THREE.Color(c)
const XO = HALL.HX + HALL.T / 2, ZFH = HALL.Z1 + HALL.T / 2, ZBH = HALL.Z0 - HALL.T / 2

/** Where snowy owls perch (castle-local): on the crowns of the forecourt's corner towers and the hall's front towers. */
export function castlePerches() {
  const { X, ZF, TOWER_R, TOWER_H } = CASTLE
  const out: { x: number; y: number; z: number; ry: number }[] = []
  for (const [x, z, Ht, seed] of [[-X, ZF, TOWER_H, 5], [X, ZF, TOWER_H, 6], [-XO, ZFH, 16, 7], [XO, ZFH, 16, 8]] as const) {
    const rot = rng(seed)() * 0.4
    const d = TOWER_R * 0.92 + 0.32
    out.push({ x: x + Math.sin(rot) * d, y: Ht + 0.7, z: z + Math.cos(rot) * d, ry: rot })
  }
  return out
}

export function buildFortress() {
  const { WH, T, X, ZF, GATE, TOWER_R, TOWER_H, GT_X, GT_R, GT_H } = CASTLE
  const { HX, Z0, Z1, F, H: HH, DOOR, DOOR_H, RISE } = HALL
  const HT = HALL.T
  const ice = bag(), cloth = bag(), glow = bag(), shell = bag(), core = bag(), floor = bag(), clutter = bag(), matte = bag(), snow = bag(), snowy = bag()
  const fac = new Facets()
  const flames: Item[] = []
  const pennants: { x: number; y: number; z: number; ry: number }[] = []
  const cols: Collider[] = []
  const rand = rng(1313)

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3()
  /** add a built prop under a full transform (solid into `into`, glow with the glows) */
  const put = (p: Prop, x: number, y: number, z: number, ry = 0, s = 1, into: Bag = ice, rx = 0, rz = 0) => {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(s, s, s))
    if (p.solid) into.raw(p.solid, false, _m)
    if (p.glow) glow.raw(p.glow, true, _m)
  }
  const boxCol = (x: number, y0: number, y1: number, z: number, hx: number, hz: number, ry = 0) => cols.push({ kind: 'box', x, y: (y0 + y1) / 2, z, hx, hy: (y1 - y0) / 2, hz, ry })
  const wallCol = (ax: number, az: number, bx: number, bz: number, y0: number, y1: number, th: number) => {
    const len = Math.hypot(bx - ax, bz - az)
    cols.push({ kind: 'box', x: (ax + bx) / 2, y: (y0 + y1) / 2, z: (az + bz) / 2, hx: len / 2, hy: (y1 - y0) / 2, hz: th / 2, ry: Math.atan2(-(bz - az), bx - ax) })
  }
  /** a slab whose top face runs from (za, ya) down to (zb, yb) (za < zb), hy half-thick below it: stairs, rails */
  const ramp = (x: number, hx: number, za: number, ya: number, zb: number, yb: number, hy: number) => {
    const L = Math.hypot(zb - za, ya - yb), ang = Math.atan2(ya - yb, zb - za)
    cols.push({ kind: 'box', x, y: (ya + yb) / 2 - hy * Math.cos(ang), z: (za + zb) / 2 - hy * Math.sin(ang), hx, hy, hz: L / 2, rx: ang })
  }
  /** a tall glowing window with a frosted surround, pointed top and sill, on both faces of a hall wall */
  const win = (x: number, y: number, z: number, nx: number, nz: number, w: number, h: number) => {
    const fw = w + 0.34
    const top = extrude(`wtop${fw}`, [[-fw / 2, 0], [fw / 2, 0], [0, fw * 0.72]], 0.12)
    const gtop = extrude(`wgl${w}`, [[-w / 2, 0], [w / 2, 0], [0, w * 0.68]], 0.02)
    for (const s of [1, -1]) {
      const ry = Math.atan2(nx * s, nz * s), d = HT / 2 + 0.17
      const px = (k: number) => x + nx * s * (d + k), pz = (k: number) => z + nz * s * (d + k)
      ice.add(box(fw, h + 0.2, 0.12), PAL2.frost, { pos: [px(-0.02), y, pz(-0.02)], rot: [0, ry, 0], flat: true })
      ice.add(top, PAL2.frost, { pos: [px(-0.02), y + h / 2 + 0.1, pz(-0.02)], rot: [0, ry, 0], top: PAL2.white, flat: true })
      glow.add(plane(w, h), '#a8eeff', { pos: [px(0.07), y, pz(0.07)], rot: [0, ry, 0], glow: true, intensity: 1.7 })
      glow.add(gtop, '#a8eeff', { pos: [px(0.07), y + h / 2, pz(0.07)], rot: [0, ry, 0], glow: true, intensity: 1.7 })
      ice.add(block(w + 0.5, 0.14, 0.36), PAL2.white, { pos: [px(0.06), y - h / 2 - 0.24, pz(0.06)], rot: [0, ry, 0], flat: true })
    }
  }

  /** a faceted hexagonal tower with frost courses, a flared crown of crystal points and a slender spire */
  const tower = (x: number, z: number, R: number, Ht: number, spH: number, seed: number, nWin = 3) => {
    const rr = rng(seed)
    const rot = rr() * 0.4
    fac.at(x, 0, z)
    shaft(fac, { sides: 6, r: R, rTop: R * 0.92, h: Ht, rot, lo: PAL2.teal, hi: PAL2.aqua, top: 'flat' })
    for (const f of [0.34, 0.68]) {
      fac.at(x, 0, z)
      shaft(fac, { sides: 6, r: R * (1 - 0.08 * f) + 0.1, h: 0.32, y0: Ht * f, rot, lo: PAL2.frost, hi: PAL2.white })
    }
    const Rc = R * 0.92
    fac.at(x, 0, z)
    shaft(fac, { sides: 6, r: Rc + 0.3, rTop: Rc + 0.55, h: 0.7, y0: Ht, rot, lo: PAL2.aqua2, hi: PAL2.white })
    for (let i = 0; i < 6; i++) {
      const a = rot + ((i + 0.5) / 6) * Math.PI * 2
      const h = 1.3 + rr() * 1.1
      ice.add(crystal(1, 1, 0.5, 0.86), PAL2.teal, { pos: [x + Math.sin(a) * (Rc + 0.2), Ht + 0.5, z + Math.cos(a) * (Rc + 0.2)], rot: [Math.cos(a) * 0.3, rr(), -Math.sin(a) * 0.3], scale: [0.3, h, 0.3], top: PAL2.white, flat: true })
    }
    const sy = Ht + 0.7
    fac.at(x, 0, z)
    spire(fac, { r: Math.min(1.6, R * 0.55), h: spH, y0: sy, rot: rot + Math.PI / 8 })
    glow.add(octa(1), '#9ff4ff', { pos: [x, sy + spH + 0.3, z], scale: [0.16, 0.42, 0.16], glow: true, intensity: 2.6 })
    ice.add(cyl(0.045, 0.045, 1.8, 5), PAL.silver, { pos: [x, sy + spH + 1.1, z] })
    pennants.push({ x, y: sy + spH + 1.95, z, ry: rr() * 6 })
    // tall glowing slits on alternate faces, two rows, each under a frosted pointed hood
    for (let i = 0; i < nWin; i++) {
      const a = rot + ((2 * i + 0.5 + (seed % 2)) / 6) * Math.PI * 2
      for (const f of [0.5, 0.82]) {
        const wy = Ht * f, rad = R * (1 - 0.08 * f) * Math.cos(Math.PI / 6) + 0.03
        glow.add(plane(0.42, 1.5), '#a8eeff', { pos: [x + Math.sin(a) * rad, wy, z + Math.cos(a) * rad], rot: [0, a, 0], glow: true, intensity: 1.8 })
        ice.add(cone(0.3, 0.42, 4), PAL2.frost, { pos: [x + Math.sin(a) * (rad - 0.02), wy + 0.96, z + Math.cos(a) * (rad - 0.02)], rot: [0, a, 0], scale: [1, 1, 0.15], flat: true })
      }
    }
    // icicles hanging from the crown's overhang, three to a face
    const ap = (Rc + 0.3) * Math.cos(Math.PI / 6) - 0.08
    for (let k = 0; k < 6; k++) {
      const a = rot + ((k + 0.5) / 6) * Math.PI * 2
      for (let j = -1; j <= 1; j++) {
        const L = 0.3 + rr() * 0.55
        ice.add(cone(1, 1, 5), PAL2.frost, { pos: [x + Math.sin(a) * ap + Math.cos(a) * j * 0.55, Ht - L / 2, z + Math.cos(a) * ap - Math.sin(a) * j * 0.55], rot: [Math.PI, 0, 0], scale: [0.07, L, 0.07], top: PAL2.white })
      }
    }
    cols.push({ kind: 'cyl', x, y: Ht / 2, z, r: R + 0.05, hh: Ht / 2 + 0.2 })
  }

  // ---- the curtain wall round the forecourt ----------------------------------------------------------------
  const alc = ALCOVE
  const zs0 = ZFH + TOWER_R - 0.5 // the side walls start at the hall's front towers
  const zs1 = ZF - TOWER_R + 0.6
  crystalWall(fac, -X + TOWER_R - 0.6, ZF, -GT_X - GT_R + 0.5, ZF, 0, WH, T, 11)
  {
    const x0 = GT_X + GT_R - 0.5, x1 = X - TOWER_R + 0.6
    crystalWall(fac, x0, ZF, alc.x - 0.95, ZF, 0, WH, T, 12)
    crystalWall(fac, alc.x - 0.95, ZF, alc.x + 0.95, ZF, 2.9, WH, T, 13)
    crystalWall(fac, alc.x + 0.95, ZF, x1, ZF, 0, WH, T, 14)
    // the alcove: a niche in the outer face beside the gate, with a sill, a back, columns and an arched lintel
    ice.add(box(1.9, 2.9, 0.8), PAL2.aqua2, { pos: [alc.x, 1.45, ZF - T / 2 + 0.4], flat: true })
    ice.add(box(1.9, alc.sill, 0.8), PAL2.frost, { pos: [alc.x, alc.sill / 2, ZF + 0.42], flat: true })
    ice.add(box(2.1, 0.4, T + 0.12), PAL2.white, { pos: [alc.x, 2.9 + 0.2, ZF], flat: true })
    ice.add(torus(0.9, 0.12, 5, 12, Math.PI), PAL2.white, { pos: [alc.x, 1.95, ZF + T / 2 + 0.05] })
    glow.add(plane(1.1, 0.06), '#bfeaff', { pos: [alc.x, 2.5, ZF - T / 2 + 0.81], glow: true, intensity: 2 })
    for (const sx of [-1, 1]) ice.add(column(0.14, 2.7, 6), PAL2.teal, { pos: [alc.x + sx * 1.05, 0, ZF + T / 2 - 0.02], top: PAL2.white, flat: true })
    cols.push({ kind: 'box', x: alc.x, y: alc.sill / 2, z: ZF + 0.42, hx: 0.95, hy: alc.sill / 2, hz: 0.4 })
    cols.push({ kind: 'box', x: alc.x, y: 1.45, z: ZF - T / 2 + 0.4, hx: 0.95, hy: 1.45, hz: 0.4 })
    cols.push({ kind: 'box', x: alc.x, y: (2.9 + WH + 0.1) / 2, z: ZF, hx: 0.95, hy: (WH + 0.1 - 2.9) / 2, hz: T / 2 })
    wallCol(x0 - 0.4, ZF, alc.x - 0.95, ZF, 0, WH + 0.1, T)
    wallCol(alc.x + 0.95, ZF, x1, ZF, 0, WH + 0.1, T)
  }
  crystalWall(fac, -X, zs0, -X, zs1, 0, WH, T, 15)
  crystalWall(fac, X, zs0, X, zs1, 0, WH, T, 16)
  wallCol(-X + TOWER_R - 0.6, ZF, -GT_X - GT_R + 0.1, ZF, 0, WH + 0.1, T)
  wallCol(-X, zs0, -X, zs1, 0, WH + 0.1, T)
  wallCol(X, zs0, X, zs1, 0, WH + 0.1, T)
  // the wall walk: a frosted deck, a coping on the inner edge, crystal battlements on the outer edge
  for (const [ax, az, bx, bz, nx, nz] of [
    [-X + TOWER_R - 0.6, ZF, -GT_X - GT_R + 0.5, ZF, 0, 1],
    [GT_X + GT_R - 0.5, ZF, X - TOWER_R + 0.6, ZF, 0, 1],
    [-X, zs0, -X, zs1, -1, 0],
    [X, zs0, X, zs1, 1, 0],
  ] as const) {
    const len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax)
    ice.add(box(len, 0.12, T + 0.16), PAL2.frost, { pos: [(ax + bx) / 2, WH + 0.04, (az + bz) / 2], rot: [0, ry, 0] })
    ice.add(box(len, 0.22, 0.2), PAL2.white, { pos: [(ax + bx) / 2 - nx * (T / 2 - 0.05), WH + 0.12, (az + bz) / 2 - nz * (T / 2 - 0.05)], rot: [0, ry, 0] })
    const ox = nx * (T / 2 - 0.3), oz = nz * (T / 2 - 0.3)
    crystalCrown(fac, ax + ox, az + oz, bx + ox, bz + oz, WH + 0.08, Math.round(ax * 7 + az * 3), { step: 1.05, hMin: 0.9, hMax: 2.0, r: 0.3 })
    cols.push({ kind: 'box', x: (ax + bx) / 2 + ox, y: WH + 0.7, z: (az + bz) / 2 + oz, hx: len / 2, hy: 0.6, hz: 0.3, ry })
  }

  // ---- the gatehouse ---------------------------------------------------------------------------------------
  tower(-GT_X, ZF + 0.6, GT_R, GT_H, 9.5, 3)
  tower(GT_X, ZF + 0.6, GT_R, GT_H, 9.5, 4)
  {
    const spring = 4.3
    const JW = GT_X - GT_R + 0.35
    const sp = extrude('gate-wall2', [[-JW, 0], [-GATE, 0], [-GATE, spring], ...Array.from({ length: 11 }, (_, i) => {
      const a = Math.PI - ((i + 1) / 12) * Math.PI
      return [Math.cos(a) * GATE, spring + Math.sin(a) * GATE] as [number, number]
    }), [GATE, spring], [GATE, 0], [JW, 0], [JW, WH + 0.8], [-JW, WH + 0.8]], T)
    ice.add(sp, PAL2.aqua, { pos: [0, 0, ZF], top: PAL2.pale, flat: true })
    for (const zz of [ZF + T / 2 + 0.05, ZF - T / 2 - 0.05]) ice.add(torus(GATE + 0.12, 0.2, 6, 18, Math.PI), PAL2.white, { pos: [0, spring, zz] })
    for (const sx of [-1, 1]) ice.add(block(0.32, spring, T + 0.3), PAL2.white, { pos: [sx * (GATE + 0.1), 0, ZF], flat: true })
    ice.add(crystal(1, 1, 0.5, 0.9), PAL2.dteal, { pos: [0, spring + GATE - 0.1, ZF + T / 2 + 0.15], scale: [0.28, 0.9, 0.28], top: PAL2.white, flat: true })
    // the portcullis, raised: ice-steel bars with pointed tips hanging in the top of the arch
    for (let i = 0; i < 11; i++) {
      const bx = -2.1 + i * 0.42
      const top = spring + Math.sqrt(Math.max(0, GATE * GATE - bx * bx)) + 0.25, bot = 5.05
      ice.add(cyl(0.05, 0.05, top - bot, 5), '#8aa6c6', { pos: [bx, (top + bot) / 2, ZF - 0.25] })
      ice.add(cone(0.075, 0.32, 5), '#b8cde2', { pos: [bx, bot - 0.16, ZF - 0.25], rot: [Math.PI, 0, 0] })
    }
    for (const yy of [5.3, 5.95]) ice.add(box(4.5, 0.09, 0.09), '#8aa6c6', { pos: [0, yy, ZF - 0.25] })
    // a stepped crest panel with crystal points, bearing the arms: a royal-blue shield with a silver snowflake
    ice.add(block(4.6, 2.2, 0.9), PAL2.pale, { pos: [0, WH + 0.8, ZF + 0.2], top: PAL2.white, flat: true })
    ice.add(block(2.6, 0.9, 0.9), PAL2.pale, { pos: [0, WH + 3.0, ZF + 0.2], top: PAL2.white, flat: true })
    crystalCrown(fac, -2.2, ZF + 0.2, 2.2, ZF + 0.2, WH + 2.9, 77, { step: 0.9, hMin: 0.5, hMax: 1.1, r: 0.22 })
    ice.add(crystal(1, 1, 0.5, 0.9), PAL2.dteal, { pos: [0, WH + 3.9, ZF + 0.2], scale: [0.42, 1.8, 0.42], top: PAL2.white, flat: true })
    glow.add(octa(1), '#9ff4ff', { pos: [0, WH + 6.85, ZF + 0.2], scale: [0.18, 0.36, 0.18], glow: true, intensity: 2.4 })
    const shield = extrude('crest', [[-0.9, 0.6], [0.9, 0.6], [0.9, -0.3], [0, -1.05], [-0.9, -0.3]], 0.12)
    cloth.add(shield, PAL.royal, { pos: [0, WH + 1.95, ZF + 0.72] })
    put(snowflake(0.55, { bar: 0.07, d: 0.05, color: '#eef3f9', tip: '#ffffff', intensity: 1.4 }), 0, WH + 2.05, ZF + 0.8, 0, 1, cloth)
    cloth.add(box(0.86, 0.16, 0.08), PAL.gold, { pos: [0, WH + 2.76, ZF + 0.74] })
    for (let k = 0; k < 5; k++) cloth.add(cone(0.07, k === 2 ? 0.34 : 0.24, 4), PAL.gold, { pos: [(k - 2) * 0.19, WH + 2.84 + (k === 2 ? 0.17 : 0.12), ZF + 0.74] })
    for (let i = 0; i < 16; i++) {
      const a = 0.12 + (i / 15) * (Math.PI - 0.24)
      const L = 0.25 + rand() * 0.45
      for (const zz of [ZF + T / 2, ZF - T / 2]) ice.add(cone(1, 1, 5), PAL2.frost, { pos: [Math.cos(a) * (GATE - 0.05), spring + Math.sin(a) * (GATE - 0.05) - L / 2, zz], rot: [Math.PI, 0, 0], scale: [0.06, L, 0.06] })
    }
    cols.push({ kind: 'box', x: 0, y: (spring + 0.6 + WH + 3.9) / 2, z: ZF, hx: GATE + 0.4, hy: (WH + 3.9 - spring - 0.6) / 2, hz: T / 2 })
    for (const sx of [-1, 1]) cols.push({ kind: 'box', x: sx * (GATE + JW) / 2, y: WH / 2, z: ZF, hx: (JW - GATE) / 2 + 0.1, hy: WH / 2, hz: T / 2 + 0.15 })
    // banners hung on the outer face of the wall either side of the gatehouse, and inside it
    for (const sx of [-1, 1])
      for (const [bz, sgn] of [[ZF + T / 2 + 0.06, 1], [ZF - T / 2 - 0.06, -1]] as const) {
        const bx = sx * (sgn > 0 ? 11.4 : 9.6)
        cloth.add(box(1.2, 3.9, 0.06), PAL.royal, { pos: [bx, WH - 2.15, bz], top: '#3a62c4' })
        cloth.add(extrude('bhem12', [[-0.6, 0], [0.6, 0], [0.6, -0.5], [0, -0.16], [-0.6, -0.5]], 0.06), PAL.royal, { pos: [bx, WH - 4.1, bz] })
        cloth.add(box(1.3, 0.16, 0.1), '#e4ecf5', { pos: [bx, WH - 0.22, bz + sgn * 0.02] })
        for (let k = 0; k < 3; k++) cloth.add(box(0.07, 0.8, 0.03), '#f2f6fb', { pos: [bx, WH - 2.1, bz + sgn * 0.05], rot: [0, 0, (k * Math.PI) / 3] })
        cloth.add(cyl(0.05, 0.05, 1.5, 5), PAL.gold, { pos: [bx, WH - 0.1, bz + sgn * 0.06], rot: [0, 0, Math.PI / 2] })
      }
  }

  // ---- forecourt corner towers ---------------------------------------------------------------------------
  tower(-X, ZF, TOWER_R, TOWER_H, 10, 5)
  tower(X, ZF, TOWER_R, TOWER_H, 10, 6)

  // ---- the great hall ------------------------------------------------------------------------------------
  const xo = XO, zf = ZFH, zb = ZBH
  const TOP = F + HH + 1.2
  const PD = HT + 0.6, zP = zf + 0.3, zPf = zP + PD / 2 // the portal: depth, centre, front face (flush with the wall inside)
  {
    crystalWall(fac, -xo, zf, -4.4, zf, 0, TOP, HT, 21)
    crystalWall(fac, 4.4, zf, xo, zf, 0, TOP, HT, 22)
    crystalWall(fac, -xo, zb, xo, zb, 0, TOP, HT, 23)
    crystalWall(fac, -xo, zb, -xo, zf, 0, TOP, HT, 24)
    crystalWall(fac, xo, zb, xo, zf, 0, TOP, HT, 25)
    // a frosted plinth course round the outside at floor level, and a band under the crown
    for (const [ax, az, bx, bz] of [[-xo - HT / 2, zf + HT / 2, xo + HT / 2, zf + HT / 2], [-xo - HT / 2, zb - HT / 2, xo + HT / 2, zb - HT / 2], [-xo - HT / 2, zb - HT / 2, -xo - HT / 2, zf + HT / 2], [xo + HT / 2, zb - HT / 2, xo + HT / 2, zf + HT / 2]] as const) {
      const len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax)
      for (const [y, h] of [[F - 0.1, 0.34], [TOP - 0.5, 0.3]] as const) ice.add(box(len + 0.3, h, 0.5), PAL2.white, { pos: [(ax + bx) / 2, y, (az + bz) / 2], rot: [0, ry, 0] })
    }
    // the portal: a projecting frontispiece with a pointed arch 10 m high
    const v2 = (x: number, y: number) => new THREE.Vector2(x, y)
    const sh = new THREE.Shape([v2(-4.4, 0), v2(4.4, 0), v2(4.4, TOP + 0.6), v2(-4.4, TOP + 0.6)])
    const rho = (DOOR * DOOR + RISE * RISE) / (2 * DOOR)
    const archPts: [number, number][] = []
    for (let i = 1; i <= 8; i++) {
      // the left arc, centred at (rho − DOOR, spring), from the left jamb up to the apex
      const a0 = Math.PI, a1 = Math.PI - Math.asin(RISE / rho)
      const a = a0 + (a1 - a0) * (i / 8)
      archPts.push([rho - DOOR + Math.cos(a) * rho, F + DOOR_H + Math.sin(a) * rho])
    }
    const arch: THREE.Vector2[] = [v2(-DOOR, F), v2(-DOOR, F + DOOR_H), ...archPts.map(([x, y]) => v2(x, y))]
    for (let i = archPts.length - 2; i >= 0; i--) arch.push(v2(-archPts[i][0], archPts[i][1]))
    arch.push(v2(DOOR, F + DOOR_H), v2(DOOR, F))
    sh.holes.push(new THREE.Path(arch))
    const portal = new THREE.ExtrudeGeometry(sh, { depth: PD, bevelEnabled: false, curveSegments: 4 })
    portal.translate(0, 0, -PD / 2)
    ice.add(portal, PAL2.aqua2, { pos: [0, 0, zP], top: PAL2.pale, flat: true })
    // frosted mouldings round the arch, front and back, and the jambs' crystal colonnettes
    const mould: [number, number][] = [[-DOOR - 0.16, F], [-DOOR - 0.16, F + DOOR_H], ...archPts.map(([x, y]) => [x - 0.112, y + 0.12] as [number, number]), [0, F + DOOR_H + RISE + 0.16]]
    const full = [...mould, ...mould.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number])]
    for (const zz of [zP + PD / 2 + 0.04, zP - PD / 2 - 0.04]) ice.add(sweep(full.map(([x, y]) => [x, y, zz]), full.map(() => 0.13), 6), PAL2.white, { flat: true })
    for (const sx of [-1, 1]) for (const zz of [zP + PD / 2, zP - PD / 2]) ice.add(column(0.17, DOOR_H, 6), PAL2.teal, { pos: [sx * (DOOR + 0.2), F, zz], top: PAL2.white, flat: true })
    // the doors themselves, swung open flat against the inside of the front wall, each with a snowflake
    for (const sx of [-1, 1]) {
      const cx2 = sx * (DOOR + 1.3)
      ice.add(box(2.5, DOOR_H + 0.4, 0.2), PAL2.aqua, { pos: [cx2, F + (DOOR_H + 0.4) / 2, Z1 - 0.12], top: PAL2.pale, flat: true })
      ice.add(box(2.62, 0.12, 0.26), PAL2.white, { pos: [cx2, F + DOOR_H + 0.42, Z1 - 0.12] })
      put(snowflake(0.95, { bar: 0.09, d: 0.05 }), cx2, F + DOOR_H * 0.55, Z1 - 0.24, Math.PI)
    }
    // the gable over the portal: a front triangle and two roof slopes running back into the roof (open beneath,
    // so nothing shows inside the hall), white trims, crystal points up its edges; it carries the great snowflake
    const GW = 8, GH = 10, GL = 8.5, zG = zPf - 0.05
    const g0: V3 = [-GW, TOP, zG], g1: V3 = [GW, TOP, zG], g2: V3 = [0, TOP + GH, zG]
    const b0: V3 = [-GW, TOP, zG - GL], b1: V3 = [GW, TOP, zG - GL], b2: V3 = [0, TOP + GH, zG - GL]
    const ca = C(PAL2.aqua2), cp = C(PAL2.pale)
    fac.at()
    fac.tri(g0, g1, g2, ca, ca, cp)
    fac.quad(g1, b1, b2, g2, ca, ca, cp, cp)
    fac.quad(g0, g2, b2, b0, ca, cp, cp, ca)
    for (const s of [-1, 1]) ice.add(sweep([[s * (GW + 0.1), TOP - 0.05, zG + 0.06], [0, TOP + GH + 0.12, zG + 0.06]], [0.2, 0.2], 6), PAL2.white, { flat: true })
    for (let i = 0; i < 7; i++)
      for (const s of [-1, 1]) {
        const t = (i + 0.5) / 7
        ice.add(crystal(1, 1, 0.5, 0.86), PAL2.teal, { pos: [s * GW * (1 - t), TOP + GH * t - 0.25, zG - 0.3], rot: [0, rand(), -s * 0.25], scale: [0.26, 0.9 + rand() * 0.7, 0.26], top: PAL2.white, flat: true })
      }
    ice.add(crystal(1, 1, 0.5, 0.86), PAL2.dteal, { pos: [0, TOP + GH - 0.4, zG - 0.3], scale: [0.45, 2.6, 0.45], top: PAL2.white, flat: true })
    glow.add(octa(1), '#9ff4ff', { pos: [0, TOP + GH + 3.8, zG - 0.3], scale: [0.18, 0.45, 0.18], glow: true, intensity: 2.6 })
    // the great snowflake (7 m across), glowing
    put(snowflake(3.5, { bar: 0.3, d: 0.22, intensity: 2.0 }), 0, TOP + 3.85, zG + 0.14)
    // the roof: a faceted hip rising from behind the parapet to a platform, and the inner vault below it
    fac.at()
    hipRoof(fac, HX + 0.2, Z0 - 0.2, Z1 + 0.2, TOP - 1.0, TOP + 6, { x: 5.2, z0: -16.6, z1: -11.4 }, { lo: PAL2.aqua2, hi: PAL2.pale })
    hipRoof(fac, HX, Z0, Z1, F + HH, F + HH + 2.8, { x: 5.5, z0: -17.6, z1: -10.6 }, { lo: PAL2.aqua, hi: PAL2.pale, inner: true })
    // crystal battlements along the parapet, between the towers (and either side of the gable's spires)
    for (const [ax, az, bx, bz, s] of [[-xo + 2.6, zb, xo - 2.6, zb, 0], [-xo, zb + 2.6, -xo, zf - 2.6, 1], [xo, zb + 2.6, xo, zf - 2.6, 2], [-xo + 2.6, zf, -10.3, zf, 3], [10.3, zf, xo - 2.6, zf, 4]] as const)
      crystalCrown(fac, ax, az, bx, bz, TOP - 0.1, 300 + s, { step: 1.3, hMin: 1.0, hMax: 2.7, r: 0.36 })
    // vault ribs inside: frosted strips from the corners to the crown panel
    for (const [ax, az, bx, bz] of [[-HX, Z1, -5.5, -10.6], [HX, Z1, 5.5, -10.6], [-HX, Z0, -5.5, -17.6], [HX, Z0, 5.5, -17.6]] as const) {
      const g = sweep([[ax, F + HH - 0.1, az], [(ax + bx) / 2, F + HH + 1.32, (az + bz) / 2], [bx, F + HH + 2.7, bz]], [0.16, 0.16, 0.16], 5)
      clutter.add(g, PAL2.white, { flat: true })
    }
    // the main spire: a faceted drum and shaft on the roof platform, a see-through crystal tip glowing within
    const PT = TOP + 6
    fac.at(0, 0, -14)
    shaft(fac, { sides: 8, r: 2.6, rTop: 2.3, h: 2.6, y0: PT - 0.2, lo: PAL2.teal, hi: PAL2.pale })
    fac.at(0, 0, -14)
    shaft(fac, { sides: 8, r: 1.6, rTop: 1.25, h: 12, y0: PT + 2.4, rot: Math.PI / 8, lo: PAL2.aqua2, hi: PAL2.pale })
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      ice.add(crystal(1, 1, 0.5, 0.86), PAL2.teal, { pos: [Math.sin(a) * 2.0, PT + 2.2, -14 + Math.cos(a) * 2.0], rot: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35], scale: [0.36, 2.6 + (i % 2) * 1.6, 0.36], top: PAL2.white, flat: true })
    }
    const tipY = PT + 14.4
    shell.add(crystal(1, 1, 0.5, 0.84), '#6fc6e6', { pos: [0, tipY - 0.4, -14], scale: [1.35, 8.2, 1.35], top: '#eafcff', flat: true })
    core.add(crystal(1, 1, 0.5, 0.84), '#3fb6ff', { pos: [0, tipY, -14], scale: [0.55, 7.4, 0.55], top: '#e0fbff', glow: true, intensity: 2.0 })
    pennants.push({ x: 0, y: tipY + 13, z: -14, ry: 0.6 })
    ice.add(cyl(0.05, 0.05, 2.4, 5), PAL.silver, { pos: [0, tipY + 11.6, -14] })
    // lesser spires round the platform, and two flanking the gable on the parapet
    for (const [sx, sz, h, s, base] of [[-4.2, -15.8, 12, 31, PT - 0.2], [4.2, -15.8, 12, 32, PT - 0.2], [-4.2, -12.2, 10, 33, PT - 0.2], [4.2, -12.2, 10, 34, PT - 0.2], [-8.9, zf, 11, 35, TOP - 0.1], [8.9, zf, 11, 36, TOP - 0.1]] as const) {
      const r = base < PT - 1 ? 0.85 : 1.05
      fac.at(sx, 0, sz)
      shaft(fac, { sides: 6, r: 1.25, rTop: 1.1, h: 1.6, y0: base, lo: PAL2.teal, hi: PAL2.pale, rot: s })
      fac.at(sx, 0, sz)
      spire(fac, { r, h, y0: base + 1.5, rot: s })
      glow.add(octa(1), '#9ff4ff', { pos: [sx, base + 1.5 + h + 0.25, sz], scale: [0.12, 0.32, 0.12], glow: true, intensity: 2.4 })
    }
    // the hall's four corner towers
    tower(-xo, zf, TOWER_R, 16, 13, 7)
    tower(xo, zf, TOWER_R, 16, 13, 8)
    tower(-xo, zb, TOWER_R, 17, 14.5, 9, 2)
    tower(xo, zb, TOWER_R, 17, 14.5, 10, 2)
    // windows: tall on the sides, high on the back (over the pillars), either side of the portal on the front
    for (const sx of [-1, 1]) for (const wz of [-7.1, -16.1, -20.6, ...(sx < 0 ? [-11.6] : [])]) win(sx * xo, F + 5.6, wz, sx, 0, 1.0, 4.4)
    for (const wx of [-11, -4, 3, 10.5]) win(wx, F + 7.8, zb, 0, -1, 1.0, 2.6)
    for (const sx of [-1, 1]) win(sx * 10.2, F + 6.2, zf, 0, 1, 1.0, 3.4)
    // colliders: the raised floor, the walls, the portal's piers, the lintel over the arch and the threshold
    boxCol(0, 0, F, (Z0 + Z1) / 2, HX + 0.1, (Z1 - Z0) / 2 + 0.1)
    wallCol(-xo, zb, -xo, zf, 0, TOP, HT)
    wallCol(xo, zb, xo, zf, 0, TOP, HT)
    wallCol(-xo, zb, xo, zb, 0, TOP, HT)
    wallCol(-xo, zf, -4.4, zf, 0, TOP, HT)
    wallCol(4.4, zf, xo, zf, 0, TOP, HT)
    for (const sx of [-1, 1]) boxCol((sx * (DOOR + 4.4)) / 2, 0, TOP, zP, (4.4 - DOOR) / 2, PD / 2)
    boxCol(0, F + DOOR_H + 1.2, TOP, zP, DOOR + 0.1, PD / 2)
    boxCol(0, 0, F, zP, DOOR + 0.1, PD / 2)
  }

  // ---- the grand staircase up to the doors, with banisters that curl at the foot ---------------------------
  {
    const W = 5.5, zl0 = zPf, zl1 = -0.7, tread = 0.36, n = 11
    const rise = F / (n + 1)
    ice.add(block(2 * W + 0.4, F, zl1 - zl0 + 0.02), PAL2.aqua2, { pos: [0, 0, (zl0 + zl1) / 2], top: PAL2.frost, flat: true })
    floor.add(box(2 * W, 0.02, zl1 - zl0), '#9fdcef', { pos: [0, F + 0.01, (zl0 + zl1) / 2] })
    for (let k = 1; k <= n; k++) {
      const top = F - k * rise
      const z = zl1 + (k - 0.5) * tread
      ice.add(block(2 * W, top, tread + 0.02), k % 2 ? PAL2.aqua2 : PAL2.aqua, { pos: [0, 0, z], top: PAL2.frost, flat: true })
      ice.add(box(2 * W, 0.05, 0.06), PAL2.white, { pos: [0, top - 0.02, z + tread / 2 - 0.02] })
    }
    const zEnd = zl1 + (n + 1) * tread
    ramp(0, W, zl1, F, zEnd, 0, 0.6)
    boxCol(0, 0, F, (zl0 + zl1) / 2, W + 0.2, (zl1 - zl0) / 2 + 0.02)
    // banisters: posts and a rail down each side, ending in a flat spiral round a newel post
    for (const sx of [-1, 1]) {
      const bx = sx * (W + 0.18)
      const pts: V3[] = [[bx, F + 0.95, zl0], [bx, F + 0.95, zl1]]
      for (let i = 1; i <= 6; i++) {
        const t = i / 6
        pts.push([bx, F + 0.95 - F * t, zl1 + (zEnd - zl1) * t])
      }
      const cxv = bx + sx * 0.75, czv = zEnd + 0.05
      for (let i = 1; i <= 12; i++) {
        const t = i / 12
        const a = Math.PI + t * Math.PI * 1.7
        const r = 0.75 * (1 - t * 0.55)
        pts.push([cxv + sx * Math.cos(a) * r, 0.95 - t * 0.25, czv - Math.sin(a) * r])
      }
      ice.add(sweep(pts, pts.map((_, i) => (i < pts.length - 4 ? 0.09 : 0.09 - (i - pts.length + 4) * 0.015)), 6), PAL2.white, { flat: true })
      for (let i = 0; i <= 10; i++) {
        const z = zl0 + (zEnd - zl0) * (i / 10)
        const y = z < zl1 ? F : F - F * ((z - zl1) / (zEnd - zl1))
        ice.add(column(0.07, 0.9, 6), PAL2.teal, { pos: [bx, y, z], top: PAL2.pale })
      }
      ice.add(column(0.2, 1.1, 6), PAL2.teal, { pos: [cxv, 0, czv], top: PAL2.white, flat: true })
      glow.add(octa(0.1), '#9ff4ff', { pos: [cxv, 1.3, czv], glow: true, intensity: 2.4 })
      boxCol(bx, F, F + 1.0, (zl0 + zl1) / 2, 0.12, (zl1 - zl0) / 2)
      ramp(bx, 0.12, zl1, F + 1.0, zEnd, 1.0, 0.5)
    }
    // blue-flame braziers on the landing
    for (const sx of [-1, 1]) {
      brazier(ice, glow, sx * (W - 0.6), zl0 + 0.95, F)
      flames.push({ x: sx * (W - 0.6), y: F + 1.08, z: zl0 + 0.95, s: 0.95 })
      cols.push({ kind: 'cyl', x: sx * (W - 0.6), y: F + 0.65, z: zl0 + 0.95, r: 0.45, hh: 0.65 })
    }
  }

  // ---- inside the hall -------------------------------------------------------------------------------------
  {
    const zc = -12
    // the floor: satin ice, a paler field, and the snowflake inlaid at the centre in two rings
    floor.add(box(2 * HX, 0.02, Z1 - Z0), '#8fd2e8', { pos: [0, F, (Z0 + Z1) / 2] })
    floor.add(box(2 * HX - 1.2, 0.02, Z1 - Z0 - 1.2), '#a9e2f2', { pos: [0, F + 0.02, (Z0 + Z1) / 2] })
    floor.add(cyl(6.6, 6.6, 0.02, 48), '#78c2e0', { pos: [0, F + 0.04, zc] })
    floor.add(cyl(6.25, 6.25, 0.02, 48), '#9ad8ee', { pos: [0, F + 0.06, zc] })
    put(snowflake(6.0, { bar: 0.44, d: 0.06, color: '#ecfcff', tip: '#ffffff', intensity: 1.5 }), 0, F + 0.1, zc, 0, 1, clutter, -Math.PI / 2)
    // pilasters along the walls (faceted half-shafts with frosted bases and capitals)
    const pil = (x: number, z: number) => {
      fac.at(x, 0, z)
      shaft(fac, { sides: 6, r: 0.62, h: HH - 0.2, y0: F, lo: PAL2.teal, hi: PAL2.pale })
      fac.at(x, 0, z)
      shaft(fac, { sides: 6, r: 0.9, rTop: 0.6, h: 0.7, y0: F + HH - 0.9, lo: PAL2.frost, hi: PAL2.white })
      fac.at(x, 0, z)
      shaft(fac, { sides: 6, r: 0.85, h: 0.3, y0: F, lo: PAL2.frost, hi: PAL2.white })
    }
    for (const z of [-9.35, -13.85, -18.35, -22.6]) pil(-HX, z)
    for (const z of [-18.35, -22.6]) pil(HX, z)
    for (const x of [-13.9, -7.4, -0.9]) pil(x, Z0)
    for (const x of [-12.8, -7.6, 7.6, 12.8]) pil(x, Z1)
    // banners high on the walls: either side of the doors, and above the throne
    const banner = (x: number, z: number, ry: number, y: number, h: number) => {
      const c = Math.cos(ry), s = Math.sin(ry)
      cloth.add(box(1.3, h, 0.05), PAL.royal, { pos: [x, y, z], rot: [0, ry, 0], top: '#3a62c4' })
      for (let k = 0; k < 3; k++) cloth.add(box(0.07, 0.8, 0.03), '#f2f6fb', { pos: [x + s * 0.04, y + 0.2, z + c * 0.04], rot: [0, ry, (k * Math.PI) / 3] })
      cloth.add(cyl(0.045, 0.045, 1.5, 5), PAL.gold, { pos: [x + s * 0.05, y + h / 2 + 0.1, z + c * 0.05], rot: [0, ry, Math.PI / 2] })
      cloth.add(extrude('bhem13', [[-0.65, 0], [0.65, 0], [0.65, -0.5], [0, -0.16], [-0.65, -0.5]], 0.05), PAL.royal, { pos: [x, y - h / 2, z], rot: [0, ry, 0] })
    }
    for (const sx of [-1, 1]) banner(sx * 6.2, Z1 - 0.08, Math.PI, F + 8.4, 3.4)
    banner(HX - 0.08, THRONE.z, -Math.PI / 2, F + 8.7, 3.2)
    // the snow pillars: soft rounded columns of snow, 1 m to 6 m, each a jump from the last
    for (const [i, p] of PILLARS.entries()) {
      snow.add(snowPillar(p.h, p.r, i + 1), '#b9cff0', { pos: [p.x, F, p.z], rot: [0, i * 1.3, 0], top: '#ffffff' })
      const pc = pillarCol(i)
      cols.push({ kind: 'cyl', x: p.x, y: F + pc.top / 2, z: p.z, r: pc.r, hh: pc.top / 2 })
      snow.add(dome(1, 10, 3), '#dfeaf8', { pos: [p.x + 0.5, F, p.z + 0.9], scale: [0.7, 0.12, 0.5], top: '#ffffff' })
    }
    // the snow pile past the tallest, with a child-shaped hole punched into its face, turned to face P6 and leaning back
    // (hall.ts PILE: placed so a walk off P6's top goes into the hole and a jump off it lands on the pile)
    {
      const { slot, yaw, tilt, ZF } = PILE
      const p3: V3 = [0, 0, 0]
      // the slab stands SINK into the floor, so its front edge, leaning back, never lifts off it
      const SINK = FACE.SINK
      const pf = pileFace(PILE.holeY + SINK, slot.d)
      pileToCastle(0, -SINK, 0, p3)
      _m.compose(_v.set(p3[0], F + p3[1], p3[2]), _q.setFromEuler(_e.set(-tilt, yaw, 0, 'YXZ')), _s.set(1, 1, 1))
      snow.raw(pf.face, false, _m)
      snow.raw(pf.back, false, _m)
      // the body round it: soft lumps behind, beside and above the face (never in front of the hole)
      for (const [lx, ly, lz, sx, sy, sz] of PILE_LUMPS) {
        pileToCastle(lx, 0, lz, p3, false)
        snow.add(sphere(1, 16, 10), '#dbe7f5', { pos: [p3[0], F + ly, p3[2]], scale: [sx, sy, sz], rot: [0, yaw, 0], top: '#f6f9fd' })
      }
      // snow knocked out of the hole: chunks and a spill on the floor in front
      for (let i = 0; i < 14; i++) {
        pileToCastle((rand() - 0.5) * 3.6, 0, ZF + 0.3 + rand() * 2.2, p3, false)
        const r = 0.12 + rand() * 0.22
        snow.add(sphere(1, 7, 5), '#e4eefa', { pos: [p3[0], F + r * 0.4, p3[2]], scale: [r * 1.3, r, r], top: '#ffffff' })
      }
      for (const [lx, lz, s] of [[0.0, 0.7, 1.0], [-1.2, 1.2, 0.6], [1.0, 1.5, 0.5]] as const) {
        pileToCastle(lx, 0, ZF + lz, p3, false)
        snow.add(dome(1, 12, 4), '#dfeaf8', { pos: [p3[0], F, p3[2]], scale: [1.3 * s, 0.32 * s, 0.9 * s], rot: [0, yaw, 0], top: '#ffffff' })
      }
      // colliders round the slot (never inside it), each inside what's drawn: the face's parts leaning with it, and one
      // mesh of the lumps (IceCastle turns them in Euler order YXZ)
      for (const pc of pilePieces()) {
        const rx = pc.lean ? -tilt : 0
        if (pc.kind === 'hull') cols.push({ kind: 'hull', x: PILE.x, y: F, z: PILE.z, rx, ry: yaw, points: pc.points })
        else if (pc.kind === 'mesh') cols.push({ kind: 'mesh', x: PILE.x, y: F, z: PILE.z, ry: yaw, points: pc.points, index: pc.index })
        else {
          pileToCastle(pc.c[0], pc.c[1], pc.c[2], p3, pc.lean)
          cols.push({ kind: 'box', x: p3[0], y: F + p3[1], z: p3[2], hx: pc.h[0], hy: pc.h[1], hz: pc.h[2], rx, ry: yaw })
        }
      }
    }
    // the ice throne on its dais against the east wall, facing the hall (a gift fits under its seat)
    {
      const tx = THRONE.x, tz = THRONE.z, yaw = -Math.PI / 2
      ice.at(tx, F, tz, yaw, () => {
        ice.add(block(7, 0.3, 4), PAL2.frost, { pos: [0, 0, -0.6], flat: true })
        ice.add(block(5.4, 0.3, 2.9), PAL2.white, { pos: [0, 0.3, -1.0], flat: true })
        const ty = 0.6
        for (const [lx, lz] of [[-0.66, -0.62], [0.66, -0.62], [-0.66, 0.6], [0.66, 0.6]]) ice.add(column(0.1, 0.95, 6, 0.8), PAL2.teal, { pos: [lx, ty, lz], top: PAL2.pale, flat: true })
        ice.add(block(1.7, 0.2, 1.55), PAL2.pale, { pos: [0, ty + 0.95, -0.02], flat: true })
        ice.add(block(1.5, 0.3, 0.5), PAL2.aqua, { pos: [0, 0.3, 1.15], top: PAL2.pale, flat: true })
        ice.add(block(1.9, 3.9, 0.3), PAL2.aqua2, { pos: [0, ty, -0.95], top: PAL2.white, flat: true })
        for (const sx of [-1, 1]) {
          ice.add(block(0.22, 0.45, 1.3), PAL2.pale, { pos: [sx * 0.86, ty + 1.15, -0.05], flat: true })
          ice.add(column(0.07, 1.15, 5), PAL2.teal, { pos: [sx * 0.86, ty, 0.52] })
        }
        for (let i = 0; i < 9; i++) {
          const a = -1.15 + (i / 8) * 2.3
          const L = 1.4 + (1 - Math.abs(a) / 1.15) * 2.2
          ice.add(crystal(1, 1, 0.5, 0.88), i % 2 ? PAL2.dteal : PAL2.teal, { pos: [Math.sin(a) * 0.4, ty + 3.6, -1.0], rot: [0, 0, -a], scale: [0.18, L, 0.18], top: PAL2.white, flat: true })
        }
      })
      cloth.at(tx, F, tz, yaw, () => {
        cloth.add(block(1.45, 0.12, 1.25), PAL.royal, { pos: [0, 0.6 + 1.15, 0.05] })
        cloth.add(block(1.4, 2.1, 0.05), PAL.royal, { pos: [0, 0.6 + 1.3, -0.78] })
        for (let k = 0; k < 3; k++) cloth.add(box(0.06, 0.9, 0.03), '#f2f6fb', { pos: [0, 0.6 + 2.35, -0.75], rot: [0, 0, (k * Math.PI) / 3] })
        cloth.add(torus(0.95, 0.05, 5, 16, Math.PI), PAL.gold, { pos: [0, 0.6 + 3.9, -0.78] })
        // a carpet from the dais to the snowflake
        cloth.add(box(2.0, 0.03, 4.4), PAL.royal, { pos: [0, 0.045, 3.6] })
        cloth.add(box(2.2, 0.025, 4.5), PAL.gold, { pos: [0, 0.03, 3.6] })
      })
      for (const sx of [-1, 1]) glow.add(octa(0.12), '#7fdcff', { pos: [tx - 0.52, F + 0.6 + 1.72, tz + sx * 0.86], glow: true, intensity: 2.6 })
      boxCol(tx + 0.6, F, F + 0.3, tz, 2.0, 3.5)
      boxCol(tx + 1.0, F + 0.3, F + 0.6, tz, 1.45, 2.7)
      boxCol(tx + 0.95, F + 0.6, F + 4.5, tz, 0.15, 0.95)
      boxCol(tx + 0.02, F + 1.55, F + 1.75, tz, 0.78, 0.85)
      for (const sz of [-1, 1]) {
        brazier(ice, glow, tx - 2.4, tz + sz * 3.0, F)
        flames.push({ x: tx - 2.4, y: F + 1.08, z: tz + sz * 3.0, s: 0.95 })
        cols.push({ kind: 'cyl', x: tx - 2.4, y: F + 0.65, z: tz + sz * 3.0, r: 0.45, hh: 0.65 })
      }
    }
    // icicle chandeliers: two still hanging, the third fallen and shattered on the floor below its broken chain
    const chandelier = (x: number, z: number, y: number, ceil: number) => {
      clutter.add(cyl(0.04, 0.04, ceil - y, 5), PAL.silver, { pos: [x, (y + ceil) / 2, z] })
      clutter.add(torus(1.5, 0.08, 5, 22), PAL2.white, { pos: [x, y, z], rot: [Math.PI / 2, 0, 0] })
      clutter.add(torus(0.8, 0.06, 5, 16), PAL2.white, { pos: [x, y + 0.5, z], rot: [Math.PI / 2, 0, 0] })
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2
        const L = 0.7 + (i % 3) * 0.3
        clutter.add(cone(1, 1, 5), PAL2.frost, { pos: [x + Math.sin(a) * 1.5, y - L / 2, z + Math.cos(a) * 1.5], rot: [Math.PI, 0, 0], scale: [0.08, L, 0.08], top: PAL2.white })
        if (i % 2 === 0) glow.add(octa(0.1), '#cff8ff', { pos: [x + Math.sin(a) * 1.5, y + 0.12, z + Math.cos(a) * 1.5], glow: true, intensity: 3 })
        if (i % 4 === 0) clutter.add(cyl(0.025, 0.025, 0.7, 4), PAL.silver, { pos: [x + Math.sin(a) * 0.8, y + 0.85, z + Math.cos(a) * 0.8], rot: [Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9] })
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2
        clutter.add(cone(1, 1, 5), PAL2.frost, { pos: [x + Math.sin(a) * 0.8, y + 0.15, z + Math.cos(a) * 0.8], rot: [Math.PI, 0, 0], scale: [0.06, 0.7, 0.06] })
      }
      clutter.add(crystal(1, 1, 0.5, 0.86), PAL2.teal, { pos: [x, y - 1.1, z], rot: [Math.PI, 0, 0], scale: [0.28, 1.0, 0.28], top: PAL2.white, flat: true })
      glow.add(octa(0.22), '#dffbff', { pos: [x, y + 0.2, z], glow: true, intensity: 3 })
    }
    chandelier(0, zc, F + 8.2, F + HH + 3.0)
    chandelier(8.0, -13.4, F + 8.4, F + HH + 2.4)
    {
      // the fallen one: a tilted, broken ring, icicles snapped and scattered across the ice, a cracked floor
      const fx = -7.8, fz = -9.6
      clutter.add(cyl(0.04, 0.04, 1.8, 5), PAL.silver, { pos: [fx, F + HH + 1.3, fz] })
      clutter.add(torus(0.12, 0.03, 4, 8), PAL.silver, { pos: [fx, F + HH + 0.38, fz], rot: [0, 0.4, 0] })
      clutter.at(fx, F + 0.35, fz, 0.7, () => {
        clutter.add(torus(1.5, 0.08, 5, 22, Math.PI * 1.45), PAL2.white, { rot: [Math.PI / 2 + 0.38, 0, 0] })
        clutter.add(torus(0.8, 0.06, 5, 16, Math.PI * 1.7), PAL2.white, { pos: [0.2, 0.3, 0.1], rot: [Math.PI / 2 + 0.5, 0.2, 0] })
        clutter.add(torus(1.5, 0.08, 5, 8, Math.PI * 0.45), PAL2.white, { pos: [1.9, -0.25, 1.4], rot: [Math.PI / 2, 0, 2.2] })
        clutter.add(crystal(1, 1, 0.5, 0.86), PAL2.teal, { pos: [0.4, 0.0, -0.3], rot: [1.3, 0.4, 0.3], scale: [0.28, 1.0, 0.28], top: PAL2.white, flat: true })
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 1.4
          clutter.add(cone(1, 1, 5), PAL2.frost, { pos: [Math.sin(a) * 1.5, -0.1 - Math.cos(a) * 0.5, Math.cos(a) * 1.4], rot: [Math.PI + 0.5 * Math.sin(a * 3), 0, 0.6 * Math.cos(a * 2)], scale: [0.08, 0.6 + (i % 3) * 0.25, 0.08], top: PAL2.white })
        }
      })
      for (let i = 0; i < 26; i++) {
        const a = rand() * Math.PI * 2, d = 1.0 + rand() * 4.2
        const L = 0.2 + rand() * 0.6
        clutter.add(cone(1, 1, 5), PAL2.frost, { pos: [fx + Math.sin(a) * d, F + 0.1, fz + Math.cos(a) * d], rot: [Math.PI / 2, rand() * 6, 0], scale: [0.06 + rand() * 0.04, L, 0.06], top: PAL2.white })
      }
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + rand() * 0.3, L = 1.4 + rand() * 2.0
        glow.add(box(0.04, 0.01, L), '#b8f2ff', { pos: [fx + Math.sin(a) * L * 0.5, F + 0.075, fz + Math.cos(a) * L * 0.5], rot: [0, a, 0], glow: true, intensity: 1.1 })
      }
      for (const sx of [-1, 1]) glow.add(octa(0.1), '#cff8ff', { pos: [fx + sx * 1.2, F + 0.15, fz + 0.4], glow: true, intensity: 1.4 })
      cols.push({ kind: 'cyl', x: fx, y: F + 0.3, z: fz, r: 1.7, hh: 0.3 })
    }
  }

  // ---- stairs up to the wall walk (inside the side walls, rising toward the hall) ----------------------------
  for (const sx of [-1, 1]) {
    const x0 = sx * (X - T / 2 - 1.1)
    const zTop = 0.3, zBot = 12.3
    const steps = 20
    for (let i = 0; i < steps; i++) {
      const y = ((i + 1) / steps) * WH
      const z = zBot - ((i + 0.5) / steps) * (zBot - zTop)
      ice.add(block(2.2, y, (zBot - zTop) / steps + 0.02), i % 2 ? PAL2.aqua2 : PAL2.aqua, { pos: [x0, 0, z], top: PAL2.frost, flat: true })
    }
    ice.add(block(2.2, WH, 1.6), PAL2.aqua2, { pos: [x0, 0, zTop - 0.8], top: PAL2.frost, flat: true })
    const run = zBot - zTop
    ramp(x0, 1.1, zTop, WH, zBot, 0, 1.5)
    cols.push({ kind: 'box', x: x0, y: WH / 2, z: zTop - 0.8, hx: 1.1, hy: WH / 2, hz: 0.8 })
    cols.push({ kind: 'box', x: x0, y: WH / 4, z: (zTop + zBot) / 2 - run / 4, hx: 1.1, hy: WH / 4, hz: run / 4 })
    const ix = sx * (X - T / 2 - 2.2 + 0.1), slope = Math.hypot(run, WH), ang = Math.atan2(WH, run)
    for (let i = 0; i <= 8; i++) {
      const z = zBot - ((i + 0.5) / 9) * run
      ice.add(column(0.07, 0.95, 6), PAL2.teal, { pos: [ix, (WH * (zBot - z)) / run, z], top: PAL2.pale })
    }
    ice.add(box(0.12, 0.1, slope), PAL2.white, { pos: [ix, WH / 2 + 0.95, (zTop + zBot) / 2], rot: [ang, 0, 0] })
    for (const z of [zTop - 0.1, zTop - 1.5]) ice.add(column(0.07, 0.95, 6), PAL2.teal, { pos: [ix, WH, z], top: PAL2.pale })
    ice.add(box(0.12, 0.1, 1.6), PAL2.white, { pos: [ix, WH + 0.95, zTop - 0.8] })
    ramp(ix, 0.07, zTop, WH + 1.05, zBot, 1.05, 0.55)
    cols.push({ kind: 'box', x: ix, y: WH + 0.5, z: zTop - 0.8, hx: 0.07, hy: 0.5, hz: 0.8 })
  }

  // ---- the forecourt ---------------------------------------------------------------------------------------
  {
    const fz = FOUNTAIN.z
    // the great frozen fountain, caught mid-splash
    ice.add(lathe('cf-basin', [[0, 0], [3.0, 0], [3.15, 0.5], [3.12, 0.7], [2.95, 0.72], [2.8, 0.55], [2.78, FOUNTAIN.water]], 32), '#4fa6c8', { pos: [0, 0, fz], top: '#a9e2f2', flat: true })
    floor.add(cyl(FOUNTAIN.R + 0.02, FOUNTAIN.R + 0.02, 0.02, 32), '#7cc8e8', { pos: [0, FOUNTAIN.water - 0.01, fz] })
    ice.add(column(0.48, 0.6, 10), PAL2.teal, { pos: [0, 0.3, fz], flat: true })
    ice.add(cyl(0.26, 0.38, 1.4, 10), PAL2.pale, { pos: [0, 1.6, fz] })
    ice.add(lathe('cf-mid', [[0.2, 0], [1.55, 0.18], [1.65, 0.42], [1.5, 0.45], [1.3, 0.3], [0, 0.28]], 24), '#4fa6c8', { pos: [0, 2.2, fz], top: '#a9e2f2', flat: true })
    ice.add(cyl(0.16, 0.22, 1.0, 8), PAL2.pale, { pos: [0, 3.1, fz] })
    ice.add(lathe('cf-top', [[0.12, 0], [0.85, 0.1], [0.92, 0.3], [0.8, 0.32], [0.65, 0.2], [0, 0.18]], 18), '#4fa6c8', { pos: [0, 3.55, fz], top: '#a9e2f2', flat: true })
    ice.add(cone(0.18, 1.6, 6), PAL2.frost, { pos: [0, 4.6, fz] })
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      ice.add(cone(0.08, 1.1, 5), PAL2.frost, { pos: [Math.sin(a) * 0.36, 4.2, fz + Math.cos(a) * 0.36], rot: [Math.cos(a) * 0.8, 0, -Math.sin(a) * 0.8] })
      ice.add(cone(0.07, 0.95, 5), PAL2.aqua, { pos: [Math.sin(a) * 1.15, 3.2, fz + Math.cos(a) * 1.15], rot: [Math.cos(a) * 2.4, 0, -Math.sin(a) * 2.4] })
      // frozen droplets arcing out over the basin
      for (let k = 1; k <= 3; k++) {
        const d = 1.2 + k * 0.45, y = 3.0 - k * k * 0.22
        clutter.add(sphere(0.07 - k * 0.012, 6, 4), PAL2.white, { pos: [Math.sin(a + 0.3) * d, y, fz + Math.cos(a + 0.3) * d] })
      }
    }
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2
      const L = 0.2 + rand() * 0.25
      ice.add(cone(1, 1, 5), PAL2.frost, { pos: [Math.sin(a) * 1.6, 2.62 - L / 2, fz + Math.cos(a) * 1.6], rot: [Math.PI, 0, 0], scale: [0.05, L, 0.05] })
      if (i % 2 === 0) ice.add(cone(1, 1, 5), PAL2.frost, { pos: [Math.sin(a) * 0.9, 3.85 - L / 2, fz + Math.cos(a) * 0.9], rot: [Math.PI, 0, 0], scale: [0.04, L, 0.04] })
    }
    core.add(octa(0.3), '#8fe4ff', { pos: [0, 5.75, fz], glow: true, intensity: 2.6 })
    cols.push({ kind: 'cyl', x: 0, y: FOUNTAIN.water / 2, z: fz, r: 3.1, hh: FOUNTAIN.water / 2 })
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      cols.push({ kind: 'box', x: Math.sin(a) * 2.97, y: 0.36, z: fz + Math.cos(a) * 2.97, hx: 0.98, hy: 0.36, hz: 0.18, ry: a })
    }
    cols.push({ kind: 'cyl', x: 0, y: 2.4, z: fz, r: 0.5, hh: 2.4 })
    // the floor: polished ice with a ring and a six-pointed star round the fountain, a lane from the gate
    const z0 = zf + HT / 2, z1 = ZF - T / 2
    floor.add(box(2 * (X - T / 2), 0.02, z1 - z0), '#8fd0ea', { pos: [0, 0.03, (z0 + z1) / 2] })
    floor.add(torus(4.4, 0.32, 3, 48), '#6fb8e0', { pos: [0, 0.045, fz], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.08] })
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 6 + (k * Math.PI) / 3
      floor.add(box(0.8, 0.02, 3.2), '#d6f3fb', { pos: [Math.sin(a) * 5.2, 0.05, fz + Math.cos(a) * 5.2], rot: [0, a, 0] })
    }
    floor.add(box(2.6, 0.02, z1 - (fz + 4.6)), '#d6f3fb', { pos: [0, 0.05, (z1 + fz + 4.6) / 2] })
    // ice knights: flanking the grand stair and inside the gate
    for (const sx of [-1, 1]) {
      knight(ice, glow, sx * 8.9, 1.6, 0)
      cols.push({ kind: 'cyl', x: sx * 8.9, y: 1.5, z: 1.6, r: 0.75, hh: 1.5 })
      knight(ice, glow, sx * 3.7, 13.8, 0)
      cols.push({ kind: 'cyl', x: sx * 3.7, y: 1.5, z: 13.8, r: 0.75, hh: 1.5 })
    }
    // hexagonal planters of crystal flowers
    for (const [px, pz] of [[-10.9, 13.6], [10.9, 13.6], [-10.6, -1.0], [10.6, -1.0]]) {
      ice.add(column(1.15, 0.45, 6), PAL2.teal, { pos: [px, 0, pz], top: PAL2.aqua, flat: true })
      ice.add(column(1.25, 0.1, 6), PAL2.white, { pos: [px, 0.45, pz], flat: true })
      matte.add(column(1.02, 0.06, 6), '#e8f2fb', { pos: [px, 0.5, pz] })
      put(flowersBig(), px, 0.52, pz, px * 0.7, 1, clutter)
      cols.push({ kind: 'cyl', x: px, y: 0.3, z: pz, r: 1.2, hh: 0.3 })
    }
    for (const sx of [-1, 1]) put(bench(), sx * 7.2, 0.04, fz, (-sx * Math.PI) / 2, 1.1, clutter)
    for (const [lx, lz] of [[-10.0, 11.0], [10.0, 11.0], [-11.2, 5.4], [11.2, 5.4], [-7.6, -1.6], [7.6, -1.6]]) {
      lanternPost(ice, glow, lx, lz)
      cols.push({ kind: 'cyl', x: lx, y: 1.2, z: lz, r: 0.25, hh: 1.2 })
    }
    for (const [bx, bz] of [[-3.2, ZF + 3.8], [3.2, ZF + 3.8]]) {
      brazier(ice, glow, bx, bz, 0)
      flames.push({ x: bx, y: 1.08, z: bz, s: 0.95 })
      cols.push({ kind: 'cyl', x: bx, y: 0.65, z: bz, r: 0.5, hh: 0.65 })
    }
  }

  // ---- outside: the frozen moat with ships iced into it, the bridge, ice spikes, the tiara -------------------
  {
    const { MOAT0, MOAT1 } = CASTLE
    const ringG = new THREE.RingGeometry(MOAT0, MOAT1, 96, 3)
    ringG.rotateX(-Math.PI / 2)
    floor.add(ringG, '#2f74b4', { pos: [0, 0.05, 0] })
    for (const [r0, r1] of [[MOAT0 - 0.5, MOAT0 + 0.4], [MOAT1 - 0.4, MOAT1 + 0.5]]) {
      const e = new THREE.RingGeometry(r0, r1, 96, 1)
      e.rotateX(-Math.PI / 2)
      floor.add(e, '#c6e6f8', { pos: [0, 0.07, 0] })
    }
    for (const prof of [
      [[MOAT0 + 0.12, 0.02], [MOAT0 - 0.5, 0.36], [MOAT0 - 1.3, 0.44], [MOAT0 - 2.6, -0.02]],
      [[MOAT1 + 2.8, -0.02], [MOAT1 + 1.4, 0.46], [MOAT1 + 0.5, 0.36], [MOAT1 - 0.12, 0.02]],
    ] as [number, number][][]) {
      const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 96, 0.1, Math.PI * 2 - 0.2)
      cloth.add(g, '#dcecf8', { top: '#f6fbff' })
    }
    for (let i = 0; i < 34; i++) {
      const a = 0.2 + (i / 34) * (Math.PI * 2 - 0.4) + (rand() - 0.5) * 0.1
      const r = MOAT0 + 0.6 + rand() * (MOAT1 - MOAT0 - 1.2)
      floor.add(box(0.05, 0.012, 1.2 + rand() * 2.2), '#e4f4ff', { pos: [Math.sin(a) * r, 0.064, Math.cos(a) * r], rot: [0, a + Math.PI / 2 + (rand() - 0.5) * 1.4, 0] })
    }
    // three little ships caught in the ice, listing, sails frozen stiff, a collar of pressure ice round each hull
    const ship = frozenShip()
    for (const [th, list, s] of [[0.8, 0.16, 1.0], [2.5, -0.2, 0.9], [3.9, 0.12, 1.08]] as const) {
      const r = (MOAT0 + MOAT1) / 2
      const x = Math.sin(th) * r, z = Math.cos(th) * r
      const yaw = Math.atan2(Math.cos(th), -Math.sin(th)) + (rand() - 0.5) * 0.3
      put(ship, x, -0.3, z, yaw, s, snowy, (rand() - 0.5) * 0.1, list)
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2
        const lx = Math.sin(a) * 1.25 * s, lz = Math.cos(a) * 3.0 * s
        const px = x + lx * Math.cos(yaw) + lz * Math.sin(yaw), pz = z - lx * Math.sin(yaw) + lz * Math.cos(yaw)
        ice.add(block(0.9, 0.35, 0.5), PAL2.frost, { pos: [px, -0.05, pz], rot: [rand() * 0.5, rand() * 3, rand() * 0.5], top: PAL2.white, flat: true })
      }
      cols.push({ kind: 'box', x, y: 0.22, z, hx: 0.95 * s, hy: 0.22, hz: 2.7 * s, ry: yaw })
    }
    // the bridge: an ice deck with balustrades and lantern posts at its corners, ice bears at the far end
    const z0 = MOAT0 - 1.2, z1 = MOAT1 + 1.2
    ice.add(block(5.2, 0.24, z1 - z0), PAL2.frost, { pos: [0, 0, (z0 + z1) / 2], top: PAL2.white, flat: true })
    for (const sx of [-1, 1]) {
      for (let i = 0; i <= 8; i++) ice.add(column(0.09, 0.85, 6), PAL2.pale, { pos: [sx * 2.45, 0.24, z0 + (i / 8) * (z1 - z0)] })
      ice.add(box(0.24, 0.14, z1 - z0), PAL2.white, { pos: [sx * 2.45, 1.12, (z0 + z1) / 2] })
      cols.push({ kind: 'box', x: sx * 2.45, y: 0.6, z: (z0 + z1) / 2, hx: 0.15, hy: 0.6, hz: (z1 - z0) / 2 })
      for (const zz of [z0, z1]) lanternPost(ice, glow, sx * 2.45, zz)
      put(sculptBear(), sx * 4.3, 0, z1 + 1.6, 0, 1.15)
      cols.push({ kind: 'cyl', x: sx * 4.3, y: 1.3, z: z1 + 1.6, r: 0.85, hh: 1.3 })
    }
    cols.push({ kind: 'box', x: 0, y: 0.12, z: (z0 + z1) / 2, hx: 2.6, hy: 0.12, hz: (z1 - z0) / 2 })
    // frozen reeds along both banks
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2 + rand() * 0.04
      if (Math.abs(Math.sin(a)) < 0.1 && Math.cos(a) > 0) continue
      const R = rand() < 0.5 ? MOAT0 - 0.4 : MOAT1 + 0.4
      const x = Math.sin(a) * R, z = Math.cos(a) * R
      for (let k = 0; k < 3; k++) clutter.add(crystal(1, 1, 0.6, 0.85), k ? '#bfe6fb' : PAL.glacier, { pos: [x + (rand() - 0.5) * 0.5, -0.05, z + (rand() - 0.5) * 0.5], rot: [(rand() - 0.5) * 0.4, rand() * 3, (rand() - 0.5) * 0.4], scale: [0.04, 0.7 + rand() * 0.6, 0.04], top: PAL.white, flat: true })
    }
    // jagged ice spikes bursting out of the west wall, the plates cracked and fallen round them
    {
      const wx = -X - T / 2
      const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), q = new THREE.Quaternion(), eu = new THREE.Euler()
      const rs = rng(4747)
      for (let i = 0; i < 17; i++) {
        const y = 0.6 + rs() * 4.2, z = 2.2 + rs() * 8.6
        dir.set(-1, 0.25 + rs() * 0.9, (rs() - 0.5) * 0.9).normalize()
        q.setFromUnitVectors(up, dir)
        eu.setFromQuaternion(q, 'XYZ')
        const L = 2.0 + rs() * 3.0, r = 0.18 + rs() * 0.3
        ice.add(crystal(1, 1, 0.4, 0.8), i % 3 ? PAL2.dteal : PAL2.teal, { pos: [wx + 0.3, y, z], rot: [eu.x, eu.y, eu.z], scale: [r, L, r], top: PAL2.white, flat: true })
      }
      for (let i = 0; i < 9; i++) {
        const glen = 1.2 + rs() * 2.4, a = (i / 9) * Math.PI * 2
        glow.add(box(0.03, 0.06, glen), '#a8f4ff', { pos: [wx - 0.19, 2.8 + Math.sin(a) * glen * 0.5, 6.4 + Math.cos(a) * glen * 0.5], rot: [-a, 0, 0], glow: true, intensity: 1.6 })
      }
      for (let i = 0; i < 7; i++) ice.add(box(0.9, 0.5, 0.7), PAL2.aqua2, { pos: [wx - 1.0 - rs() * 1.6, 0.2, 3 + rs() * 7], rot: [rs() * 0.6, rs() * 3, rs() * 0.6], top: PAL2.white, flat: true })
      boxCol(wx - 1.3, 0, 2.6, 6.6, 1.3, 4.8)
    }
    // the silver tiara, dropped on a drift by the path to the gate
    {
      const tx = -5.3, tz = 24.6
      matte.add(dome(1, 12, 4), '#eef5fd', { pos: [tx, 0, tz], scale: [1.2, 0.3, 0.85] })
      clutter.at(tx + 0.1, 0.28, tz, 0.5, () => {
        clutter.add(torus(0.16, 0.014, 4, 16, Math.PI * 1.15), '#e6ecf4', { rot: [0.25, 0, -0.2] })
        for (let k = 0; k < 5; k++) {
          const a = 0.35 + (k / 4) * (Math.PI * 1.15 - 0.7)
          clutter.add(cone(0.016, 0.06 + (k === 2 ? 0.07 : k % 2 ? 0.035 : 0.018), 4), '#eef2f8', { pos: [Math.cos(a) * 0.16, 0.03 + Math.sin(a) * 0.16 * 0.25, Math.sin(a) * 0.16 * 0.97], rot: [0.25, 0, -0.2] })
        }
      })
      glow.add(octa(0.026), '#8ff0ff', { pos: [tx + 0.1, 0.34, tz + 0.16], glow: true, intensity: 3 })
    }
  }

  // ---- the yards between the walls and the moat, and the castle green beyond it -----------------------------
  const green = { crystalsA: [] as Item[], crystalsC: [] as Item[], flowers: [] as Item[], lantern: [] as Item[], drift: [] as Item[], shards3: [] as Item[] }
  {
    const r2 = rng(2626)
    const wind = Math.atan2(WIND[0], WIND[1]) - Math.atan2(-OUT[0], -OUT[1])
    const onPath = (x: number, z: number) => z > 0 && Math.abs(x) < 6.5
    const inCastle = (x: number, z: number, pad = 0) => Math.abs(x) < X + T / 2 + 2.6 + pad && z > ZBH - HT / 2 - 2.6 - pad && z < ZF + 3.4 + pad
    const nearSpikes = (x: number, z: number) => x < -X - T / 2 + 1 && x > -X - T / 2 - 8 && z > 0 && z < 13
    const sign = (x: number, z: number) => Math.abs(x - 8.4) < 3.0 && Math.abs(z - 41.8) < 1.6
    // clear of the rail corridor by 6 m past a collider's reach (the green's outer ring runs near the line; the
    // castle stands on the POI ring facing the tree: local +X clockwise, +Z inward)
    const offRail = (x: number, z: number, reach: number) => !railBlocked(...uv(POI_RING - z, x), reach + 1.5)
    // deep-blue crystal clumps round the yards (they read from the air), each with a collider
    for (const [x, z, s] of [[22, 12, 0.85], [25, -4, 0.7], [23, -18, 0.9], [6, -29, 0.75], [-9, -28.5, 0.8], [-23.5, -17, 0.85], [-25, -5, 0.7], [-21, 14, 0.8]] as const) {
      green.crystalsC.push({ x, y: -0.15, z, ry: x * 0.7 + z, s, color: '#9fc6ff' })
      cols.push({ kind: 'cyl', x, y: 1.6, z, r: 1.3 * s, hh: 1.6 })
    }
    // the front yard: lantern posts lining the way from the bridge to the gate, sculptures either side
    for (const lz of [22.4, 27.4]) for (const sx of [-1, 1]) {
      lanternPost(ice, glow, sx * 3.4, lz)
      cols.push({ kind: 'cyl', x: sx * 3.4, y: 1.2, z: lz, r: 0.25, hh: 1.2 })
    }
    put(sculptStar(), -10.5, 0, 25.5, 0.4)
    cols.push({ kind: 'cyl', x: -10.5, y: 1.3, z: 25.5, r: 0.6, hh: 1.3 })
    put(sculptOwl(), 10.8, 0, 25.0, -0.4)
    cols.push({ kind: 'cyl', x: 10.8, y: 1.3, z: 25.0, r: 0.6, hh: 1.3 })
    for (let i = 0; i < 18; i++) {
      const a = ((i + 0.5) / 18) * Math.PI * 2
      const x = Math.sin(a) * 41.4, z = Math.cos(a) * 41.4
      if ((z > 0 && Math.abs(x) < 7.5) || sign(x, z)) continue
      green.lantern.push({ x, y: -0.04, z, ry: a })
      if (offRail(x, z, 0.2)) cols.push({ kind: 'cyl', x, y: 0.33, z, r: 0.2, hh: 0.53 })
    }
    for (let i = 0; i < 260; i++) {
      const a = r2() * Math.PI * 2
      const yard = r2() < 0.62
      const d = yard ? 19 + r2() * 13 : 39.6 + r2() * 4.2
      const x = Math.sin(a) * d, z = Math.cos(a) * d
      const k = r2(), v = r2(), w = r2()
      if (onPath(x, z) || sign(x, z) || nearSpikes(x, z)) continue
      if (yard && (inCastle(x, z, -1.5) || d > CASTLE.MOAT0 - 2.8)) continue
      // the railway (train.md §4.8): the green's outer ring runs past Glacier halt, so whatever would reach within 6 m
      // of the line or into the halt's reserve is left out, after every draw, and the rest stand as they were. Each
      // prop's reach is its geometry's farthest xz corner at scale 1 (props.ts): crystals 1.14, flowers 0.95, drifts
      // 3.22, shards 0.94
      const reach = k < 0.3 ? 1.14 * (0.7 + w * 0.8) : k < 0.58 ? 0.95 : k < 0.82 ? 3.22 * (0.5 + w * 0.5) : 0.94 * (0.7 + w * 0.8)
      if (!railClear(...uv(POI_RING - z, x), reach)) continue
      if (k < 0.3) {
        // (from s 1 up a cluster stands 1.4 m or more: its main crystal is solid)
        const s = 0.7 + w * 0.8
        green.crystalsA.push({ x, y: -0.06, z, ry: v * 6, s, color: w < 0.3 ? '#9fc6ff' : undefined })
        const c = crystalCore('A', x, -0.06, z, s, v * 6)
        if (s >= 1 && offRail(c.x, c.z, c.r)) cols.push(c)
      } else if (k < 0.58) green.flowers.push({ x, y: -0.02, z, ry: v * 6, color: w < 0.5 ? '#bff4ff' : '#d2c0ff' })
      else if (k < 0.82) green.drift.push({ x, y: -0.12, z, ry: wind + Math.PI / 2 + (v - 0.5) * 0.6, s: 0.5 + w * 0.5 })
      else green.shards3.push({ x, y: -0.08, z, ry: v * 6, s: 0.7 + w * 0.8 })
    }
  }

  // ---- small things (drawn only up close) ---------------------------------------------------------------------
  {
    for (const [x, z, sx, sz] of [[-6.6, 14.6, 1.2, 0.7], [6.6, 14.6, 1.1, 0.65], [-12.0, -2.3, 1.0, 0.6], [12.0, -2.3, 0.9, 0.55]]) matte.add(dome(1, 10, 4), '#eef5fd', { pos: [x, 0, z], scale: [sx, 0.4, sz] })
    // stacked ice blocks and a sled loaded with them
    for (const [x, z, ry] of [[-10.4, 3.4, 0.3], [7.6, 12.0, -0.2]]) {
      for (let k = 0; k < 5; k++) clutter.add(box(0.8, 0.6, 0.8), k % 2 ? PAL2.aqua : PAL2.aqua2, { pos: [x + (k % 3) * 0.85 - 0.85, 0.3 + Math.floor(k / 3) * 0.6, z], rot: [0, ry + k * 0.08, 0], flat: true })
    }
    matte.add(box(1.0, 0.12, 2.0), '#8a5a34', { pos: [10.6, 0.28, 3.4], rot: [0, 0.4, 0] })
    for (const sx of [-0.42, 0.42]) clutter.add(box(0.06, 0.12, 2.2), PAL.silver, { pos: [10.6 + sx * Math.cos(0.4), 0.1, 3.4 - sx * Math.sin(0.4)], rot: [0, 0.4, 0] })
    for (let k = 0; k < 3; k++) clutter.add(box(0.6, 0.45, 0.6), k % 2 ? PAL2.aqua : PAL2.pale, { pos: [10.6 + Math.sin(0.4) * (k - 1) * 0.62, 0.57, 3.4 + Math.cos(0.4) * (k - 1) * 0.62], rot: [0, 0.4, 0], flat: true })
    // a carrot-nosed snowman with twig arms, coal eyes and buttons
    {
      const sx = -8.6, sz = 12.6, sy = 0
      matte.add(sphere(0.6, 12, 8), '#f4f8fd', { pos: [sx, sy + 0.55, sz] })
      matte.add(sphere(0.44, 12, 8), '#f4f8fd', { pos: [sx, sy + 1.42, sz] })
      matte.add(sphere(0.3, 12, 8), '#f4f8fd', { pos: [sx, sy + 2.08, sz] })
      matte.add(cone(0.06, 0.34, 6), '#f08a2a', { pos: [sx + 0.08, sy + 2.06, sz + 0.44], rot: [Math.PI / 2, 0, 0] })
      for (const s of [-1, 1]) {
        matte.add(sphere(0.045, 6, 4), '#20262e', { pos: [sx + s * 0.1, sy + 2.16, sz + 0.26] })
        matte.add(cyl(0.025, 0.03, 0.85, 4), '#6a4a30', { pos: [sx + s * 0.7, sy + 1.6, sz], rot: [0, 0, s * -1.1] })
        matte.add(cyl(0.015, 0.02, 0.25, 4), '#6a4a30', { pos: [sx + s * 1.05, sy + 1.86, sz + 0.05], rot: [0.3, 0, s * -0.4] })
      }
      for (let k = 0; k < 3; k++) matte.add(sphere(0.045, 6, 4), '#20262e', { pos: [sx, sy + 1.25 + k * 0.17, sz + 0.42 - k * 0.01] })
      cols.push({ kind: 'cyl', x: sx, y: 1.1, z: sz, r: 0.55, hh: 1.1 })
    }
    // little lanterns along the wall walk
    for (const [x, z] of [[-X * 0.97, 4], [-X * 0.97, 10], [X * 0.97, 4], [X * 0.97, 10], [-9.1, ZF - 0.4], [12.4, ZF - 0.4]]) {
      clutter.add(block(0.3, 0.42, 0.3), PAL2.pale, { pos: [x, WH + 0.14, z] })
      clutter.add(octa(0.09), '#cff2ff', { pos: [x, WH + 0.38, z], glow: true, intensity: 2.6 })
    }
  }

  fac.flush(ice)
  return {
    ice: ice.prop(),
    cloth: cloth.prop(),
    glow: glow.prop(),
    shell: shell.prop(),
    core: core.prop(),
    floor: floor.prop(),
    clutter: clutter.prop(),
    matte: matte.prop(),
    snow: snow.prop(),
    snowy: snowy.prop(),
    flames,
    pennants,
    green,
    colliders: cols,
  }
}

/** A knight of carved ice on a plinth, leaning on a sword (faces +Z). */
function knight(b: Bag, glow: Bag, x: number, z: number, ry: number) {
  b.at(x, 0, z, ry, () => {
    b.add(column(0.75, 0.6, 8), PAL2.teal, { top: PAL2.aqua, flat: true })
    b.add(lathe('knight-body', [[0, 0], [0.55, 0], [0.5, 0.5], [0.42, 1.0], [0.5, 1.45], [0.32, 1.6], [0, 1.62]], 12), PAL2.pale, { pos: [0, 0.6, 0], top: PAL2.white })
    b.add(sphere(0.27, 10, 8), '#dff7fc', { pos: [0, 2.45, 0] })
    b.add(cyl(0.29, 0.29, 0.3, 10), PAL2.pale, { pos: [0, 2.42, 0] })
    b.add(box(0.36, 0.05, 0.05), '#2a6aa8', { pos: [0, 2.45, 0.27] })
    b.add(cone(0.08, 0.5, 5), '#e6f8fd', { pos: [0, 2.85, -0.05] })
    for (const sx of [-1, 1]) b.add(sphere(0.2, 8, 6), PAL2.pale, { pos: [sx * 0.48, 2.1, 0] })
    b.add(box(0.1, 1.5, 0.04), '#e9f9ff', { pos: [0, 1.35, 0.55] })
    b.add(box(0.5, 0.07, 0.1), PAL.gold, { pos: [0, 2.08, 0.55] })
    b.add(box(0.7, 1.0, 0.12), PAL.royal, { pos: [0, 1.3, -0.48], rot: [0.15, 0, 0] })
  })
  glow.add(octa(0.07), '#7fdcff', { pos: [x, 2.18, z + 0.56], glow: true, intensity: 2.4 })
}

/** An ice lantern on a post. */
function lanternPost(b: Bag, glow: Bag, x: number, z: number) {
  b.add(column(0.16, 1.7, 6, 0.75), PAL2.teal, { pos: [x, 0, z], top: PAL2.pale, flat: true })
  b.add(column(0.28, 0.1, 6), PAL2.aqua, { pos: [x, 1.7, z], flat: true })
  b.add(cone(0.3, 0.4, 6), PAL2.white, { pos: [x, 2.35, z], flat: true })
  glow.add(cyl(0.17, 0.17, 0.4, 6), '#c4f0ff', { pos: [x, 2.0, z], glow: true, intensity: 1.6 })
}

/** A blue-flame brazier: silver bowl on an ice pedestal (flame drawn separately at y + 1.08). */
function brazier(b: Bag, glow: Bag, x: number, z: number, y = 0) {
  b.add(column(0.38, 0.2, 6), PAL2.aqua, { pos: [x, y, z], flat: true })
  b.add(column(0.22, 0.75, 6, 0.8), PAL2.teal, { pos: [x, y + 0.2, z], top: PAL2.pale, flat: true })
  b.add(lathe('bowl', [[0.08, 0], [0.42, 0.08], [0.55, 0.3], [0.5, 0.33], [0.38, 0.12], [0, 0.1]], 12), PAL.silver, { pos: [x, y + 0.92, z] })
  glow.add(cyl(0.4, 0.4, 0.06, 10), '#bfe8ff', { pos: [x, y + 1.08, z], glow: true, intensity: 2 })
}
