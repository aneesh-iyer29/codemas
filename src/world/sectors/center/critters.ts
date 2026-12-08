/**
 * The Centre's critters, modelled facing +Z with their feet at y = 0: robins bobbing on the stall roofs and
 * gateways, pigeons pecking around the benches, a dog in a little Christmas jumper trotting a loop and two
 * children skating figure-eights on the pond. Each is baked once and drawn as an InstancedMesh (or a single
 * mesh for the dog and each skater) animated by Center.tsx.
 */
import { G, at, type Bake, type V3 } from './kit'

export function robin(b: Bake) {
  const brown = '#7a5a3e', dark = '#4a3626'
  b.sph('bare', brown, [0, 0.09, -0.01], [0.07, 0.066, 0.1], 8)
  b.sph('bare', '#e0502a', [0, 0.085, 0.045], [0.056, 0.052, 0.052], 7)
  b.sph('bare', brown, [0, 0.15, 0.07], 0.046, 7)
  b.sph('bare', '#e0502a', [0, 0.135, 0.095], 0.03, 5)
  b.cone('bare', '#e8b04a', [0, 0.15, 0.12], 0.012, 0.035, 4, [Math.PI / 2, 0, 0])
  for (const s of [-1, 1]) {
    b.sph('bare', '#141418', [s * 0.03, 0.163, 0.1], 0.009, 4)
    b.sph('bare', dark, [s * 0.058, 0.1, -0.02], [0.018, 0.04, 0.07], 5)
    b.cyl('bare', '#6a4a30', [s * 0.022, 0.022, 0.0], 0.006, 0.045, 3)
  }
  b.box('bare', dark, [0, 0.1, -0.12], [0.05, 0.014, 0.08], [-0.45, 0, 0])
}

export function pigeon(b: Bake) {
  const grey = '#8d929e', wing = '#6d727e'
  b.sph('bare', grey, [0, 0.12, -0.01], [0.085, 0.08, 0.145], 9)
  b.sph('bare', '#5f7f78', [0, 0.18, 0.075], [0.06, 0.06, 0.055], 7)
  b.sph('bare', grey, [0, 0.235, 0.105], 0.044, 7)
  b.cone('bare', '#3a3a40', [0, 0.23, 0.15], 0.011, 0.035, 4, [Math.PI / 2, 0, 0])
  for (const s of [-1, 1]) {
    b.sph('bare', '#d8873a', [s * 0.028, 0.245, 0.135], 0.008, 4)
    b.sph('bare', wing, [s * 0.066, 0.135, -0.03], [0.028, 0.055, 0.12], 6)
    b.box('bare', '#3e4049', [s * 0.066, 0.13, -0.07], [0.03, 0.06, 0.012])
    b.cyl('bare', '#d07a7a', [s * 0.03, 0.03, 0.01], 0.008, 0.06, 3)
  }
  b.box('bare', '#555a64', [0, 0.12, -0.17], [0.07, 0.014, 0.09], [-0.25, 0, 0])
}

/** the dog's body (everything but the tail) */
export function dog(b: Bake) {
  const coat = '#c8904a', dark = '#8a5a2e'
  b.sph('bare', coat, [0, 0.46, 0], [0.165, 0.155, 0.36], 10)
  // a knitted jumper with a white band
  b.add('bare', G.cyl(14, 1, false, 3), (_x, y) => (Math.abs(y) < 0.1 ? '#f3e7cf' : '#b81d2e'), [0, 0.47, -0.02], [Math.PI / 2, 0, 0], [0.175, 0.42, 0.17])
  b.sph('bare', coat, [0, 0.58, 0.3], [0.12, 0.13, 0.13], 8)
  b.sph('bare', coat, [0, 0.66, 0.42], [0.11, 0.105, 0.115], 8)
  b.sph('bare', '#d8a868', [0, 0.62, 0.53], [0.06, 0.05, 0.08], 7)
  b.sph('bare', '#1a1a1e', [0, 0.645, 0.605], 0.022, 5)
  for (const s of [-1, 1]) {
    b.sph('bare', '#1a1a1e', [s * 0.05, 0.7, 0.51], 0.014, 4)
    b.box('bare', dark, [s * 0.1, 0.63, 0.4], [0.03, 0.15, 0.08], [0, 0, s * 0.25])
    for (const z of [-0.24, 0.22]) b.cyl('bare', coat, [s * 0.085, 0.19, z], 0.042, 0.38, 6)
    for (const z of [-0.24, 0.22]) b.sph('bare', '#e8d8b8', [s * 0.085, 0.02, z + 0.02], [0.045, 0.025, 0.06], 5)
  }
  b.tor('bare', '#2f6b45', [0, 0.57, 0.3], 0.105, 0.018, [Math.PI / 2 - 0.5, 0, 0], Math.PI * 2, 4, 12)
  b.sph('bare', '#e8b04a', [0, 0.49, 0.38], 0.022, 5)
}

/** the tail, pointing up and back from its pivot at the origin */
export function dogTail(b: Bake) {
  b.cone('bare', '#c8904a', [0, 0.12, -0.05], 0.04, 0.28, 6, [-0.45, 0, 0])
}

