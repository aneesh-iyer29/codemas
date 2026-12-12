/**
 * Snow zones (ski.md §3.2, retuned by build-ski change 16): what the snow does at a point, in priority order.
 * The clearing's stop zone, the edge of Pine Peak, the Glide home lane, the ski-through across the lodge pad, the
 * apron where the runs meet, the roads (Snowberry, Ridge Road), the runs, the park, the summit shelf, then
 * off-piste powder. Pure: node runs it in scripts/ski-sim.mjs.
 */
import { apron, laneMask, parkMask, roadMask, roadNear, ROADS, RUNS, SUMMIT } from '../../world/sectors/biomes/ski'
import { SKI } from './tuning'

export type ZoneId = 'clearing' | 'lane' | 'through' | 'apron' | 'green' | 'blue' | 'black' | 'road' | 'park' | 'piste' | 'off' | 'outside'

export type ZoneSample = {
  id: ZoneId
  /** snow friction, speed cap (m/s), edge grip (m/s²), powder drag on (0..1) */
  mu: number
  cap: number
  grip: number
  powder: number
  /** gravity along the fall line × pull */
  pull: number
  /** virtual grade (sine) carrying skiers along (gx, gz) where the real grade is short */
  glide: number
  gx: number
  gz: number
  /** lane assist weight (0..1), the lateral offset from the lane's centre line and the +offset direction */
  lane: number
  lat: number
  lx: number
  lz: number
  /** 0..1 on the mogul field */
  mogul: number
  r: number
  off: number
}

export const newZone = (): ZoneSample => ({ id: 'off', mu: 0.05, cap: 16, grip: 8.5, powder: 1, pull: 1, glide: 0, gx: 0, gz: 0, lane: 0, lat: 0, lx: 0, lz: 0, mogul: 0, r: 0, off: 0 })

const DEG = Math.PI / 180
const WEDGE = 15 * DEG
const C = SKI.clearing
/** The funnel's mouth: where the apron's skiers are carried to (the Glide home arch at r 370). */
const MOUTH_R = 366

const smoothstep = (a: number, b: number, x: number) => {
  const t = (x - a) / (b - a)
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)
}

/** Snow friction in the clearing's stop zone at radius r. */
export function clearingMu(r: number) {
  return C.mu0 + (C.mu1 - C.mu0) * (1 - smoothstep(C.r0, C.r1, r))
}

const blue = RUNS.find((p) => p.id === 'summit-run')!
const fox = RUNS.find((p) => p.id === 'fox-run')!
const black = RUNS.find((p) => p.id === 'ibex-moguls')!
const inRun = (run: typeof blue, r: number, lat: number, pad: number) => r >= run.r0 - 4 && r <= run.r1 + 4 && Math.abs(lat - run.lat(r)) < run.w(r) * 0.5 + pad

function set(out: ZoneSample, id: ZoneId, mu: number, cap: number, grip: number, powder = 0) {
  out.id = id
  out.mu = mu
  out.cap = cap
  out.grip = grip
  out.powder = powder
}

