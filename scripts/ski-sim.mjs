/**
 * Ski simulation (build-ski verification 2): bots ski every run on the real terrain and zones with the real physics,
 * and print the speeds, times and checks the brief asks for.
 *
 *   node --import ./tests/setup.mjs scripts/ski-sim.mjs            (all of it)
 *   node --import ./tests/setup.mjs scripts/ski-sim.mjs glide stop  (sections: runs ridge glide stop crossing dt)
 *
 * Exit status 1 when a check fails. No obstacles here (that's Rapier, in the browser): the clearing's first
 * centreline collider comes from the browser's search, passed as --first=<r> (default: none, the r 50.2 floor rules).
 */
import { createSki, stepSki, EV } from '../src/features/ski/physics.ts'
import { SKI } from '../src/features/ski/tuning.ts'
import { zoneAt, newZone } from '../src/features/ski/zones.ts'
import { surfaceHeight } from '../src/features/ski/surface.ts'
import { Substepper } from '../src/activity/motion.ts'
import { ROUTE_PTS, rl } from '../src/features/ski/routes.ts'
import { ringR } from '../src/world/rail/route.ts'

const args = process.argv.slice(2)
const only = args.filter((a) => !a.startsWith('--'))
const want = (k) => !only.length || only.includes(k)
const firstArg = args.find((a) => a.startsWith('--first='))
const FIRST_HIT = firstArg ? Number(firstArg.slice(8)) : 0
const STOP_MIN = Math.max(50.2, FIRST_HIT ? FIRST_HIT + 3 : 0)
// experiments: --set=pull.blue:1.4,glide:0.0524 overrides tuning numbers for this run
for (const a of args.filter((a) => a.startsWith('--set='))) {
  for (const kv of a.slice(6).split(',')) {
    const [path, v] = kv.split(':')
    const keys = path.split('.')
    let o = SKI
    for (const k of keys.slice(0, -1)) o = o[k]
    o[keys[keys.length - 1]] = Number(v)
  }
}
const WALK = 9, RUN = 26
const failures = []
const check = (ok, what) => {
  if (!ok) failures.push(what)
  return ok ? 'ok' : 'FAIL'
}

const wrap = (a) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI))
const yawOf = (dx, dz) => Math.atan2(-dx, -dz)
const f1 = (v) => v.toFixed(1)

/** A polyline path in world (x, z), with a lookahead point at arc length s + L. */
function makePath(pts) {
  const S = [0]
  for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  let last = 0
  return {
    pts,
    len: S[S.length - 1],
    /** arc length of the nearest point (searching forward from the last one) */
    near(x, z) {
      let best = 1e18, bs = 0
      for (let i = Math.max(0, last - 2); i < Math.min(pts.length - 1, last + 30); i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1]
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2))
        const ex = ax + dx * t - x, ez = az + dz * t - z
        const d = ex * ex + ez * ez
        if (d < best) {
          best = d
          bs = S[i] + t * Math.sqrt(l2)
          last = i
        }
      }
      return bs
    },
    at(s) {
      if (s <= 0) return pts[0]
      for (let i = 0; i < pts.length - 1; i++) {
        if (s <= S[i + 1]) {
          const t = (s - S[i]) / (S[i + 1] - S[i] || 1)
          return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]
        }
      }
      return pts[pts.length - 1]
    },
  }
}


/**
 * Skis a path. mode: 'tuck' (W held when straight), 'upright' (no throttle), 'brake' (S over brakeAt).
 * Returns the trace and stats. dtFrame: the frame step (substeps are always 1/120).
 */
function ski(pts, { mode = 'tuck', speed = 2.5, maxT = 240, dtFrame = 1 / 60, stopAtR = null, brakeAt = 99 } = {}) {
  const path = makePath(pts)
  const [x0, z0] = pts[0], [x1, z1] = pts[1]
  const s = createSki(x0, z0, yawOf(x1 - x0, z1 - z0), speed)
  const step = new Substepper(1 / SKI.substep, SKI.maxSubsteps)
  const inp = { steer: 0, throttle: 0, pop: false, crouch: false }
  const out = { t: 0, crashes: 0, trace: [], peak: 0, stopR: null, maxStepY: 0, takeoffs: 0, landings: 0, rough: 0 }
  let stopped = 0, t = 0, prevY = s.y, lastR = Math.hypot(s.x, s.z)
  while (t < maxT) {
    // the bot: steer toward a point ahead on the path
    const sNow = path.near(s.x, s.z)
    const look = 6 + s.speed * 0.6
    const [tx, tz] = path.at(sNow + look)
    const err = wrap(yawOf(tx - s.x, tz - s.z) - s.yaw)
    inp.steer = Math.max(-1, Math.min(1, -err * 3))
    const straight = Math.abs(err) < 0.15
    inp.throttle = mode === 'tuck' && straight ? 1 : mode === 'brake' && s.speed > brakeAt ? -1 : 0
    inp.crouch = s.zone.mogul > 0 && mode === 'tuck'
    step.step(dtFrame, (h) => {
      stepSki(s, inp, h)
      t += h
      const dy = Math.abs(s.y - prevY)
      prevY = s.y
      const r = Math.hypot(s.x, s.z)
      if (r > 270 && r < 292 && s.grounded) out.maxStepY = Math.max(out.maxStepY, dy)
      if (s.ev & EV.takeoff) out.takeoffs++
      if (s.ev & EV.land) out.landings++
      if (s.ev & EV.rough) out.rough++
      if (s.ev & EV.crash) out.crashes++
      s.ev = 0
      out.peak = Math.max(out.peak, s.speed)
      out.trace.push([t, r, Math.atan2(s.z, s.x) * r, s.speed, s.zone.id, s.y])
      lastR = r
    })
    if (stopAtR && lastR < stopAtR) break
    if (s.speed < 0.3 && s.tumble <= 0) {
      stopped += dtFrame
      if (stopped > SKI.clearing.stopIdle) break
    } else stopped = 0
    if (sNow > path.len - 2 && !stopAtR) break
  }
  out.t = t
  out.end = s
  out.stopR = Math.hypot(s.x, s.z)
  return out
}