/**
 * The dog's loop, on paths only: down the middle of the promenade (r 45.4, through the pigeons) from the
 * 7 o'clock walkway to the 9 o'clock one, out along that walkway to the trodden footpath (r 53.5), back along
 * the footpath and in along the 7 o'clock walkway (a closed polyline in world x/z, travelled at constant
 * speed). It stays clear of the candy-cane bollards (r 43.6 / 47.2, 2.2 m off the spoke), the walkway
 * lanterns (r 52, 2.6 m off), the copse firs (r 56) and the scenes (r ≥ 55.7 on this side).
 */
export const DOG_LOOP = { a0: 210, a1: 270, rIn: 45.4, rOut: 53.5 }
export function dogLoop(): [number, number][] {
  const pts: [number, number][] = []
  const a0 = (DOG_LOOP.a0 * Math.PI) / 180, a1 = (DOG_LOOP.a1 * Math.PI) / 180
  const arc = (r: number, from: number, to: number, n: number) => {
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n
      const p = at(a, r)
      pts.push([p.x, p.z])
    }
  }
  arc(DOG_LOOP.rIn, a0, a1, 24)
  arc(DOG_LOOP.rOut, a1, a0, 28)
  return pts
}

/** cumulative lengths for walking a closed polyline at constant speed */
export function loopLengths(pts: [number, number][]) {
  const L = [0]
  for (let i = 1; i <= pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i % pts.length]
    L.push(L[i - 1] + Math.hypot(bx - ax, bz - az))
  }
  return L
}

/** position and heading at distance s along the loop */
export function walkLoop(pts: [number, number][], L: number[], s: number, out: V3) {
  const total = L[L.length - 1]
  s = ((s % total) + total) % total
  let i = 1
  while (i < L.length - 1 && L[i] < s) i++
  const t = (s - L[i - 1]) / (L[i] - L[i - 1] || 1)
  const [ax, az] = pts[i - 1], [bx, bz] = pts[i % pts.length]
  out[0] = ax + (bx - ax) * t
  out[2] = az + (bz - az) * t
  out[1] = Math.atan2(bx - ax, bz - az) // yaw facing along the walk
  return out
}

/** a child skater, arms out for balance, gliding along +Z (about 1.25 m) */
export function skater(b: Bake, coat: string, hat: string) {
  const skin = '#f2c7a5', trousers = '#2d3550'
  for (const s of [-1, 1]) {
    // boots and blades, one foot a little ahead
    const z = s * 0.06
    b.box('bare', '#f6f2ec', [s * 0.085, 0.1, z], [0.1, 0.14, 0.2])
    b.box('bare', '#b8c2cc', [s * 0.085, 0.015, z + 0.01], [0.015, 0.03, 0.27])
    b.cyl('bare', trousers, [s * 0.085, 0.36, z - 0.02], 0.06, 0.42, 6, [s * 0.04 - 0.12, 0, 0])
    // arms held out
    b.cyl('bare', coat, [s * 0.27, 0.88, 0.02], 0.045, 0.34, 6, [0, 0, s * 1.2])
    b.sph('bare', '#c8323c', [s * 0.42, 0.8, 0.03], 0.05, 5)
  }
  b.cyl('bare', coat, [0, 0.76, 0], 0.15, 0.42, 9, undefined, 0.75)
  b.cyl('bare', coat, [0, 0.58, 0], 0.17, 0.1, 9)
  b.tor('bare', '#f0c040', [0, 0.97, 0], 0.1, 0.04, [Math.PI / 2, 0, 0], Math.PI * 2, 4, 10)
  b.box('bare', '#f0c040', [0.06, 0.86, -0.11], [0.07, 0.2, 0.03], [0.2, 0, 0.15])
  b.sph('bare', skin, [0, 1.07, 0.01], 0.1, 8)
  b.sph('bare', '#141418', [0.035, 1.09, 0.095], 0.012, 4)
  b.sph('bare', '#141418', [-0.035, 1.09, 0.095], 0.012, 4)
  b.cone('bare', hat, [0, 1.19, -0.01], 0.1, 0.17, 8, [-0.25, 0, 0])
  b.sph('bare', '#f6f2ec', [0, 1.27, -0.05], 0.04, 5)
}

/** where skater i is on the pond at time t (pond-local x/z, heading and lean) */
export function skatePath(i: number, t: number, out: [number, number, number, number]) {
  const w = 0.42
  const th = t * w + i * Math.PI * 0.5
  const x = 3.0 * Math.sin(th), z = 1.9 * Math.sin(2 * th)
  const dx = 3.0 * Math.cos(th), dz = 3.8 * Math.cos(2 * th)
  const ddx = -3.0 * Math.sin(th), ddz = -7.6 * Math.sin(2 * th)
  const sp = Math.hypot(dx, dz) || 1
  const curv = (dx * ddz - dz * ddx) / (sp * sp * sp)
  out[0] = x
  out[1] = z
  out[2] = Math.atan2(dx, dz)
  out[3] = Math.max(-0.35, Math.min(0.35, curv * 0.9))
}
