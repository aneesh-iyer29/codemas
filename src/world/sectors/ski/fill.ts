/**
 * Small hand-placed scenes that fill the open ground between the bigger set pieces: a rest stop by the
 * gateway, a rental corner and flag lines at the ski school, extra park features, rope lines from the
 * lodge toward the jump bleachers and the first-aid hut, the maintenance depot with a parked snow cannon,
 * a rest area under the lift, distance boards and landing tracks on the ski-jump hill, carving tracks on
 * the red run, and benches and a map board at the summit.
 *
 * These items are never baked into the district meshes (each one should stay where it is for the map).
 */
import { groundHeight } from '../../shape'
import { buildProp } from '../scatter'
import { type SkiShape } from './colliders'
import { JUMP, RUNS } from '../biomes/ski'
import { type Layer, makeBag, postBays, put } from './bag'
import { box, C, cyl, rod } from './parts'
import { frameAt, P, yawDown } from './layout'

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}

// ---------------------------------------------------------------------------------------------------------
// Props

/** A ski-jump distance board: a white sign with a red band and painted metres, on two posts, facing +Z. */
export const distBoardProp = lazy(() =>
  buildProp([
    box([1.3, 0.62, 0.07], C.white, [0, 0.86, 0]),
    box([1.32, 0.14, 0.075], C.red, [0, 1.12, 0]),
    box([0.13, 0.34, 0.08], C.black, [-0.24, 0.8, 0]),
    box([0.13, 0.34, 0.08], C.black, [0.06, 0.8, 0]),
    box([0.3, 0.09, 0.08], C.black, [0.2, 0.93, 0]),
    box([0.3, 0.09, 0.08], C.black, [0.2, 0.68, 0]),
    cyl(0.045, 0.72, C.steelDark, [-0.52, 0.36, 0], [0, 0, 0], 5),
    cyl(0.045, 0.72, C.steelDark, [0.52, 0.36, 0], [0, 0, 0], 5),
  ]),
)

/** The piste crew's depot: a pallet of fence panels, rolls of orange net, a bundle of marker poles, drums. */
export const depotProp = lazy(() => {
  const parts = [
    box([2.6, 0.16, 1.4], C.woodLight, [0, 0.08, 0]),
    // stacked snow-fence panels
    ...[0, 1, 2, 3].map((i) => box([2.4, 0.08, 1.2], i % 2 ? C.orange : '#e96a12', [0, 0.22 + i * 0.1, 0], [0, i * 0.05, 0])),
    // rolls of safety net
    ...[0, 1, 2].map((i) => cyl(0.36, 1.3, C.orange, [-0.8 + i * 0.78, 0.36, 1.35], [0, 0, Math.PI / 2], 10)),
    cyl(0.36, 1.3, '#e96a12', [-0.4, 0.98, 1.35], [0, 0, Math.PI / 2], 10),
    // a bundle of marker poles leaning on a trestle
    box([0.12, 1.0, 1.6], C.woodDark, [1.75, 0.5, -0.2]),
    ...[0, 1, 2, 3, 4, 5].map((i) => rod([1.6, 0.05, -1.2 + i * 0.12], [1.85, 1.15, 0.6 + i * 0.1], 0.035, [C.blue, C.red, C.black, C.orange, C.blue, C.red][i], 5)),
    // fuel drums
    cyl(0.32, 0.9, C.red, [-1.75, 0.45, -0.35], [0, 0, 0], 10),
    cyl(0.32, 0.9, C.blue, [-1.7, 0.45, 0.35], [0, 0, 0], 10),
    cyl(0.33, 0.05, C.steelLight, [-1.75, 0.92, -0.35], [0, 0, 0], 10),
    cyl(0.33, 0.05, C.steelLight, [-1.7, 0.92, 0.35], [0, 0, 0], 10),
  ]
  return buildProp(parts)
})

// ---------------------------------------------------------------------------------------------------------
// Layout

