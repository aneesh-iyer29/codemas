/**
 * The toy train circling the tree on a little loop of track at r ≈ 38: everything stays under 1 m (it
 * crosses the spawn sightline). The track is static; the rolling stock is built in world space at a
 * reference angle (12 o'clock) and turned about the tree by its group's rotation.
 */
import { G, at, sectorsY, type Bake, type Col, type V3 } from './kit'
import { BULB_COLS, PAL, WRAP_COLS, RIBBON_COLS } from './props'

export const TRACK_R = 38
const GAUGE = 0.8

/** sleepers, rails and level crossings (world space) */
export function track(b: Bake, crossing: (a: number) => boolean) {
  const n = 300
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const p = at(a, TRACK_R)
    b.box('snow', i % 7 ? '#6b4a33' : '#5c3e2a', [p.x, 0.07, p.z], [0.22, 0.08, 1.4], -a)
  }
  const segs = 240
  for (const r of [TRACK_R - GAUGE / 2, TRACK_R + GAUGE / 2]) {
    for (let i = 0; i < segs; i++) {
      const a = ((i + 0.5) / segs) * Math.PI * 2
      const p = at(a, r)
      const len = (Math.PI * 2 * r) / segs + 0.02
      b.box('bare', '#8a8f98', [p.x, 0.15, p.z], [0.07, 0.09, len], Math.PI / 2 - a)
    }
  }
  // plank crossings where the walkways cross
  for (let h = 1; h <= 12; h++) {
    const a0 = (h / 12) * Math.PI * 2
    if (!crossing(a0)) continue
    for (let k = -5; k <= 5; k++) {
      const a = a0 + (k * 0.34) / TRACK_R
      const p = at(a, TRACK_R)
      b.box('snow', k % 2 ? '#a07a58' : '#8a6648', [p.x, 0.13, p.z], [0.32, 0.07, 2.0], -a)
    }
  }
}

/** one car's frame: centred at clock angle a on the loop, +Z along the direction of travel (clockwise) */
const carFrame = (b: Bake, a: number) => {
  const p = at(a, TRACK_R)
  b.push([p.x, 0, p.z], Math.PI / 2 - a)
}

function wheels(b: Bake, zs: number[], c: Col = '#c8323c') {
  for (const z of zs)
    for (const x of [-0.42, 0.42]) {
      b.cyl('bare', c, [x, 0.2, z], 0.17, 0.06, 10, [0, 0, Math.PI / 2])
      b.cyl('bare', '#e8b04a', [x * 1.08, 0.2, z], 0.05, 0.03, 6, [0, 0, Math.PI / 2])
    }
}

/**
 * The train at the reference angle (engine centred at clock angle 0, cars trailing behind it). Returns the
 * chimney-top position (puffs) in the same frame.
 */
