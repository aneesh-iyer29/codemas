/**
 * Where the far sky's life goes (data only; SkyLife.tsx draws it): the bird flocks' circles and heights, and
 * the cloud banks' places. Both are checked against everything under them at load, so no bird ever skims a
 * peak and no cloud bank cuts a hard line into a mountainside:
 *
 *  - a flock flies at least 97 m over the highest ground anywhere its widest bird passes (every degree of its
 *    circle; the real ground inside the hills, then the far land, the near range and the far range);
 *  - a cloud bank's foot sits above the ground under its middle, and its shader fades it out wherever it
 *    reaches down to the ground or into a mountainside, from a coarse height map of the far world baked here
 *    (128² texels, 45 m apart, 4 m steps), so the banks hug the flanks without a hard edge.
 */
import { groundHeight } from '../../shape'
import { DEG, FAR_PEAKS, nearRangeHeight, peakHeight, TAU } from './ranges'
import { farHeight, prepareFarLand, SEAM } from './terrain'

export type Flock = { cx: number; cz: number; r: number; alt: number; w: number; phase: number; n: number; span: number; color: string; flap: number }

const at = (deg: number, r: number) => [Math.sin(deg * DEG) * r, -Math.cos(deg * DEG) * r]

/** Height of whatever is on top at (x, z): the real ground inside the hills, else the far land or a peak. */
export function skyFloor(x: number, z: number) {
  if (Math.hypot(x, z) < SEAM) return groundHeight(x, z)
  let h = Math.max(farHeight(x, z), nearRangeHeight(x, z))
  for (const p of FAR_PEAKS) {
    const ph = peakHeight(p, x, z)
    if (ph > h) h = ph
  }
  return h
}

/** The highest ground under a flock's path: every degree round its circle, across its formation's width. */
export function flockFloor(f: Flock) {
  const across = Math.ceil((f.n - 1) / 2) * f.span * 1.1 + f.span
  let top = -Infinity
  for (let i = 0; i < 360; i++) {
    const a = (i / 360) * TAU
    for (const dr of [-across, 0, across]) {
      const rr = Math.max(0, f.r + dr)
      top = Math.max(top, skyFloor(f.cx + Math.cos(a) * rr, f.cz + Math.sin(a) * rr))
    }
  }
  return top
}

/** Clearance a flock keeps over the highest ground under it (m). */
export const FLOCK_CLEAR = 97

export function flocks(): { small: Flock[]; eagles: Flock[] } {
  prepareFarLand()
  const [gx, gz] = at(240, 1020)
  const small: Flock[] = [
    { cx: 0, cz: 0, r: 430, alt: 230, w: 0.034, phase: 0, n: 9, span: 5.2, color: '#2d2a3a', flap: 1 },
    { cx: -260, cz: 170, r: 300, alt: 280, w: -0.046, phase: 2.1, n: 7, span: 5, color: '#33303f', flap: 1 },
    { cx: 310, cz: -220, r: 360, alt: 205, w: 0.04, phase: 4.2, n: 11, span: 5.2, color: '#2a2836', flap: 1 },
    { cx: -480, cz: -560, r: 380, alt: 300, w: -0.03, phase: 1.3, n: 7, span: 5.4, color: '#302d3c', flap: 1 },
    // gulls over the frozen sea
    { cx: gx, cz: gz, r: 210, alt: 120, w: 0.06, phase: 0.7, n: 6, span: 4.6, color: '#eef1f6', flap: 1 },
  ]
  const [e1x, e1z] = at(18, 1260)
  const [e2x, e2z] = at(104, 1300)
  const eagles: Flock[] = [
    { cx: e1x, cz: e1z, r: 190, alt: 640, w: 0.05, phase: 0.4, n: 1, span: 10, color: '#3a2c24', flap: 0.25 },
    { cx: e2x, cz: e2z, r: 230, alt: 760, w: -0.042, phase: 3.3, n: 1, span: 10.5, color: '#3a2c24', flap: 0.25 },
  ]
  for (const f of [...small, ...eagles]) f.alt = Math.max(f.alt, flockFloor(f) + FLOCK_CLEAR)
  return { small, eagles }
}

/** Cloud banks: clock°, r, y (foot), width, height, sway (radians either way about the tree; 0 = pinned). */
const CLOUD_SPECS: [number, number, number, number, number, number][] = [
  [352, 1260, 300, 520, 140, 0.016],
  [24, 1320, 250, 560, 120, 0.014],
  [78, 1420, 330, 600, 150, 0.012],
  [96, 1235, 410, 420, 120, 0.018],
  [136, 1360, 270, 560, 130, 0.015],
  [184, 1470, 300, 620, 140, 0.013],
  [276, 1360, 250, 520, 120, 0.016],
  [318, 1300, 330, 500, 140, 0.014],
  [344, 1520, 430, 640, 160, 0.012],
  // sea fog lying on the ice, pinned
  [240, 1650, 30, 760, 90, 0],
  [227, 2250, 50, 900, 110, 0],
  // high banks far off
  [58, 2650, 720, 1100, 210, 0.008],
  [298, 2800, 800, 1200, 230, 0.008],
  [160, 2500, 640, 1000, 200, 0.008],
]

export type Cloud = { x: number; y: number; z: number; w: number; h: number; sway: number; top: number }

/** The cloud banks, each lifted clear of the ground under its middle (through its whole sway). */
export function clouds(): Cloud[] {
  prepareFarLand()
  return CLOUD_SPECS.map(([deg, r, y, w, h, sway]) => {
    let top = -Infinity
    const reachR = w * 0.15
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU
      for (const f of [0, 1]) {
        if (f === 0 && k > 0) continue
        for (const s of sway > 0 ? [-sway, 0, sway] : [0]) {
          const [cx, cz] = at(deg + s / DEG, r)
          top = Math.max(top, skyFloor(cx + Math.cos(a) * reachR * f, cz + Math.sin(a) * reachR * f))
        }
      }
    }
    const [x, z] = at(deg, r)
    return { x, y: Math.max(y, top + 12), z, w, h, sway, top }
  })
}

/** The far world's height map for the clouds' fade: SKY_MAP.n² bytes over ±SKY_MAP.extent m, 4 m a step
 *  (nothing inside the hills, where no cloud goes). */
export const SKY_MAP = { n: 128, extent: 2900, step: 4 }
export function skyHeightMap() {
  prepareFarLand()
  const { n, extent, step } = SKY_MAP
  const data = new Uint8Array(n * n)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = -extent + ((i + 0.5) * 2 * extent) / n, z = -extent + ((j + 0.5) * 2 * extent) / n
      if (Math.hypot(x, z) < 900) continue
      data[j * n + i] = Math.max(0, Math.min(255, Math.round(skyFloor(x, z) / step)))
    }
  return data
}
