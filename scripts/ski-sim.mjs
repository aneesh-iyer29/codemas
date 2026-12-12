/**
 * Ski simulation (build-ski verification 2): bots ski every run on the real terrain and zones with the real physics,
 * and print the speeds, times and checks the brief asks for.
 *
 *   node --import ./tests/setup.mjs scripts/ski-sim.mjs            (all of it)
 *   node --import ./tests/setup.mjs scripts/ski-sim.mjs glide stop  (sections: runs ridge fox glide stop crossing park dt)
 *   SKI_SIM_AIR=455 node --import ./tests/setup.mjs scripts/ski-sim.mjs runs   (and the ground under each take-off
 *                                                                              within 3 m of radius 455)
 *
 * Exit status 1 when a check fails. The obstacles are the ski sector's static colliders as SkiSector.tsx puts them in
 * the world (not the rideable body, which the game's sweep skips too), swept with the game's ball (SKI.hit.radius at
 * hip height) in JS here instead of Rapier. --obstacles=all (the default) takes them all, --obstacles=runs only the
 * runs layer's (nets, hydrants, signposts), --obstacles=none none. The Centre's colliders aren't among them:
 * the clearing's first centreline collider comes from the browser's search, passed as --first=<r> (default: none, the
 * r 50.2 floor rules).
 */
import { createSki, stepSki, EV } from '../src/features/ski/physics.ts'
import { SKI } from '../src/features/ski/tuning.ts'
import { zoneAt, newZone } from '../src/features/ski/zones.ts'
import { setPatches, surfaceHeight } from '../src/features/ski/surface.ts'
import { UNLOAD_DECK } from '../src/world/sectors/ski/liftTiming.ts'
import { Substepper } from '../src/activity/motion.ts'
import { ROUTE_PTS, rl } from '../src/features/ski/routes.ts'
import { roadMask, roadNear, ROADS, RUNS } from '../src/world/sectors/biomes/ski.ts'
import { ringR } from '../src/world/rail/route.ts'
import * as THREE from 'three'
import { natureData } from '../src/world/sectors/ski/nature.tsx'
import { liftColliders } from '../src/world/sectors/ski/Lifts.tsx'
import { runsData } from '../src/world/sectors/ski/runs.ts'
import { jumpData } from '../src/world/sectors/ski/jump.ts'
import { parkData } from '../src/world/sectors/ski/park.ts'
import { placesData } from '../src/world/sectors/ski/places.ts'
import { extrasData } from '../src/world/sectors/ski/extras.ts'
import { pathsData } from '../src/world/sectors/ski/paths.ts'
import { fillData } from '../src/world/sectors/ski/fill.ts'
import { mergeBags } from '../src/world/sectors/ski/bag.ts'
import { itemColliders, rideColliders } from '../src/world/sectors/ski/solid.ts'
import { clearShape } from '../src/world/sectors/ski/corridor.ts'
import { KICKER, kickerProfile, parkKickers } from '../src/world/sectors/ski/kickers.ts'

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

/** The sector's solid colliders, the way useSectorData (SkiSector.tsx) builds them; keep the two in step. */
function sectorShapes(which) {
  if (which === 'runs') {
    const runs = runsData()
    return [...runs.colliders, ...itemColliders([runs.bag])]
  }
  const BUDGET = 890 // SkiSector.tsx COLLIDER_BUDGET
  const paths = pathsData()
  const layers = [runsData(), jumpData(), parkData(), placesData(), extrasData(), paths]
  const fill = fillData()
  const bag = mergeBags(layers.map((l) => l.bag))
  const nature = natureData()
  const shapes = [...nature.colliders, ...liftColliders(), ...layers.flatMap((l) => l.colliders), ...fill.colliders, ...itemColliders([bag, fill.bag])].filter(clearShape)
  const rails = rideColliders([bag, fill.bag]).filter(clearShape)
  shapes.push(...nature.firColliders.filter(clearShape).slice(0, Math.max(0, BUDGET - shapes.length - rails.length)))
  return shapes
}

