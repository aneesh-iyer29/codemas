/**
 * The aim (tesseract.md §3, "Aiming and pushing books"): a ray from the eye against the outer faces of the 8 rooms
 * round it (slab method), the nearest wall face within reach (floors and ceilings never target), and the book under
 * the hit, from the same layout that painted the walls. On touch a 0.06 rad cone forgives a near miss, and a tap aims
 * through its point on the screen. Pure and allocation-free per call.
 */
import * as THREE from 'three'
import { bookAt, shelfAt, WALL_H } from './books'
import { cellBelow, cellCentre, HALF, O, TILE } from './lattice'
import { bookSpec, isOut, pushable, WALL_FRAME, type BookKey, type BookSpec, type WallId } from './push'

/** How far a push reaches (m), and the touch aim's forgiveness (rad). */
export const AIM = { reach: 2.6, cone: 0.06 }

export type AimTarget = {
  key: BookKey
  spec: BookSpec
  /** metres from the eye to the hit */
  dist: number
}
export function newAimTarget(): AimTarget {
  return {
    key: { cell: [0, 0, 0], wall: 0, row: 0, tile: 0, book: 0 },
    spec: { x0: 0, x1: 0, y: 0, w: 0, h: 0, d: 0, c: 0, page: 0, upper: false, side: 0 },
    dist: 0,
  }
}

const _c = new THREE.Vector3()
const _h = new THREE.Vector3()
/** The wall face the ray meets first within reach: its room, wall and the hit's u (along it) and v (above the floor). */
const face = { i: 0, j: 0, k: 0, wall: 0 as WallId, u: 0, v: 0, dist: 0 }

function nearestFace(eye: THREE.Vector3, dir: THREE.Vector3, reach: number): boolean {
  const i0 = cellBelow(eye.x, 0), j0 = cellBelow(eye.y, 1), k0 = cellBelow(eye.z, 2)
  let best = Infinity
  for (let a = 0; a < 2; a++)
    for (let b = 0; b < 2; b++)
      for (let c = 0; c < 2; c++) {
        cellCentre(i0 + a, j0 + b, k0 + c, _c)
        // slab method: the entry is the latest of the three slabs' entries, its axis the face entered
        let tin = -Infinity, tout = Infinity, axis = -1
        for (let ax = 0; ax < 3; ax++) {
          const o = eye.getComponent(ax), d = dir.getComponent(ax), lo = _c.getComponent(ax) - HALF.getComponent(ax), hi = _c.getComponent(ax) + HALF.getComponent(ax)
          if (Math.abs(d) < 1e-12) {
            if (o < lo || o > hi) tin = Infinity
            continue
          }
          let t0 = (lo - o) / d, t1 = (hi - o) / d
          if (t0 > t1) [t0, t1] = [t1, t0]
          if (t0 > tin) {
            tin = t0
            axis = ax
          }
          if (t1 < tout) tout = t1
        }
        // a miss, behind the eye (or the eye inside), out of reach, farther than one found, or a floor or ceiling
        if (tin > tout || tin < 0 || tin > reach || tin >= best || axis === 1 || axis < 0) continue
        best = tin
        _h.copy(eye).addScaledVector(dir, tin).sub(_c)
        face.i = i0 + a
        face.j = j0 + b
        face.k = k0 + c
        face.wall = axis === 0 ? (dir.x < 0 ? 0 : 1) : dir.z < 0 ? 2 : 3
        const f = WALL_FRAME[face.wall]
        face.u = _h.x * f.t[0] + _h.z * f.t[2] + f.L / 2
        face.v = _h.y + O.y
        face.dist = tin
      }
  return best < Infinity
}

/** The pushable book at (u, v) on the current face, into `out`; false for a gap, a board, wood or a book that's out. */
function bookAtFace(u: number, v: number, out: AimTarget): boolean {
  if (v < 0 || v > WALL_H || u < 0 || u > WALL_FRAME[face.wall].L) return false
  const row = shelfAt(v)
  if (row < 0) return false
  const book = bookAt(row, u, v)
  if (book < 0) return false
  const k = out.key
  k.cell[0] = face.i
  k.cell[1] = face.j
  k.cell[2] = face.k
  k.wall = face.wall
  k.row = row
  k.tile = Math.floor(u / TILE)
  k.book = book
  if (!bookSpec(k, out.spec) || !pushable(k, out.spec) || isOut(k)) return false
  out.dist = face.dist
  return true
}

/** Offsets tried round a near miss on touch, as fractions of the cone's radius at the hit, nearest first. */
const CONE: readonly [number, number][] = [
  [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5],
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7],
]

/**
 * The book the eye aims at along `dir` (unit), within reach, into `out`. With `cone` (touch) a miss between books
 * looks round the hit within that angle.
 */
export function aimBook(eye: THREE.Vector3, dir: THREE.Vector3, out: AimTarget, cone = 0): boolean {
  if (!nearestFace(eye, dir, AIM.reach)) return false
  const u = face.u, v = face.v
  if (bookAtFace(u, v, out)) return true
  if (cone <= 0) return false
  const r = cone * face.dist
  for (const [du, dv] of CONE) if (bookAtFace(u + du * r, v + dv * r, out)) return true
  return false
}

const _e = new THREE.Euler(0, 0, 0, 'YXZ')
const _q = new THREE.Quaternion()
/** The view's forward direction (pocket-local) for a local yaw (0 looks along −z) and pitch. */
export function viewDir(yaw: number, pitch: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(0, 0, -1).applyQuaternion(_q.setFromEuler(_e.set(pitch, yaw, 0, 'YXZ')))
}

/**
 * The ray through a point on the screen (CSS pixels from the top-left of a w × h view) for a camera at a local yaw
 * and pitch with a vertical fov (degrees).
 */
export function tapDir(x: number, y: number, w: number, h: number, yaw: number, pitch: number, fovDeg: number, out: THREE.Vector3): THREE.Vector3 {
  const k = Math.tan((fovDeg * Math.PI) / 360)
  const nx = (2 * x) / w - 1, ny = 1 - (2 * y) / h
  out.set(nx * k * (w / h), ny * k, -1).normalize()
  return out.applyQuaternion(_q.setFromEuler(_e.set(pitch, yaw, 0, 'YXZ')))
}
