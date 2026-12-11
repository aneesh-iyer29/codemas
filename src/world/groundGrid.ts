/**
 * The drawn ground's grid, in one place: Ground.tsx builds its mesh with groundGeometry(), and drawnGround() reads
 * heights back off that same grid, so the two can't drift apart. The mesh is a PlaneGeometry laid flat and centred on
 * the origin: vertices on x, z = −GROUND_SIZE / 2 + k · GROUND_CELL (multiples of 4 m), each cell cut in two along its
 * (x0, z0 + 4)–(x0 + 4, z0) diagonal. Between its vertices it cuts straight across groundHeight's curves, so it stands
 * above the true ground where the land is convex and below it where it is concave (round the Centre's ring path, up to
 * ~16 cm above it, from drift's 12 m ripple): anything laid on groundHeight alone can dip under the snow you see.
 */
import * as THREE from 'three'
import { PLAY_RADIUS } from '../lib/config'
import { groundHeight } from './shape'

/** The ground is round: past this radius the frontier's far terrain (Details.tsx) takes over. */
export const GROUND_EDGE = PLAY_RADIUS + 320
/** The square the ground's mesh spans (m a side, centred on the origin), and its cells a side. */
export const GROUND_SIZE = 2 * GROUND_EDGE
export const GROUND_SEGMENTS = 440
/** A cell's side (4 m). */
export const GROUND_CELL = GROUND_SIZE / GROUND_SEGMENTS
const HALF = GROUND_SIZE / 2

/** The drawn ground's height at its vertex (x, z): groundHeight, with the square's corners past GROUND_EDGE tucked away under the far terrain. */
export function groundVertexY(x: number, z: number) {
  const r = Math.hypot(x, z)
  if (r > GROUND_EDGE) {
    const k = GROUND_EDGE / r
    return groundHeight(x * k, z * k) - (r - GROUND_EDGE) * 1.5
  }
  return groundHeight(x, z)
}

/** The ground's mesh before Ground.tsx colours it: the grid above, with groundVertexY at every vertex. */
export function groundGeometry() {
  const g = new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE, GROUND_SEGMENTS, GROUND_SEGMENTS)
  g.rotateX(-Math.PI / 2)
  const xyz = g.attributes.position.array as Float32Array
  for (let j = 0; j < xyz.length; j += 3) xyz[j + 1] = groundVertexY(xyz[j], xyz[j + 2])
  return g
}

// The vertex heights drawnGround() reads, as the mesh stores them (32-bit). Cached: neighbouring lookups share their
// cell's corners (the Centre's paving asks about ~100 000 points in a few thousand cells).
const corners = new Map<number, number>()
function corner(ix: number, iz: number) {
  const key = (ix + 2048) * 4096 + iz + 2048
  let h = corners.get(key)
  if (h === undefined) {
    if (corners.size >= 65536) corners.clear()
    h = Math.fround(groundVertexY(ix * GROUND_CELL - HALF, iz * GROUND_CELL - HALF))
    corners.set(key, h)
  }
  return h
}

/** The drawn ground's height at (x, z): its cell's triangle there, as the mesh draws it (and as the ground's collider has it). */
export function drawnGround(x: number, z: number) {
  const fx = (x + HALF) / GROUND_CELL, fz = (z + HALF) / GROUND_CELL
  const ix = Math.floor(fx), iz = Math.floor(fz)
  const u = fx - ix, v = fz - iz
  if (u + v <= 1) {
    const a = corner(ix, iz)
    return a + (corner(ix + 1, iz) - a) * u + (corner(ix, iz + 1) - a) * v
  }
  const c = corner(ix + 1, iz + 1)
  return c + (corner(ix, iz + 1) - c) * (1 - u) + (corner(ix + 1, iz) - c) * (1 - v)
}