/**
 * A Caster (physics.ts) over the shapes: the ball of radius R swept from (x, y, z) by (dx, dy, dz), first touch's toi
 * (0..1) and the outward normal, as Rapier's castShape gives them. A substep moves under 0.3 m and the thinnest wall
 * is 0.12 m, so testing the ends and the middle, then bisecting, can't step through anything.
 */
function makeCaster(shapes, R) {
  const CELL = 8
  const grid = new Map()
  const key = (gx, gz) => gx * 100003 + gz
  const q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4()
  const solids = shapes.map((s) => {
    if (s.kind === 'ball') return { k: 0, x: s.x, y: s.y, z: s.z, r: s.r, br: s.r, s }
    if (s.kind === 'cyl') return { k: 1, x: s.x, y: s.y, z: s.z, r: s.r, hh: s.hh, br: s.r, s }
    if (s.kind === 'box') q.setFromEuler(e.set(0, s.ry ?? 0, 0))
    else q.set(s.q[0], s.q[1], s.q[2], s.q[3])
    // columns: the box's local axes in world
    const m = m4.makeRotationFromQuaternion(q).elements
    return { k: 2, x: s.x, y: s.y, z: s.z, hx: s.hx, hy: s.hy, hz: s.hz, m: [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]], br: Math.hypot(s.hx, s.hy, s.hz), s }
  })
  solids.forEach((o, i) => {
    const rr = o.br + R + 0.5
    for (let gx = Math.floor((o.x - rr) / CELL); gx <= Math.floor((o.x + rr) / CELL); gx++) {
      for (let gz = Math.floor((o.z - rr) / CELL); gz <= Math.floor((o.z + rr) / CELL); gz++) {
        const k = key(gx, gz)
        if (!grid.has(k)) grid.set(k, [])
        grid.get(k).push(i)
      }
    }
  })
  const N = [0, 0, 0]
  const clamp = (v, h) => (v < -h ? -h : v > h ? h : v)
  /** Distance from (px, py, pz) to the solid (negative inside), its outward normal in N. */
  function dist(o, px, py, pz) {
    const dx = px - o.x, dy = py - o.y, dz = pz - o.z
    if (o.k === 0) {
      const d = Math.hypot(dx, dy, dz) || 1e-9
      N[0] = dx / d
      N[1] = dy / d
      N[2] = dz / d
      return d - o.r
    }
    if (o.k === 1) {
      const rh = Math.hypot(dx, dz) || 1e-9
      const ox = Math.max(0, rh - o.r), oy = Math.max(0, Math.abs(dy) - o.hh)
      if (ox === 0 && oy === 0) {
        // inside: out through the nearer of the side and the cap
        if (o.r - rh < o.hh - Math.abs(dy)) {
          N[0] = dx / rh
          N[1] = 0
          N[2] = dz / rh
          return rh - o.r
        }
        N[0] = 0
        N[1] = Math.sign(dy) || 1
        N[2] = 0
        return Math.abs(dy) - o.hh
      }
      const d = Math.hypot(ox, oy)
      N[0] = (dx / rh) * (ox / d)
      N[1] = (Math.sign(dy) * oy) / d
      N[2] = (dz / rh) * (ox / d)
      return d
    }
    const m = o.m
    const lx = m[0] * dx + m[1] * dy + m[2] * dz
    const ly = m[3] * dx + m[4] * dy + m[5] * dz
    const lz = m[6] * dx + m[7] * dy + m[8] * dz
    let vx = lx - clamp(lx, o.hx), vy = ly - clamp(ly, o.hy), vz = lz - clamp(lz, o.hz)
    let d = Math.hypot(vx, vy, vz)
    if (d === 0) {
      // inside: out through the nearest face
      const px2 = o.hx - Math.abs(lx), py2 = o.hy - Math.abs(ly), pz2 = o.hz - Math.abs(lz)
      vx = vy = vz = 0
      if (px2 <= py2 && px2 <= pz2) vx = Math.sign(lx) || 1
      else if (py2 <= pz2) vy = Math.sign(ly) || 1
      else vz = Math.sign(lz) || 1
      d = -Math.min(px2, py2, pz2)
      N[0] = m[0] * vx + m[3] * vy + m[6] * vz
      N[1] = m[1] * vx + m[4] * vy + m[7] * vz
      N[2] = m[2] * vx + m[5] * vy + m[8] * vz
      return d
    }
    N[0] = (m[0] * vx + m[3] * vy + m[6] * vz) / d
    N[1] = (m[1] * vx + m[4] * vy + m[7] * vz) / d
    N[2] = (m[2] * vx + m[5] * vy + m[8] * vz) / d
    return d
  }
  const stamp = new Int32Array(solids.length)
  let tick = 0
  const cast = (x, y, z, dx, dy, dz, out) => {
    tick++
    let best = 2, bn0 = 0, bn1 = 0, bn2 = 0, bo = null
    const gx0 = Math.floor((Math.min(x, x + dx) - R) / CELL), gx1 = Math.floor((Math.max(x, x + dx) + R) / CELL)
    const gz0 = Math.floor((Math.min(z, z + dz) - R) / CELL), gz1 = Math.floor((Math.max(z, z + dz) + R) / CELL)
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const cell = grid.get(key(gx, gz))
        if (!cell) continue
        for (const i of cell) {
          if (stamp[i] === tick) continue
          stamp[i] = tick
          const o = solids[i]
          let lo = 0, hi = -1
          for (const t of [0, 0.5, 1]) {
            if (t >= best) break
            if (dist(o, x + dx * t, y + dy * t, z + dz * t) <= R) {
              hi = t
              break
            }
            lo = t
          }
          if (hi < 0) continue
          if (hi > 0) {
            for (let k = 0; k < 10; k++) {
              const mid = (lo + hi) / 2
              if (dist(o, x + dx * mid, y + dy * mid, z + dz * mid) <= R) hi = mid
              else lo = mid
            }
          }
          if (hi < best) {
            dist(o, x + dx * hi, y + dy * hi, z + dz * hi)
            best = hi
            bn0 = N[0]
            bn1 = N[1]
            bn2 = N[2]
            bo = o.s
          }
        }
      }
    }
    if (!bo) return false
    out.toi = best
    out.nx = bn0
    out.ny = bn1
    out.nz = bn2
    cast.last = bo
    return true
  }
  cast.count = solids.length
  return cast
}
// the summit deck's top is ridden, as SkiActivity sets it while you ski (its collider is among the obstacles)
setPatches([UNLOAD_DECK.world()])
const OBSTACLES = (args.find((a) => a.startsWith('--obstacles=')) ?? '--obstacles=all').slice(12)
const AIR_AT = Number(process.env.SKI_SIM_AIR ?? 0)
const CAST = OBSTACLES === 'none' ? undefined : makeCaster(sectorShapes(OBSTACLES), SKI.hit.radius)
/** Where each crash happened, for the report lines: radius, lateral, speed and what was hit. */
const crashNote = (tr) =>
  tr.crashAt.map((c) => ` [r ${f1(c.r)}, lat ${f1(c.lat)}, ${f1(c.v)} m/s${c.what ? `, ${c.what.kind} at ${f1(c.what.x)}, ${f1(c.what.z)}` : ''}]`).join('')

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
  const out = { t: 0, crashes: 0, crashAt: [], trace: [], peak: 0, stopR: null, maxStepY: 0, takeoffs: 0, landings: 0, rough: 0, air: [] }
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
      const v0 = s.speed
      stepSki(s, inp, h, CAST)
      t += h
      const dy = Math.abs(s.y - prevY)
      prevY = s.y
      const r = Math.hypot(s.x, s.z)
      if (r > 270 && r < 292 && s.grounded) out.maxStepY = Math.max(out.maxStepY, dy)
      if (s.ev & EV.takeoff) {
        out.takeoffs++
        out.air.push({ r, lat: Math.atan2(s.z, s.x) * r, v: s.speed, t, dt: null, rough: false })
        if (AIR_AT && Math.abs(r - AIR_AT) < 3) {
          const hv = Math.hypot(s.vx, s.vz), ux = s.vx / hv, uz = s.vz / hv
          const prof = [-4, -3, -2, -1, 0, 1, 2, 3, 4, 6, 8].map((k) => `${k}:${(surfaceHeight(s.x + ux * k, s.z + uz * k) - surfaceHeight(s.x, s.z)).toFixed(2)}`).join(' ')
          const q = roadNear(s.x, s.z)
          console.log(`  takeoff at (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) r ${r.toFixed(1)} v ${s.speed.toFixed(1)} heading (${ux.toFixed(2)}, ${uz.toFixed(2)}) road ${q.i} d ${q.d.toFixed(1)} tangent (${q.tx.toFixed(2)}, ${q.tz.toFixed(2)}); ground along the way: ${prof}`)
        }
      }
      if (s.ev & EV.land) {
        out.landings++
        const a = out.air[out.air.length - 1]
        if (a && a.dt === null) {
          a.dt = t - a.t
          a.rough = !!(s.ev & (EV.rough | EV.crash))
        }
      }
      if (s.ev & EV.rough) out.rough++
      if (s.ev & EV.crash) {
        out.crashAt.push({ r, lat: Math.atan2(s.z, s.x) * r, v: v0, what: CAST?.last })
        out.crashes++
      }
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
console.log(`walk ${WALK} m/s, run ${RUN} m/s; stop floor r ${f1(STOP_MIN)}${FIRST_HIT ? ` (first centreline collider at r ${FIRST_HIT})` : ''}; obstacles: ${CAST ? `${OBSTACLES}, ${CAST.count} colliders` : 'none'}\n`)

