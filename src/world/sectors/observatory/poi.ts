/**
 * The Observatory POI, modelled in the POI's local frame (+Z toward the tree, where players arrive; y = 0 on
 * the flat pad, which runs out to 44 m). It is merged by material into a handful of props, built once:
 *  - `ext`    the snowy exterior: the white stone drum of the great observatory and its portico, the annex
 *             (slate roof, lit windows, chimney) and its glazed walkway, the indigo planetarium, the telescope
 *             deck, lamps, benches, the sign, the radio mast, junipers, boulders, snow drifts, the campus wall;
 *  - `pave`   the swept star-tile plaza, its compass rose and brass meridian, flagstone walks, heather beds
 *             (no snow on them);
 *  - `metal`  polished metal: the silver dome with its shutter slid open, the great telescope looking out
 *             through the slit, the orrery's column and orbit rings, the sextant, the visitor telescope;
 *  - `inside` the interior (shown only near): floor, rug, desk, the map cabinet with its drawer pulled out,
 *             bookshelves, a globe, the spiral stair and gallery, the star-painted inner dome;
 *  - `orbits` the orrery's four planet arms, which turn.
 * Each prop also carries its glowing parts (windows, lamps, star inlays, the orrery's sun).
 */
import * as THREE from 'three'
import { buildProp, type Part, type Prop, type Shape } from '../scatter'
import { BOX, CONE4, CYL6, CYL8, CYL12, CYL20, G, heatherGeo, ICO0, OCTA, P, place, rand32, RING, SPHERE, SPHERE_LO, stick, type V3, vcPut, withVC } from './geo'
import { benchParts, boulderParts, COL, HEATHER_COLS, juniperParts, lampParts, lecternParts, telescopeParts, wallParts } from './props'

const TAU = Math.PI * 2
type L = Part[]

// ---- the plan ----------------------------------------------------------------------------------------------
/** the great observatory's drum: centre, wall radius, thickness, height, segments */
export const MAIN: V3 = [0, 0, -9]
export const RW = 7.0
const WT = 0.55
const WH = 8.0
const NSEG = 24
const CHORD = 2 * RW * Math.tan(Math.PI / NSEG) + 0.04
/** the dome over it, and its slit (half-angle) and polar opening */
const RD = 7.3
const SLOT = 0.17
const HOLE = 0.2
export const FLOOR = 0.06
/** the great telescope: tilt from vertical toward +Z (out through the slit), elevation-axis height */
const TILT = 0.78
const AXIS_Y = 5.8
/** the great telescope's aim, for skyview: its tilt from vertical toward +Z (radians) and its elevation axis's height */
export const TELESCOPE_AIM = { tilt: TILT, axisY: AXIS_Y } as const
/** the star plaza */
export const PLAZA: [number, number] = [0, 7]
const PLAZA_R = 11.9
/** the annex (frame: centre + yaw, front toward the plaza) */
export const ANNEX = { x: -18.5, z: -6.5, yaw: 0.95 }
/** the planetarium */
export const PLANET = { x: 18.5, z: -4.5, yaw: -1.02, r: 6.0 }
/** the telescope deck */
export const DECK = { x: 15.6, z: 16.0, yaw: -2.18, half: 4.1, h: 1.06 }
/** the visitor telescope on its stepped plinth (the 'tripod' hiding spot), the sextant on its stand */
export const VISITOR: V3 = [-8.6, 0, 19.0]
const SEXTANT: V3 = [-13.4, 0, 11.6]
const MAST: V3 = [-24, 0, -19.5]
const SIGN: V3 = [-4.9, 0, 26.5]
/**
 * The plan chest inside, back right, its deep top drawer pulled right out on its runners toward the door and
 * propped on its legs (the 'map-drawer' hiding spot): the drawer's middle sits 1.28 m in front of the chest's
 * centre, so a 0.75 m gift on the maps there clears the chest (front at 0.65, top slab at 0.68) at any turn.
 */
export const CABINET: [number, number] = [MAIN[0] + 2.3, MAIN[2] - 4.65]
/** the observing ladder beside the eyepiece: its centre, yaw and platform height (skyview's telescope station is at its foot) */
export const LADDER = { x: MAIN[0] + 0.25, z: MAIN[2] - 3.9, yaw: 0.15, top: 2.1 } as const
export const DRAWER: [number, number] = [CABINET[0], CABINET[1] + 1.28]
/** the height of the maps in the drawer (the drawer's sides and front stop just under it) */
export const DRAWER_TOP = 0.865
/** where the chimney's smoke starts (filled in by the build) */
export const SMOKE: V3 = [0, 0, 0]

// ---- small helpers -------------------------------------------------------------------------------------------
/** A triangular prism: the triangle (−0.5,0)…(0.5,0)…(0,1) in XY, extruded 1 along Z (centred). */
const GABLE = (() => {
  const s = new THREE.Shape()
  s.moveTo(-0.5, 0)
  s.lineTo(0.5, 0)
  s.lineTo(0, 1)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false })
  g.translate(0, 0, -0.5)
  return g
})()
const CYL32 = new THREE.CylinderGeometry(1, 1, 1, 32)
const CYL24 = new THREE.CylinderGeometry(1, 1, 1, 24)
const TAPER16 = new THREE.CylinderGeometry(0.68, 1, 1, 16)
const THIN_RING = new THREE.TorusGeometry(1, 0.012, 4, 56)
const RIB = new THREE.TorusGeometry(1, 0.008, 4, 14, Math.PI / 2 - HOLE)
const RAIL = new THREE.TorusGeometry(1, 0.015, 5, 14, Math.PI / 2 - HOLE)
const ARC60 = new THREE.TorusGeometry(1, 0.035, 4, 14, Math.PI / 3)
const DOME = new THREE.SphereGeometry(1, 44, 12, Math.PI / 2 + SLOT, TAU - SLOT * 2, HOLE, Math.PI / 2 - HOLE)
const HEMI32 = new THREE.SphereGeometry(1, 32, 10, 0, TAU, 0, Math.PI / 2)

/** The same surface seen from the other side (winding and normals flipped), non-indexed. */
function flipped(src: THREE.BufferGeometry) {
  const g = src.toNonIndexed()
  for (const name of ['position', 'normal']) {
    const a = g.attributes[name] as THREE.BufferAttribute
    for (let i = 0; i < a.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const t = a.getComponent(i + 1, k)
        a.setComponent(i + 1, k, a.getComponent(i + 2, k))
        a.setComponent(i + 2, k, t)
      }
    }
  }
  const n = g.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
  g.deleteAttribute('uv')
  return g
}

/** Transform parts by a full rotation (Euler XYZ) and offset. */
function placeR(parts: L, at: V3, rot: V3): L {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1))
  const pos = new THREE.Vector3(), q = new THREE.Quaternion(), scl = new THREE.Vector3()
  return parts.map((p) => {
    const sc = p.scale ?? 1
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(...(p.pos ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]))),
      typeof sc === 'number' ? new THREE.Vector3(sc, sc, sc) : new THREE.Vector3(...sc),
    )
    m.clone().multiply(local).decompose(pos, q, scl)
    const e = new THREE.Euler().setFromQuaternion(q)
    return { ...p, pos: [pos.x, pos.y, pos.z] as V3, rot: [e.x, e.y, e.z] as V3, scale: [scl.x, scl.y, scl.z] as V3 }
  })
}

/** Euler angles that turn a part's +Y axis toward the horizontal direction `a` (from +Z toward +X). */
const faceOut = (a: number): V3 => {
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, a, 0, 'YXZ')))
  return [e.x, e.y, e.z]
}

/** A local frame (centre + yaw): local +Z → (sin yaw, cos yaw). */
class F {
  x: number
  z: number
  yaw: number
  constructor(x: number, z: number, yaw: number) {
    this.x = x
    this.z = z
    this.yaw = yaw
  }
  p(lx: number, lz: number): [number, number] {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw)
    return [this.x + lx * c + lz * s, this.z - lx * s + lz * c]
  }
  put(parts: L): L {
    return place(parts, [this.x, 0, this.z], this.yaw)
  }
  box(col: Shape[], lx: number, y: number, lz: number, hx: number, hy: number, hz: number, yaw = 0) {
    const [x, z] = this.p(lx, lz)
    col.push({ kind: 'box', x, y, z, hx, hy, hz, ry: this.yaw + yaw })
  }
}

const TILE_COLS = ['#ddd9e6', '#d2cddc', '#c7c1d4', '#d8d3e0', '#bfb9cc', '#cec8d9']

// ---------------------------------------------------------------------------------------------------------
export type ObservatoryBuild = {
  ext: Prop
  pave: Prop
  metal: Prop
  inside: Prop
  /** the dome, its inner face and the great telescope, centred on the drum's axis (they turn together) */
  dome: Prop
  domeIn: Prop
  /** the radio mast's red beacons (glow only; they blink) */
  beacon: Prop
  orbits: { prop: Prop; speed: number }[]
  colliders: Shape[]
  smoke: V3
  signText: { pos: V3; rotY: number }
  planetText: { pos: V3; rotY: number }
  light: V3
}

let cache: ObservatoryBuild | null = null
export const OBSERVATORY = () => (cache ??= build())

