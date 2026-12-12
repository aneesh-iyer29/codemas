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

/** A cell of the grid and its corner heights: a=(ix,iz) b=(ix,iz+1) c=(ix+1,iz+1) d=(ix+1,iz). */
export type MeshCell = { ix: number; iz: number; a: number; b: number; c: number; d: number }
/** An empty cell, for a caller that keeps its own (sampleDrawn fills it). */
export const meshCell = (): MeshCell => ({ ix: 1e9, iz: 1e9, a: 0, b: 0, c: 0, d: 0 })

const corner = (ix: number, iz: number) => Math.fround(groundHeight(ORIGIN + ix * CELL, ORIGIN + iz * CELL))
function fill(k: MeshCell, ix: number, iz: number) {
  k.ix = ix
  k.iz = iz
  k.a = corner(ix, iz)
  k.b = corner(ix, iz + 1)
  k.c = corner(ix + 1, iz + 1)
  k.d = corner(ix + 1, iz)
  return k
}

/** Two cached cells of corner heights (a skier crosses a 4 m cell every few frames). */
const cache = [meshCell(), meshCell()]
let next = 0
function cell(ix: number, iz: number) {
  const c0 = cache[0], c1 = cache[1]
  if (c0.ix === ix && c0.iz === iz) return c0
  if (c1.ix === ix && c1.iz === iz) return c1
  const c = cache[next]
  next ^= 1
  return fill(c, ix, iz)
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

/** The height h with any patch over (x, z). */
function patchesOver(x: number, z: number, h: number) {
  for (let i = 0; i < patches.length; i++) {
    const p = patches[i]
    if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && p.top > h) h = p.top
  }
  return h
}

/** The facet height with any patch over it. */
function patchedHeight(x: number, z: number) {
  return patchesOver(x, z, meshHeight(x, z))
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
  if (onKicker(x, z, hp, out)) return out
  out.h = hp
  if (hp > hm + 1e-4) return up(out)
  const gx = (groundHeight(x + E, z) - groundHeight(x - E, z)) / (2 * E)
  const gz = (groundHeight(x, z + E) - groundHeight(x, z - E)) / (2 * E)
  return tilt(out, gx, gz)
}

/**
 * Height and unit normal at (x, z) for drawing, from a cell the caller keeps: the height is sampleSurface's, but the
 * normal is the drawn facet's own, from the cell's corners, which are fetched again only when (x, z) leaves the cell.
 * A skier moving inside its cell then costs no groundHeight call, and the ride's 2-cell cache isn't churned. Flat up on
 * a patch, the kicker's own slope on a kicker. Other skiers' skis (remoteGear.ts) keep one cell each.
 */
export function sampleDrawn(x: number, z: number, k: MeshCell, out: SurfaceSample) {
  const fx = (x - ORIGIN) / CELL, fz = (z - ORIGIN) / CELL
  const ix = Math.floor(fx), iz = Math.floor(fz)
  if (k.ix !== ix || k.iz !== iz) fill(k, ix, iz)
  const u = fx - ix, w = fz - iz
  const lower = u + w <= 1
  const hm = lower ? k.a + (k.d - k.a) * u + (k.b - k.a) * w : k.c + (k.b - k.c) * (1 - u) + (k.d - k.c) * (1 - w)
  const hp = patchesOver(x, z, hm)
  if (onKicker(x, z, hp, out)) return out
  out.h = hp
  if (hp > hm + 1e-4) return up(out)
  return lower ? tilt(out, (k.d - k.a) / CELL, (k.b - k.a) / CELL) : tilt(out, (k.c - k.b) / CELL, (k.c - k.d) / CELL)
}

/** On a kicker standing over the height h: its height and its own slope's normal. */
function onKicker(x: number, z: number, h: number, out: SurfaceSample) {
  if (!kickerAt(x, z, kick) || kick.h <= h) return false
  out.h = kick.h
  tilt(out, kick.gx, kick.gz)
  return true
}

function up(out: SurfaceSample) {
  out.nx = 0
  out.ny = 1
  out.nz = 0
  return out
}

/** The unit normal of a surface sloping gx, gz (height per metre along x and z). */
function tilt(out: SurfaceSample, gx: number, gz: number) {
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