if (want('runs')) {
  console.log('== runs (bot follows the centre line, tucks when straight, crouches in the moguls) to the clearing')
  // Each route's own snow, from its own line and not from zoneAt (the zones are what's checked): near the run's centre
  // line from its top (the Ibex's: below the banks of Ridge Road, which brings skiers to it) to the apron (r 414), and near
  // Snowberry's until it meets the Summit Run's (2 m apart: its last 10 m are the run's). Near: within 2 m of
  // Snowberry's line, 1 m of the Summit Run's (where the road crosses it, more than a metre toward the road is the
  // road's), 6 m of the Ibex's (the bot cuts its bend at speed; nothing else is near). Every sample there must be the
  // run's zone.
  const SB = ROADS.findIndex((p) => p.id === 'snowberry')
  const sbMeet = (() => {
    // the road's arc length where its centre line first comes within 2 m of the Summit Run's
    const run = RUNS.find((p) => p.id === 'summit-run'), pts = ROADS[SB].pts.map(([r, l]) => rl(r, l))
    let s0 = 0
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az)
      for (let k = 0; k < l * 4; k++) {
        const x = ax + ((bx - ax) * k) / (l * 4), z = az + ((bz - az) * k) / (l * 4), r = Math.hypot(x, z)
        if (Math.abs(r * Math.atan2(z, x) - run.lat(r)) < 2) return s0 + k / 4
      }
      s0 += l
    }
    return s0
  })()
  const q0 = { i: -1, d: 0, s: 0, tx: 0, tz: 0 }
  const onRoad = (r, lat) => {
    const q = roadNear(...rl(r, lat), q0)
    return q.i === SB && q.s < sbMeet ? q.d : Infinity
  }
  const onRun = (id, startsOn) => {
    const run = RUNS.find((p) => p.id === id), k = ROADS.findIndex((p) => p.id === startsOn)
    let top = run.r1
    for (let r = run.r1; k >= 0 && r >= 414; r -= 0.25) {
      const q = roadNear(...rl(r, run.lat(r)), q0)
      if (q.i === k && roadMask(k, q.d) > 0.4) top = r - 0.25
    }
    return (r, lat) => (r >= 414 && r <= top ? Math.abs(lat - run.lat(r)) : Infinity)
  }
  const routes = [
    // target: the tucked peak on the run's own snow (zone), build-ski change 16: green and blue hold "about" 14–16 and
    // 20–22 (within 1 m/s passes, saying by how much; once up to speed they stay there), the black peaks at least RUN
    // and never past hardMax. Snowberry's last 25 m are the Summit Run's snow (the road runs into it), so its peak to
    // the finish can be higher than the one on its own snow.
    { name: 'Snowberry (green)', pts: ROUTE_PTS.snowberry(), fin: 404, zone: 'green', target: [14, 16], about: 1, holds: true, speed: 1, off: onRoad, near: 2 },
    { name: 'Summit Run (blue)', pts: ROUTE_PTS.summit(), fin: 404, zone: 'blue', target: [20, 22], about: 1, holds: true, speed: 1, off: onRun('summit-run'), near: 1 },
    { name: 'Ibex Bumps (black)', pts: ROUTE_PTS.ibex(), fin: 400, zone: 'black', target: [RUN, SKI.hardMax], about: 0, speed: 3, off: onRun('ibex-moguls', 'ridge'), near: 6 },
  ]
  for (const R of routes) {
    for (const mode of ['tuck', 'upright']) {
      const tr = ski(R.pts, { mode, speed: R.speed })
      const [, hi] = band(tr, 1e9, R.fin)
      const tf = timeAt(tr, R.fin), t104 = timeAt(tr, 104)
      const g286 = band(tr, 286, 104)
      const ok = tr.crashes === 0
      const [t0, t1] = R.target
      let own = 0, up = false, held = Infinity, n = 0, wide = 0
      const wrong = new Map() // zone id → [samples, highest r, lowest r] on its own snow
      for (const p of tr.trace) {
        if (p[1] < R.fin) continue
        const d = R.off(p[1], p[2])
        if (d === Infinity) continue
        if (d > R.near) {
          wide++
          continue
        }
        n++
        if (p[4] !== R.zone) {
          const w = wrong.get(p[4]) ?? [0, p[1], p[1]]
          wrong.set(p[4], [w[0] + 1, Math.max(w[1], p[1]), Math.min(w[2], p[1])])
        }
        own = Math.max(own, p[3])
        if (p[3] >= t0) up = true
        if (up) held = Math.min(held, p[3])
      }
      const wrongs = [...wrong].map(([id, [k, a, b]]) => `${id} at r ${f1(a)}–${f1(b)} (${k})`).join(', ')
      const snow = `${n} on its line${wide ? `, ${wide} off it` : ''}: ${wrongs ? `${wrongs} ${check(false, `${R.name} ${mode}: ${wrongs} on its own snow`)}` : `all ${R.zone}`} ${check(n > 300 && wide < n / 10, `${R.name} ${mode}: ${n} samples on its own snow, ${wide} more than ${R.near} m off its line`)}`
      const out = own < t0 ? own - t0 : own > t1 ? own - t1 : 0
      let pk = mode !== 'tuck' ? '—' : out === 0 ? 'ok' : Math.abs(out) <= R.about ? `about, ${out > 0 ? '+' : ''}${f1(out)}` : check(false, `${R.name} peak ${f1(own)} on its own snow, outside ${t0}–${t1}`)
      if (mode === 'tuck' && R.holds) pk += `; held ≥ ${f1(held)} ${check(held >= t0 - R.about, `${R.name} fell to ${f1(held)} on its own snow, more than ${R.about} under ${t0}`)}`
      console.log(`${R.name.padEnd(20)} ${mode.padEnd(7)} peak ${f1(hi).padStart(4)}, own snow ${f1(own).padStart(4)} (target ${t0}–${t1} ${pk}; ${snow})  finish ${f1(tf)} s  clearing ${f1(t104)} s  glide r286→104 ${f1(g286[0])}–${f1(g286[1])}  stop r ${f1(tr.stopR)}  air ${tr.takeoffs}/${tr.rough} rough${tr.air.length ? ` (r ${tr.air.slice(0, 4).map((a) => `${f1(a.r)} ${(a.dt ?? 0).toFixed(2)} s`).join(', ')}${tr.air.length > 4 ? ', …' : ''})` : ''}  crashes ${tr.crashes} ${check(ok, `${R.name} ${mode} crashed`)}${crashNote(tr)}`)
    }
  }
  console.log()
}

