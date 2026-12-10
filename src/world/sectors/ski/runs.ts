/**
 * Everything on and along the ski runs: piste marker poles in the run colours, orange safety nets, a
 * giant-slalom course, snow cannons, snowmaking hydrants, the mogul field, run signposts, ski tracks in the
 * powder, the parked groomer and a yard-sale crash in the moguls.
 */
import * as THREE from 'three'
import { groundHeight } from '../../shape'
import { buildProp, type Part, scatterWedge } from '../scatter'
import { fenceWall, type SkiShape } from './colliders'
import { firDensity, groomAt, LIFT, roadNear, ROADS, type Run, RUNS, SUMMIT } from '../biomes/ski'
import { bays, type Layer, makeBag, put } from './bag'
import { box, C, cyl, rod, torusGeo } from './parts'
import { meshH, onSlope, P, yawDown } from './layout'
import { MOGULS } from './moguls'

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}

const GRADE: Record<string, string> = { green: C.green, blue: C.blue, red: C.red, black: '#303036' }

/** A snowmaking hydrant: a yellow riser with a valve wheel and a coiled hose. */
export const hydrantProp = lazy(() =>
  buildProp([
    cyl(0.11, 1.1, C.yellow, [0, 0.5, 0], [0, 0, 0], 8),
    cyl(0.14, 0.12, C.black, [0, 1.06, 0], [0, 0, 0], 8),
    { geo: torusGeo(0.18, 10), color: C.red, pos: [0, 1.2, 0], rot: [Math.PI / 2, 0, 0], scale: [0.16, 0.16, 0.16] },
    cyl(0.05, 0.3, C.steelDark, [0.16, 0.8, 0], [0, 0, Math.PI / 2], 6),
    { geo: torusGeo(0.22, 12), color: C.rubber, pos: [0.3, 0.12, 0.25], rot: [Math.PI / 2, 0, 0], scale: [0.32, 0.32, 0.5] },
    box([0.08, 2.0, 0.08], C.orange, [-0.2, 1.0, 0]),
  ]),
)

/** A yard sale: skis, poles, goggles, hat and a glove strewn across the snow after a tumble (flat, ~6 m). */
export const yardSaleProp = lazy(() => {
  const parts: Part[] = [
    box([0.09, 0.03, 1.7], C.blue, [-0.6, 0.03, 0.2], [0, 0.4, 0]),
    box([0.09, 0.03, 1.7], C.blue, [1.4, 0.06, -1.6], [0.25, -1.1, 0.12]),
    rod([-1.8, 0.03, 1.2], [-0.7, 0.05, 2.2], 0.014, C.steelLight, 4),
    rod([2.0, 0.03, 0.6], [2.4, 0.5, 1.5], 0.014, C.steelLight, 4),
    cyl(0.07, 0.02, C.black, [2.0, 0.05, 0.6], [0, 0, 0], 6),
    box([0.24, 0.1, 0.1], '#ff9a2e', [0.3, 0.07, 2.4], [0, 0.6, 0]),
    box([0.34, 0.03, 0.06], C.black, [0.3, 0.03, 2.4], [0, 0.6, 0]),
    { geo: new THREE.SphereGeometry(0.16, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), color: C.red, pos: [-1.2, 0.0, -1.0] },
    cyl(0.05, 0.05, C.white, [-1.2, 0.17, -1.0], [0, 0, 0], 6),
    box([0.14, 0.06, 0.2], C.purple, [1.0, 0.04, 2.9], [0, 0.3, 0]),
  ]
  // the tumble marks: scuffs and a body-shaped dent in the snow
  for (let i = 0; i < 5; i++) parts.push(box([0.5, 0.02, 0.35], '#c9d3e8', [-2.6 + i * 0.9, 0.012, -2.4 + i * 0.75], [0, 0.7, 0]))
  parts.push(box([0.9, 0.02, 1.5], '#cdd6ea', [0.1, 0.012, 0.1], [0, -0.3, 0]))
  return buildProp(parts)
})

