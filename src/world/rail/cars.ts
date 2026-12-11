/**
 * The ring trains' cars as geometry (build-rail.md P0; train.md §5.5; rollingStock.ts's header has the frame and the
 * coach's numbers): a storybook 4-4-0 with its tender, the clerestory coach, and the last coach with its balcony.
 * Each car is one solid geometry and one glow geometry, drawn instanced for every train (trainSet.ts).
 *
 * **Frame:** car-local, x forward from the car's centre, y up from the rail top, z right. The Express at Central
 * (station/poi.ts) is the model: its palette, the engine's front end, boiler and fittings stand where its own do, RAIL_TOP
 * lower (it measures from the bed). What differs, and why:
 * - The engine's cab floor is at y 0.75 and its frame and running board end at x −2.6, so the footplate rider's legs
 *   (seat 95: x −3.4, z −0.55, soles at 0.75) stand clear. Its front wall has open spectacle windows outboard of the
 *   boiler, so a rider can look along it.
 * - The coach's floor tops out at 0.72, under Central's interior floor (0.75); its underframe tops out at 0.62; its
 *   wheels are r 0.3; its roof's underside is above 3.12 (3.55 under the clerestory), over Central's ceilings. Its four
 *   open windows a side (1.6 × 1.0 m, sill 1.67) match Central's interior. Its doors, one at each end of each side (the
 *   last coach's front end only), are closed panels in the wall at x ±4.2 … ±4.9; Central's Interior draws its own a
 *   little wider (|x| 4.12 … 4.9), and its board and alight glides pass through their centres (±4.55).
 * - The last coach's body ends at x −3.9, in an end wall (x −3.90 … −3.84) with a closed door, 0.8 × 1.9 m at z 0: its
 *   balcony (x −5 … −3.9, floor 0.75) has a railing with a top at 1.75, open each side between the brass post at x −4.3
 *   (inner face −4.275) and the end wall for the step, a tail lamp, a wreath, and the roof carried over it on two posts.
 *
 * **Vertex attributes** (solid): `color` (the fixed colour, or white for the livery's parts), `liv` (0 fixed, 1 the
 * train's body colour, 2 its lining) and, on the engine only, `spin` (mode, axle x, axle y, crank phase): mode 1 turns
 * with the driving wheels, 2 is the coupling rod, 3 the connecting rod, 4 the crosshead and piston rod (trainSet.ts's
 * shader moves them by the distance run). The geometry holds the motion at rest (no distance run), so a shadow drawn
 * without the shader is still the engine's.
 *
 * Faces of a wall that look into the car take its inside colour (wood, cream), not the livery: seen through an
 * open window, a coach is panelled inside.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { B, Co, Cy, Dome, Rock, Sp, alongX, alongZ, type V3 } from '../sectors/station/parts'

/** The engine's motion (shared with trainSet.ts's shader): driving wheel radius, crank radius, connecting rod length,
 * the crosshead's height, and the drivers' axles. */
export const MOTION = { wheelR: 0.75, crankR: 0.32, rodL: 1.4, crossY: 0.79, drivers: [0.4, -1.5] as const } as const

/** The chimney's top, car-local (the smoke's source). */
export const CHIMNEY: V3 = [3.4, 4.2, 0]

/** The tender's name plates: a 2.4 × 0.525 m plate centred on each side of the tank (the atlas cell's shape). */
export const PLATE = { w: 2.4, h: 0.525, y: 1.74, z: 1.31 } as const

/** A merged car: solid (lit, instanced, livery-tinted) and glow (unlit HDR). */
export type CarGeometry = { solid: THREE.BufferGeometry; glow: THREE.BufferGeometry | null }

type Spin = readonly [mode: number, ax: number, ay: number, phase: number]
type Part = {
  geo: THREE.BufferGeometry
  color: string
  liv?: 0 | 1 | 2
  /** livery shade (1: the body colour itself) */
  shade?: number
  /** faces whose normal points along `inDir` (into the car) take this colour, and no livery */
  inner?: string
  inDir?: V3
  spin?: Spin
  /** a glowing part, at this brightness */
  glow?: number
  pos?: V3
  rot?: V3
  scale?: number | V3
}