export const fillData = lazy((): Layer => {
  const b = makeBag()
  const colliders: SkiShape[] = []
  const g = groundHeight
  const face = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z)
  const at = (key: string, x: number, z: number, ry: number, extra: { s?: number; sink?: number; color?: string } = {}) =>
    put(b, key, { x, y: g(x, z) - (extra.sink ?? 0.05), z, ry, s: extra.s, color: extra.color })

  // --- a rest stop just inside the gateway: a bench and a ski rack facing the path ---
  at('bench', 108.8, -9.6, 0)
  at('skirack', 112.6, -10.4, 0.15)

  // --- ski school: flag lines along the magic carpet, cones on the lower bunny slope, a rental corner ---
  {
    const line: [number, number][] = []
    for (let r = 222; r <= 266; r += 6.3) {
      const p = P(r, -20.5)
      line.push([p.x, p.z])
    }
    postBays(b, 'bunting', line, 6.3, g)
    for (const [r, lat] of [
      [229, -37],
      [232, -41.5],
      [227, -44],
      [234.5, -36],
    ] as [number, number][]) {
      const p = P(r, lat)
      at('cone', p.x, p.z, r)
    }
    const c = P(271, -22) // 6.5 m in from where it stood, off the railway's bed
    const yaw = face(c.x, c.z, 270, 0)
    const f = frameAt(c.x, c.z, yaw)
    for (const [lx, lz, key, dy] of [
      [0, 0, 'skirack', 0],
      [2.6, 0.4, 'skirack', 0.2],
      [-2.4, 1.6, 'bench', 0],
      [1.3, 2.8, 'board', 0],
    ] as [number, number, string, number][]) {
      const [x, z] = f(lx, lz)
      at(key, x, z, yaw + dy, key === 'board' ? { sink: 0.25, color: C.teal } : {})
    }
  }

  // --- snow park: a rail between the jump line and the pipe, boards and a bench by the pipe deck, tubes ---
  {
    // (between the kicker line and the foot of the pipe's back slope, which reaches lat 35.5)
    const p = P(261, 32.5)
    at('rail', p.x, p.z, yawDown(p.x, p.z))
    const q = P(262, 58.5)
    const yaw = face(q.x, q.z, q.x, q.z - 10)
    at('bench', q.x, q.z, yaw)
    const f = frameAt(q.x, q.z, yaw)
    const cols = [C.orange, C.purple]
    for (let i = 0; i < 2; i++) {
      const [x, z] = f(2 + i * 0.7, 0.6)
      at('board', x, z, yaw + 0.15 * i, { sink: 0.25, color: cols[i] })
    }
    for (const [r, lat, ry] of [
      [292, 36, 0.4],
      [293.5, 38.4, 1.9],
      [291, 39.2, 3.1],
    ] as [number, number, number][]) {
      const t = P(r, lat)
      at('tube', t.x, t.z, ry, { sink: 0.02 })
    }
    const s = P(295.5, 41)
    at('sled', s.x, s.z, 2.4, { sink: 0.02 })
  }

  // --- rope lines from the lodge toward the jump bleachers and toward the first-aid hut ---
  postBays(b, 'bunting', [
    [292.5, -48.5],
    [303, -50.5],
    [314, -51.5],
    [325, -52],
    [336, -52.5],
  ], 6, g)
  postBays(b, 'bunting', [
    [297.5, 51],
    [309, 54],
    [321, 57],
    [332, 60.5],
  ], 6, g)
  {
    const [x, z] = [338.5, -55]
    at('signpost', x, z, face(x, z, 330, 0))
  }

  // --- the piste crew's depot with a parked snow cannon, by the first-aid hut ---
  {
    const x = 349.5, z = 50.5
    const yaw = face(x, z, 330, 20)
    put(b, 'depot', { x, y: g(x, z) - 0.06, z, ry: yaw })
    colliders.push({ kind: 'box', x, y: g(x, z) + 0.6, z, hx: 2.1, hy: 0.6, hz: 1.4, ry: yaw })
    const [cx, cz] = frameAt(x, z, yaw)(-4.2, -1.5)
    at('cannon', cx, cz, yaw + 2.2, { sink: 0.1 })
    const [tx, tz] = frameAt(x, z, yaw)(3.4, 1.8)
    at('toboggan', tx, tz, yaw + 0.3)
  }

  // --- a rest area under the lift, between the lodge and the foot of the red run ---
  {
    const c = { x: 380.5, z: 23 }
    const yaw = face(c.x, c.z, 330, 0)
    const f = frameAt(c.x, c.z, yaw)
    for (const [lx, lz, key, dy] of [
      [0, 0, 'bench', 0],
      [-2.4, -0.4, 'bench', 0.2],
      [3.1, -1.6, 'skirack', -0.3],
      [-4.8, -3.2, 'mapboard', 0.4],
      [1.6, -4.4, 'signpost', 0],
    ] as [number, number, string, number][]) {
      const [x, z] = f(lx, lz)
      at(key, x, z, yaw + dy)
    }
    // tracks into the foot of the red run
    const red = RUNS[1]
    for (const r of [377, 386]) {
      const p = P(r, red.lat(r) + (r % 2 ? 3 : -2))
      put(b, 'tracks', { x: p.x, y: p.y + 0.06, z: p.z, s: 1.1, ry: yawDown(p.x, p.z) + 0.2 })
    }
  }

  // --- the ski-jump landing hill: distance boards down both sides, landing tracks in the out-run ---
  {
    const axis = (r: number) => r * JUMP.off
    for (let r = 384; r <= 438; r += 6)
      for (const s of [-1, 1]) {
        const p = P(r, axis(r) + s * 12)
        const c = P(r, axis(r))
        put(b, 'distboard', { x: p.x, y: p.y - 0.12, z: p.z, ry: face(p.x, p.z, c.x, c.z) })
      }
    for (const [r, d] of [
      [381, 0],
      [386.5, 1.6],
      [383, -1.8],
    ] as [number, number][]) {
      const p = P(r, axis(r) + d)
      put(b, 'tracks', { x: p.x, y: p.y + 0.06, z: p.z, s: 1.2, ry: yawDown(p.x, p.z) + d * 0.04 })
    }
  }

  // --- carving tracks down the middle of the blue run and the red run ---
  {
    const blue = RUNS[0], red = RUNS[1]
    const spots: [typeof blue, number, number][] = [
      [blue, 468, 5],
      [blue, 473, 9],
      [red, 482, -1],
      [red, 487, 3],
      [red, 512, 1],
      [red, 518, -3],
      [red, 541, -1],
      [red, 547, 2],
    ]
    for (const [run, r, d] of spots) {
      const p = P(r, run.lat(r) + d)
      put(b, 'tracks', { x: p.x, y: p.y + 0.06, z: p.z, s: 1.0 + (r % 3) * 0.1, ry: yawDown(p.x, p.z) + d * 0.05 })
    }
  }

  // --- the summit: a map board, a bench and a rack beside the lift station, a bench at the top of the red run ---
  {
    const yaw = face(540, -4, 500, 0)
    at('mapboard', 540.2, -5.2, yaw)
    at('bench', 542.5, -8.6, yaw + 0.3)
    at('skirack', 538.5, -1.2, yaw - 0.2)
    const red = RUNS[1]
    const p = P(546, red.lat(546) - 7.5)
    at('bench', p.x, p.z, yawDown(p.x, p.z))
    const q = P(543, red.lat(543) + 7)
    at('signpost', q.x, q.z, yawDown(q.x, q.z))
  }

  return { bag: b, colliders }
})
