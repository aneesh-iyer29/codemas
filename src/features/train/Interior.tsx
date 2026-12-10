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
 */
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { warmPrograms } from '../../activity'
import { SEATS, carPose, seatLocal } from '../../world/rail/timetable'
import type { RailPose } from '../../world/rail/timetable'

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

/** One side wall (s = −1 left, +1 right), facing inward, with its window holes and their reveals. */
function wall(b: Builder, s: number) {
  const z = s * WALL_Z
  // faces inward: seen from the aisle, x runs one way on the left and the other on the right
  const q = (x0: number, x1: number, y0: number, y1: number, col: THREE.Color) =>
    s < 0 ? b.quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], col) : b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], col)
  q(-HALF_L, HALF_L, FLOOR, SILL, C.wood) // below the windows
  q(-HALF_L, HALF_L, HEAD, CEIL, C.cream) // above them
  // piers between the windows (and the vestibule doors at the ends)
  const holes = BAYS.map((x) => [x - WIN_W / 2, x + WIN_W / 2]).sort((a, c) => a[0] - c[0])
  let x = -HALF_L
  for (const [h0, h1] of holes) {
    q(x, h0, SILL, HEAD, C.cream)
    x = h1
  }
  q(x, HALF_L, SILL, HEAD, C.cream)
  for (const e of [-1, 1]) {
    const x0 = e < 0 ? -HALF_L : DOOR_X0, x1 = e < 0 ? -DOOR_X0 : HALF_L
    const zi = z - s * 0.02
    // the door panel, just proud of the wall
    if (s < 0) b.quad([x1, FLOOR, zi], [x0, FLOOR, zi], [x0, HEAD + 0.05, zi], [x1, HEAD + 0.05, zi], C.woodDark)
    else b.quad([x0, FLOOR, zi], [x1, FLOOR, zi], [x1, HEAD + 0.05, zi], [x0, HEAD + 0.05, zi], C.woodDark)
  }
  // reveals: the wall's thickness round each window, out to rail's body
  const zo = s * BODY_Z
  for (const [h0, h1] of holes) {
    const z0 = Math.min(z, zo), z1 = Math.max(z, zo)
    b.box(h0, h1, SILL - 0.06, SILL, z0, z1, C.frame, 'py') // sill
    b.box(h0, h1, HEAD, HEAD + 0.06, z0, z1, C.frame, 'ny') // head
    b.box(h0 - 0.06, h0, SILL, HEAD, z0, z1, C.frame, 'px') // jambs face into the opening
    b.box(h1, h1 + 0.06, SILL, HEAD, z0, z1, C.frame, 'nx')
  }
  // a brass luggage rack along the wall above the windows, and its brackets
  const rz0 = s < 0 ? -WALL_Z : WALL_Z - 0.32, rz1 = s < 0 ? -WALL_Z + 0.32 : WALL_Z
  b.box(-3.9, 3.9, HEAD + 0.12, HEAD + 0.15, rz0, rz1, C.brass, 'py ny')
  b.box(-3.9, 3.9, HEAD + 0.08, HEAD + 0.15, s < 0 ? rz1 - 0.03 : rz0, s < 0 ? rz1 : rz0 + 0.03, C.brass, s < 0 ? 'px nx py ny pz' : 'px nx py ny nz')
}

function seat(b: Builder, x: number, s: number) {
  const z0 = s < 0 ? -1.2 : 0.12, z1 = s < 0 ? -0.12 : 1.2
  const top = SEATS.rootY + 0.45
  b.box(x - 0.38, x + 0.16, FLOOR, top - 0.12, z0, z1, C.woodDark, 'px py pz nz') // base
  b.box(x - 0.4, x + 0.2, top - 0.12, top, z0, z1, C.velvet) // cushion
  b.box(x - 0.52, x - 0.38, FLOOR, top + 0.82, z0, z1, C.velvetDark) // back
  b.box(x - 0.54, x - 0.36, top + 0.82, top + 0.88, z0, z1, C.woodDark, 'px nx py pz nz') // its wooden top
}