// ---- colours (the Express's palette, station/poi.ts) -----------------------------------------------------------
const C = {
  black: '#232229',
  smokebox: '#26252b',
  iron: '#2b2a2e',
  dark: '#1e1d22',
  axle: '#3a3a40',
  steel: '#9aa0a8',
  bright: '#c0c4ca',
  buffer: '#8a8f98',
  wheel: '#a8262e',
  pilot: '#c8302a',
  copper: '#c07a3a',
  brass: '#c9a23a',
  cream: '#efe2c4',
  wood: '#6e4528',
  floor: '#5a4030',
  boards: '#6b5040',
  ceiling: '#f4ead3',
  roof: '#56565e',
  roofDark: '#46464e',
  warm: '#ffd9a0',
  fire: '#ff8a3a',
  lamp: '#fff2c0',
  red: '#ff3020',
  glass: '#2a3440',
  holly: '#2f5d45',
  berry: '#c8302a',
}

const P = (geo: THREE.BufferGeometry, color: string, pos?: V3, rot?: V3, scale?: number | V3): Part => ({ geo, color, pos, rot, scale })
/** a livery part (the body colour × shade) */
const LV = (geo: THREE.BufferGeometry, pos?: V3, rot?: V3, scale?: number | V3, shade = 1): Part => ({ geo, color: '#ffffff', liv: 1, shade, pos, rot, scale })
/** a lining part (the train's trim colour) */
const LN = (geo: THREE.BufferGeometry, pos?: V3, rot?: V3, scale?: number | V3): Part => ({ geo, color: '#ffffff', liv: 2, pos, rot, scale })
const GL = (geo: THREE.BufferGeometry, color: string, pos?: V3, glow = 2.4, rot?: V3, scale?: number | V3): Part => ({ geo, color, glow, pos, rot, scale })
/** a part with an inside colour on the faces that look along `inDir` */
const inside = (part: Part, inner: string, inDir: V3): Part => ({ ...part, inner, inDir })
const spun = (part: Part, spin: Spin): Part => ({ ...part, spin })

// ---- merging ------------------------------------------------------------------------------------------------------
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3()
const _c = new THREE.Color(), _ci = new THREE.Color()

function prep(part: Part, glow: boolean, withSpin: boolean): THREE.BufferGeometry {
  const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone()
  part.geo.dispose()
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
  if (!g.attributes.normal) g.computeVertexNormals()
  const s = part.scale ?? 1
  _m.compose(_v.set(...(part.pos ?? [0, 0, 0])), _q.setFromEuler(_e.set(...(part.rot ?? [0, 0, 0]))), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s))
  g.applyMatrix4(_m)
  const n = g.attributes.position.count
  const nor = g.attributes.normal
  _c.set(part.color)
  if (part.liv === 1 && part.shade !== undefined) _c.multiplyScalar(part.shade)
  if (glow) _c.multiplyScalar(part.glow ?? 2.4)
  if (part.inner) _ci.set(part.inner)
  const col = new Float32Array(n * 3), liv = new Float32Array(n)
  const d = part.inner ? part.inDir : undefined
  for (let i = 0; i < n; i++) {
    const turned = d !== undefined && nor.getX(i) * d[0] + nor.getY(i) * d[1] + nor.getZ(i) * d[2] > 0.5
    const c = turned ? _ci : _c
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
    liv[i] = turned ? 0 : (part.liv ?? 0)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  if (!glow) g.setAttribute('liv', new THREE.BufferAttribute(liv, 1))
  if (withSpin && !glow) {
    const sp = new Float32Array(n * 4)
    const v = part.spin ?? [0, 0, 0, 0]
    for (let i = 0; i < n; i++) sp.set(v, i * 4)
    g.setAttribute('spin', new THREE.BufferAttribute(sp, 4))
  }
  g.clearGroups()
  return g
}

function bake(parts: Part[], withSpin = false): CarGeometry {
  const merge = (list: THREE.BufferGeometry[]) => {
    if (!list.length) return null
    const g = mergeGeometries(list, false)
    if (!g) throw new Error('cars: could not merge parts')
    for (const x of list) x.dispose()
    g.computeBoundingSphere()
    return g
  }
  const solid = merge(parts.filter((p) => p.glow === undefined).map((p) => prep(p, false, withSpin)))
  const glow = merge(parts.filter((p) => p.glow !== undefined).map((p) => prep(p, true, false)))
  if (!solid) throw new Error('cars: a car with no solid parts')
  return { solid, glow }
}

/** Merged cars as one (the engine's parts); disposes of the parts' geometries. */
export function joinCars(...cars: CarGeometry[]): CarGeometry {
  const join = (list: (THREE.BufferGeometry | null)[]) => {
    const gs = list.filter((g): g is THREE.BufferGeometry => g !== null)
    if (gs.length <= 1) return gs[0] ?? null
    const g = mergeGeometries(gs, false)
    if (!g) throw new Error('cars: could not join the parts')
    for (const x of gs) x.dispose()
    g.computeBoundingSphere()
    return g
  }
  const solid = join(cars.map((c) => c.solid))
  if (!solid) throw new Error('cars: a car with no solid parts')
  return { solid, glow: join(cars.map((c) => c.glow)) }
}