/** The trace's speed at the moment it first crossed radius r going inward (and |lat| there). */
const at = (tr, r) => {
  for (let i = 1; i < tr.trace.length; i++) if (tr.trace[i - 1][1] >= r && tr.trace[i][1] < r) return tr.trace[i]
  return null
}
/** min/max speed over the part of the trace between radii a > b (inward). */
const band = (tr, a, b) => {
  let lo = 1e9, hi = 0
  for (const p of tr.trace) if (p[1] <= a && p[1] >= b) {
    lo = Math.min(lo, p[3])
    hi = Math.max(hi, p[3])
  }
  return [lo, hi]
}
/** Time at which the trace first crossed radius r inward. */
const timeAt = (tr, r) => at(tr, r)?.[0] ?? NaN

console.log(`ski-sim: g ${SKI.g}, glide ${f1((SKI.glide * 180) / Math.PI)}°, pull green/blue/black ${SKI.pull.green}/${SKI.pull.blue}/${SKI.pull.black}, clearing μ ${SKI.clearing.mu0}→${SKI.clearing.mu1} over r ${SKI.clearing.r1}→${SKI.clearing.r0}`)
console.log(`walk ${WALK} m/s, run ${RUN} m/s; stop floor r ${f1(STOP_MIN)}${FIRST_HIT ? ` (first centreline collider at r ${FIRST_HIT})` : ''}\n`)

if (want('runs')) {
  console.log('== runs (bot follows the centre line, tucks when straight, crouches in the moguls) to the clearing')
  const routes = [
    { name: 'Snowberry (green)', pts: ROUTE_PTS.snowberry(), fin: 404, target: [14, 16], speed: 1 },
    { name: 'Summit Run (blue)', pts: ROUTE_PTS.summit(), fin: 404, target: [20, 22], speed: 1 },
    { name: 'Ibex Bumps (black)', pts: ROUTE_PTS.ibex(), fin: 400, target: [RUN, 30], speed: 3 },
  ]
  for (const R of routes) {
    for (const mode of ['tuck', 'upright']) {
      const tr = ski(R.pts, { mode, speed: R.speed })
      const [lo, hi] = band(tr, 1e9, R.fin)
      const tf = timeAt(tr, R.fin), t104 = timeAt(tr, 104)
      const g286 = band(tr, 286, 104)
      const ok = tr.crashes === 0
      const pk = mode === 'tuck' ? check(hi >= R.target[0] - 0.05, `${R.name} peak ${f1(hi)} < ${R.target[0]}`) : '—'
      console.log(`${R.name.padEnd(20)} ${mode.padEnd(7)} peak ${f1(hi).padStart(4)} (target ${R.target[0]}–${R.target[1]} ${pk})  finish ${f1(tf)} s  clearing ${f1(t104)} s  glide r286→104 ${f1(g286[0])}–${f1(g286[1])}  stop r ${f1(tr.stopR)}  air ${tr.takeoffs}/${tr.rough} rough  crashes ${tr.crashes} ${check(ok, `${R.name} ${mode} crashed`)}`)
    }
  }
  console.log()
}

if (want('ridge')) {
  console.log('== Ridge Road: unload to the Ibex start')
  for (const mode of ['tuck', 'upright']) {
    const tr = ski(ROUTE_PTS.ridge(), { mode, speed: 2.5 })
    const sp = tr.trace.map((p) => p[3])
    console.log(`${mode.padEnd(7)} time ${f1(tr.t)} s, speed ${f1(Math.min(...sp.slice(60)))}–${f1(Math.max(...sp))} m/s, crashes ${tr.crashes}`)
  }
  console.log()
}