let built: { shell: THREE.BufferGeometry; lamps: THREE.BufferGeometry; shellMat: THREE.Material; lampMat: THREE.Material } | null = null
function build() {
  if (built) return built
  const b = new Builder()
  wall(b, -1)
  wall(b, 1)
  // floor, ceiling, the clerestory and its windows
  b.quad([-HALF_L, FLOOR, WALL_Z], [HALF_L, FLOOR, WALL_Z], [HALF_L, FLOOR, -WALL_Z], [-HALF_L, FLOOR, -WALL_Z], C.carpet)
  for (const s of [-1, 1]) {
    const za = s * WALL_Z, zb = s * CLERE_Z
    if (s < 0) b.quad([-HALF_L, CEIL, za], [HALF_L, CEIL, za], [HALF_L, CEIL, zb], [-HALF_L, CEIL, zb], C.ceiling)
    else b.quad([-HALF_L, CEIL, zb], [HALF_L, CEIL, zb], [HALF_L, CEIL, za], [-HALF_L, CEIL, za], C.ceiling)
    // the clerestory's sides (pale: its little windows let the sky in)
    if (s < 0) b.quad([HALF_L, CEIL, zb], [-HALF_L, CEIL, zb], [-HALF_L, CLERE, zb], [HALF_L, CLERE, zb], C.clere)
    else b.quad([-HALF_L, CEIL, zb], [HALF_L, CEIL, zb], [HALF_L, CLERE, zb], [-HALF_L, CLERE, zb], C.clere)
  }
  b.quad([-HALF_L, CLERE, CLERE_Z], [HALF_L, CLERE, CLERE_Z], [HALF_L, CLERE, -CLERE_Z], [-HALF_L, CLERE, -CLERE_Z], C.ceiling)
  // bulkheads, each with a glazed door in the middle
  for (const e of [-1, 1]) {
    const x = e * HALF_L
    const q = (z0: number, z1: number, y0: number, y1: number, col: THREE.Color) =>
      e > 0 ? b.quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], col) : b.quad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], col)
    q(-WALL_Z, -0.45, FLOOR, CEIL, C.wood)
    q(0.45, WALL_Z, FLOOR, CEIL, C.wood)
    q(-0.45, 0.45, 2.55, CEIL, C.wood)
    q(-0.45, 0.45, FLOOR, 2.55, C.woodDark)
  }
  for (const x of BAYS) for (const s of [-1, 1]) seat(b, x, s)
  const shell = b.geometry()
  const l = new Builder()
  for (const x of BAYS) l.box(x - 0.22, x + 0.22, CLERE - 0.07, CLERE, -0.22, 0.22, C.lamp, 'ny px nx pz nz')
  const lamps = l.geometry()
  const shellMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color('#ffcf94'), emissiveIntensity: 0.16 })
  const lampMat = new THREE.MeshBasicMaterial({ color: C.lamp, toneMapped: false })
  shellMat.name = 'train-interior'
  lampMat.name = 'train-interior-lamps'
  built = { shell, lamps, shellMat, lampMat }
  return built
}

// ---- placement -------------------------------------------------------------------------------------------------------
let groupEl: THREE.Group | null = null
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
  carPose(train, seatLocal(seat, _seat).car, t, _pose)
  g.position.set(_pose.x, _pose.y, _pose.z)
  g.rotation.set(0, _pose.yaw, Math.atan(_pose.grade), 'YZX')
  g.visible = true
}

/** Mounted (hidden) for the whole activity, so boarding shows it without compiling anything. */
export function Interior() {
  const ref = useRef<THREE.Group>(null)
  const b = build()
  useEffect(() => {
    const g = ref.current
    if (!g) return
    groupEl = g
    void warmPrograms(g)
    return () => {
      if (groupEl === g) groupEl = null
    }
  }, [])
  return (
    <group ref={ref} name="train-interior" visible={false}>
      <mesh geometry={b.shell} material={b.shellMat} frustumCulled={false} />
      <mesh geometry={b.lamps} material={b.lampMat} frustumCulled={false} />
    </group>
  )
}