function build(): ObservatoryBuild {
  const ext: L = [], pave: L = [], metal: L = [], inside: L = [], dome: L = [], domeIn: L = [], beacon: L = []
  // heather bushes (vertex-coloured, merged into the plaza mesh after it is built)
  const heath: THREE.BufferGeometry[] = []
  const heatherAt = (seed: number, x: number, y: number, z: number, yaw: number, sc = 1) => heath.push(vcPut(heatherPlant(seed), [0, 0, 0], [sc, sc, sc], [0, 0, 0], [x, y, z], yaw))
  const col: Shape[] = []
  const R = rand32(9033)
  const [mx, , mz] = MAIN
  const onDrum = (a: number, rr: number, y: number): V3 => [mx + Math.sin(a) * rr, y, mz + Math.cos(a) * rr]

  // =========================================================================================================
  // THE GREAT OBSERVATORY
  // =========================================================================================================
  const isDoor = (i: number) => i === 0 || i === NSEG - 1
  const WIN = [3, 5, 8, 11, 13, 15, 19, 21]
  for (let i = 0; i < NSEG; i++) {
    const a = ((i + 0.5) / NSEG) * TAU
    const wc = ['#ece8df', '#e6e1d6', '#f0ece4'][i % 3]
    if (isDoor(i)) {
      // over the doorway: wall from the lintel up, and the cornice
      ext.push(P(BOX, wc, onDrum(a, RW, 4.3 + (WH - 4.3) / 2), [CHORD, WH - 4.3, WT], [0, a, 0]))
      ext.push(P(BOX, '#d8d2c6', onDrum(a, RW + 0.12, WH - 0.2), [CHORD + 0.12, 0.42, WT + 0.45], [0, a, 0]))
      continue
    }
    ext.push(P(BOX, wc, onDrum(a, RW, 1.1 + (WH - 1.1) / 2), [CHORD, WH - 1.1, WT], [0, a, 0]))
    ext.push(P(BOX, COL.granite[i % 5], onDrum(a, RW + 0.06, 0.55), [CHORD + 0.03, 1.1, WT + 0.3], [0, a, 0]))
    ext.push(P(BOX, '#d8d2c6', onDrum(a, RW + 0.12, WH - 0.2), [CHORD + 0.12, 0.42, WT + 0.45], [0, a, 0]))
    ext.push(P(BOX, '#cfc8ba', onDrum(a, RW + 0.05, 1.18), [CHORD + 0.06, 0.16, WT + 0.2], [0, a, 0]))
    const [x, , z] = onDrum(a, RW, 0)
    col.push({ kind: 'box', x, y: WH / 2, z, hx: CHORD / 2, hy: WH / 2, hz: (WT + 0.3) / 2, ry: a })
  }
  // pilasters between the bays
  for (let k = 2; k < NSEG - 1; k += 2) {
    const b = (k / NSEG) * TAU
    ext.push(P(BOX, '#ddd6c9', onDrum(b, RW + WT / 2 + 0.07, 1.1 + (WH - 1.5) / 2), [0.44, WH - 1.5, 0.16], [0, b, 0]))
  }
  // windows: tall lit ones with stone surrounds and glazing bars, little round ones above
  for (const i of WIN) {
    const a = ((i + 0.5) / NSEG) * TAU
    const out = RW + WT / 2
    const tx = Math.cos(a), tz = -Math.sin(a)
    ext.push(G(BOX, '#ffd9a0', onDrum(a, out + 0.012, 3.45), [0.92, 2.1, 0.04], [0, a, 0], 1.7))
    ext.push(P(BOX, '#d6cebe', onDrum(a, out + 0.07, 2.33), [1.3, 0.14, 0.26], [0, a, 0]))
    ext.push(P(BOX, '#d6cebe', onDrum(a, out + 0.06, 4.6), [1.24, 0.24, 0.18], [0, a, 0]))
    ext.push(P(BOX, '#d6cebe', onDrum(a, out + 0.08, 4.8), [0.3, 0.3, 0.12], [0, a, Math.PI / 4]))
    for (const sg of [-1, 1]) {
      const [x, y, z] = onDrum(a, out + 0.045, 3.45)
      ext.push(P(BOX, '#d6cebe', [x + tx * sg * 0.56, y, z + tz * sg * 0.56], [0.15, 2.2, 0.12], [0, a, 0]))
    }
    ext.push(P(BOX, '#3a3f4e', onDrum(a, out + 0.035, 3.45), [0.05, 2.08, 0.03], [0, a, 0]))
    ext.push(P(BOX, '#3a3f4e', onDrum(a, out + 0.035, 3.85), [0.92, 0.05, 0.03], [0, a, 0]))
    ext.push(G(CYL8, '#ffd9a0', onDrum(a, out + 0.012, 6.35), [0.4, 0.04, 0.4], faceOut(a), 1.6))
    ext.push(P(RING, '#d6cebe', onDrum(a, out + 0.05, 6.35), [0.48, 0.48, 1.6], [0, a, 0]))
    // the same windows seen from inside
    inside.push(G(BOX, '#ffe2b0', onDrum(a, RW - WT / 2 - 0.012, 3.45), [0.92, 2.1, 0.04], [0, a, 0], 1.4))
  }
  // the portico round the doorway (facing +Z)
  {
    const zf = mz + RW
    for (const sx of [-1, 1]) {
      ext.push(P(CYL12, '#efe9de', [sx * 2.45, 2.45, zf + 0.75], [0.32, 4.5, 0.32]))
      ext.push(P(BOX, '#d6cebe', [sx * 2.45, 0.15, zf + 0.75], [0.85, 0.3, 0.85]))
      ext.push(P(BOX, '#d6cebe', [sx * 2.45, 4.78, zf + 0.75], [0.8, 0.22, 0.8]))
      ext.push(P(BOX, COL.granite[1], [sx * 1.95, 2.15, zf + 0.05], [0.4, 4.3, WT + 0.4]))
      col.push({ kind: 'cyl', x: sx * 2.45, y: 2.4, z: zf + 0.75, r: 0.42, hh: 2.4 })
      // the doors, swung open
      const hx = sx * 1.75
      ext.push(...place([P(BOX, COL.doorBlue, [sx * 0.82, 1.9, 0], [1.64, 3.8, 0.1]), P(BOX, COL.brass, [sx * 1.45, 1.9, 0.07], [0.06, 0.3, 0.05])], [hx, 0, zf + 0.2], -sx * 1.15))
      // (the open leaf, as a thin rotated box: its middle is 0.82 m out from the hinge along the swung leaf)
      col.push({ kind: 'box', x: hx + sx * 0.82 * Math.cos(1.15), y: 1.9, z: zf + 0.2 + 0.82 * Math.sin(1.15), hx: 0.82, hy: 1.9, hz: 0.07, ry: -sx * 1.15 })
      // lanterns either side
      ext.push(P(BOX, COL.iron, [sx * 2.45, 3.25, zf + 1.12], [0.28, 0.06, 0.28]), P(CONE4, COL.iron, [sx * 2.45, 3.82, zf + 1.12], [0.24, 0.18, 0.24], [0, 0.78, 0]))
      ext.push(G(BOX, '#ffcf80', [sx * 2.45, 3.5, zf + 1.12], [0.2, 0.42, 0.2], [0, 0, 0], 2.6))
    }
    ext.push(P(BOX, '#e6dfd2', [0, 5.15, zf + 0.65], [6.0, 0.55, 1.35]))
    ext.push(P(GABLE, '#ece6da', [0, 5.42, zf + 0.65], [6.4, 1.4, 1.3]))
    ext.push(P(BOX, '#d6cebe', [0, 4.35, zf + 0.08], [3.6, 0.22, WT + 0.4]))
    ext.push(G(BOX, '#ffd9a0', [0, 4.0, zf + 0.02], [3.4, 0.36, 0.05], [0, 0, 0], 1.8))
    ext.push(G(OCTA, '#ffe7a8', [0, 5.95, zf + 1.34], [0.32, 0.32, 0.06], [0, 0, Math.PI / 4], 2.4))
    ext.push(P(BOX, COL.granite[2], [0, 0.09, zf + 0.85], [5.9, 0.18, 1.5]), P(BOX, COL.granite[4], [0, 0.05, zf + 1.85], [4.6, 0.1, 0.5]))
  }
  // the dome: silver, the shutter slid apart beside the slit, ribs, the track ring, the crown ring
  dome.push(P(DOME, COL.domeSilver, [mx, WH, mz], RD))
  for (const side of [-1, 1]) {
    const phi0 = side > 0 ? Math.PI / 2 + SLOT - 0.02 : Math.PI / 2 - SLOT - 0.32
    dome.push(P(new THREE.SphereGeometry(1, 5, 10, phi0, 0.34, 0.1, Math.PI / 2 - 0.16), '#aab2c2', [mx, WH, mz], RD + 0.14))
  }
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * TAU
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < SLOT + 0.45) continue
    dome.push(P(RIB, '#9aa3b2', [mx, WH, mz], RD + 0.04, [0, a - Math.PI / 2, 0]))
  }
  for (const a of [SLOT, -SLOT]) dome.push(P(RAIL, '#4a5060', [mx, WH, mz], RD + 0.05, [0, a - Math.PI / 2, 0]))
  metal.push(P(RING, '#7c8494', [mx, WH + 0.06, mz], [RD + 0.12, RD + 0.12, 3], [Math.PI / 2, 0, 0]))
  dome.push(P(RING, '#7c8494', [mx, WH + RD * Math.cos(HOLE), mz], [RD * Math.sin(HOLE), RD * Math.sin(HOLE), 2.2], [Math.PI / 2, 0, 0]))
  dome.push(G(OCTA, COL.cyan, [mx, WH + RD + 0.9, mz], [0.22, 0.4, 0.22], [0, 0, 0], 2.8))
  dome.push(stick([mx, WH + RD * Math.cos(HOLE) - 0.1, mz], [mx, WH + RD + 0.6, mz], 0.05, '#4a5060'))
  // the inside of the dome, painted night blue with stars
  domeIn.push(P(flipped(DOME), '#262b4a', [mx, WH, mz], RD - 0.08))
  for (let k = 0; k < 46; k++) {
    const th = 0.3 + R() * 1.1, ph = R() * TAU
    if (Math.abs(Math.atan2(Math.sin(ph - Math.PI / 2), Math.cos(ph - Math.PI / 2))) < SLOT + 0.08) continue
    const rr = RD - 0.14
    domeIn.push(G(OCTA, R() < 0.7 ? '#fff2c8' : COL.cyan, [mx - Math.cos(ph) * Math.sin(th) * rr, WH + Math.cos(th) * rr, mz + Math.sin(ph) * Math.sin(th) * rr], 0.05 + R() * 0.06, [R(), R(), R()], 1.8))
  }

  // the great telescope: pier and fork (inside), the tube out toward the slit
  inside.push(P(CYL20, '#d9d4c8', [mx, 0.25, mz], [1.35, 0.5, 1.35]), P(TAPER16, '#efebe3', [mx, 0.5 + 1.8, mz], [1.0, 3.6, 1.0]), P(CYL20, COL.brass, [mx, 0.52, mz], [1.38, 0.06, 1.38]))
  col.push({ kind: 'cyl', x: mx, y: 0.25, z: mz, r: 1.35, hh: 0.25 }, { kind: 'cyl', x: mx, y: 2.3, z: mz, r: 1.0, hh: 1.8 })
  dome.push(P(CYL20, '#9aa3b2', [mx, 4.2, mz], [0.95, 0.22, 0.95]), P(CYL20, COL.brass, [mx, 4.33, mz], [0.98, 0.05, 0.98]))
  for (const sx of [-1, 1]) {
    dome.push(P(BOX, '#f2efe8', [mx + sx * 0.95, 5.05, mz], [0.24, 1.7, 0.6]))
    dome.push(P(CYL12, COL.brass, [mx + sx * 1.1, AXIS_Y, mz], [0.27, 0.3, 0.27], [0, 0, Math.PI / 2]))
  }
  {
    const tube: L = [
      P(CYL20, '#f2efe8', [0, 0.6, 0], [0.62, 9.0, 0.62]),
      ...[-3.3, -1.1, 1.4, 3.9].map((y) => P(CYL20, COL.brass, [0, y, 0], [0.665, 0.16, 0.665])),
      P(CYL20, '#2e3240', [0, 5.25, 0], [0.71, 1.2, 0.71]),
      P(CYL20, COL.brass, [0, 4.62, 0], [0.73, 0.08, 0.73]),
      G(CYL20, '#bfe9ff', [0, 5.78, 0], [0.6, 0.02, 0.6], [0, 0, 0], 1.3),
      P(CYL12, COL.brass, [0, -4.1, 0], [0.34, 0.5, 0.34]),
      P(CYL8, '#2e3240', [0, -4.35, 0.25], [0.08, 0.4, 0.08], [Math.PI / 2, 0, 0]),
      P(CYL12, '#f2efe8', [0.82, 1.7, 0], [0.15, 2.2, 0.15]),
      P(CYL12, '#2e3240', [0.82, 2.85, 0], [0.17, 0.2, 0.17]),
      P(BOX, COL.brass, [0.42, 1.0, 0], [0.62, 0.08, 0.1]),
      P(BOX, COL.brass, [0.42, 2.4, 0], [0.62, 0.08, 0.1]),
      P(CYL12, '#2e3240', [0, 0, 0], [0.12, 2.2, 0.12], [0, 0, Math.PI / 2]),
      P(BOX, '#5a6070', [0, -2.4, -0.68], [0.5, 0.7, 0.2]),
    ]
    dome.push(...placeR(tube, [mx, AXIS_Y, mz], [TILT, 0, 0]))
  }
  // the inner face of the walls: a dado of dark wood, the floor, a rug with a star, the gallery
  inside.push(P(CYL32, '#6b4a34', [mx, FLOOR / 2, mz], [RW - WT / 2, FLOOR, RW - WT / 2]))
  for (let k = 0; k < 6; k++) {
    const dz = -6 + k * 2.4
    inside.push(P(BOX, '#5a3d2a', [mx, FLOOR + 0.002, mz + dz], [2 * Math.sqrt((RW - WT / 2) ** 2 - dz * dz) - 0.3, 0.004, 0.05]))
  }
  inside.push(P(CYL20, '#7a2a3a', [mx, FLOOR + 0.012, mz + 3.7], [2.1, 0.02, 2.1]), P(CYL20, '#2e3466', [mx, FLOOR + 0.024, mz + 3.7], [1.55, 0.02, 1.55]))
  for (let k = 0; k < 4; k++) inside.push(G(BOX, '#ffd27a', [mx, FLOOR + 0.04, mz + 3.7], [2.4, 0.006, 0.07], [0, (k * Math.PI) / 4, 0], 1.5))
  for (let i = 0; i < NSEG; i++) {
    const a = ((i + 0.5) / NSEG) * TAU
    if (isDoor(i)) continue
    inside.push(P(BOX, '#5e4330', onDrum(a, RW - WT / 2 - 0.04, 0.6), [CHORD, 1.2, 0.08], [0, a, 0]))
    inside.push(P(BOX, '#8a6446', onDrum(a, RW - WT / 2 - 0.07, 1.22), [CHORD, 0.08, 0.14], [0, a, 0]))
    // the gallery round the walls at 4.3 m (not over the door)
    if (i >= 2 && i <= NSEG - 3) {
      inside.push(P(BOX, '#7a5838', onDrum(a, RW - 0.95, 4.3), [2 * (RW - 0.95) * Math.tan(Math.PI / NSEG) + 0.03, 0.14, 1.3], [0, a, 0]))
      inside.push(P(BOX, '#5e4330', onDrum(a, RW - 1.58, 5.3), [2 * (RW - 1.58) * Math.tan(Math.PI / NSEG) + 0.03, 0.07, 0.09], [0, a, 0]))
      const b = (i / NSEG) * TAU
      inside.push(stick(onDrum(b, RW - 1.58, 4.36), onDrum(b, RW - 1.58, 5.3), 0.035, '#5e4330', CYL6))
      inside.push(stick(onDrum(b, RW - WT / 2 - 0.05, 3.3), onDrum(b, RW - 1.5, 4.24), 0.05, '#5e4330', CYL6))
      if (i % 3 === 0) {
        // a hanging lamp under the gallery
        inside.push(stick(onDrum(a, RW - 1.4, 4.22), onDrum(a, RW - 1.4, 3.45), 0.012, '#2e3240', CYL6))
        inside.push(G(SPHERE_LO, '#ffd9a0', onDrum(a, RW - 1.4, 3.32), 0.17, [0, 0, 0], 2.2))
        inside.push(P(CONE4, '#2e3240', onDrum(a, RW - 1.4, 3.5), [0.22, 0.12, 0.22]))
      }
    }
  }
  // the spiral stair up to the gallery (back right)
  {
    const sx = mx + Math.sin((120 * Math.PI) / 180) * 5.15, sz = mz + Math.cos((120 * Math.PI) / 180) * 5.15
    inside.push(P(CYL8, '#4a3a30', [sx, 2.25, sz], [0.13, 4.5, 0.13]))
    for (let k = 0; k < 13; k++) {
      const a = 2.2 + k * 0.5
      inside.push(P(BOX, '#8a6446', [sx + Math.sin(a) * 0.62, 0.3 + k * 0.33, sz + Math.cos(a) * 0.62], [0.42, 0.07, 1.15], [0, a + Math.PI / 2, 0]))
      inside.push(stick([sx + Math.sin(a) * 1.15, 0.3 + k * 0.33, sz + Math.cos(a) * 1.15], [sx + Math.sin(a) * 1.15, 1.25 + k * 0.33, sz + Math.cos(a) * 1.15], 0.02, '#2e3240', CYL6))
    }
    col.push({ kind: 'cyl', x: sx, y: 1.2, z: sz, r: 1.2, hh: 1.2 })
  }
  // the astronomer's desk and chair (left wall)
  {
    const f = new F(mx - 5.0, mz - 1.6, Math.PI / 2)
    const desk: L = [
      P(BOX, '#8a6446', [0, 0.8, 0], [2.0, 0.07, 0.9]),
      ...([[-0.92, -0.38], [0.92, -0.38], [-0.92, 0.38], [0.92, 0.38]] as [number, number][]).map(([x, z]) => P(BOX, '#5e4330', [x, 0.4, z], [0.07, 0.8, 0.07])),
      P(BOX, '#5e4330', [-0.6, 0.45, -0.05], [0.65, 0.6, 0.75]),
      ...[0.25, 0.55].map((y) => P(BOX, COL.brass, [-0.6, y, 0.33], [0.18, 0.03, 0.03])),
      P(BOX, '#efe3c4', [0.3, 0.845, 0.05], [0.5, 0.012, 0.36], [0, 0.2, 0]),
      P(BOX, '#1d2a4a', [-0.25, 0.845, 0.1], [0.62, 0.012, 0.5], [0, -0.12, 0]),
      P(BOX, '#efe3c4', [0.62, 0.86, -0.18], [0.32, 0.04, 0.24], [0, 0.4, 0]),
      P(BOX, '#7a2a3a', [0.62, 0.885, -0.18], [0.34, 0.012, 0.26], [0, 0.4, 0]),
      P(CYL8, '#1e1e26', [-0.75, 0.87, -0.25], [0.05, 0.08, 0.05]),
      P(CYL8, COL.brass, [0.85, 0.84, -0.3], [0.1, 0.04, 0.1]),
      stick([0.85, 0.85, -0.3], [0.8, 1.25, -0.25], 0.015, COL.brass, CYL6),
      P(CONE4, '#2e5a3a', [0.78, 1.28, -0.2], [0.13, 0.12, 0.13]),
      G(SPHERE_LO, '#ffd9a0', [0.78, 1.2, -0.2], 0.06, [0, 0, 0], 2.4),
    ]
    for (let k = 0; k < 9; k++) desk.push(G(OCTA, '#fff2c8', [-0.25 + (R() - 0.5) * 0.5, 0.855, 0.1 + (R() - 0.5) * 0.38], [0.025, 0.004, 0.025], [0, 0, 0], 2))
    inside.push(...f.put(desk))
    f.box(col, 0, 0.45, 0, 1.0, 0.45, 0.45)
    const chair: L = [
      P(BOX, '#a8443a', [0, 0.47, 0], [0.5, 0.06, 0.5]),
      P(BOX, '#7a3a30', [0, 0.82, -0.23], [0.5, 0.65, 0.06]),
      ...([[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] as [number, number][]).map(([x, z]) => P(BOX, '#5e4330', [x, 0.22, z], [0.05, 0.44, 0.05])),
    ]
    inside.push(...place(chair, [mx - 4.05, 0, mz - 1.3], -Math.PI / 2 + 0.35))
    col.push({ kind: 'box', x: mx - 4.05, y: 0.3, z: mz - 1.3, hx: 0.28, hy: 0.3, hz: 0.28 })
  }
  // the plan chest (back right): its deep top drawer pulled right out on steel runners, propped on folding legs,
  // a chart and maps spread in it; rolled maps on the chest's top
  {
    const f = new F(CABINET[0], CABINET[1], 0)
    const dz = DRAWER[1] - CABINET[1]
    const cab: L = [P(BOX, '#8a6446', [0, 0.5, 0], [1.6, 1.0, 1.3]), P(BOX, '#5e4330', [0, 1.025, 0], [1.7, 0.05, 1.36])]
    // the closed drawers below, and the dark slot the top one came out of
    for (const y of [0.14, 0.32, 0.5]) cab.push(P(BOX, '#6e4e36', [0, y, 0.665], [1.4, 0.15, 0.03]), P(BOX, COL.brass, [0, y, 0.69], [0.28, 0.035, 0.03]))
    cab.push(P(BOX, '#2a1d14', [0, 0.72, 0.652], [1.44, 0.17, 0.01]))
    // the drawer: a shallow tray whose sides and front all stop under the maps' height
    cab.push(P(BOX, '#8a6446', [0, 0.81, dz], [1.4, 0.03, 1.2]))
    for (const sx of [1, -1]) cab.push(P(BOX, '#7a5838', [sx * 0.685, 0.825, dz], [0.03, 0.07, 1.2]))
    cab.push(P(BOX, '#7a5838', [0, 0.825, dz - 0.585], [1.4, 0.07, 0.03]))
    cab.push(P(BOX, '#6e4e36', [0, 0.78, dz + 0.615], [1.44, 0.16, 0.035]), P(BOX, COL.brass, [0, 0.76, dz + 0.645], [0.28, 0.035, 0.03]))
    // runners from inside the chest to the drawer's sides, and two folding legs under its front
    for (const sx of [1, -1]) {
      cab.push(P(BOX, COL.steelDk, [sx * 0.655, 0.775, (0.3 + dz - 0.2) / 2], [0.025, 0.03, dz - 0.5]))
      cab.push(stick([sx * 0.6, 0, dz + 0.45], [sx * 0.6, 0.79, dz + 0.5], 0.022, '#5e4330', CYL6))
    }
    cab.push(stick([-0.6, 0.3, dz + 0.46], [0.6, 0.3, dz + 0.46], 0.015, '#5e4330', CYL6))
    // the maps: a big sheet, a navy star chart, a smaller sheet curling at the corner
    cab.push(P(BOX, '#efe3c4', [0, 0.849, dz], [1.28, 0.006, 1.08], [0, 0.03, 0]), P(BOX, '#1d2a4a', [0.28, 0.854, dz - 0.12], [0.62, 0.005, 0.52], [0, -0.15, 0]))
    cab.push(P(BOX, '#e4d6b2', [-0.38, 0.856, dz + 0.26], [0.42, 0.004, 0.34], [0, 0.4, 0]))
    for (const [x, y, z, r] of [[-0.3, 1.11, -0.32, 0.12], [0.15, 1.11, -0.05, -0.08], [-0.05, 1.21, -0.19, 0.05]] as [number, number, number, number][]) {
      cab.push(P(CYL8, '#efe3c4', [x, y, z], [0.06, 0.8, 0.06], [0, r, Math.PI / 2]))
    }
    inside.push(...f.put(cab))
    inside.push(...f.put([G(OCTA, '#fff2c8', [0.32, 0.858, dz - 0.18], [0.02, 0.003, 0.02], [0, 0, 0], 2), G(OCTA, '#fff2c8', [0.14, 0.858, dz - 0.02], [0.016, 0.003, 0.016], [0, 0, 0], 2), G(OCTA, COL.cyan, [0.44, 0.858, dz - 0.04], [0.018, 0.003, 0.018], [0, 0, 0], 2)]))
    // colliders: the chest to its top, the drawer only up to 0.82 m (under the maps)
    f.box(col, 0, 0.525, 0, 0.82, 0.525, 0.68)
    f.box(col, 0, 0.41, dz, 0.72, 0.41, 0.62)
  }
  // bookshelves round the back wall
  {
    const BOOK = ['#7a2a3a', '#2e4a7a', '#3a6a4a', '#8a6a2a', '#5a3a6a', '#a8443a', '#2e3466', '#6a5a3a']
    for (const deg of [174, 192, 210, 228]) {
      const a = (deg * Math.PI) / 180
      const shelf: L = [
        P(BOX, '#5e4330', [-0.78, 1.35, 0], [0.06, 2.7, 0.42]),
        P(BOX, '#5e4330', [0.78, 1.35, 0], [0.06, 2.7, 0.42]),
        P(BOX, '#5e4330', [0, 2.72, 0], [1.66, 0.06, 0.46]),
        P(BOX, '#4a3424', [0, 1.35, -0.19], [1.56, 2.7, 0.04]),
      ]
      for (let s = 0; s < 5; s++) {
        const y = 0.1 + s * 0.6
        shelf.push(P(BOX, '#6e4e36', [0, y, 0], [1.56, 0.04, 0.4]))
        let x = -0.74
        while (x < 0.7) {
          const w = 0.06 + R() * 0.1, h = 0.32 + R() * 0.18
          if (R() < 0.12) {
            x += w + 0.05
            continue
          }
          shelf.push(P(BOX, BOOK[Math.floor(R() * BOOK.length)], [Math.min(0.74 - w / 2, x + w / 2), y + 0.02 + h / 2, 0.02], [w, h, 0.3]))
          x += w + 0.008
        }
      }
      inside.push(...place(shelf, onDrum(a, RW - WT / 2 - 0.3, 0), a + Math.PI))
      const [x, , z] = onDrum(a, RW - WT / 2 - 0.3, 0)
      col.push({ kind: 'box', x, y: 1.35, z, hx: 0.82, hy: 1.35, hz: 0.24, ry: a + Math.PI })
    }
  }
  // a globe, a chalkboard, a star chart, crates, the observing ladder at the eyepiece, a stool and table
  {
    const gx = mx - 3.3, gz = mz + 3.5
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094
      inside.push(stick([gx + Math.sin(a) * 0.45, 0.02, gz + Math.cos(a) * 0.45], [gx, 0.7, gz], 0.025, '#5e4330', CYL6))
    }
    inside.push(P(SPHERE, '#3a6a9a', [gx, 1.15, gz], 0.45), P(RING, COL.brass, [gx, 1.15, gz], [0.5, 0.5, 0.6], [0.4, 0, 0]))
    for (let k = 0; k < 5; k++) {
      const th = 0.6 + R() * 1.6, ph = R() * TAU
      inside.push(P(ICO0, R() < 0.5 ? '#6a8a4a' : '#c9b27a', [gx + Math.cos(ph) * Math.sin(th) * 0.43, 1.15 + Math.cos(th) * 0.43, gz + Math.sin(ph) * Math.sin(th) * 0.43], [0.14, 0.1, 0.14], [R(), R(), R()]))
    }
    col.push({ kind: 'cyl', x: gx, y: 0.8, z: gz, r: 0.5, hh: 0.8 })
    // chalkboard on the right wall, star chart on the left
    const cb = (75 * Math.PI) / 180
    inside.push(...place([P(BOX, '#5e4330', [0, 2.3, 0], [2.3, 1.4, 0.06]), P(BOX, '#2f4a3e', [0, 2.3, 0.04], [2.1, 1.2, 0.03]), P(BOX, '#5e4330', [0, 1.62, 0.1], [2.1, 0.05, 0.14])], onDrum(cb, RW - WT / 2 - 0.06, 0), cb + Math.PI))
    for (let k = 0; k < 9; k++) {
      const lx = -0.85 + R() * 1.7, ly = 1.85 + R() * 0.9
      inside.push(...place([P(BOX, '#e8ecf2', [lx, ly, 0.06], [0.15 + R() * 0.35, 0.025, 0.01], [0, 0, (R() - 0.5) * 0.9])], onDrum(cb, RW - WT / 2 - 0.06, 0), cb + Math.PI))
    }
    inside.push(...place([P(RING, '#5e4330', [0, 0, 0], [1.0, 1.0, 1.0]), G(CYL20, '#1d2a4a', [0, 0, 0], [0.95, 0.02, 0.95], [Math.PI / 2, 0, 0], 0.6)], onDrum(-cb, RW - WT / 2 - 0.05, 2.5), -cb + Math.PI))
    for (let k = 0; k < 16; k++) {
      const rr = Math.sqrt(R()) * 0.85, a = R() * TAU
      inside.push(...place([G(OCTA, '#fff2c8', [Math.cos(a) * rr, Math.sin(a) * rr, 0.03], 0.035 + R() * 0.03, [0, 0, a], 2.4)], onDrum(-cb, RW - WT / 2 - 0.05, 2.5), -cb + Math.PI))
    }
    for (const [x, z, s, r] of [[3.4, 4.4, 0.8, 0.2], [4.2, 3.9, 0.65, -0.3], [3.75, 4.2, 0.55, 0.6]] as [number, number, number, number][]) {
      const y = x === 3.75 ? 0.8 + s / 2 : s / 2
      inside.push(P(BOX, '#9a7452', [mx + x, y, mz + z], s, [0, r, 0]), P(BOX, '#6e4e36', [mx + x, y, mz + z], [s + 0.02, 0.06, s + 0.02], [0, r, 0]))
    }
    col.push({ kind: 'box', x: mx + 3.8, y: 0.45, z: mz + 4.2, hx: 0.75, hy: 0.45, hz: 0.6 })
    // the observing ladder beside the eyepiece (which hangs ~3 m up at the back)
    const lad: L = []
    for (const sx of [-0.32, 0.32]) lad.push(stick([sx, 0, 0.6], [sx, LADDER.top, -0.1], 0.04, '#8a6446', CYL6), stick([sx, 0, -0.6], [sx, LADDER.top, -0.15], 0.04, '#8a6446', CYL6))
    for (let k = 1; k < 6; k++) lad.push(P(BOX, '#6e4e36', [0, k * 0.35, 0.6 - k * 0.117], [0.64, 0.05, 0.16]))
    lad.push(P(BOX, '#6e4e36', [0, LADDER.top, -0.12], [0.7, 0.07, 0.45]))
    inside.push(...place(lad, [LADDER.x, 0, LADDER.z], LADDER.yaw))
    col.push({ kind: 'box', x: LADDER.x, y: 1.0, z: LADDER.z, hx: 0.4, hy: 1.0, hz: 0.65, ry: LADDER.yaw })
    // a little table with a brass orrery, and a stool
    const tb: L = [P(CYL12, '#8a6446', [0, 0.72, 0], [0.42, 0.05, 0.42]), P(CYL8, '#5e4330', [0, 0.36, 0], [0.05, 0.72, 0.05]), P(CYL12, '#5e4330', [0, 0.03, 0], [0.26, 0.06, 0.26])]
    tb.push(P(CYL8, COL.brass, [0, 0.9, 0], [0.025, 0.3, 0.025]), G(SPHERE_LO, '#ffcf6a', [0, 1.06, 0], 0.07, [0, 0, 0], 2.4))
    for (const [rr, c, s] of [[0.18, '#9a8a7a', 0.025], [0.28, '#3a6a9a', 0.035], [0.37, '#b0503c', 0.03]] as [number, string, number][]) {
      tb.push(P(RING, COL.brass, [0, 1.0, 0], [rr, rr, 0.4], [Math.PI / 2, 0, 0]), P(SPHERE_LO, c, [rr * 0.7, 1.0, rr * 0.7], s))
    }
    inside.push(...place(tb, [mx - 4.4, 0, mz + 1.4], 0))
    inside.push(...place([P(CYL12, '#7a2a3a', [0, 0.48, 0], [0.22, 0.08, 0.22]), ...[0, 2.09, 4.19].map((a) => stick([Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2], [Math.sin(a) * 0.1, 0.45, Math.cos(a) * 0.1], 0.02, '#5e4330', CYL6))], [mx - 1.2, 0, mz - 3.2], 0))
    col.push({ kind: 'cyl', x: mx - 4.4, y: 0.4, z: mz + 1.4, r: 0.45, hh: 0.4 })
  }

  // =========================================================================================================
  // THE ANNEX (two storeys, slate roof) AND ITS GLAZED WALKWAY TO THE DRUM
  // =========================================================================================================
  {
    const f = new F(ANNEX.x, ANNEX.z, ANNEX.yaw)
    const W = 12, Dp = 7, EAVE = 6.25, PITCH = Math.atan2(2.6, Dp / 2)
    const an: L = [
      P(BOX, COL.granite[2], [0, 0.35, 0], [W + 0.4, 0.7, Dp + 0.4]),
      P(BOX, '#e9e2d4', [0, 0.7 + (EAVE - 0.7) / 2, 0], [W, EAVE - 0.7, Dp]),
      P(BOX, '#d6cebe', [0, 3.35, 0], [W + 0.12, 0.2, Dp + 0.12]),
      P(BOX, '#d6cebe', [0, EAVE - 0.1, 0], [W + 0.3, 0.25, Dp + 0.3]),
    ]
    // roof slabs (snow gathers on them) and the gable walls
    const slope = Math.hypot(2.6, Dp / 2) + 0.55
    for (const s of [1, -1]) {
      an.push(P(BOX, '#4f4d63', [0, EAVE + 1.3 - 0.06 + Math.cos(PITCH) * 0.12, s * (Dp / 4 + 0.18) + s * Math.sin(PITCH) * 0.12], [W + 0.8, 0.24, slope], [s * PITCH, 0, 0]))
      an.push(P(GABLE, '#e9e2d4', [s * (W / 2 - 0.12), EAVE, 0], [Dp, 2.6, 0.24], [0, Math.PI / 2, 0]))
    }
    an.push(P(BOX, '#3e3c50', [0, EAVE + 2.62, 0], [W + 0.85, 0.16, 0.3]))
    // quoins
    for (const [qx, qz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) {
      for (let k = 0; k < 8; k++) {
        const big = k % 2 === 0
        an.push(P(BOX, COL.granite[(k + 1) % 5], [qx * (W / 2 + 0.02) - qx * (big ? 0.35 : 0.2), 1.0 + k * 0.68, qz * (Dp / 2 + 0.02) - qz * (big ? 0.2 : 0.35)], [big ? 0.75 : 0.45, 0.6, big ? 0.45 : 0.75]))
      }
    }
    // windows: front (+Z) and back, two floors; the blue door with a fanlight, a canopy and a lamp
    const win = (lx: number, y: number, lz: number, yaw: number) => {
      const o: L = [
        G(BOX, '#ffd38a', [0, 0, 0.02], [1.0, 1.45, 0.05], [0, 0, 0], 1.7),
        P(BOX, '#f2efe8', [0, -0.8, 0.08], [1.3, 0.12, 0.22]),
        P(BOX, '#f2efe8', [0, 0.8, 0.06], [1.24, 0.14, 0.14]),
        P(BOX, '#f2efe8', [-0.56, 0, 0.06], [0.1, 1.5, 0.1]),
        P(BOX, '#f2efe8', [0.56, 0, 0.06], [0.1, 1.5, 0.1]),
        P(BOX, '#f2efe8', [0, 0, 0.05], [0.05, 1.45, 0.05]),
        P(BOX, '#f2efe8', [0, 0.18, 0.05], [1.0, 0.05, 0.05]),
      ]
      return place(o, [lx, y, lz], yaw)
    }
    for (const lx of [-0.4, 2.2, 4.6]) an.push(...win(lx, 2.0, Dp / 2, 0))
    for (const lx of [-4.6, -2.0, 0.6, 3.2]) an.push(...win(lx, 4.9, Dp / 2, 0))
    for (const lx of [-4.4, -1.4, 1.6, 4.4]) an.push(...win(lx, 4.9, -Dp / 2, Math.PI))
    for (const lx of [-4.4, 1.6]) an.push(...win(lx, 2.0, -Dp / 2, Math.PI))
    an.push(...win(-W / 2, 4.9, 0.8, -Math.PI / 2), ...win(W / 2, 4.9, -0.8, Math.PI / 2))
    an.push(
      P(BOX, COL.doorBlue, [-3.6, 0.7 + 1.2, Dp / 2 + 0.03], [1.3, 2.4, 0.1]),
      P(BOX, '#f2efe8', [-3.6, 0.7 + 1.25, Dp / 2 + 0.06], [1.6, 2.55, 0.06]),
      G(BOX, '#ffd38a', [-3.6, 3.25, Dp / 2 + 0.05], [1.2, 0.35, 0.05], [0, 0, 0], 1.8),
      P(BOX, COL.brass, [-3.2, 1.9, Dp / 2 + 0.1], [0.06, 0.06, 0.06]),
      P(BOX, '#4f4d63', [-3.6, 3.65, Dp / 2 + 0.55], [2.2, 0.12, 1.1], [0.15, 0, 0]),
      stick([-4.55, 3.0, Dp / 2 + 0.02], [-4.55, 3.55, Dp / 2 + 1.0], 0.04, COL.iron),
      stick([-2.65, 3.0, Dp / 2 + 0.02], [-2.65, 3.55, Dp / 2 + 1.0], 0.04, COL.iron),
      P(BOX, COL.iron, [-2.3, 2.6, Dp / 2 + 0.25], [0.25, 0.05, 0.25]),
      G(BOX, '#ffcf80', [-2.3, 2.38, Dp / 2 + 0.25], [0.18, 0.36, 0.18], [0, 0, 0], 2.6),
      ...[0, 1].map((k) => P(BOX, COL.granite[k + 1], [-3.6, 0.12 + k * 0.24, Dp / 2 + 0.85 - k * 0.32], [2.0 - k * 0.3, 0.24, 0.7])),
    )
    // chimney (smoke rises from it) and a weather vane on the ridge
    an.push(P(BOX, COL.granite[3], [3.6, EAVE + 2.3, -1.0], [0.95, 3.2, 0.95]), P(BOX, COL.granite[1], [3.6, EAVE + 3.95, -1.0], [1.15, 0.16, 1.15]))
    for (const ox of [-0.22, 0.22]) an.push(P(CYL8, '#b0603c', [3.6 + ox, EAVE + 4.2, -1.0], [0.14, 0.4, 0.14]))
    an.push(stick([-3.5, EAVE + 2.6, 0], [-3.5, EAVE + 4.1, 0], 0.035, COL.iron), P(BOX, COL.iron, [-3.5, EAVE + 3.9, 0], [0.9, 0.04, 0.05]), P(CONE4, COL.iron, [-3.0, EAVE + 3.9, 0], [0.12, 0.25, 0.12], [0, 0, -Math.PI / 2]), P(BOX, COL.iron, [-3.95, EAVE + 3.9, 0], [0.04, 0.25, 0.25]))
    an.push(P(OCTA, COL.brass, [-3.5, EAVE + 4.18, 0], 0.08))
    ext.push(...f.put(an))
    const [sx, sz] = f.p(3.6, -1.0)
    SMOKE[0] = sx
    SMOKE[1] = EAVE + 4.45
    SMOKE[2] = sz
    f.box(col, 0, 3.2, 0, W / 2 + 0.2, 3.2, Dp / 2 + 0.2)
    // snow drifted against its back wall, a woodpile by the door
    ext.push(...f.put([P(SPHERE_LO, COL.snow, [-2, 0, -Dp / 2 - 0.5], [3.2, 0.9, 1.2]), P(SPHERE_LO, COL.snow, [3.4, 0, -Dp / 2 - 0.4], [2.4, 0.7, 1.0])]))
    const logs: L = []
    for (let k = 0; k < 9; k++) logs.push(P(CYL8, k % 2 ? '#8a6446' : '#6e4e36', [-(k % 3) * 0.32, 0.15 + Math.floor(k / 3) * 0.28, 0], [0.14, 1.2, 0.14], [Math.PI / 2, 0, 0]))
    logs.push(P(BOX, COL.snow, [-0.32, 0.98, 0], [1.0, 0.12, 1.25]))
    ext.push(...f.put(place(logs, [-5.4, 0.7, Dp / 2 + 0.75], 0)))
    // the glazed walkway from the annex's right end to the drum
    const [ax, az] = f.p(W / 2, -0.4)
    const dxm = mx - ax, dzm = mz - az, dl = Math.hypot(dxm, dzm)
    const bx = mx - (dxm / dl) * (RW + 0.2), bz = mz - (dzm / dl) * (RW + 0.2)
    const len = Math.hypot(bx - ax, bz - az) + 0.3
    const wy = Math.atan2(bx - ax, bz - az)
    const wf = new F((ax + bx) / 2, (az + bz) / 2, wy)
    const walk: L = [
      P(BOX, COL.granite[2], [0, 0.3, 0], [3.4, 0.6, len]),
      P(BOX, '#e9e2d4', [0, 0.6 + 1.5, 0], [3.0, 3.0, len]),
      P(BOX, '#d6cebe', [0, 3.72, 0], [3.5, 0.26, len + 0.2]),
    ]
    const nw = Math.max(2, Math.floor(len / 1.7))
    for (let k = 0; k < nw; k++) {
      const lz = -len / 2 + (k + 0.5) * (len / nw)
      for (const s of [-1, 1]) {
        walk.push(G(BOX, '#ffd9a0', [s * 1.52, 2.2, lz], [0.04, 1.6, len / nw - 0.4], [0, 0, 0], 1.5))
        walk.push(P(BOX, '#f2efe8', [s * 1.55, 2.2, lz + len / nw / 2 - 0.1], [0.08, 1.7, 0.16]))
      }
    }
    ext.push(...wf.put(walk))
    wf.box(col, 0, 1.9, 0, 1.7, 1.9, len / 2)
  }

  // =========================================================================================================
  // THE PLANETARIUM: an indigo drum and dome studded with gold stars, a little portico toward the plaza
  // =========================================================================================================
  let planetText: { pos: V3; rotY: number }
  {
    const f = new F(PLANET.x, PLANET.z, PLANET.yaw)
    const pr = PLANET.r
    const pl: L = [
      P(CYL24, COL.granite[2], [0, 0.3, 0], [pr + 0.3, 0.6, pr + 0.3]),
      P(CYL24, '#3b3a6b', [0, 0.6 + 1.35, 0], [pr, 2.7, pr]),
      P(CYL24, '#e9e2d4', [0, 3.42, 0], [pr + 0.25, 0.36, pr + 0.25]),
      P(CYL24, '#d6cebe', [0, 0.72, 0], [pr + 0.08, 0.14, pr + 0.08]),
      P(HEMI32, '#2b3163', [0, 3.55, 0], [pr - 0.05, pr - 0.05, pr - 0.05]),
      P(CYL8, COL.brass, [0, 3.55 + pr - 0.15, 0], [0.35, 0.5, 0.35]),
      P(CONE4, COL.brass, [0, 3.55 + pr + 0.35, 0], [0.2, 0.5, 0.2]),
      G(OCTA, '#ffd27a', [0, 3.55 + pr + 0.85, 0], [0.26, 0.4, 0.26], [0, 0, 0], 2.8),
    ]
    // gold stars on the dome (the lower band, below where the snow lies) and constellations on the drum
    for (let k = 0; k < 44; k++) {
      const el = 0.08 + R() * 0.62, az = R() * TAU
      const rr = pr - 0.02
      pl.push(G(OCTA, R() < 0.8 ? '#ffd27a' : '#fff2c8', [Math.sin(az) * Math.cos(el) * rr, 3.55 + Math.sin(el) * rr, Math.cos(az) * Math.cos(el) * rr], 0.08 + R() * 0.1, [R(), R(), R()], 2.4))
    }
    const constel = (stars: [number, number][], links: [number, number][]) => {
      const pts = stars.map(([a, y]): V3 => [Math.sin(a) * (pr + 0.03), y, Math.cos(a) * (pr + 0.03)])
      for (const p of pts) pl.push(G(OCTA, '#fff2c8', p, 0.11, [0, 0, 0], 2.8))
      for (const [i, j] of links) pl.push({ ...stick(pts[i], pts[j], 0.018, '#9fd8ff', CYL6), glow: true, intensity: 1.6 })
    }
    // the Plough (left of the door) and Orion (right)
    constel([[-0.55, 2.6], [-0.66, 2.75], [-0.77, 2.7], [-0.88, 2.5], [-0.9, 1.95], [-1.05, 1.85], [-1.1, 2.35]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]])
    constel([[0.6, 2.85], [0.86, 2.75], [0.7, 2.05], [0.75, 2.0], [0.8, 1.95], [0.58, 1.3], [0.9, 1.25]], [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6]])
    // the portico
    pl.push(
      P(BOX, '#1d2a4a', [0, 0.6 + 1.25, pr + 0.05], [1.7, 2.5, 0.16]),
      P(BOX, '#e9e2d4', [0, 0.6 + 1.3, pr + 0.1], [2.1, 2.7, 0.08]),
      P(BOX, COL.brass, [0.5, 1.85, pr + 0.16], [0.06, 0.3, 0.05]),
      G(BOX, '#ffd9a0', [0, 3.0, pr + 0.12], [1.5, 0.3, 0.04], [0, 0, 0], 1.6),
      ...[-1, 1].map((s) => P(CYL12, '#efe9de', [s * 1.45, 1.75, pr + 0.75], [0.2, 3.1, 0.2])),
      P(BOX, '#e6dfd2', [0, 3.38, pr + 0.7], [3.4, 0.3, 1.2]),
      P(GABLE, '#ece6da', [0, 3.53, pr + 0.7], [3.6, 0.9, 1.15]),
      ...[0, 1].map((k) => P(BOX, COL.granite[k + 2], [0, 0.12 + k * 0.24, pr + 1.5 - k * 0.35], [2.6 - k * 0.3, 0.24, 0.8])),
    )
    for (const s of [-1, 1]) pl.push(P(BOX, COL.iron, [s * 1.45, 2.55, pr + 1.05], [0.22, 0.05, 0.22]), G(BOX, COL.lamp, [s * 1.45, 2.35, pr + 1.05], [0.16, 0.32, 0.16], [0, 0, 0], 2.6))
    ext.push(...f.put(pl))
    col.push({ kind: 'cyl', x: PLANET.x, y: 1.8, z: PLANET.z, r: pr + 0.3, hh: 1.8 }, { kind: 'ball', x: PLANET.x, y: 3.55, z: PLANET.z, r: pr })
    for (const s of [-1, 1]) {
      const [x, z] = f.p(s * 1.45, pr + 0.75)
      col.push({ kind: 'cyl', x, y: 1.6, z, r: 0.28, hh: 1.6 })
    }
    const [tx, tz] = f.p(0, pr + 1.33)
    planetText = { pos: [tx, 3.38, tz], rotY: PLANET.yaw }
    // snow drifted round its back
    ext.push(...f.put([P(SPHERE_LO, COL.snow, [-3.5, 0, -pr - 0.6], [3.4, 1.0, 1.4], [0, 0.5, 0]), P(SPHERE_LO, COL.snow, [3.2, 0, -pr - 0.4], [2.6, 0.8, 1.2], [0, -0.6, 0])]))
  }

  // =========================================================================================================
  // THE TELESCOPE DECK (front right): a raised timber deck with telescopes, a bench, a lectern, a lantern
  // =========================================================================================================
  {
    const f = new F(DECK.x, DECK.z, DECK.yaw)
    const hf = DECK.half, H = DECK.h
    const dk: L = []
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) dk.push(P(BOX, COL.granite[2], [x * (hf - 0.4), (H - 0.12) / 2, z * (hf - 0.4)], [0.8, H - 0.12, 0.8]))
    for (const z of [-hf + 0.4, 0, hf - 0.4]) dk.push(P(BOX, '#5e4330', [0, H - 0.3, z], [hf * 2, 0.3, 0.28]))
    for (let k = 0; k < 8; k++) dk.push(P(BOX, k % 2 ? '#9a7452' : '#8a6446', [-hf + 0.5 + k * ((hf * 2 - 1) / 7), H - 0.06, 0], [(hf * 2) / 8 + 0.02, 0.12, hf * 2]))
    // railing on the back and both sides
    const rail = (ax: number, az: number, bx: number, bz: number) => {
      const n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 1.35))
      for (let k = 0; k <= n; k++) {
        const t = k / n
        dk.push(P(CYL6, '#5e4330', [ax + (bx - ax) * t, H + 0.55, az + (bz - az) * t], [0.06, 1.1, 0.06]))
      }
      dk.push(stick([ax, H + 1.08, az], [bx, H + 1.08, bz], 0.1, '#8a6446', BOX), stick([ax, H + 0.55, az], [bx, H + 0.55, bz], 0.06, '#8a6446', BOX))
    }
    rail(-hf + 0.1, -hf + 0.1, hf - 0.1, -hf + 0.1)
    rail(-hf + 0.1, -hf + 0.1, -hf + 0.1, hf - 0.1)
    rail(hf - 0.1, -hf + 0.1, hf - 0.1, hf - 0.1)
    rail(-hf + 0.1, hf - 0.1, -1.7, hf - 0.1)
    rail(1.7, hf - 0.1, hf - 0.1, hf - 0.1)
    // steps down to the plaza (local +Z)
    for (let k = 0; k < 3; k++) {
      const top = H - (k + 1) * (H / 3)
      if (top <= 0.02) continue
      dk.push(P(BOX, COL.granite[(k + 1) % 5], [0, top / 2, hf + 0.25 + k * 0.45], [3.2, top, 0.5]))
    }
    // on the deck: a big refractor on a pier, a small telescope, a bench, a lectern, a lantern
    const refr: L = [
      P(CYL12, '#efebe3', [0, 0.65, 0], [0.32, 1.3, 0.32]),
      P(BOX, '#9aa3b2', [0, 1.38, 0], [0.5, 0.16, 0.5]),
      ...placeR([P(CYL12, '#f2efe8', [0, 0.4, 0], [0.26, 3.3, 0.26]), ...[-0.9, 0.6, 1.7].map((y) => P(CYL12, COL.brass, [0, y, 0], [0.285, 0.1, 0.285])), P(CYL12, '#2e3240', [0, 2.15, 0], [0.3, 0.5, 0.3]), P(CYL8, COL.brass, [0, -1.35, 0], [0.12, 0.3, 0.12])], [0, 1.6, 0], [0.75, 0, 0]),
    ]
    dk.push(...place(refr, [-1.4, H, -1.6], 2.4))
    dk.push(...place(telescopeParts(), [1.9, H, -1.9], 0.9))
    dk.push(...place(benchParts(), [1.8, H, 2.2], Math.PI + 0.3))
    dk.push(...place(lecternParts(31), [-2.5, H, 1.9], 0.7))
    dk.push(...place(lampParts(), [hf - 0.45, H, -hf + 0.45], 0))
    ext.push(...f.put(dk))
    f.box(col, 0, H / 2, 0, hf, H / 2, hf)
    for (let k = 0; k < 2; k++) {
      const top = H - (k + 1) * (H / 3)
      f.box(col, 0, top / 2, hf + 0.25 + k * 0.45, 1.6, top / 2, 0.25)
    }
    f.box(col, 0, H + 0.6, -hf + 0.1, hf, 0.6, 0.08)
    f.box(col, -hf + 0.1, H + 0.6, 0, 0.08, 0.6, hf)
    f.box(col, hf - 0.1, H + 0.6, 0, 0.08, 0.6, hf)
    f.box(col, -(hf + 1.7) / 2, H + 0.6, hf - 0.1, (hf - 1.7) / 2, 0.6, 0.08)
    f.box(col, (hf + 1.7) / 2, H + 0.6, hf - 0.1, (hf - 1.7) / 2, 0.6, 0.08)
    {
      const [x, z] = f.p(hf - 0.45, -hf + 0.45)
      col.push({ kind: 'cyl', x, y: H + 1.7, z, r: 0.16, hh: 1.7 })
    }
    {
      const [x, z] = f.p(-1.4, -1.6)
      col.push({ kind: 'cyl', x, y: H + 0.7, z, r: 0.4, hh: 0.7 })
    }
    f.box(col, 1.8, H + 0.45, 2.2, 1.0, 0.45, 0.35, 0.3)
  }

  // =========================================================================================================
  // THE STAR PLAZA: concentric star tiles, an indigo band set with glowing stars, a compass rose and a brass
  // meridian line, a granite kerb; flagstone walks to every door
  // =========================================================================================================
  const [px, pz] = PLAZA
  const inDrum = (x: number, z: number, pad: number) => Math.hypot(x - mx, z - mz) < RW + pad
  for (let k = 0; k < 7; k++) {
    const rm = 3.4 + k * 1.2 + 0.58
    const n = Math.max(10, Math.round((TAU * rm) / 1.4))
    for (let j = 0; j < n; j++) {
      const a = ((j + 0.5) / n) * TAU + k * 0.37
      const x = px + Math.sin(a) * rm, z = pz + Math.cos(a) * rm
      if (inDrum(x, z, 0.9) || (Math.abs(x) < 3.4 && z < mz + RW + 2.3)) continue
      const band = k === 4
      const c = band ? '#3b3a6b' : TILE_COLS[(j * 7 + k * 3 + Math.floor(R() * 2)) % TILE_COLS.length]
      pave.push(P(BOX, c, [x, 0.04, z], [((TAU * rm) / n) * 0.93, 0.08, 1.12], [0, a, 0]))
      if (band && j % 2 === 0) pave.push(G(OCTA, j % 4 ? COL.cyan : '#ffd27a', [x, 0.09, z], [0.2, 0.012, 0.2], [0, a, 0], 1.8))
      if (!band && R() < 0.06) pave.push(G(OCTA, '#fff2c8', [x + (R() - 0.5) * 0.4, 0.085, z + (R() - 0.5) * 0.4], [0.09, 0.01, 0.09], [0, R() * 3, 0], 1.6))
    }
  }
  {
    const n = 64
    for (let j = 0; j < n; j++) {
      const a = ((j + 0.5) / n) * TAU
      const x = px + Math.sin(a) * PLAZA_R, z = pz + Math.cos(a) * PLAZA_R
      if (inDrum(x, z, 0.5)) continue
      pave.push(P(BOX, COL.granite[j % 5], [x, 0.07, z], [(TAU * PLAZA_R) / n + 0.04, 0.14, 0.38], [0, a, 0]))
    }
  }
  // the compass rose round the orrery and the meridian line through it
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4
    const main = k % 2 === 0
    const L0 = main ? 1.75 : 1.2
    pave.push(P(OCTA, main ? COL.brass : '#3b3a6b', [px + Math.sin(a) * (1.75 + L0 / 2), 0.05, pz + Math.cos(a) * (1.75 + L0 / 2)], [main ? 0.32 : 0.24, 0.05, L0 / 2 + 0.25], [0, a, 0]))
  }
  pave.push(P(CYL32, '#cfc8d9', [px, 0.03, pz], [3.35, 0.06, 3.35]), P(THIN_RING, COL.brass, [px, 0.07, pz], [3.3, 3.3, 2], [Math.PI / 2, 0, 0]))
  for (const s of [-1, 1]) {
    pave.push(P(BOX, COL.brass, [px + s * 7.6, 0.095, pz], [8.3, 0.025, 0.16]))
    for (let k = 0; k < 7; k++) pave.push(G(BOX, '#ffe7a8', [px + s * (4.2 + k * 1.15), 0.11, pz], [0.05, 0.01, 0.34], [0, 0, 0], 1.6))
  }
  // flagstone walks: in along the spoke path to the pad's edge, and to each door / the deck / the sextant
  const flags = (pts: [number, number][], w: number, seed: number) => {
    const rr = rand32(seed)
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
      const len = Math.hypot(bx - ax, bz - az)
      const yaw = Math.atan2(bx - ax, bz - az)
      const n = Math.max(1, Math.round(len / 0.95))
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n
        const cx = ax + (bx - ax) * t, cz = az + (bz - az) * t
        const per = Math.max(2, Math.round(w / 0.9))
        for (let q = 0; q < per; q++) {
          const off = -w / 2 + (q + 0.5) * (w / per) + (rr() - 0.5) * 0.12
          const x = cx + Math.cos(yaw) * off, z = cz - Math.sin(yaw) * off
          if (Math.hypot(x - px, z - pz) < PLAZA_R + 0.2 || inDrum(x, z, 0.4)) continue
          pave.push(P(BOX, TILE_COLS[Math.floor(rr() * TILE_COLS.length)], [x, 0.035, z], [w / per - 0.1, 0.07, 0.82], [0, yaw + (rr() - 0.5) * 0.12, 0]))
        }
      }
    }
  }
  flags([[0, 18.2], [0, 34.5]], 3.0, 1)
  {
    const fa = new F(ANNEX.x, ANNEX.z, ANNEX.yaw)
    flags([fa.p(-3.6, 5.0), [px - 9.2, pz - 3.6]], 1.8, 2)
    const fp = new F(PLANET.x, PLANET.z, PLANET.yaw)
    flags([fp.p(0, PLANET.r + 2.0), [px + 9.6, pz - 2.4]], 1.8, 3)
    const fd = new F(DECK.x, DECK.z, DECK.yaw)
    flags([fd.p(0, DECK.half + 1.3), fd.p(0, DECK.half + 3.2)], 1.8, 4)
    flags([[VISITOR[0] + 0.9, VISITOR[2] - 1.7], [VISITOR[0] + 2.2, VISITOR[2] - 4.0]], 1.4, 5)
    flags([[SEXTANT[0] + 0.9, SEXTANT[2] - 0.5], [SEXTANT[0] + 2.6, SEXTANT[2] - 1.3]], 1.4, 6)
  }

  // =========================================================================================================
  // THE GREAT ORRERY at the heart of the plaza (its four planet arms turn; the sun glows)
  // =========================================================================================================
  ext.push(
    P(CYL8, COL.granite[2], [px, 0.08, pz], [1.75, 0.16, 1.75]),
    P(CYL8, COL.granite[0], [px, 0.6, pz], [1.3, 0.9, 1.3]),
    P(CYL8, '#e6dfd2', [px, 1.1, pz], [1.55, 0.18, 1.55]),
    ...[0, 1, 2, 3].map((k) => P(BOX, COL.brass, [px + Math.sin((k * Math.PI) / 2 + Math.PI / 8) * 1.23, 0.6, pz + Math.cos((k * Math.PI) / 2 + Math.PI / 8) * 1.23], [0.42, 0.3, 0.04], [0, (k * Math.PI) / 2 + Math.PI / 8, 0])),
  )
  col.push({ kind: 'cyl', x: px, y: 0.6, z: pz, r: 1.6, hh: 0.6 })
  metal.push(P(CYL12, COL.brass, [px, 1.19 + 1.15, pz], [0.15, 2.3, 0.15]))
  for (const y of [1.35, 2.45, 3.3]) metal.push(P(CYL12, COL.brassDk, [px, y, pz], [0.23, 0.1, 0.23]))
  ext.push(G(SPHERE, '#ffcf6a', [px, 3.95, pz], 0.56, [0, 0, 0], 2.6))
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU
    ext.push(G(CONE4, '#ffb347', [px + Math.sin(a) * 0.72, 3.95, pz + Math.cos(a) * 0.72], [0.09, 0.28, 0.09], faceOut(a), 2.4))
  }
  const ORB: [number, number, number][] = [
    [1.45, 3.55, 0.9],
    [2.35, 3.3, 0.5],
    [3.25, 3.05, 0.31],
    [4.35, 2.8, 0.17],
  ]
  for (const [rr, y] of ORB) {
    metal.push(P(THIN_RING, COL.brassDk, [px, y, pz], [rr, rr, 2.2], [Math.PI / 2, 0, 0]))
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + rr
      metal.push(stick([px + Math.sin(a) * 0.16, y - 0.18, pz + Math.cos(a) * 0.16], [px + Math.sin(a) * rr, y, pz + Math.cos(a) * rr], 0.018, COL.brassDk, CYL6))
    }
  }
  const planet = (k: number): L => {
    const [rr, y] = ORB[k]
    const arm: L = [stick([0.16, y + 0.12, 0], [rr, y + 0.12, 0], 0.03, COL.brass, CYL6), P(CYL8, COL.brass, [rr, y + 0.02, 0], [0.025, 0.24, 0.025])]
    if (k === 0) arm.push(P(SPHERE_LO, '#a8988a', [rr, y + 0.12 + 0.2, 0], 0.17))
    if (k === 1) {
      arm.push(P(SPHERE, '#3a7ab8', [rr, y + 0.12 + 0.32, 0], 0.3))
      arm.push(P(ICO0, '#5a9a5a', [rr + 0.12, y + 0.5, 0.18], [0.14, 0.1, 0.12]), P(ICO0, '#f2f2fa', [rr, y + 0.7, 0], [0.14, 0.05, 0.14]))
      arm.push(stick([rr, y + 0.44, 0], [rr + 0.55, y + 0.44, 0.2], 0.012, COL.brass, CYL6), P(SPHERE_LO, '#d8d8e0', [rr + 0.55, y + 0.44, 0.2], 0.09))
    }
    if (k === 2) arm.push(P(SPHERE, '#c0503a', [rr, y + 0.12 + 0.24, 0], 0.24))
    if (k === 3) {
      arm.push(P(SPHERE, '#d8b878', [rr, y + 0.12 + 0.42, 0], 0.4))
      arm.push(P(THIN_RING, '#c9b28a', [rr, y + 0.54, 0], [0.7, 0.7, 6], [Math.PI / 2 + 0.45, 0, 0.2]))
      arm.push(P(THIN_RING, '#b09a72', [rr, y + 0.54, 0], [0.6, 0.6, 5], [Math.PI / 2 + 0.45, 0, 0.2]))
    }
    return arm
  }
  const orbits = ORB.map((o, k) => ({ prop: buildProp(planet(k)), speed: o[2] }))

  // =========================================================================================================
  // THE SEXTANT ON ITS STAND, THE VISITOR TELESCOPE, LAMPS, BENCHES, THE SIGN
  // =========================================================================================================
  {
    const [sx, , sz] = SEXTANT
    ext.push(P(BOX, COL.granite[2], [sx, 0.12, sz], [1.2, 0.24, 1.2]), P(BOX, COL.granite[0], [sx, 0.75, sz], [0.75, 1.05, 0.75]), P(BOX, '#e6dfd2', [sx, 1.32, sz], [0.95, 0.12, 0.95]))
    col.push({ kind: 'box', x: sx, y: 0.7, z: sz, hx: 0.6, hy: 0.7, hz: 0.6 })
    const sex: L = [
      P(CYL8, COL.brassDk, [0, 0.12, 0], [0.12, 0.24, 0.12]),
      P(CYL8, COL.brass, [0, 0.45, 0], [0.05, 0.5, 0.05]),
      P(ARC60, COL.brass, [0, 1.65, 0], 1.0, [0, 0, -Math.PI / 2 - Math.PI / 6]),
      stick([0, 1.65, 0], [Math.sin(Math.PI / 6), 1.65 - Math.cos(Math.PI / 6), 0], 0.03, COL.brass, CYL6),
      stick([0, 1.65, 0], [-Math.sin(Math.PI / 6), 1.65 - Math.cos(Math.PI / 6), 0], 0.03, COL.brass, CYL6),
      stick([0, 1.65, 0], [0.18, 0.67, 0.04], 0.025, COL.brassDk, CYL6),
      P(BOX, COL.brassDk, [0.18, 0.68, 0.05], [0.16, 0.06, 0.05]),
      P(BOX, '#d8e0ea', [0, 1.65, 0.05], [0.14, 0.2, 0.03]),
      P(BOX, '#d8e0ea', [-0.3, 1.25, 0.05], [0.1, 0.14, 0.03]),
      P(CYL12, '#2e3240', [-0.05, 1.18, -0.05], [0.05, 0.6, 0.05], [0, 0, Math.PI / 2 - 0.25]),
      P(BOX, '#6e4e36', [0.05, 1.05, -0.12], [0.08, 0.36, 0.08], [0, 0, 0.2]),
      stick([0, 0.7, 0], [0, 1.65, 0], 0.025, COL.brass, CYL6),
    ]
    metal.push(...placeR(sex, [sx, 1.38, sz], [0, 0.6, 0.25]))
  }
  {
    const [vx, , vz] = VISITOR
    ext.push(P(BOX, COL.granite[2], [vx, 0.125, vz], [2.8, 0.25, 2.8]), P(BOX, COL.granite[0], [vx, 0.375, vz], [2.0, 0.25, 2.0]))
    col.push({ kind: 'box', x: vx, y: 0.125, z: vz, hx: 1.4, hy: 0.125, hz: 1.4 }, { kind: 'box', x: vx, y: 0.375, z: vz, hx: 1.0, hy: 0.125, hz: 1.0 })
    const top: V3 = [vx, 0.5 + 2.1, vz]
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + 0.3
      ext.push(stick([vx + Math.sin(a) * 0.95, 0.5, vz + Math.cos(a) * 0.95], top, 0.045, '#5e4330', CYL6))
    }
    metal.push(P(CYL8, '#4a5060', [vx, 2.67, vz], [0.13, 0.16, 0.13]))
    metal.push(...placeR([P(CYL12, COL.brass, [0, 0, 0], [0.11, 1.3, 0.11]), P(CYL12, '#4a5060', [0, 0.65, 0], [0.135, 0.3, 0.135]), P(CYL8, '#4a5060', [0, -0.72, 0], [0.05, 0.2, 0.05])], [vx, 2.88, vz], [-0.75, 0.9, 0]))
  }
  // lamps round the plaza and along the walk in
  const lampAt = (x: number, z: number) => {
    ext.push(...place(lampParts(), [x, 0, z], 0))
    col.push({ kind: 'cyl', x, y: 1.7, z, r: 0.16, hh: 1.7 })
  }
  for (const deg of [22, 48, 132, 232, 298, 338]) {
    const a = (deg * Math.PI) / 180
    const x = px + Math.sin(a) * (PLAZA_R + 0.6), z = pz + Math.cos(a) * (PLAZA_R + 0.6)
    if (inDrum(x, z, 1.5)) continue
    lampAt(x, z)
  }
  for (const s of [-1, 1]) lampAt(s * 2.9, 22.4)
  // benches round the plaza, facing the orrery
  for (const deg of [-100, 100, 80]) {
    const a = (deg * Math.PI) / 180
    const x = px + Math.sin(a) * (PLAZA_R + 1.6), z = pz + Math.cos(a) * (PLAZA_R + 1.6)
    ext.push(...place(benchParts(), [x, 0, z], a + Math.PI))
    col.push({ kind: 'box', x, y: 0.45, z, hx: 1.0, hy: 0.45, hz: 0.35, ry: a + Math.PI })
  }
  // the sign at the walk in
  let signText: { pos: V3; rotY: number }
  {
    const [gx, , gz] = SIGN
    ext.push(
      P(BOX, COL.granite[2], [gx, 0.25, gz], [3.8, 0.5, 0.9]),
      ...[-1.55, 1.55].map((ox) => P(BOX, COL.granite[1], [gx + ox, 1.1, gz], [0.4, 1.5, 0.4])),
      P(BOX, '#1d2a4a', [gx, 1.35, gz], [3.0, 0.95, 0.14]),
      P(BOX, COL.brass, [gx, 1.86, gz], [3.1, 0.06, 0.18]),
      P(BOX, COL.brass, [gx, 0.84, gz], [3.1, 0.06, 0.18]),
      ...[-1.55, 1.55].map((ox) => P(OCTA, COL.granite[3], [gx + ox, 1.95, gz], [0.26, 0.2, 0.26])),
    )
    for (let k = 0; k < 7; k++) ext.push(G(OCTA, k % 3 ? '#fff2c8' : COL.cyan, [gx - 1.3 + R() * 2.6, 1.0 + R() * 0.12, gz + 0.075], [0.04, 0.04, 0.01], [0, 0, 0], 2.2))
    col.push({ kind: 'box', x: gx, y: 0.95, z: gz, hx: 1.9, hy: 0.95, hz: 0.45 })
    signText = { pos: [gx, 1.42, gz + 0.08], rotY: 0 }
    // heather round its foot
    heatherAt(1, gx - 2.4, 0, gz + 0.4, 0)
    heatherAt(2, gx + 2.3, 0, gz + 0.5, 1)
  }

  // =========================================================================================================
  // THE FRONT LAWN: the entrance arch where the walk meets the moor, a scale-model planet walk out from the
  // orrery's sun, a stargazing lawn (right) and a constellation garden round a celestial globe (left)
  // =========================================================================================================
  {
    // the arch stands inside Starwatch Hill halt's ramp foot (train.md §4.4: the ramp lands at z ≈ 37, 4.5–7 m right
    // of the walk), about 17 m from the line and beyond the halt bed's blend, so nothing here reaches the halt's
    // reserve or the line's clearances (train.md §4.8)
    const gz = 33
    for (const sx of [-1, 1]) {
      const x = sx * 3.9
      ext.push(P(BOX, COL.granite[2], [x, 0.2, gz], [1.3, 0.4, 1.3]), P(BOX, COL.granite[0], [x, 2.15, gz], [0.95, 3.5, 0.95]), P(BOX, '#e6dfd2', [x, 3.98, gz], [1.15, 0.2, 1.15]))
      ext.push(P(BOX, '#e6dfd2', [x, 0.5, gz], [1.05, 0.12, 1.05]), G(OCTA, COL.cyan, [x, 2.7, gz + 0.48], [0.17, 0.17, 0.02], [0, 0, 0], 2.4), G(OCTA, COL.cyan, [x, 2.7, gz - 0.48], [0.17, 0.17, 0.02], [0, 0, 0], 2.4))
      // a little armillary sphere on each pillar
      metal.push(P(CYL8, COL.brassDk, [x, 4.22, gz], [0.12, 0.28, 0.12]))
      for (const r of [[Math.PI / 2, 0, 0], [0, 0, 0], [0, Math.PI / 2, 0], [0.4, 0, 0.4]] as V3[]) metal.push(P(RING, COL.brass, [x, 4.8, gz], [0.42, 0.42, 0.9], r))
      ext.push(G(SPHERE_LO, '#ffd27a', [x, 4.8, gz], 0.13, [0, 0, 0], 2.6))
      col.push({ kind: 'box', x, y: 2.1, z: gz, hx: 0.62, hy: 2.1, hz: 0.62 })
    }
    // the wrought-iron arch: two curves with rungs between, a star at the crown, lanterns hanging
    const arc = (a: number, b: number, k: number): V3 => {
      const th = (k / 14) * Math.PI
      return [Math.cos(th) * a, 4.08 + Math.sin(th) * b, gz]
    }
    for (let k = 0; k < 14; k++) {
      ext.push(stick(arc(3.9, 2.25, k), arc(3.9, 2.25, k + 1), 0.07, COL.iron, CYL6), stick(arc(3.55, 1.9, k), arc(3.55, 1.9, k + 1), 0.045, COL.iron, CYL6))
      if (k % 2 === 1) ext.push(stick(arc(3.9, 2.25, k), arc(3.55, 1.9, k), 0.03, COL.iron, CYL6))
    }
    ext.push(G(OCTA, '#ffe7a8', [0, 6.55, gz], [0.42, 0.56, 0.12], [0, 0, 0], 3.0), G(OCTA, '#ffe7a8', [0, 6.55, gz], [0.56, 0.42, 0.1], [0, 0, 0], 2.4))
    for (const sx of [-1, 1]) {
      const ax = sx * 2.3, ay = 4.08 + 1.9 * Math.sqrt(1 - (2.3 / 3.55) ** 2)
      ext.push(stick([ax, ay, gz], [ax, ay - 0.55, gz], 0.012, COL.iron, CYL6), P(BOX, COL.iron, [ax, ay - 0.57, gz], [0.2, 0.04, 0.2]), P(CONE4, COL.iron, [ax, ay - 0.5, gz], [0.16, 0.12, 0.16], [0, 0.78, 0]))
      ext.push(G(BOX, COL.lamp, [ax, ay - 0.75, gz], [0.13, 0.26, 0.13], [0, 0.78, 0], 2.6))
    }

    // the planet walk: the orrery's sun is the Sun; out along the walk, each planet on its own post
    const planets: [number, number, string, number, number][] = [
      // [side, z, colour, radius, extra: 0 none, 1 earth, 2 jupiter, 3 saturn, 4 uranus]
      [-1, 20, '#a8988a', 0.09, 0], [1, 21.3, '#e0c27a', 0.15, 0], [-1, 23.6, '#3a7ab8', 0.16, 1], [1, 24.9, '#c0503a', 0.12, 0],
      [1, 26.6, '#d8a878', 0.34, 2], [1, 28.1, '#e0c890', 0.28, 3], [1, 29.6, '#9fd8e0', 0.22, 4], [1, 31.1, '#3a5ab8', 0.21, 0],
    ]
    for (const [side, z, c, r, extra] of planets) {
      const x = side * 3.8
      ext.push(P(BOX, COL.granite[3], [x, 0.43, z], [0.32, 0.86, 0.32]), P(BOX, '#e6dfd2', [x, 0.89, z], [0.44, 0.06, 0.44]), P(BOX, COL.granite[2], [x, 0.06, z], [0.5, 0.12, 0.5]))
      metal.push(P(BOX, COL.brass, [x - side * 0.165, 0.62, z], [0.01, 0.16, 0.24]), P(CYL8, COL.brass, [x, 0.92 + 0.12, z], [0.02, 0.24, 0.02]))
      const py = 1.16 + r
      metal.push(P(SPHERE, c, [x, py, z], r))
      if (extra === 1) metal.push(P(ICO0, '#5a9a5a', [x + 0.05, py + 0.05, z + 0.1], [0.08, 0.06, 0.07]), stick([x, py, z], [x + side * 0.3, py + 0.08, z], 0.008, COL.brass, CYL6), P(SPHERE_LO, '#d8d8e0', [x + side * 0.3, py + 0.08, z], 0.045))
      if (extra === 2) for (const dy of [-0.1, 0.08]) metal.push(P(CYL20, '#a87850', [x, py + dy, z], [r * 0.985, 0.04, r * 0.985]))
      if (extra === 3) metal.push(P(THIN_RING, '#c9b28a', [x, py, z], [r * 2.0, r * 2.0, 8], [Math.PI / 2 + 0.4, 0, 0.2]), P(THIN_RING, '#b09a72', [x, py, z], [r * 1.65, r * 1.65, 6], [Math.PI / 2 + 0.4, 0, 0.2]))
      if (extra === 4) metal.push(P(THIN_RING, '#cfe8ee', [x, py, z], [r * 1.7, r * 1.7, 5], [0.2, 0, 0]))
      col.push({ kind: 'cyl', x, y: 0.65, z, r: 0.28, hh: 0.65 })
    }

    // the stargazing lawn (right): telescopes aimed over the observatory, reclining benches, a lectern, a lamp. All of
    // it stands on the flat pad, short of where Starwatch Hill halt's bed starts lifting the ground (about z 35), and
    // it's staggered in depth so that from the arch, the ramp foot and the gravel the pieces don't stack up behind one
    // another: the far telescope stands back past the low juniper, one bench sits between the other two telescopes and
    // one by the lectern
    for (const [x, z, yaw, white] of [[17.5, 33.5, Math.PI + 0.3, 1], [22.5, 30.0, Math.PI - 0.25, 0], [29, 31.6, Math.PI + 0.55, 1]] as [number, number, number, number][]) {
      ext.push(...place(telescopeParts(white === 1), [x, 0, z], yaw))
      col.push({ kind: 'cyl', x, y: 0.75, z, r: 0.5, hh: 0.75 })
    }
    for (const [x, z, yaw] of [[16, 27.5, Math.PI], [20, 31.5, Math.PI + 0.4]] as [number, number, number][]) {
      ext.push(...place(benchParts(), [x, 0, z], yaw))
      col.push({ kind: 'box', x, y: 0.45, z, hx: 1.0, hy: 0.45, hz: 0.35, ry: yaw })
    }
    ext.push(...place(lecternParts(41), [18.2, 0, 29.2], Math.PI / 2 + 0.4))
    col.push({ kind: 'cyl', x: 18.2, y: 0.6, z: 29.2, r: 0.35, hh: 0.6 })
    lampAt(24.6, 34.6)
    // a tartan blanket with a flask and a star atlas
    {
      const [bx, bz] = [25.2, 28.6]
      ext.push(P(BOX, '#a8443a', [bx, 0.02, bz], [1.6, 0.03, 1.3], [0, 0.3, 0]), P(BOX, '#2e3466', [bx, 0.026, bz], [1.62, 0.03, 0.12], [0, 0.3, 0]), P(BOX, '#2e3466', [bx, 0.027, bz], [0.12, 0.03, 1.32], [0, 0.3, 0]))
      ext.push(P(CYL8, '#3a6a4a', [bx - 0.5, 0.2, bz - 0.4], [0.07, 0.36, 0.07]), P(BOX, '#1d2a4a', [bx + 0.5, 0.06, bz + 0.3], [0.42, 0.05, 0.3], [0, -0.4, 0]))
    }

    // the constellation garden (left): twelve low stones each set with a star pattern, round a celestial globe
    const [gx, gzc] = [-20, 33]
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU
      const x = gx + Math.sin(a) * 4.6, z = gzc + Math.cos(a) * 4.6
      ext.push(P(BOX, COL.granite[k % 5], [x, 0.26, z], [0.8, 0.52, 0.55], [0, a, 0]), P(BOX, '#3b3a6b', [x, 0.525, z], [0.66, 0.02, 0.42], [0, a, 0]))
      const RR = rand32(300 + k)
      const pts: V3[] = []
      for (let j = 0; j < 4; j++) {
        const u = (RR() - 0.5) * 0.5, v = (RR() - 0.5) * 0.3
        pts.push([x + Math.cos(a) * u + Math.sin(a) * v, 0.545, z - Math.sin(a) * u + Math.cos(a) * v])
      }
      for (const q of pts) ext.push(G(OCTA, k % 3 ? '#fff2c8' : COL.cyan, q, [0.04, 0.012, 0.04], [0, 0, 0], 2.6))
      for (let j = 0; j < 3; j++) ext.push({ ...stick(pts[j], pts[j + 1], 0.006, '#9fd8ff', CYL6), glow: true, intensity: 1.6 })
    }
    ext.push(P(CYL12, COL.granite[2], [gx, 0.1, gzc], [1.0, 0.2, 1.0]), P(CYL12, COL.granite[0], [gx, 0.75, gzc], [0.42, 1.1, 0.42]), P(CYL12, '#e6dfd2', [gx, 1.34, gzc], [0.55, 0.1, 0.55]))
    metal.push(P(SPHERE, '#1d2a4a', [gx, 2.15, gzc], 0.62), P(RING, COL.brass, [gx, 2.15, gzc], [0.72, 0.72, 1.2], [0, 0.6, 0.41]), P(RING, COL.brass, [gx, 2.15, gzc], [0.74, 0.74, 1.2], [Math.PI / 2, 0, 0]), P(CYL8, COL.brassDk, [gx, 1.5, gzc], [0.08, 0.3, 0.08]))
    for (let k = 0; k < 26; k++) {
      const th = Math.acos(1 - 2 * ((k + 0.5) / 26)), ph = k * 2.39996
      ext.push(G(OCTA, k % 4 ? '#fff2c8' : COL.cyan, [gx + Math.sin(th) * Math.cos(ph) * 0.63, 2.15 + Math.cos(th) * 0.63, gzc + Math.sin(th) * Math.sin(ph) * 0.63], 0.035, [th, ph, 0], 2.8))
    }
    col.push({ kind: 'cyl', x: gx, y: 1.3, z: gzc, r: 0.75, hh: 1.3 })
    // a ring of flagstones between the stones and the globe
    for (let k = 0; k < 20; k++) {
      const a = ((k + 0.5) / 20) * TAU
      pave.push(P(BOX, TILE_COLS[k % TILE_COLS.length], [gx + Math.sin(a) * 2.9, 0.035, gzc + Math.cos(a) * 2.9], [0.82, 0.07, 0.9], [0, a, 0]))
    }
  }

  // =========================================================================================================
  // THE RADIO MAST behind the annex (a red beacon on top), THE CAMPUS WALL, PLANTING, BOULDERS, DRIFTS
  // =========================================================================================================
  {
    const [tx, , tz] = MAST
    const H = 22, b0 = 0.95, b1 = 0.22
    const corner = (k: number, y: number): V3 => {
      const w = b0 + (b1 - b0) * (y / H)
      return [tx + (k === 0 || k === 3 ? -w : w), y, tz + (k < 2 ? -w : w)]
    }
    ext.push(P(BOX, COL.granite[2], [tx, 0.15, tz], [2.6, 0.3, 2.6]))
    for (let k = 0; k < 4; k++) ext.push(stick(corner(k, 0), corner(k, H), 0.07, '#c8382e', CYL6))
    for (let lv = 0; lv < 10; lv++) {
      const y0 = lv * 2.2, y1 = y0 + 2.2
      const c = lv % 2 ? '#e8ecf2' : '#c8382e'
      for (let k = 0; k < 4; k++) {
        const k2 = (k + 1) % 4
        ext.push(stick(corner(k, y1), corner(k2, y1), 0.035, c, CYL6))
        ext.push(stick(corner(k, y0), corner(k2, y1), 0.025, '#9aa3b2', CYL6))
      }
    }
    ext.push(P(BOX, '#7c8494', [tx, 18.2, tz], [1.4, 0.08, 1.4]))
    ext.push(stick([tx, H, tz], [tx, H + 4.5, tz], 0.04, '#4a5060'))
    ext.push(P(BOX, '#e8ecf2', [tx + 0.55, 15.5, tz], [0.1, 1.2, 0.8]), P(CYL12, '#e8ecf2', [tx - 0.5, 12.5, tz - 0.3], [0.45, 0.12, 0.45], [0, 0, Math.PI / 2 - 0.3]))
    beacon.push(G(BOX, '#ff4a3a', [tx, H + 0.2, tz], 0.28, [0, 0.78, 0], 3.2), G(BOX, '#ff4a3a', [tx, H + 4.6, tz], 0.18, [0, 0.78, 0], 3.2), G(BOX, '#ff4a3a', [tx, 11, tz - 0.62], 0.16, [0, 0, 0], 2.8))
    col.push({ kind: 'cyl', x: tx, y: 4, z: tz, r: 1.1, hh: 4 })
  }
  // the campus wall round the back and sides (gaps at the front, both sides toward the trails, and the back)
  {
    const WR = 36
    const gaps: [number, number][] = [[-52, 52], [64, 82], [-82, -64], [171, 189]]
    const inGap = (deg: number) => gaps.some(([a, b]) => (((deg - a) % 360) + 360) % 360 <= (((b - a) % 360) + 360) % 360)
    const step = (3 / WR) * (180 / Math.PI)
    let run: [number, number][] = []
    const flush = () => {
      if (run.length >= 1) {
        const a = run[0], b = run[run.length - 1]
        const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) + 3
        col.push({ kind: 'box', x: cx, y: 0.6, z: cz, hx: len / 2, hy: 0.65, hz: 0.42, ry: Math.atan2(-(b[1] - a[1]), b[0] - a[0]) })
      }
      run = []
    }
    for (let deg = 52 + step / 2; deg < 360 - 52; deg += step) {
      if (inGap(deg)) {
        flush()
        continue
      }
      const a = (deg * Math.PI) / 180
      const x = Math.sin(a) * WR, z = Math.cos(a) * WR
      ext.push(...place(wallParts(7 + Math.floor(deg)), [x, -0.05, z], a))
      run.push([x, z])
      if (run.length >= 3) flush()
    }
    flush()
  }
  // junipers, heather beds, boulders and drifts
  for (const [x, z, s, k, yaw] of [
    [-27, 7, 1.1, 0, -0.9], [-28.5, -3, 0.95, 0, -0.5], [-12, -27, 1.05, 0, 0.2], [10, -27.5, 1.0, 0, -0.3], [27.5, 7.5, 1.0, 0, -0.9],
    [29, -14, 1.05, 0, -0.6], [-29, -16, 0.9, 1, 0.3], [22, 24, 0.85, 1, 1.2], [-21, 22, 0.9, 1, -1.1], [2, -30, 0.8, 1, 2.0],
    [-39, 18, 1.0, 0, -0.8], [40, -12, 1.05, 0, -0.7], [-24, -34, 0.95, 0, 0.1], [26, 33, 0.9, 1, 0.9], [-40, -6, 0.85, 1, 0.4],
  ] as [number, number, number, 0 | 1, number][]) {
    ext.push(...place(juniperParts(k, 40 + Math.round(x)), [x, -0.12, z], yaw, s))
    if (k === 0) col.push({ kind: 'cyl', x, y: 1.2, z, r: 0.35 * s, hh: 1.2 })
  }
  const fa = new F(ANNEX.x, ANNEX.z, ANNEX.yaw), fp = new F(PLANET.x, PLANET.z, PLANET.yaw), fd = new F(DECK.x, DECK.z, DECK.yaw)
  const beds: [number, number, number, number, number][] = [
    // [cx, cz, radius, count, seed]
    [mx - 8.7, mz + 2.2, 1.6, 5, 11], [mx + 8.7, mz + 2.2, 1.6, 5, 12], [mx - 5.5, mz - 9.6, 2.2, 7, 15], [mx + 5.5, mz - 9.6, 2.2, 7, 16], [mx, mz - 9.8, 1.6, 5, 13],
    [...fp.p(4.6, 6.4), 1.6, 5, 17], [...fp.p(-4.6, 6.4), 1.6, 5, 18], [...fa.p(1.5, 5.2), 1.4, 4, 19], [...fa.p(5.0, 4.8), 1.4, 4, 20],
    [...fd.p(5.7, 0), 1.8, 6, 21], [...fd.p(-5.7, 0), 1.8, 6, 22], [...fd.p(0, -5.8), 1.8, 6, 14],
    [SEXTANT[0] - 2.0, SEXTANT[2] + 1.2, 1.6, 5, 23], [VISITOR[0] - 2.6, VISITOR[2] + 0.8, 1.5, 5, 24], [-18, 18, 2.4, 8, 25], [18.5, -19, 2.4, 8, 26],
    [-30, 10, 2.2, 7, 27], [31, -4, 2.2, 7, 28], [-8, 31, 2.4, 7, 29], [9, 30, 2.4, 7, 30], [-24, -24, 2.2, 6, 31], [23, -24, 2.2, 6, 32],
    // out past the campus wall, to the pad's edge
    [-38, 4, 2.4, 7, 33], [39, 4, 2.4, 7, 34], [-30, 26, 2.6, 8, 35], [31, 25, 2.6, 8, 36], [-13.5, 39.0, 2.2, 7, 37], [12.6, 33.8, 2.2, 7, 38],
    [-7.5, 24.5, 1.6, 5, 48], [8.0, 26.5, 1.7, 6, 49], [-9.5, 37.0, 1.9, 6, 50],
    [-31, 31, 2.0, 6, 52], [-15.5, 26.5, 1.8, 5, 53], [30, 29.5, 2.0, 6, 54], [16.0, 24.5, 1.6, 5, 55],
    [-35, -21, 2.4, 7, 39], [35, -22, 2.4, 7, 40], [-10, -39, 2.4, 7, 41], [11, -39, 2.4, 7, 42], [0, -41, 2.0, 5, 43], [-41, -9, 2.0, 6, 44], [41, 13, 2.0, 6, 45],
  ]
  for (const [cx, cz, rad, n, seed] of beds) {
    const rr = rand32(seed * 97)
    const placed: [number, number][] = []
    for (let k = 0; k < n * 5 && placed.length < n; k++) {
      const a = rr() * TAU, d = Math.sqrt(rr()) * rad
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
      if (placed.some(([qx, qz]) => (qx - x) ** 2 + (qz - z) ** 2 < 0.9)) continue
      if (Math.hypot(x - px, z - pz) < PLAZA_R + 0.6 || inDrum(x, z, 0.5)) continue
      placed.push([x, z])
      const yaw = rr() * TAU
      heatherAt(seed * 13 + k, x, -0.04, z, yaw, 0.75 + rr() * 0.4)
    }
  }
  for (const [x, z, s, v] of [[-33, 2, 1.6, 0], [-30.5, -8, 1.2, 1], [27, 15, 1.4, 2], [27, -17, 1.7, 0], [-15, -28, 1.3, 1], [14, -29, 1.5, 2], [-31, 12, 1.1, 2], [21, 27, 1.2, 1],
    [-40, 12, 1.5, 0], [41, -2, 1.3, 1], [-21, -37, 1.6, 2], [22, -36, 1.4, 0], [-36, 22, 1.2, 1], [38, 20, 1.5, 2]] as [number, number, number, number][]) {
    ext.push(...place(boulderParts(v), [x, -0.25 * s, z], x * 0.3, s))
    col.push({ kind: 'ball', x, y: 0.25 * s, z, r: 0.9 * s })
  }
  for (const [x, z, sx, sz, r] of [[mx - 3.5, mz - 7.6, 3.4, 1.4, 0.4], [mx + 4.2, mz - 7.2, 3.0, 1.2, -0.5], [mx + 7.7, mz - 3.2, 2.6, 1.1, -1.2], [-10, 26, 2.6, 1.3, 0.2], [11, 27, 2.4, 1.2, -0.3]] as [number, number, number, number, number][]) {
    ext.push(P(SPHERE_LO, COL.snow, [x, -0.1, z], [sx, 0.75, sz], [0, r, 0]))
  }

  const centred = (parts: L) => {
    const pr = buildProp(parts)
    pr.solid?.translate(-mx, 0, -mz)
    pr.glow?.translate(-mx, 0, -mz)
    pr.solid?.computeBoundingSphere()
    pr.glow?.computeBoundingSphere()
    return pr
  }
  return {
    ext: buildProp(ext),
    pave: withVC(buildProp(pave), heath),
    metal: buildProp(metal),
    inside: buildProp(inside),
    dome: centred(dome),
    domeIn: centred(domeIn),
    beacon: buildProp(beacon),
    orbits,
    colliders: col,
    smoke: [SMOKE[0], SMOKE[1], SMOKE[2]],
    signText,
    planetText,
    light: [mx, 5.2, mz],
  }
}

/** A heather bush (the sector's two kinds, alternating by seed), vertex-coloured. */
function heatherPlant(seed: number) {
  return heatherGeo(seed, (seed % 3 === 0 ? 1 : 0) as 0 | 1, HEATHER_COLS)
}
