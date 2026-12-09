import { useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { rng } from '../shape'
import { buildProp, glowMaterial, propMaterial, propMaterialBare, type Part } from '../sectors/scatter'
import { ball, box, cone, cyl, dome, glow, hullGeo, paint, place, prism, rock, rod, torus, type V3 } from '../sectors/lighthouse/geo'
import { barrowParts, laundryParts, snowmanParts, telescopeParts } from '../sectors/lighthouse/landmarks'
import { barrelParts, benchParts, boatParts, boulder, buoyParts, coilParts, COL, crateParts, gullSit, lanternParts, potParts, sheep, wallSeg } from '../sectors/lighthouse/props'
import { DOOR_LEAF_COL, RED, WHITE, towerDoorParts, towerExteriorParts, towerInteriorParts } from '../sectors/lighthouse/tower'
import { DECK_R, DECK_Y, FLOOR_Y, LENS_Y, RAIL_H, SPY, TOP, TOWER_TRIMESH_FLAGS, TX, TZ, T_R0, T_R1, towerCollider } from '../sectors/lighthouse/towerPlan'
import { Detail, NameSign, Pine, type HidingSpot } from './kit'

/*
 * Lighthouse Point. Local frame: origin at the pad centre, +Z toward the tree (where players arrive), −Z out to
 * sea. A knoll of hexagonal granite columns (the core flat at y = 6, stepping down in ragged terraces round the
 * sides and back) carries the red-and-white tower (open: a spiral stair climbs inside it to the watch room and
 * out onto the gallery, 24.7 m above the knoll) with its turning beam, the keeper's cottage, the oil store,
 * the fog bell, a signal mast and a fenced garden. A stone stair climbs the knoll's front face to a landing; a
 * flagstone path runs from the spoke path to the stair, to the keeper's yard and down to the little landing on
 * the frozen pond, where the rowboat is iced in. Round the pad: the boat shed and its creels, a dory on
 * trestles, the woodshed yard, a weather station, a root cellar and the pines.
 */
const TOWER: V3 = [TX, TOP, TZ]
const STAIR = { x0: 12.6, x1: 0.6, z0: -4.4, z1: -1.6, steps: 17 }
const LANDING_X0 = -2.4
const COTTAGE: V3 = [-5.5, TOP, -15.5]
const CHIMNEY: V3 = [-7.6, TOP + 5.6, -16.4]
const SHED: V3 = [-8.5, 0, 3.2]
const POND = { x: -18, z: 9, r: 7 }
const BOAT: V3 = [-17.4, -0.06, 9.2]
const BOAT_YAW = 0.55
const ALCOVE_FLOOR = FLOOR_Y
/** The door alcove's back (the tower's face) on the tree side. */
const ALCOVE_Z = TZ + T_R0
const MAST: V3 = [10, TOP, -8.6]
const BELL: V3 = [-8.6, TOP, -6.8]
const XMAS: V3 = [-7.0, TOP, -10.2]
const YARD = { x0: 18, x1: 30, z0: -6, z1: 8, g0: -0.6, g1: 2.4 }
const SCREEN: V3 = [34, 0, -2]
const ANEMO: V3 = [35.6, 0, 1.2]
const CELLAR: V3 = [-26, 0, -16.5]
const DORY: V3 = [-15.6, 0, -0.9]
const FOLD = { x: -24, z: 30, r: 4.6 }
const GATE_Z = 41
const SNOWMAN: V3 = [7.4, 0, 24.5]
const POT_TREE: [number, number] = [8.4, 15.6]

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  // up the spiral stair, out on the gallery under the lamp room, on its seaward side
  { id: 'lamp-room', label: 'On the lighthouse gallery, under the lamp room', x: TX + Math.sin(2.55) * 3.1, y: DECK_Y, z: TZ + Math.cos(2.55) * 3.1 },
  { id: 'lobster-trap', label: 'On top of the stacked lobster traps', x: -3.75, y: 0.6, z: 1.6 },
  {
    id: 'rowboat',
    label: 'In the iced-in rowboat on the frozen pond',
    x: BOAT[0] + Math.sin(BOAT_YAW) * -0.95,
    y: 0.1,
    z: BOAT[2] + Math.cos(BOAT_YAW) * -0.95,
  },
]

/** The gallery round the lamp room (POI-local): its centre, deck height, inner and outer radii, railing top. */
export const GALLERY = { x: TX, z: TZ, deckY: DECK_Y, rIn: T_R1, rOut: DECK_R, railTop: DECK_Y + RAIL_H }
/** A clear 2 × 2 m patch on the gallery's tree side, for a spyglass on a stand (POI-local; y is the deck). */
export const SPYGLASS_SPOT = { x: SPY.x, y: SPY.y, z: SPY.z, yaw: SPY.yaw }
/** The great lens, where the beam starts (POI-local). */
export const LENS = { x: TX, y: LENS_Y, z: TZ }
const BEAM_SPEED = 0.45
/** The beam's heading (radians about +Y in the POI's frame) at a wall-clock time: the same for every player. */
export const beamAngle = (nowMs = Date.now()) => ((nowMs / 1000) * BEAM_SPEED) % (Math.PI * 2)

const memo = <T,>(f: () => T) => {
  let v: T | undefined
  return () => (v ??= f())
}

// ---------------------------------------------------------------------------------------------------------
// The knoll: hexagonal columns on a perfect tiling (2.2 m flat to flat). The core rows are flush at y = TOP;
// a ring of lower columns (2.3–4.5 m) and a broken outer ring (0.7–2.4 m) step it down to the moor.

type Col = { x: number; z: number; h: number; ring: 0 | 1 | 2 }
const HEX_DX = 2.2
const HEX_DZ = 1.905
const HEX_R = 1.27
const CORE = { x0: -11, x1: 13.4, rows: 10 }
const gx = (i: number, k: number) => -9.85 + i * HEX_DX + (((k % 2) + 2) % 2) * 1.1
const gz = (k: number) => -5.1 - k * HEX_DZ
const CZ1 = gz(0)
const CZ0 = gz(CORE.rows - 1)
const KNOLL: Col[] = []
{
  const rand = rng(8801)
  for (let k = -1; k <= CORE.rows + 1; k++)
    for (let i = -4; i <= 14; i++) {
      const x = gx(i, k), z = gz(k)
      if (k >= 0 && k < CORE.rows && x >= CORE.x0 && x <= CORE.x1) {
        KNOLL.push({ x, z, h: TOP, ring: 0 })
        continue
      }
      const dx = Math.max(CORE.x0 - x, 0, x - CORE.x1), dz = Math.max(CZ0 - z, 0, z - CZ1)
      const d = Math.hypot(dx, dz)
      if (d > 4.5) continue
      // in front only a low step left of the landing (the stair and its foot stay clear)
      if (z > CZ1 && (d > 2.3 || x > -3.8)) continue
      if (d <= 2.3) KNOLL.push({ x, z, h: TOP - 1.5 - rand() * 2.2 - (dx > 0 && dz > 0 ? 0.9 : 0), ring: 1 })
      else if (rand() < 0.78) KNOLL.push({ x, z, h: 0.7 + rand() * 1.7, ring: 2 })
    }
}
const CORE_BOX = { x0: -11.6, x1: 13.9, z0: CZ0 - 1.0, z1: CZ1 + 0.75 }

/** Scree and boulders round the knoll and the pad's edge: [x, z, size, yaw]. */
const BOULDERS: [number, number, number, number][] = [
  [-18.2, -3.4, 1.0, 0.4], [-18.6, -13, 1.3, 1.9], [-18.4, -24.5, 1.5, 2.6], [-12.5, -29.6, 1.2, 0.8], [-2, -30.4, 1.0, 2.2],
  [6.5, -30.2, 1.6, 1.1], [16.5, -29.8, 1.1, 0.3], [21, -21, 1.4, 2.9], [20.8, -8.2, 0.9, 1.4], [31.6, -9, 1.0, 0.6],
  [-21.4, -6.5, 0.8, 2.0], [16.5, 12.5, 0.7, 1.0], [-13.8, 17.5, 0.9, 0.2], [-27.6, 4.5, 0.8, 1.7], [33.4, 10, 0.9, 2.4],
  [-8.6, 17.2, 0.6, 0.9], [-24, -27.6, 1.1, 1.2], [26, -14, 0.8, 0.5], [39, -4, 0.9, 1.6], [-33, -11, 1.2, 0.7],
]

const GRANITE = [new THREE.Color('#68707a'), new THREE.Color('#767e87'), new THREE.Color('#5f6770'), new THREE.Color('#7e858d')]
const WET = new THREE.Color('#3b4249')
const CAP = new THREE.Color('#9097a0')

const WALLS: [number, number, number, number][] = [
  [YARD.x0, YARD.z1, YARD.x1, YARD.z1],
  [YARD.x1, YARD.z1, YARD.x1, YARD.z0],
  [YARD.x1, YARD.z0, YARD.x0, YARD.z0],
  [YARD.x0, YARD.z0, YARD.x0, YARD.g0],
  [YARD.x0, YARD.g1, YARD.x0, YARD.z1],
]

