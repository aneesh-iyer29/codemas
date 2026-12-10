/**
 * The night's field stars (skyview.md §3.6), generated once from a seed into typed arrays: 3,200 naked-eye stars
 * spread over the sky above −5°, 1,800 in the Milky Way's band, and 2,000 that only the telescope shows (they fade in
 * with zoom). Magnitudes follow the real count law, so a handful are very bright and most are faint. Inside the
 * portrait's ellipse only a quarter of them are kept, so the face reads.
 *
 * Per star: its direction, intensity (above 1 blooms), size in px (before the device pixel ratio), colour, two
 * twinkle hashes, the zoom it reveals at, and its brightness rank (0 brightest), which orders the fade-in.
 */
import * as THREE from 'three'

export interface StarBuffers {
  count: number
  /** Unit directions, xyz. */
  dir: Float32Array
  /** intensity, size px, reveal zoom, brightness rank 0..1 (0 = brightest). */
  props: Float32Array
  /** Linear rgb. */
  col: Float32Array
  /** Two twinkle hashes in 0..1. */
  hash: Float32Array
}

/** The Milky Way's great circle: through the north and south horizon, tilted 20° west of the meridian. */
export const MILKY_NORMAL = new THREE.Vector3(Math.cos((20 * Math.PI) / 180), Math.sin((20 * Math.PI) / 180), 0)

export const FIELD = { naked: 3200, milky: 1800, scope: 2000 }

/** mulberry32: a small, fast, seeded generator in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const RAMP = ['#cad7ff', '#f4f6ff', '#fff4ea', '#ffe2b8', '#ffc29a'].map((h) => new THREE.Color(h))
const _c = new THREE.Color()
/** A star colour from a colour index on [−0.3, 1.8] through the 5-stop ramp (blue-white to orange). */
export function starColor(ci: number, out = _c): THREE.Color {
  const t = Math.min(1, Math.max(0, (ci + 0.3) / 2.1)) * (RAMP.length - 1)
  const i = Math.min(RAMP.length - 2, Math.floor(t))
  return out.copy(RAMP[i]).lerp(RAMP[i + 1], t - i)
}

/** Flux from a magnitude, with magnitude 1 as 1. */
export const flux = (m: number) => Math.pow(10, -0.4 * (m - 1))
/** What a star's brightness looks like on screen: intensity (above 1 blooms) and size in CSS px. */
export const starIntensity = (F: number) => Math.pow(Math.min(3, Math.max(0.04, F)), 0.75)
export const starSize = (F: number) => 1.0 + 1.8 * Math.pow(Math.min(3, Math.max(0, F)), 0.4)

const SIN_MIN = Math.sin((-5 * Math.PI) / 180)

/**
 * Builds the field. `keep(dir)` thins stars out (the portrait's ellipse keeps a quarter); it runs once per star.
 * Deterministic for a seed: every client draws the same sky.
 */
export function makeStarfield(seed: number, thin: (d: THREE.Vector3) => boolean): StarBuffers {
  const rand = mulberry32(seed)
  const total = FIELD.naked + FIELD.milky + FIELD.scope
  const dir = new Float32Array(total * 3)
  const props = new Float32Array(total * 4)
  const col = new Float32Array(total * 3)
  const hash = new Float32Array(total * 2)
  const mags = new Float32Array(total)
  const d = new THREE.Vector3()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  // two axes in the band's plane, for points along it
  a.set(0, 0, 1)
  b.crossVectors(MILKY_NORMAL, a).normalize()
  let n = 0

  const uniformDir = () => {
    const y = SIN_MIN + rand() * (1 - SIN_MIN)
    const az = rand() * Math.PI * 2
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    d.set(Math.sin(az) * r, y, -Math.cos(az) * r)
  }
  const gauss = () => {
    const u = Math.max(1e-9, rand())
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand())
  }
  // a colour index peaked near 0.6: the mean of two uniforms, stretched to [−0.3, 1.8]
  const colourIndex = () => -0.3 + ((rand() + rand() + rand()) / 3) * 2.1

  const push = (m: number, zr: number) => {
    if (d.y < SIN_MIN) return
    if (thin(d) && rand() > 0.25) return
    const F = flux(m)
    dir[n * 3] = d.x
    dir[n * 3 + 1] = d.y
    dir[n * 3 + 2] = d.z
    props[n * 4] = starIntensity(F)
    props[n * 4 + 1] = starSize(F)
    props[n * 4 + 2] = zr
    starColor(colourIndex())
    col[n * 3] = _c.r
    col[n * 3 + 1] = _c.g
    col[n * 3 + 2] = _c.b
    hash[n * 2] = rand()
    hash[n * 2 + 1] = rand()
    mags[n] = m
    n++
  }

  // naked-eye: N(< m) ∝ 10^0.47m by inverse sampling, a few near −1 and most near 5–6
  for (let i = 0; i < FIELD.naked; i++) {
    uniformDir()
    const u = 3e-4 + rand() * (1 - 3e-4)
    push(6.5 + Math.log10(u) / 0.47, 1)
  }
  // the Milky Way: a Gaussian 6° either side of its great circle, magnitudes 4.5–7
  const sigma = (6 * Math.PI) / 180
  for (let i = 0; i < FIELD.milky; i++) {
    const th = rand() * Math.PI * 2
    d.copy(a).multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th))
    d.addScaledVector(MILKY_NORMAL, Math.tan(gauss() * sigma)).normalize()
    push(4.5 + rand() * 2.5, 1)
  }
  // telescope-only: magnitudes 6.5–8.5, revealing from 1.6× (the brightest) to 6× (the faintest)
  for (let i = 0; i < FIELD.scope; i++) {
    uniformDir()
    const t = rand()
    push(6.5 + t * 2, 1.6 + t * 4.4)
  }

  // brightness rank (0 = brightest), which orders the fade-in
  const order = Array.from({ length: n }, (_, i) => i).sort((p, q) => mags[p] - mags[q])
  for (let k = 0; k < n; k++) props[order[k] * 4 + 3] = n > 1 ? k / (n - 1) : 0

  return { count: n, dir: dir.subarray(0, n * 3), props: props.subarray(0, n * 4), col: col.subarray(0, n * 3), hash: hash.subarray(0, n * 2) }
}