/** The zone at world (x, z). */
export function zoneAt(x: number, z: number, out: ZoneSample) {
  const r = Math.hypot(x, z), off = Math.atan2(z, x), lat = r * off
  out.r = r
  out.off = off
  out.pull = 1
  out.glide = 0
  out.lane = 0
  out.mogul = 0
  // the lateral frame of the spoke (lane centring): +lat is (−sin off, cos off)
  out.lat = lat
  out.lx = -Math.sin(off)
  out.lz = Math.cos(off)
  const inX = -x / (r || 1), inZ = -z / (r || 1) // toward the tree

  if (r < C.r) {
    set(out, 'clearing', clearingMu(r), C.cap, 11)
    out.lane = smoothstep(SKI.laneAssist.r1, SKI.laneAssist.r1 + 5, r)
    out.gx = inX
    out.gz = inZ
    return out
  }
  if (off > WEDGE || off < -WEDGE) {
    set(out, 'outside', 0.05, 16, 8.5, 1)
    return out
  }
  const alat = lat < 0 ? -lat : lat
  // the ski-through across the lodge pad, and the Glide home lane beyond it: carried toward the clearing
  if (r >= 284 && r <= 374 && alat < 7) {
    const k = 1 - smoothstep(4, 7, alat)
    set(out, 'through', 0.01 + 0.04 * (1 - k), 19, 11)
    out.lane = k
    out.glide = SKI.glide * k
    out.gx = inX
    out.gz = inZ
    return out
  }
  if (r < 300) {
    const lm = laneMask(r, lat)
    if (lm > 0) {
      set(out, lm > 0.5 ? 'lane' : 'off', 0.01 + 0.04 * (1 - lm), lm > 0.5 ? 19 : 16, 11 - 2.5 * (1 - lm), 1 - lm)
      out.lane = lm
      out.glide = SKI.glide * lm
      out.gx = inX
      out.gz = inZ
      return out
    }
    if (parkMask(r, off) > 0.5) set(out, 'park', 0.035, 16, 11)
    else set(out, 'off', 0.05, 16, 8.5, 1)
    return out
  }
  // the apron where the runs meet: carried to the funnel's mouth
  const ap = apron(r, lat)
  if (ap > 0.3 && r < 414) {
    set(out, 'apron', 0.02, 19, 11)
    // toward the mouth (MOUTH_R, 0), straight in once there
    const mx = MOUTH_R - x, mz = -z
    const ml = Math.hypot(mx, mz)
    const w = smoothstep(2, 8, ml)
    let dx = inX + (mx / (ml || 1) - inX) * w, dz = inZ + (mz / (ml || 1) - inZ) * w
    const dl = Math.hypot(dx, dz) || 1
    dx /= dl
    dz /= dl
    out.gx = dx
    out.gz = dz
    out.glide = SKI.glide
    // near the mouth the lane assist lines skiers up with the arch
    if (r < 380 && alat < 10) {
      out.lane = 1 - smoothstep(6, 10, alat)
    }
    return out
  }
  // the roads
  const q = roadNear(x, z)
  // where Snowberry runs into the Summit Run (their banks meet from r 473 down), a skier nearer the run's centre line
  // than the road's, or no more than a metre farther, is on the run: blue skiers keep the run's speed down their own
  // line and green ones the road's down theirs, and where the two centre lines meet (r 444–436, the road's last 8 m)
  // the run has them. Not above r 500: Snowberry starts inside the run's 50 m wide top, and its banks there are its own.
  const onBlue = r < 500 && q.i >= 0 && ROADS[q.i].id === 'snowberry' && inRun(blue, r, lat, 2) && Math.abs(lat - blue.lat(r)) < q.d + 1
  if (q.i >= 0 && roadMask(q.i, q.d) > 0.4 && !onBlue) {
    if (ROADS[q.i].id === 'snowberry') {
      set(out, 'green', 0.035, 14.5, 11)
      out.pull = SKI.pull.green
    } else {
      set(out, 'road', 0.01, 16, 11)
      out.glide = SKI.roadGlide
      out.gx = q.tx
      out.gz = q.tz
    }
    return out
  }
  // the runs
  if (inRun(black, r, lat, 1.5)) {
    set(out, 'black', 0.04, 26, 9)
    out.pull = SKI.pull.black
    if (r > 434 && r < 538 && Math.abs(lat - black.lat(r)) < 9.5) out.mogul = 1
    return out
  }
  if (inRun(blue, r, lat, 2) || inRun(fox, r, lat, 1.5)) {
    set(out, 'blue', 0.035, 20.5, 11)
    out.pull = SKI.pull.blue
    return out
  }
  const sx = x - SUMMIT.x, sz = z - SUMMIT.z
  if (sx * sx + sz * sz < (SUMMIT.flat + 6) ** 2) {
    set(out, 'piste', 0.035, 14, 11)
    return out
  }
  set(out, 'off', 0.05, 16, 8.5, 1)
  return out
}
