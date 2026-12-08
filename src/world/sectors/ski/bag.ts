/**
 * A bag of instances by prop key: every part of the sector drops its instances into bags, and the sector
 * draws each key once (one PropInstances per prop type for the whole wedge).
 */
import type { Item } from '../scatter'
import type { SkiShape } from './colliders'

export type Bag = Map<string, Item[]>

export function makeBag(): Bag {
  return new Map()
}
export function put(b: Bag, key: string, it: Item) {
  let l = b.get(key)
  if (!l) b.set(key, (l = []))
  l.push(it)
}
export function mergeBags(list: Bag[]): Bag {
  const out: Bag = new Map()
  for (const b of list) for (const [k, items] of b) for (const it of items) put(out, k, it)
  return out
}

/** What every part of the sector hands to the sector: instances by key, colliders. */
export type Layer = { bag: Bag; colliders: SkiShape[] }

/** A run of fence-like bays (local X along the bay, centred) from a to b, each `len` m, rolled to the slope. */
export function bays(b: Bag, key: string, ax: number, az: number, bx: number, bz: number, len: number, ground: (x: number, z: number) => number, sink = 0.1, flip = false) {
  const L = Math.hypot(bx - ax, bz - az)
  const n = Math.max(1, Math.round(L / len))
  const tx = (bx - ax) / L, tz = (bz - az) / L
  const yaw = Math.atan2(-tz, tx) + (flip ? Math.PI : 0)
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) * (L / n)
    const x = ax + tx * c, z = az + tz * c
    const h0 = ground(x - tx * len * 0.5, z - tz * len * 0.5), h1 = ground(x + tx * len * 0.5, z + tz * len * 0.5)
    const roll = Math.atan2(h1 - h0, len) * (flip ? -1 : 1)
    put(b, key, { x, y: Math.min(ground(x, z), (h0 + h1) / 2) - sink, z, ry: yaw, rz: roll })
  }
}

/** Bays from the post at each item along +X to the next point (bunting/rope lines whose prop starts at its post). */
export function postBays(b: Bag, key: string, pts: [number, number][], len: number, ground: (x: number, z: number) => number) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const L = Math.hypot(bx - ax, bz - az)
    const n = Math.max(1, Math.round(L / len))
    const tx = (bx - ax) / L, tz = (bz - az) / L
    const yaw = Math.atan2(-tz, tx)
    const s = L / n / len
    for (let k = 0; k < n; k++) {
      const x = ax + tx * (k * L) / n, z = az + tz * (k * L) / n
      const h0 = ground(x, z), h1 = ground(x + tx * (L / n), z + tz * (L / n))
      put(b, key, { x, y: h0 - 0.08, z, sx: s, sy: 1, sz: 1, ry: yaw, rz: Math.atan2(h1 - h0, L / n) })
    }
  }
}
