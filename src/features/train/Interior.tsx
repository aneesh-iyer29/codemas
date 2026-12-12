/**
 * The rider's coach from inside (build-central.md change 12; train.md §5.5): wood panelling and a cream window band
 * with the four open windows a side, green velvet bay seats, brass luggage racks, a clerestory ceiling with four warm
 * lamps, end bulkheads with their doors. Two draws, about 1.6k triangles, no lights (a warm emissive reads lamp-lit).
 *
 * Built in the coach's frame (rail's car frame: x forward from the car's centre, y up from the rail top, z right), so
 * the camera rig moves it to the rider's coach each frame (`placeInterior`, from the module's `camera`), from the same
 * rail-time sample the seat and the coaches use. Double-sided, with normals from each quad's winding, so every face
 * lights right from whichever side it's seen. The coach is 10 m long and 2.7 m wide; the walls sit 0.1 m inside
 * rail's body, the windows match its openings (1.6 × 1.0 m, sill 1.67 m above the rail top).
 *
 * The last coach has its own shell: its body ends at rail's end wall (rules.ts `END_DOOR`), with the balcony behind,
 * so its room stops just inside that wall, at a bulkhead with a door where rail draws the end door outside. It has no
 * rear side doors, and its rear windows stop at the end wall as rail's do. Either shell shows, never both.
 */
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { warmPrograms } from '../../activity'
import { SEATS, carPose, seatLocal } from '../../world/rail/timetable'
import type { RailPose } from '../../world/rail/timetable'
import { END_DOOR, LAST_CAR } from './rules'

// ---- the coach's numbers (car-local, metres) -------------------------------------------------------------------------
const HALF_L = 4.9 // bulkheads
const WALL_Z = 1.25 // inner face of the side walls (body half-width 1.35)
const BODY_Z = 1.35
const FLOOR = SEATS.floorY
const SILL = 1.67
const HEAD = 2.67
const CEIL = 3.12
const CLERE = 3.55
const CLERE_Z = 0.55
const WIN_W = 1.6
const DOOR_X0 = 4.12 // the vestibule's side doors, x 4.12…4.9 at each end
const BAYS = SEATS.bays
// the last coach's rear bulkhead: 4 cm inside rail's end wall (inner face x −3.84), as the others stand inside theirs,
// with rail's end door (0.8 × 1.9 m from the floor, centred)
const LAST_X0 = END_DOOR.x + 0.1
const LAST_DOOR_Z = END_DOOR.halfZ
const LAST_DOOR_TOP = FLOOR + END_DOOR.h

/** The room the shells enclose, for tests: walls, floor, ceilings, side doors, windows, bulkheads, and the last coach's
 * rear bulkhead and door. */
export const INTERIOR = {
  halfL: HALF_L,
  wallZ: WALL_Z,
  floor: FLOOR,
  ceil: CEIL,
  clere: CLERE,
  clereZ: CLERE_Z,
  doorX0: DOOR_X0,
  sill: SILL,
  head: HEAD,
  winW: WIN_W,
  lastX0: LAST_X0,
  lastDoorZ: LAST_DOOR_Z,
  lastDoorTop: LAST_DOOR_TOP,
} as const

const C = {
  wood: new THREE.Color('#6e4528'),
  woodDark: new THREE.Color('#4a2d1a'),
  cream: new THREE.Color('#efe2c4'),
  ceiling: new THREE.Color('#f4ead3'),
  clere: new THREE.Color('#fff3d6'),
  carpet: new THREE.Color('#7a2b2e'),
  velvet: new THREE.Color('#2f5d45'),
  velvetDark: new THREE.Color('#244a37'),
  brass: new THREE.Color('#c9a24a'),
  frame: new THREE.Color('#d9c49a'),
  lamp: new THREE.Color('#ffd9a0'),
}

/** Quads into flat arrays: corners in order (counter-clockwise seen from the side they face). */
class Builder {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  quad(a: number[], b: number[], c: number[], d: number[], col: THREE.Color) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l
    ny /= l
    nz /= l
    for (const p of [a, b, c, a, c, d]) {
      this.pos.push(p[0], p[1], p[2])
      this.nor.push(nx, ny, nz)
      this.col.push(col.r, col.g, col.b)
    }
  }
  /** An axis-aligned box's faces (all six, or those `faces` names: px nx py ny pz nz). */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, col: THREE.Color, faces = 'px nx py ny pz nz') {
    if (faces.includes('px')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col)
    if (faces.includes('nx')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col)
    if (faces.includes('py')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col)
    if (faces.includes('ny')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col)
    if (faces.includes('pz')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col)
    if (faces.includes('nz')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col)
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeBoundingSphere()
    return g
  }
}

/**
 * One side wall (s = −1 left, +1 right) from the rear bulkhead at x0 to the front one, facing inward, with its window
 * holes (none behind x0) and their reveals, and the side doors at each end (the front end only for the last coach).
 */