/** Pre-coloured stone: the columns, the boulders and the yard's drystone walls, one mesh. */
const stone = memo(() => {
  const rand = rng(8802)
  const geos: THREE.BufferGeometry[] = []
  const c = new THREE.Color()
  KNOLL.forEach((col) => {
    const r = col.ring === 0 ? HEX_R : HEX_R * 0.97
    const g = new THREE.CylinderGeometry(r, r * 1.05, col.h + 0.4, 6, 1).toNonIndexed()
    g.computeVertexNormals()
    g.translate(col.x, (col.h - 0.4) / 2, col.z)
    const base = GRANITE[Math.floor(rand() * 4)]
    const shade = 0.86 + rand() * 0.28
    const joint = rand() * 6
    geos.push(
      paint(g, (x, y, _z, ny) => {
        c.copy(base).multiplyScalar(shade)
        if (ny > 0.5) c.lerp(CAP, 0.35)
        else if (y < 0.45) c.lerp(WET, 0.4)
        else if (Math.sin(y * 2.9 + joint + x * 0.4) > 0.9) c.multiplyScalar(0.82)
        return c
      }),
    )
  })
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3()
  const put = (src: THREE.BufferGeometry, x: number, y: number, z: number, ry: number, sx: number, sy: number, sz: number) => {
    m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, ry, 0)), s.set(sx, sy, sz))
    geos.push(src.clone().applyMatrix4(m))
  }
  const rock = boulder().solid!
  for (const [x, z, sz, ry] of BOULDERS) put(rock, x, -0.12 * sz, z, ry, sz * 1.1, sz * 0.9, sz)
  // a few fallen column drums in the scree
  for (const [x, z, ry, l] of [[-17.2, -17.5, 0.4, 1.8], [17.8, -24.6, 1.2, 2.2], [19.4, -2.6, 2.1, 1.4]] as const) {
    const g = new THREE.CylinderGeometry(1.0, 1.0, l, 6, 1).toNonIndexed()
    g.computeVertexNormals()
    g.rotateZ(Math.PI / 2)
    g.rotateY(ry)
    g.translate(x, 0.75, z)
    geos.push(paint(g, (_x, y, _z, ny) => c.copy(GRANITE[1]).lerp(ny > 0.6 ? CAP : WET, y < 0.3 ? 0.35 : 0.15)))
  }
  const seg = wallSeg().solid!
  for (const [ax, az, bx, bz] of WALLS) {
    const L = Math.hypot(bx - ax, bz - az)
    const n = Math.max(1, Math.round(L / 2.4))
    const ry = Math.atan2(-(bz - az), bx - ax)
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n
      put(seg, ax + (bx - ax) * t, -0.06, az + (bz - az) * t, ry, (L / n / 2.45) * 1.03, 1, 1)
    }
  }
  for (const [x, z, ry] of FOLD_SEGS) put(seg, x, -0.06, z, ry, 0.97, 0.95, 1)
  const gull = gullSit().solid!
  for (const [x, y, z, ry] of [[COTTAGE[0] - 1.6, TOP + 5.66, COTTAGE[2], 0.4], [SHED[0], 4.42, SHED[2] - 1.2, 2.0], [YARD.x1, 1.06, 2.2, 1.5], [-13.5, 0.75, 7.4, 3.6], [-3.3, 3.6, GATE_Z + 0.3, 0.2]] as const) put(gull, x, y, z, ry, 1, 1, 1)
  const ewe = sheep().solid!
  for (const [x, z, ry] of [[-25.4, 28.7, 0.3], [-22.3, 31.5, 2.2], [-24.7, 32.3, 4.0], [-22.6, 28.3, 5.5]] as const) put(ewe, x, 0, z, ry, 1, 1, 1)
  const out = mergeGeometries(geos, false)
  out.computeBoundingSphere()
  return out
})
/** The sheepfold's drystone ring: 11 segments [x, z, yaw] with a gap toward the path. */
const FOLD_SEGS: [number, number, number][] = Array.from({ length: 12 }, (_, j) => {
  const a = ((j + 0.5) / 12) * Math.PI * 2
  return [FOLD.x + Math.cos(a) * FOLD.r, FOLD.z + Math.sin(a) * FOLD.r, Math.atan2(-Math.cos(a), -Math.sin(a))] as [number, number, number]
}).filter((_, j) => j !== 0)

// ---------------------------------------------------------------------------------------------------------
// Buildings and fixtures: one merged prop (plus its glowing windows, lamps and fairy lights)

const BARK = '#5a4636'
const LOG = '#a8865e'
const RUN = (STAIR.x0 - STAIR.x1) / STAIR.steps
const RISE = TOP / STAIR.steps
const FAIRY = ['#ff5a4a', '#ffd35a', '#62c7ff', '#7dff8a']

function towerParts(): Part[] {
  const P: Part[] = [...towerExteriorParts(), ...towerDoorParts()]
  const [tx, ty] = TOWER
  // the door alcove: a granite step, white piers, a red lintel with a garland of lights, a porch lamp, a plate
  const az = ALCOVE_Z
  P.push(box(2.8, 0.4, 2.1, COL.graniteD, [tx, ty + 0.2, az + 0.95]))
  for (const s of [-1, 1]) P.push(box(0.32, 2.9, 2.1, WHITE, [tx + s * 1.18, ALCOVE_FLOOR + 1.45, az + 0.95]))
  P.push(box(2.75, 0.34, 2.3, RED, [tx, ALCOVE_FLOOR + 3.05, az + 0.95]), box(2.9, 0.12, 2.45, COL.redD, [tx, ALCOVE_FLOOR + 3.27, az + 0.95]))
  for (let i = 0; i < 11; i++) {
    const t = i / 10
    P.push(glow(ball(0.06, 0.07, 0.06, FAIRY[i % 4], [tx - 1.3 + t * 2.6, ALCOVE_FLOOR + 2.84 - 0.12 * Math.sin(t * Math.PI), az + 2.12]), 3.2))
  }
  P.push(glow(box(0.22, 0.3, 0.22, '#ffd58f', [tx + 0.95, ALCOVE_FLOOR + 2.55, az + 2.05]), 3), cone(0.2, 0.16, COL.iron, [tx + 0.95, ALCOVE_FLOOR + 2.78, az + 2.05], [0, Math.PI / 4, 0], 4))
  P.push(box(0.26, 0.36, 0.04, COL.brass, [tx - 1.18, ALCOVE_FLOOR + 1.5, az + 2.02]))
  return P
}

function cottageParts(): Part[] {
  const [cx, cy, cz] = COTTAGE
  const P: Part[] = []
  P.push(box(6.4, 0.5, 4.8, COL.graniteD, [cx, cy + 0.25, cz]))
  P.push(box(6.0, 3.0, 4.4, WHITE, [cx, cy + 2.0, cz]))
  P.push({ geo: prism(4.4, 2.0, 6.0), color: WHITE, pos: [cx, cy + 3.5, cz], rot: [0, Math.PI / 2, 0] })
  const pitch = Math.atan2(2.0, 2.2)
  for (const s of [-1, 1]) P.push(box(6.9, 0.2, 3.25, RED, [cx, cy + 4.55, cz + s * 1.15], [s * pitch, 0, 0]))
  P.push(box(7.0, 0.22, 0.25, COL.redD, [cx, cy + 5.55, cz]))
  // door with a wreath, windows with frames and shutters, the porch roof
  P.push(box(1.0, 2.0, 0.08, '#2f4a3c', [cx + 1.4, cy + 1.5, cz + 2.22]))
  P.push(torus(0.26, 0.08, '#2c5a3c', [cx + 1.4, cy + 1.95, cz + 2.3], [0, 0, 0], Math.PI * 2, 12), box(0.2, 0.12, 0.05, RED, [cx + 1.4, cy + 1.72, cz + 2.34]))
  P.push(box(1.6, 0.12, 0.9, RED, [cx + 1.4, cy + 2.75, cz + 2.6], [0.25, 0, 0]))
  for (const x of [-1.8, -0.2]) {
    P.push(glow(box(0.8, 0.8, 0.06, '#ffc988', [cx + x, cy + 2.0, cz + 2.21]), 2.0))
    P.push(box(0.95, 0.09, 0.14, WHITE, [cx + x, cy + 1.55, cz + 2.26]), box(0.06, 0.8, 0.08, WHITE, [cx + x, cy + 2.0, cz + 2.25]))
    for (const s of [-1, 1]) P.push(box(0.34, 0.85, 0.06, '#2f4a3c', [cx + x + s * 0.6, cy + 2.0, cz + 2.24]))
  }
  P.push(glow(box(0.06, 0.8, 0.8, '#ffc988', [cx + 3.01, cy + 2.0, cz - 0.6]), 1.8))
  P.push(glow(box(0.06, 0.8, 0.8, '#ffc988', [cx - 3.01, cy + 2.0, cz + 0.4]), 1.8))
  // fairy lights along both eaves
  for (const s of [-1, 1])
    for (let i = 0; i < 15; i++) {
      const x = cx - 3.3 + i * 0.47
      P.push(glow(ball(0.075, 0.09, 0.075, FAIRY[i % 4], [x, cy + 3.36 - 0.07 * Math.sin((i % 5) * 0.63 + 0.3), cz + s * 2.42]), 3.2))
    }
  // chimney
  P.push(box(0.8, 2.2, 0.8, COL.graniteD, [CHIMNEY[0], CHIMNEY[1] - 1.1, CHIMNEY[2]]), box(1.0, 0.16, 1.0, COL.granite, [CHIMNEY[0], CHIMNEY[1] + 0.02, CHIMNEY[2]]))
  P.push(cyl(0.12, 0.12, 0.4, '#3a3230', [CHIMNEY[0] + 0.18, CHIMNEY[1] + 0.3, CHIMNEY[2]], [0, 0, 0], 6), cyl(0.12, 0.12, 0.3, '#3a3230', [CHIMNEY[0] - 0.2, CHIMNEY[1] + 0.25, CHIMNEY[2]], [0, 0, 0], 6))
  // a lean-to woodpile and a water butt
  P.push(box(0.1, 1.6, 2.8, COL.woodD, [cx - 3.85, cy + 0.8, cz]), box(1.0, 0.1, 3.1, '#3d3530', [cx - 3.45, cy + 1.65, cz], [0, 0, 0.25]))
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) P.push(rod([cx - 3.7, cy + 0.15 + row * 0.3, cz - 1.2 + i * 0.47], [cx - 3.15, cy + 0.15 + row * 0.3, cz - 1.2 + i * 0.47], 0.13, i % 2 ? LOG : '#94744f', 6))
  P.push(...place(barrelParts(), cx + 3.4, cy, cz + 1.6, 0.3, 1.1))
  return P
}