/** Centre-line lat of a run at r, offset across it by `k` half-widths (±1 = its edges). */
const across = (run: Run, r: number, k: number) => run.lat(r) + k * run.w(r) * 0.5

export const runsData = lazy((): Layer & { cannons: { x: number; y: number; z: number; yaw: number }[] } => {
  const b = makeBag()
  const colliders: SkiShape[] = []
  const play = RUNS.filter((r) => r.play)
  const nearSummit = (x: number, z: number, d: number) => Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < d
  /** How far (x, z) is outside the nearest road's flat (negative on it). */
  const offRoad = (x: number, z: number) => {
    const q = roadNear(x, z)
    return q.i < 0 ? Infinity : q.d - ROADS[q.i].half
  }

  // piste markers along both edges, coloured by grade; hydrants a little outside them
  for (const run of play) {
    const col = GRADE[run.grade]
    let i = 0
    for (let r = Math.max(run.r0, 404); r < Math.min(run.r1, 548); r += 15, i++) {
      for (const side of [-1, 1]) {
        const lat = across(run, r, side) + side * 0.9
        if (Math.abs(lat - LIFT.z) < 3) continue
        const p = P(r, lat)
        if (nearSummit(p.x, p.z, 15)) continue
        put(b, 'marker', { x: p.x, y: p.y - 0.15, z: p.z, color: col, ry: i * 0.7 })
        if (i % 2 === 1 && run.grade !== 'black') {
          const q = P(r + 4, lat + side * 2.2)
          // never on a road's flat (Snowberry runs along the blue run's edge above r 456)
          if (offRoad(q.x, q.z) < 1) continue
          put(b, 'hydrant', { x: q.x, y: q.y - 0.1, z: q.z, ry: yawDown(q.x, q.z) + (side > 0 ? 0 : Math.PI) })
        }
      }
    }
  }

  // orange safety nets: the blue run's edge above the jump's flank, the black run's edge under the
  // avalanche ridge, and a U around the ski-jump out-run (jump.ts). None on the red run's edge: its foot runs
  // into the black run's, so a net there would stand in the moguls.
  const [blue, red, black] = play
  const edgePts = (run: Run, k: number, pad: number, r0: number, r1: number, step = 6) => {
    const pts: [number, number][] = []
    for (let r = r0; r <= r1; r += step) {
      const p = P(r, across(run, r, k) + Math.sign(k) * pad)
      pts.push([p.x, p.z])
    }
    return pts
  }
  const netRun = (pts: [number, number][], flip: boolean) => {
    for (let i = 0; i < pts.length - 1; i++) bays(b, 'net', pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 6, groundHeight, 0.12, flip)
    // the net stops you: one wall per two bays, following the slope
    for (let i = 0; i < pts.length - 1; i += 2) {
      const j = Math.min(i + 2, pts.length - 1)
      colliders.push(fenceWall(pts[i][0], pts[i][1], pts[j][0], pts[j][1], groundHeight, 1.9, 0.12))
    }
  }
  // a net never crosses a road: the line stops 3 m short of a road's flat and the road runs on through the gap
  // (Snowberry comes in through the blue run's edge at r 467)
  const netLine = (pts: [number, number][], flip = false) => {
    let run: [number, number][] = []
    for (const p of pts) {
      if (offRoad(p[0], p[1]) > 3) run.push(p)
      else {
        if (run.length > 1) netRun(run, flip)
        run = []
      }
    }
    if (run.length > 1) netRun(run, flip)
  }
  netLine(edgePts(blue, -1, 2.5, 414, 474))
  netLine(edgePts(black, 1, 2.6, 452, 536), true)

  // the giant-slalom course down the blue run, its last gate just above the finish arch (extras.ts, r 408)
  let g = 1
  for (let r = 418; r <= 526; r += 12, g++) {
    const p = P(r, blue.lat(r) + (g % 2 ? 4.5 : -4.5))
    put(b, 'gate', { x: p.x, y: p.y - 0.1, z: p.z, ry: yawDown(p.x, p.z), color: g % 2 ? C.blue : C.red })
  }

  // snow cannons on the run edges, aimed across the runs
  const cannons: { x: number; y: number; z: number; yaw: number }[] = []
  const cannon = (r: number, lat: number, tr: number, tlat: number) => {
    const p = P(r, lat), t = P(tr, tlat)
    const yaw = Math.atan2(t.x - p.x, t.z - p.z)
    put(b, 'cannon', { x: p.x, y: p.y - 0.12, z: p.z, ry: yaw })
    cannons.push({ x: p.x, y: p.y - 0.12, z: p.z, yaw })
  }
  cannon(428, across(blue, 428, -1) - 3, 420, blue.lat(424))
  cannon(500, across(blue, 500, 1) + 3, 492, blue.lat(496))
  cannon(436, across(red, 436, 1) + 3, 428, red.lat(432))
  cannon(498, across(red, 498, -1) - 3, 490, red.lat(494))
  cannon(386, -46, 380, -18)
  cannon(228, -9, 240, -30)

  // the mogul field on the black run (moguls.ts, shared with the ski surface), and the yard sale in it. The domes sit
  // on the drawn mesh, as the surface skiers ride does (surface.ts: the mesh plus mogulHeight): where Ridge Road's faded
  // end drops the mesh's corners under a dome, the true ground would leave its rim afloat
  for (const m of MOGULS) put(b, 'mogul', { x: m.x, y: meshH(m.x, m.z) - 0.16 * m.s, z: m.z, s: m.s, ...onSlope(m.x, m.z, m.rot, 1, 1.4) })
  {
    const p = P(481.7, black.lat(481.7) + 0.4)
    put(b, 'yardsale', { x: p.x, y: p.y + 0.02, z: p.z, ...onSlope(p.x, p.z, 0.6, 1, 2) })
  }

  // run signposts at the junctions, beside the ways down (the funnel's mouth, Ridge Road) rather than in them
  const sign = (r: number, lat: number) => {
    const p = P(r, lat)
    put(b, 'signpost', { x: p.x, y: p.y - 0.15, z: p.z, ry: yawDown(p.x, p.z) })
  }
  sign(362, -10)
  sign(457, 56)
  sign(534, -24)
  sign(542, 30)
  sign(362, -42)
  sign(412, across(black, 412, -1) - 1.5)

  // the groomer, parked on the blue run's edge facing uphill with its blade down
  {
    const r = 474, p = P(r, across(blue, r, -0.62))
    const yaw = yawDown(p.x, p.z) + Math.PI + 0.25
    put(b, 'groomer', { x: p.x, y: p.y - 0.12, z: p.z, ...onSlope(p.x, p.z, yaw, 1, 3) })
    colliders.push({ kind: 'box', x: p.x, y: p.y + 1.5, z: p.z, hx: 2.5, hy: 1.6, hz: 4.2, ry: yaw })
  }

  // ski tracks in the powder: S-turns down the open slopes and through the glade edges
  const tr = scatterWedge(3, 3211, 90, {
    r0: 120,
    r1: 548,
    edge: 0.94,
    spacing: 13,
    pad: 2,
    density: (x, z, r, off) => {
      if (groomAt(x, z, r, off) > 0.05 || Math.abs(z - LIFT.z) < 8) return 0
      return firDensity(x, z, r, off) < 0.35 ? 0.85 : 0.12
    },
  })
  for (const s of tr) {
    const yaw = yawDown(s.x, s.z) + (s.t - 0.5) * 0.9
    put(b, 'tracks', { x: s.x, y: s.y + 0.02, z: s.z, s: 0.85 + 0.4 * s.u, ry: yaw })
  }

  return { bag: b, colliders, cannons }
})