function wall(b: Builder, s: number, x0: number, rearDoor: boolean) {
  const z = s * WALL_Z
  // faces inward: seen from the aisle, x runs one way on the left and the other on the right
  const q = (xa: number, xb: number, y0: number, y1: number, col: THREE.Color) =>
    s < 0 ? b.quad([xb, y0, z], [xa, y0, z], [xa, y1, z], [xb, y1, z], col) : b.quad([xa, y0, z], [xb, y0, z], [xb, y1, z], [xa, y1, z], col)
  q(x0, HALF_L, FLOOR, SILL, C.wood) // below the windows
  q(x0, HALF_L, HEAD, CEIL, C.cream) // above them
  // piers between the windows (and the vestibule doors at the ends)
  const holes = BAYS.map((x) => [Math.max(x - WIN_W / 2, x0), x + WIN_W / 2]).sort((a, c) => a[0] - c[0])
  let x = x0
  for (const [h0, h1] of holes) {
    if (h0 > x) q(x, h0, SILL, HEAD, C.cream)
    x = h1
  }
  q(x, HALF_L, SILL, HEAD, C.cream)
  for (const e of rearDoor ? [-1, 1] : [1]) {
    const xa = e < 0 ? -HALF_L : DOOR_X0, xb = e < 0 ? -DOOR_X0 : HALF_L
    const zi = z - s * 0.02
    // the door panel, just proud of the wall
    if (s < 0) b.quad([xb, FLOOR, zi], [xa, FLOOR, zi], [xa, HEAD + 0.05, zi], [xb, HEAD + 0.05, zi], C.woodDark)
    else b.quad([xa, FLOOR, zi], [xb, FLOOR, zi], [xb, HEAD + 0.05, zi], [xa, HEAD + 0.05, zi], C.woodDark)
  }
  // reveals: the wall's thickness round each window, out to rail's body (no jamb where a window meets the bulkhead)
  const zo = s * BODY_Z
  for (const [h0, h1] of holes) {
    const z0 = Math.min(z, zo), z1 = Math.max(z, zo)
    b.box(h0, h1, SILL - 0.06, SILL, z0, z1, C.frame, 'py') // sill
    b.box(h0, h1, HEAD, HEAD + 0.06, z0, z1, C.frame, 'ny') // head
    if (h0 > x0) b.box(h0 - 0.06, h0, SILL, HEAD, z0, z1, C.frame, 'px') // jambs face into the opening
    b.box(h1, h1 + 0.06, SILL, HEAD, z0, z1, C.frame, 'nx')
  }
  // a brass luggage rack along the wall above the windows, and its brackets (into the last coach's bulkhead, so no end
  // face of it lies in the bulkhead's plane)
  const r0 = rearDoor ? -3.9 : x0 - 0.01
  const rz0 = s < 0 ? -WALL_Z : WALL_Z - 0.32, rz1 = s < 0 ? -WALL_Z + 0.32 : WALL_Z
  b.box(r0, 3.9, HEAD + 0.12, HEAD + 0.15, rz0, rz1, C.brass, 'py ny')
  b.box(r0, 3.9, HEAD + 0.08, HEAD + 0.15, s < 0 ? rz1 - 0.03 : rz0, s < 0 ? rz1 : rz0 + 0.03, C.brass, s < 0 ? 'px nx py ny pz' : 'px nx py ny nz')
}

/** A bay seat at x on side s; its back stops at the rear bulkhead x0 (the last coach's rear bay stands close to it). */
function seat(b: Builder, x: number, s: number, x0: number) {
  const z0 = s < 0 ? -1.2 : 0.12, z1 = s < 0 ? -0.12 : 1.2
  const top = SEATS.rootY + 0.45
  const xb = Math.max(x - 0.52, x0), xt = Math.max(x - 0.54, x0)
  b.box(x - 0.38, x + 0.16, FLOOR, top - 0.12, z0, z1, C.woodDark, 'px py pz nz') // base
  b.box(x - 0.4, x + 0.2, top - 0.12, top, z0, z1, C.velvet) // cushion
  b.box(xb, x - 0.38, FLOOR, top + 0.82, z0, z1, C.velvetDark, xb > x - 0.52 ? 'px py ny pz nz' : undefined) // back
  b.box(xt, x - 0.36, top + 0.82, top + 0.88, z0, z1, C.woodDark, xt > x - 0.54 ? 'px py pz nz' : 'px nx py pz nz') // its wooden top
}