/** A little decorated fir by the cottage: three tiers, glowing baubles, a star. */
function xmasParts(): Part[] {
  const [x, y, z] = XMAS
  const P: Part[] = [cyl(0.14, 0.18, 0.6, BARK, [x, y + 0.3, z], [0, 0, 0], 6)]
  const tiers: [number, number, number][] = [[1.35, 1.5, 0.45], [1.05, 1.35, 1.3], [0.72, 1.2, 2.1]]
  tiers.forEach(([r, h, b], t) => {
    P.push(cone(r, h, t % 2 ? '#2a5a43' : '#24503b', [x, y + b + h / 2, z], [0, t * 0.5, 0], 9))
    const n = 7 - t * 2
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * 0.8
      const rr = r * 0.82
      P.push(glow(ball(0.1, 0.1, 0.1, FAIRY[(i + t) % 4], [x + Math.sin(a) * rr, y + b + 0.22, z + Math.cos(a) * rr]), 2.8))
    }
  })
  P.push(glow(ball(0.2, 0.22, 0.07, '#ffe27a', [x, y + 3.5, z]), 4))
  return P
}

function knollTopParts(): Part[] {
  const P: Part[] = []
  // the oil store: a squat stone hut with an iron door and drums
  const o: V3 = [9.8, TOP, -19.2]
  P.push(box(3.2, 2.5, 2.8, '#8b8f93', [o[0], o[1] + 1.25, o[2]]), box(3.5, 0.3, 3.1, COL.graniteD, [o[0], o[1] + 2.65, o[2]]))
  P.push(box(0.06, 1.8, 1.0, '#3d4247', [o[0] - 1.62, o[1] + 0.95, o[2]]), box(0.08, 0.3, 0.3, COL.brass, [o[0] - 1.66, o[1] + 2.15, o[2]]))
  for (const [x, z] of [[-2.4, 1.0], [-2.3, -0.2], [-3.2, 0.5]] as const) P.push(...place(barrelParts().map((p, i) => (i === 0 ? { ...p, color: '#b5402f' } : p)), o[0] + x, o[1], o[2] + z, x))
  // the fog bell on its frame
  const b = BELL
  P.push(rod([b[0] - 1.0, b[1], b[2]], [b[0] - 0.7, b[1] + 3.0, b[2]], 0.11, COL.woodD, 6), rod([b[0] + 1.0, b[1], b[2]], [b[0] + 0.7, b[1] + 3.0, b[2]], 0.11, COL.woodD, 6))
  P.push(box(1.9, 0.2, 0.24, COL.woodD, [b[0], b[1] + 3.05, b[2]]), box(2.1, 0.08, 0.4, '#3d3530', [b[0], b[1] + 3.2, b[2]]))
  P.push({ geo: new THREE.LatheGeometry([0, 0.42, 0.55, 0.6, 0.62, 0.58, 0.4, 0.08].map((r, i) => new THREE.Vector2(r, [0.95, 0.9, 0.6, 0.35, 0.15, 0.04, 0.0, 0.0][i])), 14), color: COL.brass, pos: [b[0], b[1] + 2.02, b[2]] })
  P.push(rod([b[0], b[1] + 2.0, b[2]], [b[0] + 0.1, b[1] + 1.1, b[2] + 0.25], 0.015, COL.rope, 3))
  // the signal mast: a yard with a hoist of code flags at each end and a pennant at the truck
  const [mx, my, mz] = MAST
  P.push(cyl(0.08, 0.13, 10, WHITE, [mx, my + 5, mz], [0, 0, 0], 8), ball(0.15, 0.15, 0.15, COL.brass, [mx, my + 10.05, mz]))
  P.push(box(3.0, 0.09, 0.09, WHITE, [mx, my + 7.4, mz]), cyl(0.3, 0.3, 0.12, '#3d3530', [mx, my + 0.06, mz], [0, 0, 0], 8))
  P.push(box(1.4, 0.5, 0.03, RED, [mx + 0.75, my + 9.6, mz], [0, 0, -0.06]))
  const FLAGS = ['#d23a2f', '#f2c230', '#2f5fb0', WHITE, '#1d2a44', '#2f8a4a']
  for (const s of [-1, 1]) {
    const ex = mx + s * 1.45
    P.push(rod([ex, my + 7.4, mz], [mx + s * 0.25, my + 1.2, mz + 0.05], 0.012, COL.rope, 3))
    for (let i = 0; i < 3; i++) {
      const y = my + 7.05 - i * 0.62, c = FLAGS[(i * 2 + (s > 0 ? 1 : 0)) % 6]
      P.push(box(0.46, 0.34, 0.025, c, [ex - s * 0.02 * i, y, mz]), box(0.18, 0.34, 0.03, FLAGS[(i + 3 + (s > 0 ? 1 : 0)) % 6], [ex - s * 0.02 * i, y, mz]))
    }
  }
  // the keeper's garden behind the cottage: picket fence, raised beds under snow, a barrow
  const gx0 = -9.6, gx1 = -1.8, gz0 = -21.3, gz1 = -18.6
  const picket = (ax: number, az: number, bx: number, bz: number) => {
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 0.45))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      P.push(box(0.09, 0.9, 0.05, WHITE, [ax + (bx - ax) * t, TOP + 0.45, az + (bz - az) * t], [0, Math.atan2(bx - ax, bz - az), 0]))
    }
    for (const y of [0.35, 0.72]) P.push(rod([ax, TOP + y, az], [bx, TOP + y, bz], 0.03, WHITE, 4))
  }
  picket(gx0, gz0, gx1, gz0)
  picket(gx0, gz0, gx0, gz1)
  picket(gx1, gz0, gx1, gz1)
  picket(gx0, gz1, -6.6, gz1)
  picket(-5.2, gz1, gx1, gz1)
  P.push(box(0.1, 0.85, 1.3, WHITE, [-6.0, TOP + 0.45, gz1 + 0.62], [0, 0.5, 0]))
  for (const x of [-8.2, -5.8, -3.4]) P.push(box(1.8, 0.35, 1.6, COL.woodD, [x, TOP + 0.17, -20.0]), dome(0.85, 0.22, 0.72, COL.snow, [x, TOP + 0.33, -20.0]))
  for (const [x, z] of [[-8.6, -19.9], [-7.8, -20.2], [-3.0, -19.8]] as const) P.push(rod([x, TOP + 0.3, z], [x, TOP + 0.95, z], 0.02, COL.woodD, 3))
  P.push(...place(barrowParts(), -2.6, TOP, -17.9, 2.2))
  // benches looking out to sea, the telescope, lamps along the top
  P.push(...place(benchParts(), 1.5, TOP, -20.6, Math.PI), ...place(benchParts(), 6.4, TOP, -21.0, Math.PI - 0.15))
  P.push(...place(telescopeParts(), 3.9, TOP, -21.1, Math.PI + 0.2))
  P.push(...place(lanternParts(), -3.6, TOP, -5.6, Math.PI), ...place(lanternParts(), 2.2, TOP, -5.6, 0), ...place(lanternParts(), -1.6, TOP, -12.0, 0))
  P.push(...xmasParts())
  // rope railing round the top (gap at the stair landing)
  for (const [ax, az, bx, bz] of RAILS) {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.2))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      P.push(cyl(0.07, 0.08, 1.15, COL.woodD, [ax + (bx - ax) * t, TOP + 0.55, az + (bz - az) * t], [0, 0, 0], 6))
    }
    for (const y of [0.62, 1.02]) P.push(rod([ax, TOP + y, az], [bx, TOP + y, bz], 0.03, COL.rope, 4))
  }
  return P
}
/** Rope rails round the knoll top: [x0, z0, x1, z1]. */
const RAILS: [number, number, number, number][] = [
  [-10.6, -4.6, LANDING_X0 - 0.2, -4.6],
  [STAIR.x1 + 0.4, -4.6, 12.6, -4.6],
  [-10.6, -4.6, -10.6, -22.6],
  [12.6, -4.6, 12.6, -22.6],
  [-10.6, -22.6, 12.6, -22.6],
]