export function train(b: Bake): V3 {
  const cars: { len: number; build: (b: Bake) => void }[] = [
    {
      len: 2.2,
      build: (b) => {
        b.box('bare', '#2b2b30', [0, 0.32, 0], [0.9, 0.14, 2.2])
        wheels(b, [0.65, 0.05, -0.55])
        b.add('bare', G.cyl(14, 1, false, 4), (_x, y) => (Math.abs(y) > 0.3 && Math.abs(y) < 0.4 ? '#e8b04a' : '#2f6b45'), [0, 0.6, 0.3], [Math.PI / 2, 0, 0], [0.27, 1.25, 0.27])
        b.cyl('bare', '#1d1c22', [0, 0.6, 0.95], 0.28, 0.08, 14, [Math.PI / 2, 0, 0])
        b.cyl('glow', '#fff0c0', [0, 0.66, 1.0], 0.08, 0.04, 8, [Math.PI / 2, 0, 0], 1, 3)
        b.cyl('bare', '#1d1c22', [0, 0.87, 0.72], 0.07, 0.2, 8, undefined, 1.6)
        b.sph('bare', '#e8b04a', [0, 0.87, 0.2], [0.11, 0.07, 0.11], 8)
        b.box('bare', '#b81d2e', [0, 0.62, -0.6], [0.88, 0.58, 0.72])
        b.box('bare', '#1d1c22', [0, 0.95, -0.6], [0.98, 0.05, 0.86])
        for (const s of [-1, 1]) b.box('glow', '#ffd080', [s * 0.445, 0.72, -0.6], [0.02, 0.2, 0.32], undefined, 1.8)
        b.cone('bare', '#b81d2e', [0, 0.25, 1.15], 0.3, 0.3, 4, [-Math.PI / 2, Math.PI / 4, 0])
      },
    },
    {
      len: 1.15,
      build: (b) => {
        b.box('bare', '#1d1c22', [0, 0.5, 0], [0.88, 0.5, 1.1])
        b.box('bare', '#e8b04a', [0, 0.73, 0], [0.9, 0.04, 1.12])
        wheels(b, [0.3, -0.3])
        for (let i = 0; i < 6; i++) b.add('bare', G.dodec(), '#26252b', [(i % 3) * 0.24 - 0.24, 0.8, (i > 2 ? 0.2 : -0.2)], [i, i * 2, 0], 0.13)
      },
    },
    ...[0, 1, 2].map((k) => ({
      len: 1.6,
      build: (b: Bake) => {
        const col = ['#c8323c', '#2f6b45', '#2b4f9e'][k]
        b.box('bare', '#2b2b30', [0, 0.32, 0], [0.88, 0.1, 1.55])
        b.box('bare', col, [0, 0.52, 0], [0.88, 0.32, 1.5])
        b.box('bare', '#e8b04a', [0, 0.69, 0], [0.9, 0.04, 1.52])
        wheels(b, [0.5, -0.5])
        if (k === 1) {
          // a little Christmas tree riding along
          b.cyl('bare', '#5a3a26', [0, 0.74, 0], 0.05, 0.1, 5)
          b.cone('bare', PAL.needle, [0, 0.8, 0], 0.26, 0.2, 7)
          b.cone('bare', PAL.needle2, [0, 0.88, 0], 0.17, 0.14, 7)
          b.add('glow', G.star(5, 0.45, 0.04), '#ffd36a', [0, 0.95, 0], [0, Math.PI / 2, 0], 0.045, 3)
          for (let i = 0; i < 5; i++) b.bulb(BULB_COLS[i], [Math.cos(i * 1.3) * 0.19, 0.76 + (i % 2) * 0.06, Math.sin(i * 1.3) * 0.19], 0.03)
        } else {
          for (let i = 0; i < 3; i++) {
            const c = WRAP_COLS[(k * 3 + i * 2) % WRAP_COLS.length]
            const rc = RIBBON_COLS[(k + i) % RIBBON_COLS.length]
            const h = 0.18 + (i % 2) * 0.07
            const z = -0.45 + i * 0.45
            b.box('bare', c, [0.05 * (i - 1), 0.72 + h / 2, z], [0.42, h, 0.36], i * 0.3)
            b.box('bare', rc, [0.05 * (i - 1), 0.72 + h / 2, z], [0.44, h + 0.02, 0.05], i * 0.3)
          }
        }
      },
    })),
    {
      len: 1.5,
      build: (b) => {
        b.box('bare', '#2b2b30', [0, 0.32, 0], [0.88, 0.1, 1.45])
        b.box('bare', '#9e3030', [0, 0.6, 0], [0.86, 0.48, 1.3])
        b.box('bare', '#1d1c22', [0, 0.87, 0], [0.96, 0.05, 1.42])
        b.box('bare', '#9e3030', [0, 0.93, 0.05], [0.5, 0.08, 0.5])
        for (const s of [-1, 1]) for (const z of [-0.3, 0.3]) b.box('glow', '#ffd080', [s * 0.435, 0.66, z], [0.02, 0.16, 0.2], undefined, 1.8)
        b.sph('glow', '#ff4030', [0, 0.6, -0.68], 0.05, 6, undefined, 2.8)
        wheels(b, [0.45, -0.45])
      },
    },
  ]
  let s = 0 // arc length behind the engine's centre
  cars.forEach((c, i) => {
    if (i > 0) s += cars[i - 1].len / 2 + 0.28 + c.len / 2
    const a = -s / TRACK_R
    carFrame(b, a)
    c.build(b)
    b.pop()
    if (i > 0) {
      const ca = -(s - c.len / 2 - 0.14) / TRACK_R
      carFrame(b, ca)
      b.box('bare', '#1d1c22', [0, 0.32, 0], [0.1, 0.06, 0.4])
      b.pop()
    }
  })
  return [0.72, 1.0, -TRACK_R]
}

/** a snowy sculpture plinth of ice blocks */
export function plinth(b: Bake, r = 1.5) {
  b.add('ice', G.cyl(8), sectorsY('#cfeefa', '#b6e2f2', 8), [0, 0.22, 0], [0, Math.PI / 8, 0], [r, 0.44, r])
  b.cyl('snow', PAL.snow, [0, 0.47, 0], r * 0.96, 0.06, 8, [0, Math.PI / 8, 0])
}