/** A half cylinder lying along local X, its round side up (splashers, the clerestory roof). */
const halfAlongX = (r: number, len: number, seg: number) => new THREE.CylinderGeometry(r, r, len, seg, 1, false, 0, Math.PI)
/** A half disc standing across local Z, its round side up (splashers): a cylinder along Z, its top half. */
const halfAlongZ = (r: number, h: number, seg: number) => new THREE.CylinderGeometry(r, r, h, seg, 1, false, Math.PI / 2, Math.PI)
const SIDES = [-1, 1] as const

// ---- the engine ------------------------------------------------------------------------------------------------------

/** The rest pose of side s's crank pin on the leading driver, and its crosshead (rod geometry is built at rest). */
function crank(phase: number) {
  const ax = MOTION.drivers[0], ay = MOTION.wheelR
  const px = ax + MOTION.crankR * Math.cos(phase), py = ay + MOTION.crankR * Math.sin(phase)
  const dy = MOTION.crossY - py
  const dx = Math.sqrt(MOTION.rodL * MOTION.rodL - dy * dy)
  return { px, py, hx: px + dx, beta: Math.atan2(dy, dx) }
}

/**
 * The engine, 9.6 m (x −4.8 … 4.8): pilot and buffers, the smokebox and chimney, the boiler with its bands, dome, sandbox
 * and bell, two cylinders with their motion, a leading bogie (r 0.45) and two spoked drivers (r 0.75, quartered: the
 * right side's cranks lead), the cab (floor 0.75, open behind), a headlamp, marker lamps and the firebox's glow.
 */
export function engineGeometry(): CarGeometry {
  return joinCars(enginePart(0), enginePart(1), enginePart(2))
}

/** A third of the engine, a build job's worth: 0 the front end, frame, smokebox, boiler and leading bogie; 1 the
 * cylinders, the motion and the drivers; 2 the cab. */