function stairParts(): Part[] {
  const P: Part[] = []
  const zc = (STAIR.z0 + STAIR.z1) / 2, d = STAIR.z1 - STAIR.z0
  for (let i = 0; i < STAIR.steps; i++) {
    const top = (i + 1) * RISE
    P.push(box(RUN + 0.02, top, d, i % 2 ? '#7d838a' : '#757b82', [STAIR.x0 - (i + 0.5) * RUN, top / 2, zc]))
  }
  P.push(box(STAIR.x1 - LANDING_X0, TOP, d, '#757b82', [(STAIR.x1 + LANDING_X0) / 2, TOP / 2, zc]))
  // the outer parapet's posts and rope, following the slope
  const zr = STAIR.z1 - 0.12
  const stepTop = (x: number) => Math.min(TOP, (Math.floor((STAIR.x0 - x) / RUN) + 1) * RISE)
  for (const x of [12.2, 10.2, 8.2, 6.2, 4.2, 2.2, 0.4, -1.4, -2.3]) P.push(cyl(0.07, 0.08, 1.15, COL.woodD, [x, stepTop(x) + 0.55, zr], [0, 0, 0], 6))
  for (const y of [0.62, 1.02]) {
    P.push(rod([12.2, stepTop(12.2) + y, zr], [0.4, TOP + y, zr], 0.03, COL.rope, 4))
    P.push(rod([0.4, TOP + y, zr], [-2.3, TOP + y, zr], 0.03, COL.rope, 4))
  }
  return P
}

const CREEL = { w: 1.0, h: 0.6, d: 0.7 }
/** Stacked clear of the boat shed's wall and the buoys on it; the third from the shed has a free top. */
const CREELS: [number, number, number, number][] = [
  [-5.85, 0, 1.6, 0],
  [-4.8, 0, 1.6, 0],
  [-3.75, 0, 1.6, 0],
  [-2.7, 0, 1.6, 0.04],
  [-5.3, 0.6, 1.6, 0.05],
  [-5.3, 1.2, 1.6, -0.1],
  [-2.7, 0.6, 1.62, 0.12],
  [-2.7, 1.2, 1.62, -0.06],
  [-5.4, 0, 2.95, 0.5],
  [-1.5, 0, 2.6, -0.35],
]
function creelParts(): Part[] {
  const { w, h, d } = CREEL
  return [
    box(w, 0.05, d, COL.woodD, [0, 0.025, 0]),
    box(w - 0.14, h - 0.12, d - 0.08, '#24402f', [0, h / 2, 0]),
    box(0.06, h, d, COL.wood, [w / 2 - 0.03, h / 2, 0]),
    box(0.06, h, d, COL.wood, [-w / 2 + 0.03, h / 2, 0]),
    ...[0.2, 0.42].flatMap((y) => [box(w, 0.05, 0.04, COL.wood, [0, y, d / 2 - 0.02]), box(w, 0.05, 0.04, COL.wood, [0, y, -d / 2 + 0.02])]),
    ...[-0.24, 0, 0.24].map((z) => box(w, 0.04, 0.07, COL.wood, [0, h - 0.02, z])),
  ]
}

function baseParts(): Part[] {
  const P: Part[] = []
  // the boat shed: tarred planks, a red door, buoys hung on pegs along its side
  const [sx, , sz] = SHED
  P.push(box(4.2, 0.3, 5.4, COL.graniteD, [sx, 0.15, sz]))
  P.push(box(4.0, 2.6, 5.2, '#4a2f2a', [sx, 1.6, sz]))
  P.push({ geo: prism(4.0, 1.5, 5.2), color: '#4a2f2a', pos: [sx, 2.9, sz] })
  const pitch = Math.atan2(1.5, 2.0)
  for (const s of [-1, 1]) P.push(box(2.75, 0.16, 5.7, '#2f2b2a', [sx + s * 1.05, 3.68, sz], [0, 0, -s * pitch]))
  P.push(box(1.6, 2.1, 0.08, '#a8332c', [sx, 1.35, sz + 2.62]), box(1.8, 0.12, 0.14, WHITE, [sx, 2.45, sz + 2.65]))
  P.push(glow(box(0.6, 0.5, 0.05, '#ffc27a', [sx + 1.4, 2.2, sz + 2.62]), 1.8))
  for (let i = 0; i < 4; i++) {
    const z = sz - 1.6 + i * 0.95
    P.push(rod([sx + 2.0, 2.0, z], [sx + 2.32, 2.0, z], 0.02, COL.iron, 3))
    P.push(...place(buoyParts([COL.orange, '#d8462e', WHITE, '#e8c35a'][i]), sx + 2.32, 2.0 - 0.69 * 0.7, z, 0, 0.7))
  }
  P.push(...place(coilParts(), sx + 2.5, 0, sz + 1.9, 0), ...place(crateParts(0.9, 0.6, 0.7), sx - 2.6, 0, sz + 1.2, 0.3), ...place(crateParts(0.8, 0.5, 0.6, '#9b7a55'), sx - 2.6, 0.6, sz + 1.25, -0.2))
  // lobster creels stacked by the shed (the middle bottom one has a free top)
  for (const [x, y, z, r] of CREELS) P.push(...place(creelParts(), x, y, z, r))
  P.push(...place(potParts(), -11.6, 0, 2.2, 0.6), ...place(potParts(), -12.5, 0, 3.0, 1.9), ...place(potParts(), -11.9, 0.6, 2.5, 1.2))
  // the landing on the frozen pond: a short jetty, the iced-in rowboat (the pond ice is its own mesh)
  for (let i = 0; i < 6; i++) P.push(box(0.55, 0.09, 3.0, i % 2 ? COL.plank : '#8e7759', [-10.4 - i * 0.6, 0.32, 6.1], [0, 0, (i % 2) * 0.02]))
  for (const [x, z] of [[-10.3, 4.8], [-10.3, 7.4], [-13.5, 4.8], [-13.5, 7.4]] as const) P.push(cyl(0.12, 0.13, 0.9, '#5a4a3b', [x, 0.3, z], [0, 0, 0], 6))
  P.push(...place([cyl(0.2, 0.24, 0.4, COL.iron, [0, 0.2, 0], [0, 0, 0], 8), cyl(0.28, 0.24, 0.1, COL.iron, [0, 0.45, 0], [0, 0, 0], 8)], -13.4, 0.36, 4.9, 0))
  P.push(rod([-13.4, 0.75, 4.9], [-15.5, 0.25, 7.4], 0.03, COL.rope, 3))
  // the rowboat (bow toward +Z locally); its stern thwart and oars are left out so the stern sheets are clear
  P.push(...place(boatParts(3.6, 1.4, 0.62, COL.teal, '#e6dcc8', false).filter((_, i) => i !== 1), BOAT[0], BOAT[1], BOAT[2], BOAT_YAW, 1, 0.02, 0.05))
  P.push(...place([dome(0.5, 0.12, 0.35, COL.snow, [0.1, 0.12, 0.9]), dome(0.32, 0.1, 0.5, COL.snow, [-0.2, 0.42, 1.45]), rod([1.15, 0.2, -1.5], [1.4, 0.2, 1.0], 0.035, COL.woodL, 4), box(0.16, 0.025, 0.6, COL.woodL, [1.44, 0.2, 1.25], [0, 0.1, 0])], BOAT[0], BOAT[1], BOAT[2], BOAT_YAW))
  for (const [x, z, s] of [[-25, 6, 1.6], [-23.4, 13.6, 1.3], [-12.6, 13.4, 1.1], [-17, 1.6, 1.2], [-24.6, 10.2, 1.0], [-19.5, 16.2, 1.2]] as const) P.push(dome(s * 1.6, s * 0.5, s, COL.snow, [x, 0, z], [0, x, 0]))
  // reeds poking through the snow round the pond
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.3
    if (Math.abs(a - 5.3) < 0.5) continue
    const r = POND.r + 0.4 + (i % 3) * 0.3
    const x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r
    for (let j = 0; j < 3; j++) P.push(cone(0.05, 0.9 + j * 0.2, j % 2 ? COL.dune : '#a99b6c', [x + (j - 1) * 0.12, 0.45 + j * 0.1, z + ((j * 7) % 3) * 0.08], [(j - 1) * 0.15, 0, (j - 1) * 0.12], 4))
  }
  // the dory turned keel-up on trestles for the winter
  P.push(...place([...place([{ geo: hullGeo(4.2, 1.5, 0.62), color: '#e7e1d4' }], 0, 1.18, 0, 0, 1, 0, Math.PI), box(0.05, 0.3, 4.0, COL.red, [0, 1.2, 0]), box(1.9, 0.08, 0.12, COL.woodD, [0, 0.52, -1.2]), box(1.9, 0.08, 0.12, COL.woodD, [0, 0.52, 1.1]), ...[-0.8, 0.8].flatMap((x) => [rod([x, 0, -1.35], [x * 0.9, 0.5, -1.2], 0.05, COL.woodD, 4), rod([x, 0, -1.05], [x * 0.9, 0.5, -1.2], 0.05, COL.woodD, 4), rod([x, 0, 0.95], [x * 0.9, 0.5, 1.1], 0.05, COL.woodD, 4), rod([x, 0, 1.25], [x * 0.9, 0.5, 1.1], 0.05, COL.woodD, 4)])], DORY[0], 0, DORY[2], Math.PI / 2 + 0.1))
  P.push(...place(barrelParts(), DORY[0] + 2.9, 0, DORY[2] + 0.9, 0.4), ...place(coilParts(), DORY[0] - 2.8, 0, DORY[2] + 0.5, 0))
  // the buoy tree at the path junction
  const [bx, bz] = [-2.6, 11.4]
  P.push(cyl(0.11, 0.15, 3.4, '#6f5d4b', [bx, 1.7, bz], [0.03, 0, 0.02], 6))
  const BUOYS = [COL.orange, '#d8462e', WHITE, '#e8c35a', '#3f7480', COL.orange, '#d8462e', '#5b8f5e']
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4, y = 0.7 + i * 0.33, l = 0.45 + (i % 3) * 0.1
    const px = bx + Math.sin(a) * l, pz = bz + Math.cos(a) * l
    P.push(rod([bx, y + 0.5, bz], [px, y + 0.52, pz], 0.025, COL.woodD, 3))
    P.push(...place(buoyParts(BUOYS[i]), px, y + 0.52 - 0.69 * 0.55, pz, a, 0.55))
  }
  // the finger post at the junction, benches, path lamps
  P.push(cyl(0.07, 0.08, 2.4, COL.woodD, [0.4, 1.2, 11.0], [0, 0, 0], 6))
  for (const [ry, y] of [[-0.6, 2.05], [2.3, 1.75], [-2.2, 1.45]] as const) {
    P.push(...place([box(0.9, 0.2, 0.04, WHITE, [0.5, 0, 0]), { geo: prism(0.2, 0.16, 0.04), color: WHITE, pos: [0.95, 0, 0], rot: [0, 0, -Math.PI / 2] }, box(0.8, 0.04, 0.05, RED, [0.48, 0.08, 0])], 0.4, y, 11.0, ry))
  }
  P.push(...place(benchParts(), 6.8, 0, 10.4, Math.PI - 0.7), ...place(benchParts(), -6.4, 0, 11.0, Math.PI + 0.6))
  for (const [x, z, ry] of LAMPS) P.push(...place(lanternParts(), x, 0, z, ry))
  return P
}
/** Lamp posts along the paths: [x, z, yaw] (the lamp hangs out along the post's local +X). */
const LAMPS: [number, number, number][] = [
  [3.8, 12.2, Math.PI * 0.75],
  [8.8, 6.6, Math.PI * 0.8],
  [15.0, -1.4, Math.PI * 0.9],
  [-4.6, 9.8, -Math.PI / 2],
  [-9.6, 8.2, -Math.PI / 2],
  [16.6, 2.6, Math.PI / 2],
  [2.9, 19, Math.PI],
  [-2.9, 19, 0],
  [2.9, 27.5, Math.PI],
  [-2.9, 27.5, 0],
  [2.9, 36, Math.PI],
  [-2.9, 36, 0],
]