if (want('glide')) {
  console.log('== Glide home: from the ski-through (r 372) at each entry speed, no steering but the lane assist')
  console.log('entry  mode     r286  min–max r286→104   r104   |lat| r92.5  stop r   checks')
  for (const mode of ['tuck', 'upright']) {
    for (const v0 of [6, 10, 14, 18]) {
      const tr = ski([rl(372, 0), rl(360, 0), [0, 0]], { mode, speed: v0, maxT: 120 })
      const a286 = at(tr, 286), a104 = at(tr, 104), g = at(tr, 92.5)
      const [lo, hi] = band(tr, 286, 104)
      const need = mode === 'tuck' ? 15 : 10
      const fast = v0 >= need ? check(lo >= need - 0.05, `glide ${mode} from ${v0}: min ${f1(lo)} < ${need}`) : check(hi > (a286?.[3] ?? 0), `glide ${mode} from ${v0}: not gaining speed`) + ' (gaining)'
      const reach = check(tr.stopR < 90, `glide ${mode} from ${v0}: stopped at r ${f1(tr.stopR)}, not in the clearing`)
      const gate = check(g && Math.abs(g[2]) <= 1.5, `glide ${mode} from ${v0}: |lat| at the gateway ${g ? f1(Math.abs(g[2])) : '?'}`)
      const floor = check(tr.stopR >= STOP_MIN, `glide ${mode} from ${v0}: stop r ${f1(tr.stopR)} < ${f1(STOP_MIN)}`)
      console.log(`${String(v0).padStart(5)}  ${mode.padEnd(7)} ${f1(a286?.[3] ?? NaN).padStart(5)}  ${f1(lo).padStart(5)}–${f1(hi).padEnd(5)}         ${f1(a104?.[3] ?? NaN).padStart(5)}  ${f1(Math.abs(g?.[2] ?? NaN)).padStart(5)}        ${f1(tr.stopR).padStart(5)}   min ${fast}, reach ${reach}, gate ${gate}, floor ${floor}`)
    }
  }
  console.log()
}

if (want('stop')) {
  console.log('== Clearing stop table: entry at r 104 on the axis, no input but the lane assist')
  const speeds = [6, 8, 10, 12, 14, 16, 18]
  console.log(`entry (m/s)  ${speeds.map((v) => String(v).padStart(6)).join('')}`)
  for (const mode of ['tuck', 'upright', 'brake']) {
    const row = speeds.map((v0) => {
      const tr = ski([rl(104, 0), rl(100, 0), [0, 0]], { mode, speed: v0, maxT: 60, brakeAt: 0 })
      if (mode !== 'brake') {
        check(tr.stopR < 90, `stop ${mode} ${v0}: r ${f1(tr.stopR)} not inside 90`)
        check(tr.stopR >= STOP_MIN, `stop ${mode} ${v0}: r ${f1(tr.stopR)} < ${f1(STOP_MIN)}`)
      }
      return f1(tr.stopR).padStart(6)
    })
    console.log(`${mode.padEnd(12)} ${row.join('')}`)
  }
  console.log(`(must stop at r < 90 and at r ≥ ${f1(STOP_MIN)}; braking stops wherever the skier chooses)\n`)
}

if (want('crossing')) {
  console.log(`== h3 rail crossing (ring r ${f1(ringR(90))})`)
  let maxStep = 0, at2 = 0
  for (const lat of [-3, -1.5, 0, 1.5, 3]) {
    for (let r = 266; r < 298; r += 0.25) {
      const [x1, z1] = rl(r, lat), [x2, z2] = rl(r + 0.25, lat)
      const d = Math.abs(surfaceHeight(x2, z2) - surfaceHeight(x1, z1))
      if (d > maxStep) {
        maxStep = d
        at2 = r
      }
    }
  }
  const tr = ski([rl(372, 0), rl(360, 0), [0, 0]], { mode: 'tuck', speed: 18, maxT: 60, stopAtR: 240 })
  console.log(`surface: biggest height change per 0.25 m over r 266–298, |lat| ≤ 3: ${(maxStep * 100).toFixed(1)} cm at r ${at2} ${check(maxStep <= 0.15, 'crossing step')}`)
  console.log(`a skier at 18 m/s: biggest height change per substep ${(tr.maxStepY * 100).toFixed(1)} cm, take-offs ${tr.takeoffs} ${check(tr.takeoffs === 0, 'airborne at the crossing')}\n`)
}

if (want('dt')) {
  console.log('== frame-rate independence (Summit Run to the finish)')
  const pts = ROUTE_PTS.summit()
  const res = [1 / 30, 1 / 60, 1 / 120].map((dtFrame) => ski(pts, { mode: 'tuck', speed: 1, dtFrame, stopAtR: 200 }))
  const base = res[1].t
  for (const [i, d] of ['1/30', '1/60', '1/120'].entries()) {
    const dev = Math.abs(res[i].t - base) / base
    console.log(`${d.padEnd(6)} ${f1(res[i].t)} s to r 200 (${(dev * 100).toFixed(2)}%) ${check(dev <= 0.01, `dt ${d} off by ${(dev * 100).toFixed(2)}%`)}`)
  }
  console.log()
}

if (failures.length) {
  console.log(`FAILED (${failures.length}):\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('all checks pass')
// (keep zone helpers referenced for quick experiments)
void zoneAt
void newZone
