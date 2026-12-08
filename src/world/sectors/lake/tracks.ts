/**
 * Tracks pressed into the snow, as one ground-hugging decal mesh: the trampled side trails from the POI to the
 * Giant Erratic and the Upper Tarn (with boot prints along them), the cross-country ski loop (two grooves and
 * the pole marks either side), and the fox prints round the ponds the foxes trot about.
 */
import * as THREE from 'three'
import { groundHeight } from '../../shape'
import { type Col, Marks } from './ice'
import type { Track } from './layout'

const TRAMPLED: Col = [0.79, 0.84, 0.94], TRAMPLED_EDGE: Col = [0.87, 0.9, 0.97], GROOVE: Col = [0.7, 0.78, 0.92], PRINT: Col = [0.64, 0.72, 0.88]

/** Resample a polyline to points `step` m apart. */
function resample(pts: [number, number][], step: number) {
  const out: [number, number][] = [pts[0]]
  let carry = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
    const L = Math.hypot(bx - ax, bz - az)
    let d = step - carry
    while (d <= L) {
      out.push([ax + ((bx - ax) * d) / L, az + ((bz - az) * d) / L])
      d += step
    }
    carry = L - (d - step)
  }
  return out
}
/** Unit normal (to the left) of a polyline at point i. */
function normalAt(pts: [number, number][], i: number): [number, number] {
  const [px, pz] = pts[Math.max(0, i - 1)], [nx, nz] = pts[Math.min(pts.length - 1, i + 1)]
  const dx = nx - px, dz = nz - pz, l = Math.hypot(dx, dz) || 1
  return [-dz / l, dx / l]
}
/** A small flat oval print at (x, z), long axis along the heading (hx, hz). */
function print(m: Marks, x: number, z: number, hx: number, hz: number, w: number, l: number, col: Col) {
  const y = groundHeight(x, z) + 0.075
  const pts: [number, number][] = []
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2
    const u = Math.cos(a) * l, v = Math.sin(a) * w
    pts.push([x + hx * u - hz * v, z + hz * u + hx * v])
  }
  m.poly(pts, y, col)
}

export function trackGeometry(tracks: Track[]) {
  const m = new Marks()
  const y = (x: number, z: number) => groundHeight(x, z) + 0.07
  for (const t of tracks) {
    if (t.kind === 'trail') {
      const pts = resample(t.pts, 1.1)
      m.ribbon(pts, 1.7, y, TRAMPLED_EDGE)
      m.ribbon(pts, 1.0, (x, z) => y(x, z) + 0.005, TRAMPLED)
      // boot prints, both ways
      const steps = resample(t.pts, 0.42)
      for (let i = 1; i < steps.length - 1; i++) {
        const [nx, nz] = normalAt(steps, i)
        const side = i % 2 ? 1 : -1, lane = i % 4 < 2 ? 0.22 : -0.22
        print(m, steps[i][0] + nx * (side * 0.1 + lane), steps[i][1] + nz * (side * 0.1 + lane), nz, -nx, 0.06, 0.13, PRINT)
      }
    } else if (t.kind === 'ski') {
      const pts = resample(t.pts, 1.2)
      for (const s of [-1, 1]) {
        const lane = pts.map((p, i) => {
          const [nx, nz] = normalAt(pts, i)
          return [p[0] + nx * s * 0.14, p[1] + nz * s * 0.14] as [number, number]
        })
        m.ribbon(lane, 0.1, y, GROOVE)
      }
      // pole marks, staggered
      for (let i = 1; i < pts.length - 1; i += 2) {
        const [nx, nz] = normalAt(pts, i)
        const s = (i >> 1) % 2 ? 1 : -1
        print(m, pts[i][0] + nx * s * 0.62, pts[i][1] + nz * s * 0.62, 1, 0, 0.05, 0.05, PRINT)
      }
    } else {
      const pts = resample(t.pts, 0.38)
      for (let i = 0; i < pts.length; i++) {
        const [nx, nz] = normalAt(pts, i)
        const s = i % 2 ? 1 : -1
        print(m, pts[i][0] + nx * s * 0.07, pts[i][1] + nz * s * 0.07, nz, -nx, 0.045, 0.06, PRINT)
      }
    }
  }
  const g = m.geometry()
  g.computeBoundingSphere()
  return g
}

let _mat: THREE.MeshStandardMaterial | null = null
/** Matte (it's snow, not ice), vertex-coloured, pulled forward in depth so it never flickers on the ground. */
export function trackMaterial() {
  if (!_mat) {
    _mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 })
  }
  return _mat
}