function yardParts(): Part[] {
  const P: Part[] = []
  // gate pillars and the gate swung open
  for (const z of [YARD.g0 - 0.25, YARD.g1 + 0.25]) P.push(box(0.6, 1.3, 0.6, COL.granite, [YARD.x0, 0.65, z]), box(0.75, 0.14, 0.75, COL.graniteD, [YARD.x0, 1.36, z]))
  P.push(...place([box(0.06, 0.9, 2.6, COL.woodL, [0, 0.55, 1.3]), box(0.07, 0.1, 2.6, COL.woodD, [0, 0.95, 1.3]), box(0.07, 0.1, 2.6, COL.woodD, [0, 0.2, 1.3]), box(0.07, 0.1, 2.9, COL.woodD, [0, 0.58, 1.3], [0.32, 0, 0])], YARD.x0 + 0.1, 0, YARD.g1, -1.25))
  // the woodshed against the back wall: an open front, logs stacked in two bays
  const [wx, wz] = [24, -4.3]
  P.push(box(5.0, 0.12, 2.2, COL.woodD, [wx, 0.06, wz]))
  P.push(box(5.0, 2.0, 0.1, BARK, [wx, 1.0, wz - 1.05]), box(0.1, 2.1, 2.2, BARK, [wx - 2.45, 1.05, wz]), box(0.1, 2.1, 2.2, BARK, [wx + 2.45, 1.05, wz]))
  for (const x of [-2.4, 0, 2.4]) P.push(box(0.14, 2.45, 0.14, COL.woodD, [wx + x, 1.22, wz + 1.05]))
  P.push(box(5.6, 0.12, 2.9, '#3d3530', [wx, 2.38, wz + 0.05], [-0.18, 0, 0]))
  for (const side of [-1, 1])
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 8; i++) {
        const x = wx + side * (0.32 + i * 0.26), y = 0.26 + row * 0.33
        P.push(rod([x, y, wz - 0.85], [x, y, wz + 0.8], 0.14, (i + row) % 3 ? LOG : '#94744f', 6))
      }
  // chopping block with an axe, split logs, a sawhorse with a log, the washing line, a pump and trough
  P.push(cyl(0.36, 0.42, 0.55, '#8a6a4a', [21.4, 0.27, 1.0], [0, 0, 0], 9), cyl(0.36, 0.36, 0.02, '#c9a77a', [21.4, 0.56, 1.0], [0, 0, 0], 9))
  P.push(rod([21.38, 0.6, 0.98], [21.05, 1.28, 1.32], 0.03, COL.woodL, 4), box(0.05, 0.2, 0.26, COL.iron, [21.36, 0.66, 0.96], [0.3, 0.75, 0]))
  for (const [x, z, ry, rz] of [[20.6, 1.6, 0.4, 1.57], [22.1, 0.4, 1.9, 1.57], [21.9, 1.8, 2.8, 0], [20.9, 0.3, 0.9, 1.57], [22.4, 1.3, 0.2, 1.57]] as const)
    P.push(box(0.2, 0.46, 0.2, LOG, [x, rz ? 0.1 : 0.23, z], [0, ry, rz]))
  const [hx, hz] = [26.4, 1.6]
  for (const s of [-1, 1]) for (const t of [-1, 1]) P.push(rod([hx + s * 0.7, 0, hz + t * 0.32], [hx + s * 0.62, 0.8, hz], 0.04, COL.woodD, 4))
  P.push(box(1.5, 0.1, 0.1, COL.woodD, [hx, 0.8, hz]), rod([hx - 0.9, 0.97, hz], [hx + 0.85, 0.97, hz - 0.05], 0.15, '#94744f', 8))
  P.push(...place(laundryParts(), 24.6, 0, 5.4, 0))
  P.push(box(1.3, 0.45, 0.6, '#8b8f93', [19.9, 0.22, -3.9]), box(1.1, 0.06, 0.4, '#bfe3ef', [19.9, 0.42, -3.9]))
  P.push(cyl(0.13, 0.16, 1.1, '#2f5a46', [19.3, 0.55, -4.5], [0, 0, 0], 8), ball(0.15, 0.1, 0.15, '#2f5a46', [19.3, 1.12, -4.5]))
  P.push(box(0.08, 0.08, 0.4, '#2f5a46', [19.3, 0.86, -4.25], [-0.25, 0, 0]), rod([19.3, 1.08, -4.55], [19.3, 1.34, -5.15], 0.03, '#2f5a46', 4))
  // the sledge, barrels and a crate by the shed, a kennel
  P.push(...place([box(0.06, 0.06, 1.7, COL.iron, [-0.3, 0.03, 0]), box(0.06, 0.06, 1.7, COL.iron, [0.3, 0.03, 0]), rod([-0.3, 0.03, 0.85], [-0.3, 0.36, 1.08], 0.03, COL.iron, 4), rod([0.3, 0.03, 0.85], [0.3, 0.36, 1.08], 0.03, COL.iron, 4), ...[-0.55, -0.15, 0.25, 0.65].map((z) => box(0.78, 0.04, 0.16, COL.woodL, [0, 0.32, z])), ...[-0.6, 0.6].flatMap((z) => [rod([-0.3, 0.05, z], [-0.3, 0.3, z], 0.025, COL.woodD, 3), rod([0.3, 0.05, z], [0.3, 0.3, z], 0.025, COL.woodD, 3)]), rod([0, 0.34, 1.0], [0.4, 0.05, 1.9], 0.015, COL.rope, 3)], 28.2, 0, -1.2, 0.2))
  P.push(...place(barrelParts(), 27.6, 0, -2.9, 0.6), ...place(barrelParts(), 28.4, 0, -3.4, 1.4), ...place(crateParts(), 21.0, 0, -2.6, 0.4))
  P.push(box(1.0, 0.75, 1.2, '#a8332c', [28.4, 0.38, 5.6]), { geo: prism(1.2, 0.5, 1.3), color: '#3d3530', pos: [28.4, 0.75, 5.6], rot: [0, Math.PI / 2, 0] }, box(0.06, 0.5, 0.4, '#1b1714', [27.88, 0.3, 5.6]), cyl(0.15, 0.12, 0.08, '#2f5fb0', [27.5, 0.04, 6.1], [0, 0, 0], 8))
  return P
}