export function enginePart(h: 0 | 1 | 2): CarGeometry {
  if (h === 1) return engineMotion()
  if (h === 2) return engineCab()
  const T: Part[] = []
  // ---- front end: pilot, buffer beam, buffers, coupling, marker lamps
  T.push(P(B(0.85, 0.08, 2.2), C.pilot, [4.62, 0.35, 0], [0, 0, -0.69]))
  for (const z of [-0.7, 0, 0.7]) T.push(P(B(0.8, 0.06, 0.06), C.pilot, [4.62, 0.38, z], [0, 0, -0.69]))
  T.push(P(B(0.24, 0.5, 2.7), C.pilot, [4.35, 0.74, 0]))
  for (const s of SIDES) {
    T.push(P(Cy(0.13, 0.13, 0.4, 8), C.black, [4.6, 0.74, s * 0.85], alongX), P(Cy(0.22, 0.22, 0.05, 12), C.buffer, [4.81, 0.74, s * 0.85], alongX))
    T.push(P(B(0.2, 0.24, 0.2), C.black, [4.4, 1.17, s * 0.95]), GL(Cy(0.07, 0.07, 0.03, 8), '#fff2d0', [4.51, 1.17, s * 0.95], 3, alongX))
  }
  T.push(P(B(0.3, 0.1, 0.14), C.black, [4.6, 0.74, 0]))
  // ---- frame and running board (both end at x −2.6, clear of the footplate rider), valance in the livery, lined
  T.push(P(B(6.9, 0.5, 1.15), C.black, [0.85, 0.69, 0]))
  T.push(P(B(6.5, 0.08, 2.6), C.black, [0.65, 1.21, 0]))
  for (const s of SIDES) {
    T.push(LV(B(6.5, 0.22, 0.05), [0.65, 1.09, s * 1.28]))
    T.push(LN(B(6.5, 0.03, 0.02), [0.65, 1.01, s * 1.31]))
  }
  // ---- smokebox, door with a wreath, saddle, chimney with a copper cap, headlamp
  T.push(P(Cy(0.88, 0.88, 1.3, 20), C.smokebox, [3.4, 2.04, 0], alongX), P(Cy(0.78, 0.78, 0.08, 20), '#302f36', [4.08, 2.04, 0], alongX))
  T.push(P(Cy(0.05, 0.05, 0.3, 6), C.brass, [4.16, 2.04, 0], alongX), P(B(0.04, 0.05, 1.2), '#4a4a52', [4.13, 2.34, 0]), P(B(0.04, 0.05, 1.2), '#4a4a52', [4.13, 1.74, 0]))
  T.push(P(new THREE.TorusGeometry(0.34, 0.09, 6, 16), C.holly, [4.17, 2.04, 0], [0, Math.PI / 2, 0]), P(Sp(0.08, 6, 5), C.berry, [4.22, 2.4, 0]))
  T.push(P(B(1.2, 0.6, 1.4), C.black, [3.4, 1.34, 0]))
  T.push(P(Cy(0.26, 0.31, 1.0, 12), C.black, [3.4, 3.34, 0]), P(Cy(0.4, 0.26, 0.3, 12), C.black, [3.4, 3.97, 0]), P(Cy(0.41, 0.41, 0.06, 12), C.copper, [3.4, 4.12, 0]))
  T.push(P(B(0.42, 0.42, 0.42), C.black, [3.88, 3.04, 0]), P(Co(0.3, 0.2, 4), C.black, [3.88, 3.35, 0], [0, Math.PI / 4, 0]))
  T.push(GL(Cy(0.15, 0.15, 0.04, 12), C.lamp, [4.1, 3.04, 0], 3.4, alongX))
  // ---- boiler (livery) with lining bands, dome, sandbox, bell, safety valves, whistle, handrails
  T.push(LV(Cy(0.82, 0.82, 5.35, 20), [0.075, 2.04, 0], alongX))
  for (const x of [-1.5, 0, 1.5, 2.7]) T.push(LN(Cy(0.835, 0.835, 0.07, 20), [x, 2.04, 0], alongX))
  T.push(P(Cy(0.32, 0.36, 0.45, 14), C.brass, [-0.3, 3.01, 0]), P(Dome(0.32, 14, 6), C.brass, [-0.3, 3.23, 0], [0, 0, 0], [1, 0.7, 1]))
  T.push(LV(Cy(0.26, 0.3, 0.38, 12), [1.3, 2.97, 0]), P(Dome(0.26, 12, 5), C.brass, [1.3, 3.16, 0], [0, 0, 0], [1, 0.6, 1]))
  T.push(P(Cy(0.17, 0.12, 0.24, 10), C.brass, [2.2, 3.01, 0]), P(B(0.04, 0.3, 0.3), C.black, [2.2, 2.99, 0]))
  for (const s of SIDES) T.push(P(Cy(0.06, 0.06, 0.3, 6), C.brass, [-2.1, 2.97, s * 0.12]))
  T.push(P(Cy(0.05, 0.05, 0.38, 6), C.brass, [-2.35, 3.09, 0]), P(Cy(0.08, 0.05, 0.1, 6), C.brass, [-2.35, 3.31, 0]))
  for (const s of SIDES) T.push(P(Cy(0.02, 0.02, 5.0, 4), C.brass, [0.1, 2.54, s * 0.87], alongX))
  // ---- leading bogie (r 0.45) and the drivers' axles
  for (const x of [3.5, 2.3]) {
    for (const s of SIDES) T.push(P(Cy(0.45, 0.45, 0.12, 14), C.iron, [x, 0.45, s * 0.72], alongZ), P(Cy(0.08, 0.08, 0.16, 6), C.dark, [x, 0.45, s * 0.8], alongZ))
    T.push(P(Cy(0.05, 0.05, 1.44, 6), C.axle, [x, 0.45, 0], alongZ))
  }
  for (const s of SIDES) T.push(P(B(1.7, 0.2, 0.1), C.black, [2.9, 0.45, s * 0.88]))
  for (const x of MOTION.drivers) T.push(P(Cy(0.06, 0.06, 1.44, 6), C.axle, [x, MOTION.wheelR, 0], alongZ))
  return bake(T, true)
}

