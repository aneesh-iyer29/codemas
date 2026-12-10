/**
 * The ride surface (ski.md §3.1). Heights come from the same 4 m triangulation Ground.tsx builds (cells
 * a=(ix,iz) b=(ix,iz+1) c=(ix+1,iz+1) d=(ix+1,iz), triangles (a,b,d) and (b,c,d), float32 heights), so skis sit
 * exactly on the visible snow. Normals and curvature come from the smooth terrain function (central differences),
 * so forces don't jump at every facet. Flat-topped patches (the summit unload ramp) lift the surface where they
 * stand, and so do the snow park's kickers (kickers.ts: their own profile and slope, so you ride up the ramp and fly
 * off the lip). Pure: node runs it in scripts/ski-sim.mjs and tests/ski.
 */
import { PLAY_RADIUS } from '../../lib/config'
import { groundHeight } from '../../world/shape'
import { kickerAt, type KickerSample } from '../../world/sectors/ski/kickers'

/** Ground.tsx's grid: SIZE = 2·(PLAY_RADIUS + 320) m square, 440 segments. */
const SIZE = 2 * (PLAY_RADIUS + 320)
const SEG = 440
const CELL = SIZE / SEG
const ORIGIN = -SIZE / 2

export type SurfaceSample = { h: number; nx: number; ny: number; nz: number }

/** Two cached cells of corner heights (a skier crosses a 4 m cell every few frames). */
const cache = [
  { ix: 1e9, iz: 1e9, a: 0, b: 0, c: 0, d: 0 },
  { ix: 1e9, iz: 1e9, a: 0, b: 0, c: 0, d: 0 },
]
let next = 0
const corner = (ix: number, iz: number) => Math.fround(groundHeight(ORIGIN + ix * CELL, ORIGIN + iz * CELL))
function cell(ix: number, iz: number) {
  const c0 = cache[0], c1 = cache[1]
  if (c0.ix === ix && c0.iz === iz) return c0
  if (c1.ix === ix && c1.iz === iz) return c1
  const c = cache[next]
  next ^= 1
  c.ix = ix
  c.iz = iz
  c.a = corner(ix, iz)
  c.b = corner(ix, iz + 1)
  c.c = corner(ix + 1, iz + 1)
  c.d = corner(ix + 1, iz)
  return c
}

/** Height of the ground mesh at (x, z): the facet the visible snow draws there. */
export function meshHeight(x: number, z: number) {
  const fx = (x - ORIGIN) / CELL, fz = (z - ORIGIN) / CELL
  const ix = Math.floor(fx), iz = Math.floor(fz)
  const u = fx - ix, w = fz - iz
  const k = cell(ix, iz)
  return u + w <= 1 ? k.a + (k.d - k.a) * u + (k.b - k.a) * w : k.c + (k.b - k.c) * (1 - u) + (k.d - k.c) * (1 - w)
}

/** Flat-topped patches that lift the surface (world box, top height): the summit unload ramp. */
type Patch = { x0: number; x1: number; z0: number; z1: number; top: number }
const patches: Patch[] = []
export function setPatches(list: Patch[]) {
  patches.length = 0
  patches.push(...list)
}

/** The facet height with any patch over it. */
function patchedHeight(x: number, z: number) {
  let h = meshHeight(x, z)
  for (let i = 0; i < patches.length; i++) {
    const p = patches[i]
    if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && p.top > h) h = p.top
  }
  return h
}

const kick: KickerSample = { h: 0, gx: 0, gz: 0 }

/** The surface height a skier rides on at (x, z). */
export function surfaceHeight(x: number, z: number) {
  const h = patchedHeight(x, z)
  return kickerAt(x, z, kick) && kick.h > h ? kick.h : h
}

const E = 0.75
/**
 * Height and unit normal at (x, z): the facet height, the smooth terrain's normal; flat up on a patch, the kicker's
 * own slope on a kicker.
 */
export function sampleSurface(x: number, z: number, out: SurfaceSample) {
  const hm = meshHeight(x, z)
  const hp = patchedHeight(x, z)
  if (kickerAt(x, z, kick) && kick.h > hp) {
    const l = Math.sqrt(kick.gx * kick.gx + 1 + kick.gz * kick.gz)
    out.h = kick.h
    out.nx = -kick.gx / l
    out.ny = 1 / l
    out.nz = -kick.gz / l
    return out
  }
  out.h = hp
  if (hp > hm + 1e-4) {
    out.nx = 0
    out.ny = 1
    out.nz = 0
    return out
  }
  const gx = (groundHeight(x + E, z) - groundHeight(x - E, z)) / (2 * E)
  const gz = (groundHeight(x, z + E) - groundHeight(x, z - E)) / (2 * E)
  const l = Math.sqrt(gx * gx + 1 + gz * gz)
  out.nx = -gx / l
  out.ny = 1 / l
  out.nz = -gz / l
  return out
}

/** The smooth terrain, or a kicker standing over it (its lip is the crest a skier flies off). */
function smoothHeight(x: number, z: number) {
  const g = groundHeight(x, z)
  return kickerAt(x, z, kick) && kick.h > g ? kick.h : g
}

/** Second derivative (1/m) of the smooth surface along the horizontal unit direction (ux, uz), over ±0.75 m. */
export function surfaceCurvature(x: number, z: number, ux: number, uz: number) {
  const h0 = smoothHeight(x, z)
  return (smoothHeight(x + ux * E, z + uz * E) - 2 * h0 + smoothHeight(x - ux * E, z - uz * E)) / (E * E)
}