function stationParts(): Part[] {
  const P: Part[] = []
  // the Stevenson screen on its legs and the anemometer mast (its cups turn in Animated)
  const [sx, , sz] = SCREEN
  for (const [x, z] of [[-0.35, -0.3], [0.35, -0.3], [-0.35, 0.3], [0.35, 0.3]] as const) P.push(box(0.07, 1.2, 0.07, WHITE, [sx + x, 0.6, sz + z]))
  P.push(box(0.9, 0.85, 0.75, WHITE, [sx, 1.62, sz]), box(1.05, 0.08, 0.9, WHITE, [sx, 2.1, sz], [0.08, 0, 0]))
  for (let i = 0; i < 5; i++) P.push(box(0.8, 0.025, 0.02, '#c9c5bd', [sx, 1.3 + i * 0.15, sz + 0.385]))
  P.push(box(0.6, 0.06, 0.4, COL.woodD, [sx, 0.9, sz + 0.6]))
  const [ax, , az] = ANEMO
  P.push(cyl(0.05, 0.07, 4.2, '#d8d4cc', [ax, 2.1, az], [0, 0, 0], 6), cyl(0.2, 0.25, 0.15, COL.graniteD, [ax, 0.07, az], [0, 0, 0], 8))
  P.push(box(0.9, 0.03, 0.03, '#d8d4cc', [ax, 3.7, az], [0, 0.7, 0]), box(0.25, 0.25, 0.02, '#d8d4cc', [ax + Math.cos(0.7) * 0.5, 3.7, az - Math.sin(0.7) * 0.5], [0, 0.7, 0]))
  for (const s of [-1, 1]) P.push(rod([ax, 0.1, az + s * 1.4], [ax, 3.4, az], 0.008, '#2f2a28', 3))
  return P
}

function cellarParts(): Part[] {
  const [x, , z] = CELLAR
  return [
    dome(3.4, 2.1, 3.0, '#6f665c', [x, -0.05, z]),
    box(2.8, 2.3, 2.0, COL.granite, [x, 1.15, z + 2.1]),
    box(3.0, 0.3, 2.2, COL.graniteD, [x, 2.4, z + 2.1]),
    box(1.2, 1.75, 0.08, BARK, [x, 0.92, z + 3.12]),
    box(0.08, 0.08, 0.3, COL.iron, [x + 0.42, 0.95, z + 3.2]),
    box(1.6, 0.14, 0.8, COL.graniteD, [x, 0.07, z + 3.5]),
    dome(1.2, 0.5, 0.9, COL.snow, [x - 2.1, 0, z + 2.6]),
    cyl(0.12, 0.12, 0.7, '#3a3230', [x + 0.9, 2.3, z - 0.6], [0, 0, 0], 6),
  ]
}

/** Where the spoke path meets the pad: a gateway arch, the snowman, snow-laden shrubs, the sheepfold's hay rack. */
function arrivalParts(): Part[] {
  const P: Part[] = []
  const z = GATE_Z
  for (const s of [-1, 1]) {
    P.push(box(0.8, 3.4, 0.8, COL.granite, [s * 3.3, 1.7, z]), box(1.0, 0.2, 1.0, COL.graniteD, [s * 3.3, 3.5, z]))
    P.push(glow(box(0.24, 0.32, 0.24, '#ffd58f', [s * 3.3, 3.82, z]), 3), cone(0.22, 0.2, COL.iron, [s * 3.3, 4.08, z], [0, Math.PI / 4, 0], 4))
  }
  P.push(torus(3.3, 0.08, COL.iron, [0, 3.4, z], [0, 0, 0], Math.PI, 20), torus(2.95, 0.05, COL.iron, [0, 3.4, z], [0, 0, 0], Math.PI, 18))
  for (let i = 1; i < 8; i++) {
    const a = (i / 8) * Math.PI
    P.push(rod([Math.cos(a) * 2.95, 3.4 + Math.sin(a) * 2.95, z], [Math.cos(a) * 3.3, 3.4 + Math.sin(a) * 3.3, z], 0.035, COL.iron, 3))
  }
  // the hanging board with a little red-and-white lighthouse painted on it
  for (const x of [-0.55, 0.55]) P.push(rod([x, 6.62, z], [x, 5.95, z], 0.02, COL.iron, 3))
  P.push(box(1.6, 0.6, 0.07, '#2c4a5a', [0, 5.65, z]), box(1.7, 0.08, 0.09, COL.woodD, [0, 5.98, z]))
  for (let i = 0; i < 4; i++) P.push(box(0.16 - i * 0.015, 0.09, 0.03, i % 2 ? WHITE : RED, [-0.35, 5.45 + i * 0.09, z + 0.05]))
  P.push(glow(box(0.11, 0.07, 0.03, '#ffe2a0', [-0.35, 5.84, z + 0.05]), 3), box(0.7, 0.06, 0.03, WHITE, [0.25, 5.62, z + 0.05]), box(0.5, 0.06, 0.03, WHITE, [0.15, 5.5, z + 0.05]))
  // a Christmas tree of stacked lobster creels, strung with lights, a star on top
  {
    const [lx, lz] = POT_TREE
    const tiers: [number, number][] = [[9, 2.0], [7, 1.55], [5, 1.1], [3, 0.62], [1, 0]]
    tiers.forEach(([n, r], k) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + k * 0.35
        P.push(...place(creelParts(), lx + Math.sin(a) * r, k * 0.6, lz + Math.cos(a) * r, a))
      }
    })
    for (let i = 0; i < 26; i++) {
      const t = i / 26, a = t * Math.PI * 7
      const r = 2.45 - t * 2.2
      P.push(glow(ball(0.08, 0.08, 0.08, FAIRY[i % 4], [lx + Math.sin(a) * r, 0.5 + t * 2.6, lz + Math.cos(a) * r]), 3.2))
    }
    P.push(glow(ball(0.24, 0.26, 0.08, '#ffe27a', [lx, 3.38, lz]), 4), cyl(0.04, 0.04, 0.3, COL.woodD, [lx, 3.1, lz], [0, 0, 0], 4))
    for (const [a, c] of [[0.6, COL.orange], [2.7, '#d8462e'], [4.6, '#e8c35a']] as const) P.push(...place(buoyParts(c), lx + Math.sin(a) * 2.25, 0, lz + Math.cos(a) * 2.25, a, 0.6))
  }
  // the snowman greeting arrivals
  P.push(...place(snowmanParts(), SNOWMAN[0], 0, SNOWMAN[2], -0.7))
  // juniper shrubs under snow along the avenue and the walls
  SHRUBS.forEach(([x, sz, s], i) => {
    P.push(rock(1.1 * s, 0.7 * s, 0.95 * s, i % 2 ? '#2f4a3a' : '#3a5543', [x, 0.25 * s, sz], [0, i * 1.3, 0], 60 + i))
    P.push(dome(0.85 * s, 0.32 * s, 0.75 * s, COL.snow, [x + 0.1 * s, 0.62 * s, sz], [0, i * 0.7, 0]))
  })
  // the sheepfold's hurdle gate and hay rack
  P.push(...place([box(0.05, 0.9, 2.2, COL.woodL, [0, 0.5, 0]), box(0.06, 0.08, 2.3, COL.woodD, [0, 0.9, 0]), box(0.06, 0.08, 2.3, COL.woodD, [0, 0.3, 0])], FOLD.x + FOLD.r + 0.9, 0, FOLD.z + 0.9, 0.45, 1, 0, -0.12))
  P.push(...place([...[-0.7, 0.7].flatMap((x) => [rod([x, 0, -0.35], [x, 1.1, 0], 0.05, COL.woodD, 4), rod([x, 0, 0.35], [x, 1.1, 0], 0.05, COL.woodD, 4)]), box(1.5, 0.06, 0.06, COL.woodD, [0, 1.1, 0]), box(1.3, 0.45, 0.5, '#c9b46e', [0, 0.85, 0]), dome(0.6, 0.12, 0.25, COL.snow, [0, 1.08, 0])], FOLD.x - 1.6, 0, FOLD.z + 1.2, 0.9))
  return P
}
/** Shrubs: [x, z, size]. */
const SHRUBS: [number, number, number][] = [
  [-5.4, 17.2, 1.0], [5.8, 21.4, 0.9], [-6.0, 30.6, 1.1], [5.6, 33.2, 0.8], [-9.0, 22.4, 0.8], [11.2, 28.4, 1.0],
  [13.8, 13.8, 0.8], [-6.2, 40.5, 0.9], [7.2, 38.6, 1.0], [-17.6, 24.5, 0.9], [-30.6, 32.5, 1.0], [16.4, 23.5, 0.8],
]

const interior = memo(() => buildProp(towerInteriorParts()))
/** The tower's one trimesh collider, as TrimeshCollider args (with FIX_INTERNAL_EDGES, which the typings omit). */
const towerArgs = memo(() => {
  const { vertices, indices } = towerCollider()
  return [vertices, indices, TOWER_TRIMESH_FLAGS] as unknown as [Float32Array, Uint32Array]
})

const buildings = memo(() =>
  buildProp([...towerParts(), ...cottageParts(), ...knollTopParts(), ...stairParts(), ...baseParts(), ...yardParts(), ...stationParts(), ...cellarParts(), ...arrivalParts()]),
)

// ---------------------------------------------------------------------------------------------------------
// Flagstone paths (cleared of snow, drawn with the bare material so they stay grey)