/** A coach's shell from the rear bulkhead at x0 to the front one at HALF_L; `last`: the balcony coach's. */
function shell(last: boolean): THREE.BufferGeometry {
  const x0 = last ? LAST_X0 : -HALF_L
  const b = new Builder()
  wall(b, -1, x0, !last)
  wall(b, 1, x0, !last)
  // floor, ceiling, the clerestory and its windows
  b.quad([x0, FLOOR, WALL_Z], [HALF_L, FLOOR, WALL_Z], [HALF_L, FLOOR, -WALL_Z], [x0, FLOOR, -WALL_Z], C.carpet)
  for (const s of [-1, 1]) {
    const za = s * WALL_Z, zb = s * CLERE_Z
    if (s < 0) b.quad([x0, CEIL, za], [HALF_L, CEIL, za], [HALF_L, CEIL, zb], [x0, CEIL, zb], C.ceiling)
    else b.quad([x0, CEIL, zb], [HALF_L, CEIL, zb], [HALF_L, CEIL, za], [x0, CEIL, za], C.ceiling)
    // the clerestory's sides (pale: its little windows let the sky in)
    if (s < 0) b.quad([HALF_L, CEIL, zb], [x0, CEIL, zb], [x0, CLERE, zb], [HALF_L, CLERE, zb], C.clere)
    else b.quad([x0, CEIL, zb], [HALF_L, CEIL, zb], [HALF_L, CLERE, zb], [x0, CLERE, zb], C.clere)
  }
  b.quad([x0, CLERE, CLERE_Z], [HALF_L, CLERE, CLERE_Z], [HALF_L, CLERE, -CLERE_Z], [x0, CLERE, -CLERE_Z], C.ceiling)
  // bulkheads, each with a door in the middle (the last coach's rear one rail's end door), and the clerestory closed
  // over them: rail's end walls stop at its eaves (3.2) and its clerestory is open at the ends, so the sky showed there
  for (const e of [-1, 1]) {
    const x = e > 0 ? HALF_L : x0
    const end = last && e < 0
    const dz = end ? LAST_DOOR_Z : 0.45, top = end ? LAST_DOOR_TOP : 2.55
    const q = (z0: number, z1: number, y0: number, y1: number, col: THREE.Color) =>
      e > 0 ? b.quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], col) : b.quad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], col)
    q(-WALL_Z, -dz, FLOOR, CEIL, C.wood)
    q(dz, WALL_Z, FLOOR, CEIL, C.wood)
    q(-dz, dz, top, CEIL, C.wood)
    q(-dz, dz, FLOOR, top, C.woodDark)
    q(-CLERE_Z, CLERE_Z, CEIL, CLERE, C.clere)
  }
  for (const x of BAYS) for (const s of [-1, 1]) seat(b, x, s, x0)
  return b.geometry()
}

let built: { coach: THREE.BufferGeometry; last: THREE.BufferGeometry; lamps: THREE.BufferGeometry; shellMat: THREE.Material; lampMat: THREE.Material } | null = null
function build() {
  if (built) return built
  const coach = shell(false)
  const last = shell(true)
  const l = new Builder()
  for (const x of BAYS) l.box(x - 0.22, x + 0.22, CLERE - 0.07, CLERE, -0.22, 0.22, C.lamp, 'ny px nx pz nz')
  const lamps = l.geometry()
  const shellMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color('#ffcf94'), emissiveIntensity: 0.16 })
  const lampMat = new THREE.MeshBasicMaterial({ color: C.lamp, toneMapped: false })
  shellMat.name = 'train-interior'
  lampMat.name = 'train-interior-lamps'
  built = { coach, last, lamps, shellMat, lampMat }
  return built
}

/** The shells' geometry, for tests: the coach's, the last coach's, and the lamps. */
export function interiorGeometry() {
  const b = build()
  return { coach: b.coach, last: b.last, lamps: b.lamps }
}

// ---- placement -------------------------------------------------------------------------------------------------------
let groupEl: THREE.Group | null = null
let coachEl: THREE.Mesh | null = null
let lastEl: THREE.Mesh | null = null
const _pose: RailPose = { x: 0, y: 0, z: 0, yaw: 0, grade: 0 }
const _seat = { car: 2, x: 0, y: 0, z: 0, back: false }

/** Moves the interior to the coach of `seat` on `train` at rail time t, or hides it (train null). */
export function placeInterior(train: number | null, t: number, seat = 0) {
  const g = groupEl
  if (!g) return
  if (train === null || train < 0) {
    g.visible = false
    return
  }
  const car = seatLocal(seat, _seat).car
  carPose(train, car, t, _pose)
  g.position.set(_pose.x, _pose.y, _pose.z)
  g.rotation.set(0, _pose.yaw, Math.atan(_pose.grade), 'YZX')
  if (coachEl) coachEl.visible = car !== LAST_CAR
  if (lastEl) lastEl.visible = car === LAST_CAR
  g.visible = true
}

/** Mounted (hidden) for the whole activity, so boarding shows it without compiling anything. */
export function Interior() {
  const ref = useRef<THREE.Group>(null)
  const coach = useRef<THREE.Mesh>(null)
  const last = useRef<THREE.Mesh>(null)
  const b = build()
  useEffect(() => {
    const g = ref.current
    if (!g) return
    groupEl = g
    coachEl = coach.current
    lastEl = last.current
    void warmPrograms(g)
    return () => {
      if (groupEl === g) {
        groupEl = null
        coachEl = null
        lastEl = null
      }
    }
  }, [])
  return (
    <group ref={ref} name="train-interior" visible={false}>
      <mesh ref={coach} name="train-interior-coach" geometry={b.coach} material={b.shellMat} frustumCulled={false} />
      <mesh ref={last} name="train-interior-last" geometry={b.last} material={b.shellMat} frustumCulled={false} visible={false} />
      <mesh geometry={b.lamps} material={b.lampMat} frustumCulled={false} />
    </group>
  )
}