function engineMotion(): CarGeometry {
  const T: Part[] = []
  // ---- cylinders, slide bars, the motion: right side (z+) at phase 0, left side a quarter behind
  for (const s of SIDES) {
    const phase = s > 0 ? 0 : Math.PI / 2
    const z = (v: number) => s * v
    T.push(P(Cy(0.32, 0.32, 1.2, 12), C.black, [2.95, MOTION.crossY, z(1.12)], alongX), P(B(1.0, 0.4, 0.3), C.black, [2.95, 1.21, z(1.12)]))
    for (const x of [2.38, 3.52]) T.push(P(Cy(0.335, 0.335, 0.06, 12), C.brass, [x, MOTION.crossY, z(1.12)], alongX))
    for (const dy of [-0.13, 0.13]) T.push(P(B(0.95, 0.05, 0.05), C.steel, [1.875, MOTION.crossY + dy, z(1.04)]))
    const k = crank(phase)
    const ax = MOTION.drivers[0], ay = MOTION.wheelR
    const mode = (m: number): Spin => [m, ax, ay, phase]
    // crosshead and piston rod (slide with the crosshead)
    T.push(spun(P(B(0.24, 0.2, 0.26), C.steel, [k.hx, MOTION.crossY, z(1.02)]), mode(4)))
    T.push(spun(P(Cy(0.035, 0.035, 0.9, 6), C.bright, [k.hx + 0.45, MOTION.crossY, z(1.12)], alongX), mode(4)))
    // connecting rod: crank pin to crosshead, turning about the pin
    const mx = (k.px + k.hx) / 2, my = (k.py + MOTION.crossY) / 2
    T.push(spun(P(B(MOTION.rodL + 0.14, 0.09, 0.05), C.steel, [mx, my, z(0.95)], [0, 0, k.beta]), mode(3)))
    // coupling rod: both crank pins, carried round with them
    const d0 = MOTION.drivers[0], d1 = MOTION.drivers[1]
    T.push(spun(P(B(d0 - d1 + 0.18, 0.1, 0.05), C.steel, [(d0 + d1) / 2 + MOTION.crankR * Math.cos(phase), k.py, z(0.87)]), mode(2)))
    // the drivers: tyre, rim, hub, five spokes through the hub, a counterweight, the crank boss and pin
    for (const x of MOTION.drivers) {
      const turn = (part: Part): Part => spun(part, [1, x, ay, 0])
      const at = (r: number, a: number): V3 => [x + r * Math.cos(a), ay + r * Math.sin(a), 0]
      const w = z(0.72)
      T.push(P(new THREE.TorusGeometry(0.695, 0.06, 6, 24), C.dark, [x, ay, w]))
      T.push(turn(P(new THREE.TorusGeometry(0.61, 0.035, 4, 20), C.wheel, [x, ay, w])))
      T.push(turn(P(Cy(0.14, 0.14, 0.16, 10), C.wheel, [x, ay, w], alongZ)))
      for (let i = 0; i < 5; i++) T.push(turn(P(B(0.05, 1.2, 0.05), C.wheel, [x, ay, w], [0, 0, (i * Math.PI) / 5 + 0.3])))
      const cw = at(0.44, phase + Math.PI)
      T.push(turn(P(B(0.42, 0.2, 0.07), C.wheel, [cw[0], cw[1], w], [0, 0, phase + Math.PI / 2])))
      const pin = at(MOTION.crankR, phase)
      T.push(turn(P(Cy(0.1, 0.1, 0.1, 8), C.black, [pin[0], pin[1], z(0.8)], alongZ)))
      T.push(turn(P(Cy(0.04, 0.04, 0.22, 6), C.bright, [pin[0], pin[1], z(0.9)], alongZ)))
      // splasher (livery) and its brass beading, fixed
      T.push(LV(halfAlongZ(0.84, 0.16, 16), [x, ay, w], alongZ))
      T.push(P(new THREE.CylinderGeometry(0.86, 0.86, 0.17, 16, 1, true, Math.PI / 2, Math.PI), C.brass, [x, ay, w], alongZ))
    }
  }
  return bake(T, true)
}

/** The cab: floor at 0.75 (x −4.85 … −2.55), front wall with open spectacle windows, short side panels, open behind. */
function engineCab(): CarGeometry {
  const T: Part[] = []
  T.push(P(B(2.3, 0.12, 2.5), C.boards, [-3.7, 0.69, 0]))
  T.push(P(B(2.2, 0.35, 2.4), C.black, [-3.7, 0.455, 0]))
  T.push(P(B(0.5, 0.1, 0.15), C.black, [-5.0, 0.6, 0]))
  const fw = -2.65
  T.push(LV(B(0.1, 1.35, 2.6), [fw, 1.425, 0]), LV(B(0.1, 0.81, 2.6), [fw, 3.155, 0]), LV(B(0.1, 0.65, 1.7), [fw, 2.425, 0]))
  for (const s of SIDES) {
    T.push(LV(B(0.1, 0.65, 0.08), [fw, 2.425, s * 1.26]))
    T.push(LN(B(0.02, 0.69, 0.04), [fw + 0.06, 2.425, s * 0.85]), LN(B(0.02, 0.04, 0.41), [fw + 0.06, 2.75, s * 1.035]))
    T.push(LV(B(0.7, 1.0, 0.08), [-2.95, 1.25, s * 1.27]), LV(B(0.45, 1.81, 0.08), [-2.825, 2.655, s * 1.27]))
    T.push(LN(B(0.72, 0.04, 0.02), [-2.95, 1.75, s * 1.31]))
    T.push(P(B(0.08, 2.81, 0.08), C.black, [-4.72, 2.155, s * 1.25]))
    T.push(P(B(0.6, 0.05, 0.28), C.black, [-4.0, 0.5, s * 1.32]), P(B(0.04, 0.5, 0.04), C.black, [-4.25, 1.0, s * 1.36]), P(B(0.04, 0.5, 0.04), C.black, [-3.75, 1.0, s * 1.36]))
  }
  T.push(P(B(2.6, 0.12, 2.75), C.black, [-3.7, 3.62, 0]), P(B(2.62, 0.06, 2.4), C.axle, [-3.7, 3.71, 0]))
  // backhead: the firebox's glow, gauge glasses, the regulator
  T.push(P(B(0.06, 1.3, 1.5), C.iron, [-2.73, 1.75, 0]), GL(B(0.04, 0.36, 0.52), C.fire, [-2.77, 1.54, 0], 3.2))
  for (const s of SIDES) T.push(P(Cy(0.09, 0.09, 0.04, 10), C.brass, [-2.75, 2.59, s * 0.35], alongX), GL(Cy(0.06, 0.06, 0.02, 8), '#f6ecd2', [-2.78, 2.59, s * 0.35], 1.4, alongX))
  T.push(P(B(0.06, 0.06, 0.5), C.brass, [-2.8, 2.34, 0.1], [0.4, 0, 0]))
  return bake(T, true)
}

