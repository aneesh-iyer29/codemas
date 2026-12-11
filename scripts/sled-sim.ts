/**
 * Headless sled sim and assertions (sled.md §12, build-sled.md verification 2). Plain Node runs it:
 *
 *   node scripts/sled-sim.ts            the bots, the design numbers, every assertion; exits 1 on a failure
 *   node scripts/sled-sim.ts --quiet    only the summary lines and failures
 *
 * It imports the same run.ts and physics.ts the game uses, and drives the bots through the same SledStepper
 * accumulator update() uses, at several frame rates.
 */
import {
  FINISH_S,
  OBSTACLES,
  POI_X,
  POI_Z,
  RUN_LEN,
  SAMPLES,
  SHOULDER,
  courseUV,
  curvatureAt,
  frameAt,
  halfWidth,
  midS,
  obstacleWorld,
  profileH,
  safeLineD,
  toWorld,
  type Obstacle,
  type RunFrame,
} from '../src/world/sectors/mill/run.ts'
import {
  CRASH_TOTAL,
  DT,
  STEP_CRASH,
  STEP_FINISH,
  STEP_OK,
  SledStepper,
  TUNING,
  botInput,
  crashPhase,
  makeBot,
  newHit,
  newState,
  step,
  tuningFor,
  type BotKind,
  type SledInput,
  type SledState,
  type StepResult,
  type Tuning,
} from '../src/features/sled/physics.ts'