const P_MAIN: [number, number][] = [[0.5, 14], [2.5, 10.5], [6, 7], [9.5, 3.8], [12.4, 0.6], [13.6, -3.0]]
const P_JETTY: [number, number][] = [[2.5, 10.5], [-1, 9.2], [-4.5, 8.0], [-8.0, 6.9], [-10.0, 6.1]]
const P_YARD: [number, number][] = [[12.4, 0.6], [15.5, 0.9], [18.6, 0.9]]
const P_TOWER: [number, number][] = [[-0.9, -3.0], [0.8, -5.6], [2.6, -7.0], [4, -7.55]]
const P_COTTAGE: [number, number][] = [[-0.9, -3.0], [-2.2, -7.5], [-3.4, -10.5], [-4.1, -12.7]]
const FLAG_STONE = ['#8d8b88', '#9b9894', '#85827e', '#a29f9a']

const paving = memo(() => {
  const rand = rng(8803)
  const P: Part[] = []
  const lay = (path: [number, number][], y: number, two: boolean) => {
    for (let s = 0; s + 1 < path.length; s++) {
      const [ax, az] = path[s], [bx, bz] = path[s + 1]
      const L = Math.hypot(bx - ax, bz - az)
      const n = Math.max(1, Math.round(L / 0.74))
      const tx = (bx - ax) / L, tz = (bz - az) / L
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n
        for (const o of two ? [-0.46, 0.46] : [0]) {
          const x = ax + (bx - ax) * t - tz * o + (rand() - 0.5) * 0.16
          const z = az + (bz - az) * t + tx * o + (rand() - 0.5) * 0.16
          P.push({ ...cyl(1, 1, 0.07, FLAG_STONE[Math.floor(rand() * 4)], [x, y, z], [0, rand() * 3, 0], 7), scale: [0.37 + rand() * 0.12, 1, 0.31 + rand() * 0.1] })
        }
      }
    }
  }
  lay(P_MAIN, 0.035, true)
  lay(P_JETTY, 0.035, false)
  lay(P_YARD, 0.035, false)
  lay(P_TOWER, TOP + 0.035, false)
  lay(P_COTTAGE, TOP + 0.035, false)
  return buildProp(P).solid!
})

// ---------------------------------------------------------------------------------------------------------
// The beam, the chimney smoke, the anemometer cups, the pond ice

/** Both beams in one open, additive mesh: from just outside the glazing (r 0.3) out to 30 m (r 3), fading out. */
function makeBeamGeo() {
  const x0 = 1.65, L = 30 - x0
  const one = new THREE.CylinderGeometry(3.0, 0.3, L, 20, 6, true)
  one.rotateZ(-Math.PI / 2)
  one.translate(x0 + L / 2, 0, 0)
  const two = one.clone().rotateY(Math.PI)
  const g = mergeGeometries([one, two], false)
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (Math.abs(p.getX(i)) - x0) / L))
    const f = Math.pow(1 - t, 1.5) * (0.55 + 0.45 * Math.min(1, t * 6))
    col.set([f, f, f], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeBoundingSphere()
  return g
}
const beamGeo = memo(makeBeamGeo)
const BEAM_OPACITY = 0.3
const beamMat = memo(
  () =>
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.0, 0.85, 0.55),
      vertexColors: true,
      transparent: true,
      opacity: BEAM_OPACITY,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
)
const smokeGeo = memo(() => new THREE.IcosahedronGeometry(1, 1))
const smokeMat = memo(() => new THREE.MeshStandardMaterial({ color: '#e9edf0', roughness: 1, transparent: true, opacity: 0.5, depthWrite: false, flatShading: true }))
const iceMat = memo(() => new THREE.MeshStandardMaterial({ color: '#9fd0e3', roughness: 0.12, metalness: 0.15 }))
const cups = memo(() => {
  const P: Part[] = []
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    P.push(rod([0, 0, 0], [Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45], 0.012, '#d8d4cc', 3))
    P.push(dome(0.09, 0.09, 0.09, '#d8d4cc', [Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45], [0, a, Math.PI / 2]))
  }
  P.push(cyl(0.04, 0.04, 0.12, '#d8d4cc', [0, 0, 0], [0, 0, 0], 6))
  return buildProp(P).solid!
})
const SMOKE_N = 9
const _o = new THREE.Object3D()
const _lens = new THREE.Vector3()

function Animated() {
  const beam = useRef<THREE.Group>(null)
  const beamMesh = useRef<THREE.Mesh>(null)
  const lensKnown = useRef(false)
  const spin = useRef<THREE.Mesh>(null)
  const smoke = useRef<THREE.InstancedMesh>(null)
  const pose = (t: number) => {
    const s = smoke.current
    if (!s) return
    for (let k = 0; k < SMOKE_N; k++) {
      const life = (t * 0.15 + k / SMOKE_N) % 1
      const fade = life > 0.8 ? (1 - life) / 0.2 : 1
      _o.position.set(CHIMNEY[0] + life * 4.5 + Math.sin(life * 6 + k) * 0.3, CHIMNEY[1] + 0.5 + life * 7, CHIMNEY[2] - life * 2.5)
      _o.rotation.set(life * 2, k, 0)
      _o.scale.setScalar((0.3 + life * 1.4) * fade)
      _o.updateMatrix()
      s.setMatrixAt(k, _o.matrix)
    }
    s.instanceMatrix.needsUpdate = true
  }
  useLayoutEffect(() => pose(0))
  useFrame(({ clock, camera }, dt) => {
    const g = beam.current
    if (g) {
      g.rotation.y = beamAngle()
      // the beam fades out as the camera nears the lens, so it never fills the view from the gallery
      if (!lensKnown.current) {
        g.getWorldPosition(_lens)
        lensKnown.current = true
      }
      const t = Math.min(1, Math.max(0, (camera.position.distanceTo(_lens) - 12) / 18))
      const o = BEAM_OPACITY * t * t * (3 - 2 * t)
      beamMat().opacity = o
      if (beamMesh.current) beamMesh.current.visible = o > 0.004
    }
    if (spin.current) spin.current.rotation.y += dt * 3.2
    pose(clock.elapsedTime)
  })
  return (
    <>
      <group ref={beam} position={[LENS.x, LENS.y, LENS.z]}>
        <mesh name="air-beam" ref={beamMesh} geometry={beamGeo()} material={beamMat()} renderOrder={10} />
      </group>
      <mesh name="air-anemometer" ref={spin} geometry={cups()} material={propMaterial()} position={[ANEMO[0], 4.25, ANEMO[2]]} />
      <instancedMesh name="air-smoke" ref={smoke} args={[smokeGeo(), smokeMat(), SMOKE_N]} frustumCulled={false} />
    </>
  )
}

// ---------------------------------------------------------------------------------------------------------

/** Kit pines round the pad's edge: [x, z, scale, yaw]. */
const PINES: [number, number, number, number][] = [
  [-21, -9, 0.7, 0.2], [-31, -5, 0.75, 1.4], [-34, 2.5, 0.6, 2.2], [-30.5, 11, 0.55, 0.7], [-22, -31, 0.7, 1.0],
  [-29.5, -25, 0.6, 2.6], [21, -31, 0.65, 1.9], [27, -24.5, 0.55, 0.4], [23, -12.5, 0.6, 1.1], [38.5, -12.5, 0.6, 2.9],
  [37.5, 9.5, 0.5, 0.5], [-24.5, 21.5, 0.6, 1.6], [-31, 18.5, 0.5, 2.0], [26.5, 21.5, 0.55, 0.9], [21.5, 2.0, 0.5, 2.4],
  [-15, 38, 0.65, 0.6], [21, 36, 0.55, 1.3], [-33, 27, 0.6, 2.7],
]