// ---- the tender ------------------------------------------------------------------------------------------------------

/** The tender, 5.4 m (x −2.7 … 2.7): the tank in the livery with two lining bands and room for the name plate between
 * them, coal, a tool box, three axles (r 0.45) inside side frames, buffers behind. */
export function tenderGeometry(): CarGeometry {
  const T: Part[] = []
  T.push(P(B(5.2, 0.4, 1.2), C.black, [0, 0.59, 0]))
  T.push(LV(B(5.4, 1.6, 2.6), [0, 1.74, 0]))
  T.push(P(B(5.44, 0.12, 2.64), C.black, [0, 2.57, 0]))
  for (const y of [1.12, 2.36]) T.push(LN(B(5.42, 0.04, 2.62), [0, y, 0]))
  T.push(P(Rock(1, 33, 0.14, 2.2, 2), '#1d1d22', [0.8, 2.59, 0], [0, 0, 0], [1.9, 0.42, 1.08]))
  T.push(LV(B(1.5, 0.22, 2.4), [-1.9, 2.74, 0]))
  T.push(P(Cy(0.24, 0.24, 0.16, 10), C.black, [-2.2, 2.93, 0.5]), P(B(0.7, 0.3, 0.35), C.black, [-1.6, 3.0, -0.6]))
  T.push(P(B(0.05, 0.6, 1.0), '#1d1d22', [2.71, 2.2, 0]), P(B(0.3, 0.1, 0.15), C.black, [2.8, 0.6, 0]))
  for (const x of [-1.7, 0, 1.7]) {
    for (const s of SIDES) T.push(P(Cy(0.45, 0.45, 0.12, 14), C.iron, [x, 0.45, s * 0.72], alongZ), P(B(0.25, 0.22, 0.14), C.black, [x, 0.45, s * 1.0]))
    T.push(P(Cy(0.05, 0.05, 1.44, 6), C.axle, [x, 0.45, 0], alongZ))
  }
  for (const s of SIDES) {
    T.push(P(B(5.0, 0.3, 0.12), C.black, [0, 0.54, s * 1.0]))
    T.push(P(Cy(0.12, 0.12, 0.2, 8), C.black, [-2.78, 0.74, s * 0.85], alongX), P(Cy(0.2, 0.2, 0.05, 10), C.buffer, [-2.9, 0.74, s * 0.85], alongX))
  }
  T.push(P(B(0.16, 0.45, 2.6), C.black, [-2.62, 0.74, 0]))
  return bake(T)
}

/**
 * The tender's two name plates (one geometry, cells from the instance: trainSet.ts), u 0 … 1 and v 0 … 1 over each, so
 * each reads left to right from its own side.
 */