if (want('ridge')) {
  console.log('== Ridge Road: unload to the Ibex start')
  for (const mode of ['tuck', 'upright']) {
    const tr = ski(ROUTE_PTS.ridge(), { mode, speed: 2.5 })
    const sp = tr.trace.map((p) => p[3])
    console.log(`${mode.padEnd(7)} time ${f1(tr.t)} s ${check(tr.t < 30, `Ridge Road ${mode}: ${f1(tr.t)} s, never got to the Ibex start`)}, speed ${f1(Math.min(...sp.slice(60)))}–${f1(Math.max(...sp))} m/s, crashes ${tr.crashes} ${check(tr.crashes === 0, `Ridge Road ${mode} crashed`)}${crashNote(tr)}`)
  }
  console.log()
}

if (want('fox')) {
  // the Fox Run is no route (no HUD time), but its top is a start: from there it crosses Ridge Road, so the road's
  // downhill bank must let skiers down without a jump
  console.log('== Fox Run (red): from its top, across Ridge Road, down its centre line (and 6 m to each side) to r 404')
  const fox = RUNS.find((p) => p.id === 'fox-run')
  let air = 0, rough = 0, crashes = 0
  for (const mode of ['tuck', 'upright']) {
    for (const off of [-6, 0, 6]) {
      for (const v0 of [1, 4]) {
        const pts = []
        for (let r = fox.r1 - 1; r >= 404; r -= 4) pts.push(rl(r, fox.lat(r) + off))
        const tr = ski(pts, { mode, speed: v0, maxT: 120 })
        const cross = tr.trace.find((p) => p[1] < 534) // speed where it reaches Ridge Road's centre
        const flights = tr.air.filter((a) => a.r > 500)
        air += flights.length
        rough += flights.filter((a) => a.rough).length
        crashes += tr.crashes
        console.log(`${mode.padEnd(7)} lat ${String(off).padStart(2)} from ${v0} m/s: at the road ${cross ? f1(cross[3]) : '?'} m/s, peak ${f1(tr.peak)}; air above r 500: ${flights.length ? flights.map((a) => `r ${f1(a.r)} at ${f1(a.v)} m/s for ${a.dt === null ? '?' : a.dt.toFixed(2)} s${a.rough ? ' ROUGH' : ''}`).join(', ') : 'none'}; crashes ${tr.crashes}${crashNote(tr)}`)
      }
    }
  }
  console.log(`  ${check(air === 0, `Fox Run: ${air} takeoffs above r 500 (${rough} rough)`)} no air off Ridge Road, ${check(crashes === 0, `Fox Run: ${crashes} crashes`)} no crashes\n`)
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
      console.log(`${String(v0).padStart(5)}  ${mode.padEnd(7)} ${f1(a286?.[3] ?? NaN).padStart(5)}  ${f1(lo).padStart(5)}–${f1(hi).padEnd(5)}         ${f1(a104?.[3] ?? NaN).padStart(5)}  ${f1(Math.abs(g?.[2] ?? NaN)).padStart(5)}        ${f1(tr.stopR).padStart(5)}   min ${fast}, reach ${reach}, gate ${gate}, floor ${floor}, crashes ${check(tr.crashes === 0, `glide ${v0} ${mode} crashed`)}${crashNote(tr)}`)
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

if (want('park')) {
  console.log('== Snow park kickers: straight down each jump line from 11 m above it (coasting at 8–16 m/s; tucked at 12), then into its sides')
  /**
   * Skis from the kicker's local (u, w) heading `head` (0 down its line, ±π/2 across) at v; 4 s of 1/120 substeps,
   * hopping (Space) on the first if `hop`. Take-offs and air count only on this kicker (|u| within its half, w along it),
   * so the next kicker down the line doesn't. `through` counts substeps in over a side standing more than SKI.step over
   * the feet (beyond their own climb that substep), on the snow, tumbling or in the air (its base is level, so up the
   * slope the ramp's sides are partly buried); `rise` is the most the feet were lifted in a substep beyond their climb,
   * and `still` the longest run of substeps a skier showing speed stood still (pinned).
   */
  const kick = (k, u, w, head, v, throttle, hop = false) => {
    const s = createSki(k.x + u * k.c + w * k.s, k.z - u * k.s + w * k.c, k.yaw + Math.PI + head, v)
    const inp = { steer: 0, throttle, pop: hop, crouch: false }
    const o = { crashes: 0, bumps: 0, rough: 0, takeoffs: 0, air: 0, rise: 0, through: 0, still: 0, tumbling: 0, airborne: 0 }
    const local = () => {
      const dx = s.x - k.x, dz = s.z - k.z
      return [dx * k.c - dz * k.s, dx * k.s + dz * k.c]
    }
    let prevY = s.y, flying = false, [pu] = local(), run = 0
    for (let i = 0; i < 480; i++) {
      const px = s.x, pz = s.z, vy0 = s.vy
      s.ev = 0
      stepSki(s, inp, 1 / 120, CAST)
      inp.pop = false
      if (s.tumble > 0) o.tumbling++
      if (!s.grounded) o.airborne++
      const [lu, lw] = local()
      const climb = Math.max(0, vy0, s.vy) / 120
      if (Math.abs(pu) > KICKER.half && Math.abs(lu) <= KICKER.half && lw >= KICKER.start && lw <= KICKER.end && k.y + kickerProfile(lw) - prevY > SKI.step + climb) o.through++
      pu = lu
      if (Math.hypot(s.x - px, s.y - prevY, s.z - pz) < 1e-3 && s.speed > 0.3) o.still = Math.max(o.still, ++run)
      else run = 0
      if (s.ev & EV.crash) o.crashes++
      if (s.ev & EV.bump) o.bumps++
      if (s.ev & EV.rough) o.rough++
      if (s.ev & EV.takeoff) {
        flying = Math.abs(lu) <= KICKER.half + 0.5 && lw >= KICKER.start - 0.5 && lw <= KICKER.end + 0.5
        if (flying) o.takeoffs++
      }
      if (s.grounded) flying = false
      if (flying) o.air = Math.max(o.air, s.y - surfaceHeight(s.x, s.z))
      // feet lifted more than a hand beyond their own climb in one substep were snapped up onto something
      o.rise = Math.max(o.rise, s.y - prevY - climb)
      prevY = s.y
    }
    return o
  }
  // the least air each speed must give (the flight off this kicker's lip, m): a kicker gone soft or flat shows here
  const MIN_AIR = { 10: 0.5, 12: 1.0, 14: 1.8, '12 tuck': 1.0 }
  for (const [n, k] of parkKickers().entries()) {
    const line = []
    // one take-off each (the lip), two on the third kicker: its landing ends in a real 0.3 m drop to the snow
    const ups = n === 2 ? 2 : 1
    for (const [v, th] of [[8, 0], [10, 0], [12, 0], [14, 0], [15, 0], [16, 0], [12, 1]]) {
      const o = kick(k, 0, -11, 0, v, th)
      const key = `${v}${th ? ' tuck' : ''}`
      // past 14 m/s (faster than a jump line brings anyone: kicker 1 sees 8 m/s at most) a landing may crash: reported
      const ok = (v > 14 || o.crashes === 0) && o.takeoffs >= (v >= 12 ? 1 : 0) && o.takeoffs <= ups && o.air >= (MIN_AIR[key] ?? 0)
      line.push(`${key}: air ${o.air.toFixed(2)} m, take-offs ${o.takeoffs}, rough ${o.rough}, crashes ${o.crashes} ${check(ok, `kicker ${n + 1} at ${key}: air ${o.air.toFixed(2)} (at least ${MIN_AIR[key] ?? 0}), take-offs ${o.takeoffs} (at most ${ups}), crashes ${o.crashes}`)}`)
    }
    // where its landings turn rough, and where they crash: the slowest coasting entry (8–18 m/s by 0.5) with one
    let roughFrom = null, crashFrom = null
    for (let v = 8; v <= 18 && crashFrom === null; v += 0.5) {
      const o = kick(k, 0, -11, 0, v, 0)
      if (roughFrom === null && (o.rough || o.crashes)) roughFrom = v
      if (o.crashes) crashFrom = v
    }
    line.push(`landings rough from ${roughFrom ?? 'past 18'} m/s, crashing from ${crashFrom ?? 'past 18'} m/s`)
    // into each side all along it: square at 4–6 m/s, then glancing (15–60° off its line, down it and up it) at 4–16
    // m/s, coasting and hopping. A wall at least SKI.step high turns them back (they bump, crash or slide along it), a
    // lower edge they ride onto; no substep, on the snow, tumbling or in the air, takes the feet in over a wall or snaps
    // them up more than SKI.step; and nobody showing speed stands still against a side for more than a few substeps
    // (the wall's normal from the kicker's own frame, the substep carried on along it)
    let worst = 0, worstW = 0, leaks = 0, runs = 0, met = 0, pin = 0, pinAt = '', tumbling = 0, airborne = 0
    const side = (o, w, what) => {
      if (o.rise > worst) [worst, worstW] = [o.rise, w]
      leaks += o.through
      if (o.bumps + o.crashes > 0) met++
      if (o.still > pin) [pin, pinAt] = [o.still, what]
      tumbling += o.tumbling
      airborne += o.airborne
      runs++
    }
    for (let w = -7.5; w <= 7.51; w += 0.5)
      for (const v of [4, 5, 6])
        for (const d of [-1, 1]) side(kick(k, 6 * d, w, (-d * Math.PI) / 2, v, 0), w, `the ${d > 0 ? '+' : '−'}u side square at w ${w}, ${v} m/s`)
    for (let w = -7.5; w <= 7.51; w += 1)
      for (const a of [15, 30, 45, 60])
        for (const v of [4, 8, 12, 16])
          for (const d of [-1, 1])
            for (const along of [1, -1])
              for (const hop of v >= 8 ? [false, true] : [false]) {
                // 3 m back along a heading that meets the side (u = d·half) at w, a° off the line
                const ar = (a * Math.PI) / 180, du = -d * Math.sin(ar), dw = along * Math.cos(ar)
                const what = `the ${d > 0 ? '+' : '−'}u side ${a}° ${along > 0 ? 'down' : 'up'} the line at w ${w}, ${v} m/s${hop ? ', hopping' : ''}`
                side(kick(k, d * KICKER.half - 3 * du, w - 3 * dw, Math.atan2(du, dw), v, 0, hop), w, what)
              }
    const sideOk = worst <= SKI.step && leaks === 0 && met > 0 && pin <= 4
    console.log(`kicker ${n + 1} (r ${f1(Math.hypot(k.x, k.z))}): ${line.join('; ')}`)
    console.log(`  its sides, ${runs} runs (${(tumbling / 120).toFixed(0)} s tumbling, ${(airborne / 120).toFixed(0)} s in the air): biggest snap ${(worst * 100).toFixed(0)} cm (w ${worstW}), ${met} bumped or crashed, ${leaks} through a wall, longest pin ${pin} substeps${pin ? ` (${pinAt})` : ''} ${check(sideOk, `kicker ${n + 1}'s sides: a ${(worst * 100).toFixed(0)} cm snap at w ${worstW}, ${leaks} through a wall, a ${pin}-substep pin (${pinAt})`)}`)
  }
  console.log()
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