const quiet = process.argv.includes('--quiet')
const log = (...a: unknown[]) => {
  if (!quiet) console.log(...a)
}
let failures = 0
function check(ok: boolean, what: string) {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`)
}

// ---- the course -----------------------------------------------------------------------------------------------------
const f: RunFrame = { x: 0, z: 0, tx: 0, tz: 0, rx: 0, rz: 0 }
check(SAMPLES - 1 === RUN_LEN, `centreline is ${SAMPLES - 1} m (RUN_LEN ${RUN_LEN})`)
{
  const rr = (s: number) => (frameAt(s, f), Math.hypot(f.x, f.z))
  const rp = (s: number) => (frameAt(s, f), Math.hypot(f.x - POI_X, f.z - POI_Z))
  let s594 = -1, s552 = -1, s66 = -1, s44 = -1
  for (let s = 0; s < RUN_LEN; s++) {
    if (s594 < 0 && rr(s) < 594) s594 = s
    if (s552 < 0 && rr(s) < 552) s552 = s
    if (s66 < 0 && rp(s) < 66) s66 = s
    if (s44 < 0 && rp(s) < 44) s44 = s
  }
  log('crossings: r594 at s', s594, '· r552', s552, '· pad ring 66', s66, '· pad 44', s44)
  let mr = 1e9, ms = 0
  for (let s = 5; s < RUN_LEN - 5; s++) {
    const c = Math.abs(curvatureAt(s))
    if (c > 0 && 1 / c < mr) {
      mr = 1 / c
      ms = s
    }
  }
  log(`min radius ${mr.toFixed(1)} m at s ${ms}`)
  for (const s of [0, 60, 105, 175, 228, 273, 315, 470, 498, 505]) {
    frameAt(s, f)
    const lx = 0.5 * (f.x - POI_X) + 0.8660254 * (f.z - POI_Z), lz = -0.8660254 * (f.x - POI_X) + 0.5 * (f.z - POI_Z)
    log(`key s ${String(s).padStart(3)}  ${f.x.toFixed(1)}, ${f.z.toFixed(1)}  h ${profileH(s).toFixed(1)}  r ${Math.hypot(f.x, f.z).toFixed(0)}  poi-local ${lx.toFixed(1)}, ${lz.toFixed(1)}`)
  }
}

// ---- runs -----------------------------------------------------------------------------------------------------------
interface Run {
  name: string
  finish: number | null
  crash: { id: string; s: number; d: number; t: number; v: number } | null
  minClear: number
  minAt: string
  v: number
  splits: Record<number, number>
}
const SPLITS = [60, 105, 175, 228, 315, 470]

/** A run driven through the SledStepper at a frame dt (or a list of frame dts, cycled). `kick`: the bot holds the push
 *  key all the way, from a push-off as the game's (SledActivity's pushOff starts the kick's cooldown with it). */
function ride(name: string, kind: BotKind, tune: Tuning, opts: { frame?: number | number[]; d0?: number; delay?: number; anticipate?: boolean; held?: boolean; kick?: boolean } = {}): Run {
  const stepper = new SledStepper(0, opts.d0 ?? 0)
  const st = stepper.cur
  st.v = tune.push
  if (opts.kick) st.kickCd = tune.kickCd
  const bot = makeBot(kind, { delay: opts.delay ?? 0.25, anticipate: opts.anticipate })
  const inp: SledInput = { steer: 0, brake: false, push: false }
  // held: the bot's keys are read once a frame and held across that frame's steps, as the ride reads a rider's keys
  // (SledActivity: `keys` at the frame, `sub` per step); its reaction delay still runs step by step
  const want: SledInput = { steer: 0, brake: false, push: kind !== 'straight' }
  const hit = newHit()
  const splits: Record<number, number> = {}
  let minClear = Infinity, minAt = ''
  const frames = Array.isArray(opts.frame) ? opts.frame : [opts.frame ?? DT]
  const sub = (s: SledState): StepResult => {
    botInput(bot, s, tune, opts.held ? want : inp)
    if (opts.kick) (opts.held ? want : inp).push = true
    const r = step(s, inp, tune, DT, hit)
    for (const m of SPLITS) if (s.s >= m && splits[m] === undefined) splits[m] = +s.t.toFixed(2)
    if (s.clear < minClear) {
      minClear = s.clear
      minAt = s.nearIdx >= 0 ? `${OBSTACLES[s.nearIdx].id}@${midS(OBSTACLES[s.nearIdx])}` : ''
    }
    return r
  }
  let r: StepResult = STEP_OK
  for (let i = 0; r === STEP_OK && st.t < 200; i++) {
    if (opts.held) Object.assign(inp, want)
    r = stepper.advance(frames[i % frames.length], sub)
  }
  return {
    name,
    finish: r === STEP_FINISH ? st.t : null,
    crash: r === STEP_CRASH ? { id: hit.id, s: st.s, d: st.d, t: st.t, v: st.v } : null,
    minClear,
    minAt,
    v: st.v,
    splits,
  }
}
const fmt = (r: Run) =>
  `${r.name.padEnd(14)} ${r.finish !== null ? `finish ${r.finish.toFixed(1)} s  arrive ${r.v.toFixed(1)} m/s  min clearance ${r.minClear.toFixed(2)} m (${r.minAt})` : r.crash ? `crash ${r.crash.id} at s ${r.crash.s.toFixed(1)}, d ${r.crash.d.toFixed(2)}, t ${r.crash.t.toFixed(1)} s, v ${r.crash.v.toFixed(1)}` : 'stuck'}`

const FULL_GUIDE: Tuning = { ...TUNING, vCap: 11 }
const floor = ride('floor', 'straight', { ...TUNING, ghost: true })
// the same holding W: two kicks on the platform (review of corridor-poi-lows and 0004)
const kickFloor = ride('kicking floor', 'straight', { ...TUNING, ghost: true }, { kick: true })
const auto = ride('autopilot', 'auto', TUNING)
const guide = ride('guide', 'guide', FULL_GUIDE)
const keys = ride('keyboard', 'keys', TUNING)
const straight = ride('no steering', 'straight', TUNING)
for (const r of [floor, kickFloor, auto, guide, keys, straight]) console.log(fmt(r))
log('autopilot splits', JSON.stringify(auto.splits))
log('guide splits    ', JSON.stringify(guide.splits))

check(floor.finish !== null && floor.finish >= 43 && floor.finish <= 46, `no obstacles, no steering: 43–46 s (design 44.1) → ${floor.finish?.toFixed(1)}`)
// 0004 refuses a time under 40 s. The fastest line the review's searches found, kicking and with no obstacles, ran
// about 0.5 s under this bot (40.26 s against 40.76 s), so the bot keeps 40.5 s: a change that speeds the sled up
// can't take a real run under the server's floor without this failing
check(kickFloor.finish !== null && kickFloor.finish >= 40.5, `no obstacles, no steering, W held from the push-off: at least 40.5 s (0004's floor is 40 s; the best line found ran 0.5 s faster) → ${kickFloor.finish?.toFixed(2)}`)
check(auto.finish !== null && auto.finish >= 46 && auto.finish <= 50, `autopilot uncapped: 46–50 s, no crash (design 48.0) → ${auto.finish?.toFixed(1)}`)
check(guide.finish !== null && guide.finish >= 52 && guide.finish <= 60 && guide.minClear >= 0.4, `Guide, full tuning: 52–60 s, no crash, clearance ≥ 0.4 m (design 55.8, 0.46) → ${guide.finish?.toFixed(1)} s, ${guide.minClear.toFixed(2)} m`)
check(keys.finish !== null && keys.finish <= 60, `keyboard bot: finishes within 60 s (design 56.2) → ${keys.finish?.toFixed(1) ?? keys.crash?.id}`)
check(!!straight.crash && straight.crash.id === 'F3' && straight.crash.s >= 100 && straight.crash.s <= 104 && straight.crash.t <= 16, `no steering: crashes at F3 (s 100–104) within 16 s (design s 102, 14.7 s) → ${straight.crash?.id} s ${straight.crash?.s.toFixed(1)} t ${straight.crash?.t.toFixed(1)}`)
{
  const slow = ride('easier keys', 'keys', tuningFor(1), { delay: 0.4 })
  const easy = ride('easier keys*', 'keys', tuningFor(1), { delay: 0.4, anticipate: true })
  log(fmt(slow))
  log(fmt(easy))
  check(easy.finish !== null, `easier run, keyboard bot with 0.4 s reaction (anticipating it): finishes → ${easy.finish?.toFixed(1) ?? easy.crash?.id} (purely reactive: ${slow.finish?.toFixed(1) ?? 'crash ' + slow.crash?.id})`)
  const g2 = ride('in-game guide', 'guide', tuningFor(2))
  log(fmt(g2))
  check(g2.finish !== null, `in-game Guide (easier margins + 11 m/s): finishes → ${g2.finish?.toFixed(1)}`)
}
{
  let worst = Infinity, slowest = 0, crashes = 0
  for (let i = 0; i < 20; i++) {
    const d0 = -0.5 + (i % 5) * 0.25
    const cap = 10 + (i / 19) * 1
    const r = ride(`guide ${i}`, 'guide', { ...TUNING, vCap: cap }, { d0 })
    if (r.finish === null) crashes++
    worst = Math.min(worst, r.minClear)
    slowest = Math.max(slowest, r.finish ?? 999)
  }
  check(crashes === 0 && worst >= 0.4 && slowest <= 60, `Guide ×20 (start d ±0.5, cap 10–11): ${crashes} crashes, worst clearance ${worst.toFixed(2)} m, slowest ${slowest.toFixed(1)} s`)
}

// ---- frame rates: the same accumulator at 30, 60 and 120 fps, and ragged frames (a 1/15 s hitch every 7). The guide
// steers every step, as the ride's does; a rider's keys are read once a frame and held across its steps (SledActivity's
// `keys`), so the keyboard bot's are held here too, and it anticipates, as a rider watching the run does --------------
{
  const ragged = [1 / 30, 1 / 144, 1 / 61, 1 / 90, 1 / 15, 1 / 120, 1 / 47]
  const label = (fr: number | number[]) => (Array.isArray(fr) ? 'ragged' : String(Math.round(1 / fr)))
  for (const [kind, tune, held, bound] of [['guide', FULL_GUIDE, false, 0.1], ['keys', TUNING, true, 0.5]] as [BotKind, Tuning, boolean, number][]) {
    const rs = [1 / 30, 1 / 60, 1 / 120, ragged].map((fr) => ride(`${kind}@${label(fr)}`, kind, tune, { frame: fr, held, anticipate: held }))
    const times = rs.map((r) => r.finish ?? r.crash?.t ?? -1)
    const crashIds = rs.map((r) => r.crash?.id ?? '-')
    const spread = Math.max(...times) - Math.min(...times)
    check(spread <= bound && crashIds.every((c) => c === '-'), `${kind}${held ? ' (keys held a frame, anticipating)' : ''} at 30/60/120 fps and ragged frames: times ${times.map((t) => t.toFixed(2)).join(' / ')} (spread ${spread.toFixed(3)} s, ≤ ${bound}), crashes ${crashIds.join(' ')}`)
  }
  // the purely reactive keyboard bot (0.25 s late, no anticipation) with its keys held a frame: how low it gets through
  const low = [1 / 15, 1 / 24, 1 / 30, 1 / 60, ragged].map((fr) => ride(`keys held@${label(fr)}`, 'keys', TUNING, { frame: fr, held: true }))
  const at = (r: Run) => (r.name.endsWith('ragged') ? 'ragged frames' : `${r.name.split('@')[1]} fps`)
  console.log(`note  reactive keyboard bot, keys held a frame: ${low.map((r) => `${at(r)} ${r.finish !== null ? `finishes, clearance ${r.minClear.toFixed(2)} m` : `crashes at ${r.crash?.id}`}`).join('; ')}`)
}

// ---- crashes: every obstacle in the table can be hit, and every crash resets to the top ---------------------------
{
  const missed: string[] = []
  for (const o of OBSTACLES) {
    // aim a sled straight at the obstacle from 5 m before it, at its d (a capsule: at its nearer end)
    const st = newState(Math.max(0, midS(o) - 5), o.s2 === undefined ? o.d : Math.abs(o.d) < Math.abs(o.d2) ? o.d : o.d2)
    st.v = 8
    const inp: SledInput = { steer: 0, brake: false, push: false }
    const hit = newHit()
    let r: StepResult = STEP_OK
    for (let i = 0; i < 600 && r === STEP_OK; i++) r = step(st, inp, TUNING, DT, hit)
    if (r !== STEP_CRASH) missed.push(o.id)
  }
  check(missed.length === 0, `every obstacle crashes a sled aimed at it (${OBSTACLES.length} obstacles)${missed.length ? ': missed ' + missed.join(' ') : ''}`)
}

// ---- windows: every gap leaves at least 3.8 m for the sled's centre; the safe line clears everything by 0.8 m ------
const O4 = [0, 0, 0, 0]
function clearOf(o: Obstacle, x: number, z: number, sledR = TUNING.sledR) {
  obstacleWorld(o, O4)
  let qx = O4[0], qz = O4[1]
  if (o.s2 !== undefined) {
    const bx = O4[2] - O4[0], bz = O4[3] - O4[1]
    const t = Math.min(1, Math.max(0, ((x - O4[0]) * bx + (z - O4[1]) * bz) / (bx * bx + bz * bz)))
    qx = O4[0] + bx * t
    qz = O4[1] + bz * t
  }
  return Math.hypot(x - qx, z - qz) - o.r - sledR
}
{
  // group obstacles whose middles are within 4 m, then scan straight passes at fixed d across the group
  const groups: Obstacle[][] = []
  for (const o of OBSTACLES) {
    const g = groups[groups.length - 1]
    if (g && midS(o) - midS(g[g.length - 1]) <= 4) g.push(o)
    else groups.push([o])
  }
  const narrow: string[] = []
  const p = { x: 0, y: 0, z: 0 }
  for (const g of groups) {
    const s0 = Math.min(...g.map((o) => Math.min(o.s, o.s2 ?? o.s))) - 3, s1 = Math.max(...g.map((o) => Math.max(o.s, o.s2 ?? o.s))) + 3
    const edge = halfWidth((s0 + s1) / 2) + SHOULDER
    let best = 0, run = 0
    for (let d = -edge; d <= edge + 1e-9; d += 0.01) {
      let free = true
      for (let s = s0; s <= s1 && free; s += 0.1) {
        toWorld(s, d, p)
        for (const o of g) if (clearOf(o, p.x, p.z) < 0) free = false
      }
      run = free ? run + 0.01 : 0
      best = Math.max(best, run)
    }
    log(`window ${g.map((o) => o.id).join(',').padEnd(28)} s ${midS(g[0]).toFixed(1).padStart(5)}  widest ${best.toFixed(2)} m`)
    if (best < 3.78) narrow.push(`${g.map((o) => o.id).join(',')} ${best.toFixed(2)}`)
  }
  check(narrow.length === 0, `every gap leaves ≥ 3.8 m for the sled's centre${narrow.length ? ': ' + narrow.join('; ') : ''}`)
  let worst = Infinity, at = ''
  for (let s = 0; s < FINISH_S; s += 0.25) {
    toWorld(s, safeLineD(s), p)
    for (const o of OBSTACLES) {
      if (Math.abs(midS(o) - s) > 14) continue
      const c = clearOf(o, p.x, p.z)
      if (c < worst) {
        worst = c
        at = `${o.id} at s ${s}`
      }
    }
  }
  check(worst >= 0.8, `the safe line clears every obstacle by ≥ 0.8 m → ${worst.toFixed(2)} m (${at})`)
}

// ---- courseUV round trip --------------------------------------------------------------------------------------------
{
  const t0 = performance.now()
  courseUV(0, 0, { s: 0, d: 0 })
  courseUV(500, -300, { s: 0, d: 0 })
  const build = performance.now() - t0
  const p = { x: 0, y: 0, z: 0 }, o = { s: 0, d: 0 }
  let worst = 0, at = '', misses = 0, n = 0
  for (let s = 0; s <= RUN_LEN; s += 0.7) {
    const w = halfWidth(s) + 3
    for (let d = -w; d <= w; d += 0.9) {
      toWorld(s, d, p)
      n++
      if (!courseUV(p.x, p.z, o)) {
        misses++
        continue
      }
      const e = Math.hypot(o.s - s, o.d - d)
      if (e > worst) {
        worst = e
        at = `s ${s.toFixed(1)} d ${d.toFixed(1)}`
      }
    }
  }
  check(misses === 0 && worst <= 0.05, `courseUV(toWorld(s, d)) round trip for |d| ≤ w + 3: ${n} points, ${misses} misses, worst ${worst.toFixed(3)} m (${at}); grid built in ${build.toFixed(1)} ms`)
  let t1 = performance.now()
  let hits = 0
  for (let i = 0; i < 100000; i++) {
    const x = 300 + (i % 400) * 1.1, z = -420 + ((i * 7) % 300)
    if (courseUV(x, z, o)) hits++
  }
  t1 = performance.now() - t1
  log(`courseUV: 100k lookups over the box in ${t1.toFixed(1)} ms (${hits} inside the band)`)
}

// ---- the crash timeline --------------------------------------------------------------------------------------------
{
  let t = 0
  while (crashPhase(t) !== 'ready' && t < 3) t += DT
  check(Math.abs(t - 1.1) <= 0.02 && Math.abs(CRASH_TOTAL - 1.1) < 1e-9, `a crash takes crashed → ready in 1.10 ± 0.02 s of simulated time → ${t.toFixed(3)} s`)
}

// ---- shoot cameras --------------------------------------------------------------------------------------------------
for (const s of [4, 118, 214, 232, 296, 372, 486]) {
  const e = { x: 0, y: 0, z: 0 }, l = { x: 0, y: 0, z: 0 }
  toWorld(s, 0, e)
  toWorld(Math.min(RUN_LEN, s + 30), safeLineD(s + 30), l)
  log(`cam s ${String(s).padStart(3)}  --cam "abs:${e.x.toFixed(1)},${(e.y + 1.05).toFixed(1)},${e.z.toFixed(1)}>${l.x.toFixed(1)},${(l.y + 0.5).toFixed(1)},${l.z.toFixed(1)}"`)
}

console.log(failures ? `${failures} check(s) failed` : 'all checks passed')
process.exit(failures ? 1 : 0)