export function plateGeometry(): THREE.BufferGeometry {
  const { w, h, y, z } = PLATE
  const pos: number[] = [], nor: number[] = [], uv: number[] = []
  for (const s of SIDES) {
    // seen from side s, the reader's right is +x on the right (z+) side and −x on the left
    const r = s
    const corners: [number, number, number, number][] = [
      [-1, -1, 0, 0],
      [1, -1, 1, 0],
      [1, 1, 1, 1],
      [-1, -1, 0, 0],
      [1, 1, 1, 1],
      [-1, 1, 0, 1],
    ]
    for (const [a, b, u, v] of corners) {
      pos.push((r * a * w) / 2, y + (b * h) / 2, s * z)
      nor.push(0, 0, s)
      uv.push(u, v)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeBoundingSphere()
  return g
}

// ---- the coaches ------------------------------------------------------------------------------------------------------

/** The window openings along a side (x ranges), as Central's interior has them; the last coach's rear one stops at its
 * bulkhead. */
const WINDOWS: readonly (readonly [number, number])[] = [
  [2.5, 4.1],
  [0.3, 1.9],
  [-1.9, -0.3],
  [-4.1, -2.5],
]
const SILL = 1.67, HEAD = 2.67, EAVE = 3.2, WALL_Z = 1.325, WALL_T = 0.05

/**
 * A coach, 10 m (x −5 … 5), or the last coach (its body x −3.9 … 5, the balcony behind). Lower panels and the band over
 * the windows in the livery, a cream window band, lining at the waist and the cantrail, wood inside; the end doors;
 * the clerestory roof with its glowing lights; two bogies (wheels r 0.3); gangways, buffers, footboards.
 */
export function coachGeometry(last: boolean): CarGeometry {
  const T: Part[] = []
  const x0 = last ? -3.9 : -5
  const span = (a: number, b: number) => ({ len: b - a, mid: (a + b) / 2 })
  // ---- underframe, floor, under-floor boxes
  T.push(P(B(9.6, 0.22, 2.2), C.black, [0, 0.51, 0]))
  T.push(P(B(last ? 8.9 : 10, 0.1, 2.66), C.floor, [last ? 0.55 : 0, 0.67, 0]))
  T.push(P(B(1.6, 0.25, 0.5), C.black, [0, 0.275, 0.55]), P(B(1.2, 0.22, 0.4), C.black, [-1.0, 0.29, -0.5]))
  // ---- sides
  for (const s of SIDES) {
    const z = s * WALL_Z
    const into: V3 = [0, 0, -s]
    const wall = (a: number, b: number, y0: number, y1: number, liv: boolean, inner: string) => {
      const { len, mid } = span(a, b)
      const geo = B(len, y1 - y0, WALL_T)
      const pos: V3 = [mid, (y0 + y1) / 2, z]
      T.push(inside(liv ? LV(geo, pos) : P(geo, C.cream, pos), inner, into))
    }
    // lower panels between the doors (or the bulkhead), the band over the windows from end to end
    wall(last ? x0 : -4.2, 4.2, 0.55, SILL, true, C.wood)
    wall(x0, 5, HEAD, EAVE, true, C.cream)
    // window band: the pillars between the openings
    const edges: number[] = [4.2]
    for (const [a, b] of WINDOWS) edges.push(b, Math.max(a, last ? x0 + 0.1 : a))
    edges.push(last ? x0 : -4.2)
    for (let i = 0; i + 1 < edges.length; i += 2) if (edges[i] - edges[i + 1] > 0.01) wall(edges[i + 1], edges[i], SILL, HEAD, false, C.cream)
    // doors (shaded livery, a dark droplight, a brass handle) and end posts
    for (const e of last ? [1] : [1, -1]) {
      T.push(inside(LV(B(0.7, HEAD - 0.55, WALL_T), [e * 4.55, (0.55 + HEAD) / 2, s * 1.33], undefined, undefined, 0.82), C.wood, into))
      T.push(P(B(0.4, 0.42, 0.02), C.glass, [e * 4.55, 2.2, s * 1.36]), P(Sp(0.04, 5, 4), C.brass, [e * 4.28, 1.6, s * 1.37]))
      T.push(inside(LV(B(0.1, HEAD - 0.55, WALL_T), [e * 4.95, (0.55 + HEAD) / 2, z]), C.wood, into))
    }
    // lining at the waist and the cantrail; footboards
    const body = span(x0, 5)
    for (const y of [SILL, HEAD]) T.push(LN(B(body.len, 0.03, 0.02), [body.mid, y, s * 1.36]))
    T.push(P(B(body.len - 1.0, 0.05, 0.19), C.black, [body.mid, 0.425, s * 1.455]))
  }
  // ---- ends: walls (livery out, wood in), gangways, buffer beams and buffers
  const endWall = (x: number, e: number) => T.push(inside(LV(B(0.06, EAVE - 0.55, 2.6), [x, (0.55 + EAVE) / 2, 0]), C.wood, [-e, 0, 0]))
  endWall(4.97, 1)
  if (last) {
    endWall(-3.87, -1)
    T.push(P(B(0.01, 1.9, 0.8), '#3a2a20', [-3.905, 1.7, 0]), GL(B(0.01, 0.4, 0.5), C.warm, [-3.91, 2.25, 0], 1.6))
  } else endWall(-4.97, -1)
  for (const e of last ? [1] : [1, -1]) T.push(P(B(0.2, 2.2, 1.1), C.dark, [e * 5.1, 1.82, 0]))
  for (const e of [1, -1]) {
    T.push(P(B(0.12, 0.3, 2.5), C.black, [e * 4.94, 0.55, 0]))
    for (const s of SIDES) T.push(P(Cy(0.11, 0.11, 0.2, 8), C.black, [e * 5.08, 0.74, s * 0.85], alongX), P(Cy(0.19, 0.19, 0.05, 10), C.buffer, [e * 5.2, 0.74, s * 0.85], alongX))
  }
  // ---- roof: lower slabs from the eaves to the clerestory, its walls with lights, the clerestory's round top
  const roof = span(-5.1, 5.1)
  const a = Math.atan2(0.37, 0.82)
  for (const s of SIDES) {
    T.push(inside(P(B(roof.len, 0.06, 0.9), C.roof, [roof.mid, 3.385, s * 1.01], [s * a, 0, 0]), C.ceiling, [0, -1, 0]))
    T.push(inside(P(B(roof.len - 0.2, 0.4, 0.04), C.roofDark, [roof.mid, 3.76, s * 0.62]), C.ceiling, [0, 0, -s]))
    for (const x of [-3.6, -1.8, 0, 1.8, 3.6]) T.push(GL(B(0.7, 0.18, 0.02), C.warm, [x, 3.76, s * 0.645], 1.3))
  }
  T.push(P(halfAlongX(0.72, roof.len - 0.2, 12), C.roof, [roof.mid, 3.96, 0], alongX, [0.49, 1, 1]))
  for (const x of [-3, -1, 1, 3]) T.push(P(Cy(0.07, 0.09, 0.1, 8), C.iron, [x, 4.32, 0]))
  // ---- bogies: pivots 1.9 from the ends (BOGIE_INSET), wheelbase 1.5
  for (const bx of [3.1, -3.1]) {
    T.push(P(B(0.3, 0.16, 1.9), '#2e2b2b', [bx, 0.5, 0]))
    for (const s of SIDES) T.push(P(B(2.3, 0.18, 0.08), '#2e2b2b', [bx, 0.34, s * 0.86]))
    for (const wx of [bx - 0.75, bx + 0.75]) {
      for (const s of SIDES) T.push(P(Cy(0.3, 0.3, 0.1, 12), C.iron, [wx, 0.3, s * 0.72], alongZ), P(B(0.2, 0.18, 0.12), C.black, [wx, 0.3, s * 0.86]))
      T.push(P(Cy(0.04, 0.04, 1.44, 5), C.axle, [wx, 0.3, 0], alongZ))
    }
  }
  // ---- the last coach's balcony: floor at 0.75, railing (top 1.75) open by the bulkhead for the steps (out to |z|
  // 1.55, as far as the footboards: at 1.57 a step's corner passed 9 mm from Central's P2 face on its curve), roof
  // posts, tail lamp, a wreath
  if (last) {
    T.push(P(B(1.1, 0.12, 2.66), C.floor, [-4.45, 0.69, 0]))
    for (const s of SIDES) {
      T.push(P(B(0.06, 2.45, 0.06), C.black, [-4.97, 1.975, s * 1.25]))
      for (const z of [s * 1.28, s * 0.45]) T.push(P(B(0.05, 1.0, 0.05), C.brass, [-4.97, 1.25, z]))
      T.push(P(B(0.05, 1.0, 0.05), C.brass, [-4.3, 1.25, s * 1.28]))
      for (const y of [1.75, 1.3]) T.push(P(B(0.7, 0.04, 0.04), C.brass, [-4.635, y, s * 1.28]))
      T.push(P(B(0.4, 0.05, 0.28), C.black, [-4.1, 0.45, s * 1.41]))
    }
    for (const y of [1.75, 1.3]) T.push(P(B(0.04, 0.04, 2.6), C.brass, [-4.97, y, 0]))
    T.push(P(B(0.2, 0.24, 0.2), C.black, [-5.07, 1.2, 0.75]), GL(Cy(0.08, 0.08, 0.03, 8), C.red, [-5.18, 1.2, 0.75], 3.2, alongX))
    T.push(P(new THREE.TorusGeometry(0.28, 0.08, 6, 14), C.holly, [-5.02, 1.45, -0.6], [0, Math.PI / 2, 0]), P(Sp(0.07, 6, 5), C.berry, [-5.06, 1.72, -0.6]))
  }
  return bake(T)
}