export function Lighthouse() {
  const b = buildings()
  const inside = interior()
  const zc = (STAIR.z0 + STAIR.z1) / 2, hz = (STAIR.z1 - STAIR.z0) / 2
  const rampLen = Math.hypot(STAIR.x0 - STAIR.x1, TOP)
  const rampAng = -Math.atan2(TOP, STAIR.x0 - STAIR.x1)
  const [tx] = TOWER
  const [cx, , cz] = COTTAGE
  return (
    <group>
      <mesh name="knoll" geometry={stone()} material={propMaterial()} castShadow receiveShadow />
      <mesh name="lighthouse" geometry={b.solid!} material={propMaterial()} castShadow receiveShadow />
      {b.glow && <mesh name="lighthouse~glow" geometry={b.glow} material={glowMaterial()} />}
      <mesh name="paths" geometry={paving()} material={propMaterialBare()} receiveShadow />
      <mesh name="pond-ice" material={iceMat()} position={[POND.x, 0.05, POND.z]} receiveShadow>
        <cylinderGeometry args={[POND.r, POND.r, 0.1, 30]} />
      </mesh>
      <Animated />
      <Detail range={70}>
        <mesh name="lighthouse-inside" geometry={inside.solid!} material={propMaterialBare()} receiveShadow />
        {inside.glow && <mesh name="lighthouse-inside~glow" geometry={inside.glow} material={glowMaterial()} />}
      </Detail>
      <group name="pines">
        <Detail range={150}>
          {PINES.map(([x, z, s, r], i) => (
            <Pine key={i} position={[x, 0, z]} scale={s} rot={r} />
          ))}
        </Detail>
      </group>
      <RigidBody type="fixed" colliders={false}>
        {/* the knoll's core and every lower column round it */}
        <CuboidCollider args={[(CORE_BOX.x1 - CORE_BOX.x0) / 2, TOP / 2, (CORE_BOX.z1 - CORE_BOX.z0) / 2]} position={[(CORE_BOX.x0 + CORE_BOX.x1) / 2, TOP / 2, (CORE_BOX.z0 + CORE_BOX.z1) / 2]} />
        {KNOLL.filter((c) => c.ring > 0 && c.h > 0.75).map((c, i) => (
          <CylinderCollider key={i} args={[c.h / 2, 1.12]} position={[c.x, c.h / 2, c.z]} />
        ))}
        {/* stair: a slab along the nosings, the landing, the parapet */}
        <CuboidCollider args={[rampLen / 2, 0.1, hz]} position={[(STAIR.x0 + STAIR.x1) / 2 + 0.1 * Math.sin(rampAng), TOP / 2 + RISE / 2 - 0.1 * Math.cos(rampAng), zc]} rotation={[0, 0, rampAng]} />
        <CuboidCollider args={[(STAIR.x1 - LANDING_X0) / 2, TOP / 2, hz]} position={[(STAIR.x1 + LANDING_X0) / 2, TOP / 2, zc]} />
        <CuboidCollider args={[rampLen / 2, 0.6, 0.06]} position={[(STAIR.x0 + STAIR.x1) / 2, TOP / 2 + 0.6, STAIR.z1 - 0.12]} rotation={[0, 0, rampAng]} />
        {/* rails round the top */}
        {RAILS.map(([ax, az, bx, bz], i) => (
          <CuboidCollider key={i} args={[Math.max(0.08, Math.abs(bx - ax) / 2), 0.6, Math.max(0.08, Math.abs(bz - az) / 2)]} position={[(ax + bx) / 2, TOP + 0.6, (az + bz) / 2]} />
        ))}
        {/* the tower (shell with both doorways, floor, spiral ramp, landing, gallery and railing), its open door
            leaf, the alcove's piers and step; then the cottage, oil store, bell, mast, fir and garden fence */}
        <TrimeshCollider args={towerArgs()} />
        <CuboidCollider args={[DOOR_LEAF_COL[0], DOOR_LEAF_COL[1], DOOR_LEAF_COL[2]]} position={[DOOR_LEAF_COL[3], DOOR_LEAF_COL[4], DOOR_LEAF_COL[5]]} rotation={[0, DOOR_LEAF_COL[6], 0]} />
        <CuboidCollider args={[0.16, 1.45, 1.05]} position={[tx - 1.18, ALCOVE_FLOOR + 1.45, ALCOVE_Z + 0.95]} />
        <CuboidCollider args={[0.16, 1.45, 1.05]} position={[tx + 1.18, ALCOVE_FLOOR + 1.45, ALCOVE_Z + 0.95]} />
        <CuboidCollider args={[1.4, 0.2, 1.05]} position={[tx, TOP + 0.2, ALCOVE_Z + 0.95]} />
        <CuboidCollider args={[3.2, 2.0, 2.4]} position={[cx, TOP + 2.0, cz]} />
        <CuboidCollider args={[0.5, 1.0, 1.6]} position={[cx - 3.5, TOP + 1.0, cz]} />
        <CuboidCollider args={[1.75, 1.4, 1.55]} position={[9.8, TOP + 1.4, -19.2]} />
        <CuboidCollider args={[1.1, 1.5, 0.2]} position={[BELL[0], TOP + 1.5, BELL[2]]} />
        <CylinderCollider args={[5, 0.16]} position={[MAST[0], TOP + 5, MAST[2]]} />
        <CylinderCollider args={[1.2, 0.9]} position={[XMAS[0], TOP + 1.2, XMAS[2]]} />
        <CuboidCollider args={[3.9, 0.5, 0.08]} position={[-5.7, TOP + 0.5, -21.3]} />
        <CuboidCollider args={[0.08, 0.5, 1.35]} position={[-9.6, TOP + 0.5, -19.95]} />
        <CuboidCollider args={[0.08, 0.5, 1.35]} position={[-1.8, TOP + 0.5, -19.95]} />
        {/* boat shed, creels, crates, pots, dory */}
        <CuboidCollider args={[2.1, 1.9, 2.7]} position={[SHED[0], 1.9, SHED[2]]} />
        <CuboidCollider args={[2.1, 0.3, 0.38]} position={[-4.27, 0.3, 1.6]} />
        <CuboidCollider args={[0.55, 0.6, 0.38]} position={[-5.3, 1.2, 1.6]} />
        <CuboidCollider args={[0.55, 0.9, 0.38]} position={[-2.7, 0.9, 1.62]} />
        <CuboidCollider args={[0.5, 0.3, 0.36]} position={[-5.4, 0.3, 2.95]} rotation={[0, 0.5, 0]} />
        <CuboidCollider args={[0.5, 0.6, 0.4]} position={[SHED[0] - 2.6, 0.6, SHED[2] + 1.2]} />
        <CuboidCollider args={[0.9, 0.6, 0.9]} position={[-12.0, 0.6, 2.6]} />
        <CuboidCollider args={[2.2, 0.75, 0.85]} position={[DORY[0], 0.75, DORY[2]]} rotation={[0, 0.1, 0]} />
        {/* the rowboat's sides, so a gift can sit in it; the jetty */}
        <group position={BOAT} rotation={[0, BOAT_YAW, 0]}>
          <CuboidCollider args={[0.08, 0.32, 1.6]} position={[0.68, 0.34, -0.1]} />
          <CuboidCollider args={[0.08, 0.32, 1.6]} position={[-0.68, 0.34, -0.1]} />
          <CuboidCollider args={[0.6, 0.32, 0.08]} position={[0, 0.34, -1.78]} />
          <CuboidCollider args={[0.4, 0.32, 0.3]} position={[0, 0.34, 1.55]} />
        </group>
        <CuboidCollider args={[1.8, 0.18, 1.5]} position={[-11.9, 0.2, 6.1]} />
        {/* the yard: walls, woodshed, trough, washing poles, kennel */}
        {WALLS.map(([ax, az, bx, bz], i) => (
          <CuboidCollider key={i} args={[Math.hypot(bx - ax, bz - az) / 2, 0.55, 0.4]} position={[(ax + bx) / 2, 0.55, (az + bz) / 2]} rotation={[0, Math.atan2(-(bz - az), bx - ax), 0]} />
        ))}
        <CuboidCollider args={[2.55, 1.2, 1.15]} position={[24, 1.2, -4.3]} />
        <CuboidCollider args={[0.7, 0.3, 0.35]} position={[19.9, 0.3, -3.9]} />
        <CylinderCollider args={[1.05, 0.12]} position={[22.1, 1.05, 5.4]} />
        <CylinderCollider args={[1.05, 0.12]} position={[27.1, 1.05, 5.4]} />
        <CuboidCollider args={[0.55, 0.5, 0.65]} position={[28.4, 0.5, 5.6]} />
        {/* weather station, root cellar, buoy tree, finger post, lamps, big boulders */}
        <CuboidCollider args={[0.5, 1.1, 0.45]} position={[SCREEN[0], 1.1, SCREEN[2]]} />
        <CylinderCollider args={[2.1, 0.12]} position={[ANEMO[0], 2.1, ANEMO[2]]} />
        <CylinderCollider args={[1.1, 3.0]} position={[CELLAR[0], 1.1, CELLAR[2]]} />
        <CuboidCollider args={[1.45, 1.2, 1.05]} position={[CELLAR[0], 1.2, CELLAR[2] + 2.1]} />
        <CylinderCollider args={[1.7, 0.3]} position={[-2.6, 1.7, 11.4]} />
        <CylinderCollider args={[1.2, 0.12]} position={[0.4, 1.2, 11.0]} />
        {LAMPS.map(([x, z], i) => (
          <CylinderCollider key={i} args={[1.3, 0.12]} position={[x, 1.3, z]} />
        ))}
        {BOULDERS.filter((r) => r[2] >= 1.2).map(([x, z, s], i) => (
          <CylinderCollider key={i} args={[0.45 * s, 0.95 * s]} position={[x, 0.45 * s, z]} />
        ))}
        {/* the arrival: gateway pillars, snowman, the sheepfold ring */}
        <CuboidCollider args={[0.4, 1.75, 0.4]} position={[-3.3, 1.75, GATE_Z]} />
        <CuboidCollider args={[0.4, 1.75, 0.4]} position={[3.3, 1.75, GATE_Z]} />
        <CylinderCollider args={[1.1, 0.6]} position={[SNOWMAN[0], 1.1, SNOWMAN[2]]} />
        <CylinderCollider args={[1.5, 2.3]} position={[POT_TREE[0], 1.5, POT_TREE[1]]} />
        {FOLD_SEGS.map(([x, z, ry], i) => (
          <CuboidCollider key={i} args={[1.2, 0.5, 0.38]} position={[x, 0.5, z]} rotation={[0, ry, 0]} />
        ))}
      </RigidBody>
      <group name="name-sign">
        <NameSign text="Lighthouse" position={[6.8, 0, GATE_Z + 1.4]} />
      </group>
      <pointLight name="porch-light" position={[tx, ALCOVE_FLOOR + 2.6, ALCOVE_Z + 2.6]} color="#ffcf8a" intensity={12} distance={18} decay={2} />
    </group>
  )
}
