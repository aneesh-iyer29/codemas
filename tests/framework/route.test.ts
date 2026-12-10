/**
 * The ring railway's route (FEATURES.md §2.13; train.md §4.1–4.3): the loop's length, continuity, the bed's grades,
 * the corridor keep-out and what the terrain wrapper costs.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
// shape.ts hands the route its base height at load, so the bed below is built on the real terrain
import { baseHeight, groundHeight } from '../../src/world/shape.ts'
import { HALT_RANGES, RAIL_FLAGS, railBlocked, railPose, railTable, railWarnings, ringLength, ringR, sOfTheta, thetaOfS, trackCoords, trackPoint } from '../../src/world/rail/route.ts'

const DEG = Math.PI / 180
const L = ringLength()
const BINS = 3600
const pose = () => ({ x: 0, y: 0, z: 0, yaw: 0, grade: 0 })
/** World x, z at θ degrees, d metres outward of the centreline (radially, as the route measures d). */
const at = (deg: number, d: number) => {
  const r = ringR(deg) + d
  return { x: Math.sin(deg * DEG) * r, z: -Math.cos(deg * DEG) * r }
}
const blocked = (deg: number, d: number, pad = 0) => {
  const p = at(deg, d)
  return railBlocked(p.x, p.z, pad)
}

test('the loop is about 1767.6 m long, and s and θ map onto each other', () => {
  assert.ok(Math.abs(L - 1767.6) < 0.1, `L = ${L}`)
  assert.equal(sOfTheta(0), 0)
  for (let deg = 0; deg < 360; deg += 0.37) {
    const back = thetaOfS(sOfTheta(deg))
    const err = Math.abs(((back - deg + 540) % 360) - 180)
    assert.ok(err < 1e-6, `θ ${deg} → ${back}`)
  }
  for (let s = 0; s < L; s += 7.3) {
    for (const d of [-8, 0, 5]) {
      const p = trackPoint(s, d, { x: 0, z: 0 })
      const c = { s: 0, d: 0 }
      trackCoords(p.x, p.z, c)
      const ds = Math.abs(((c.s - s + 1.5 * L) % L) - L / 2)
      assert.ok(ds < 0.01 && Math.abs(c.d - d) < 1e-3, `trackPoint(${s}, ${d}) came back as (${c.s}, ${c.d})`)
    }
  }
})

test('the centreline poses are continuous and the loop closes', () => {
  const a = pose(), b = pose()
  const step = 0.05
  let gap = 0, dy = 0, dyaw = 0
  railPose(0, a)
  for (let s = step; s <= L + 1; s += step) {
    railPose(s, b)
    gap = Math.max(gap, Math.hypot(b.x - a.x, b.z - a.z))
    dy = Math.max(dy, Math.abs(b.y - a.y))
    let w = Math.abs(b.yaw - a.yaw) % (2 * Math.PI)
    if (w > Math.PI) w = 2 * Math.PI - w
    dyaw = Math.max(dyaw, w)
    Object.assign(a, b)
  }
  assert.ok(gap <= step * 1.001, `largest step between poses ${gap} m`)
  assert.ok(dy <= step * 0.05 + 1e-6, `largest height step ${dy} m`)
  assert.ok(dyaw < 0.01, `largest heading step ${dyaw} rad`)
  railPose(L - 1e-7, a)
  railPose(0, b)
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-3, 'the loop closes')
})

test('the ground has no step at any bin edge, except where a bridge keeps its own ground', () => {
  const T = railTable()
  let worst = 0, where = ''
  for (let i = 0; i < BINS; i++) {
    const prev = (i + BINS - 1) % BINS
    if ((T.FLAG[i] | T.FLAG[prev]) & RAIL_FLAGS.BRIDGE) continue
    for (const d of [-15, -10, -6, -4, -2, 0, 2, 4, 6, 10, 15]) {
      const p = at(i * 0.1 - 1e-5, d), q = at(i * 0.1 + 1e-5, d)
      const step = Math.abs(groundHeight(p.x, p.z) - groundHeight(q.x, q.z))
      if (step > worst) {
        worst = step
        where = `θ ${(i * 0.1).toFixed(1)}, d ${d}`
      }
    }
  }
  assert.ok(worst <= 0.01, `a ${worst.toFixed(3)} m step at ${where}`)
})

test('the bed climbs at most 2.5%, apart from the three runs deviation 69 accepts', () => {
  // [from θ, to θ, the most it may climb, %]: bridge decks and halts too far apart in height for 2.5%
  const KNOWN = [
    [56.7, 59.6, 5.0],
    [279.5, 286.0, 5.0],
    [292.3, 299.6, 4.3],
  ]
  const runs = railWarnings()
    .map((w) => /grade ([\d.]+)% from θ ([\d.]+) to ([\d.]+)/.exec(w))
    .filter((m) => m !== null)
    .map((m) => ({ pct: Number(m[1]), from: Number(m[2]), to: Number(m[3]) }))
  assert.equal(runs.length, KNOWN.length, `grade warnings: ${JSON.stringify(runs)}`)
  for (const [from, to, pct] of KNOWN)
    assert.ok(
      runs.some((r) => Math.abs(r.from - from) <= 0.5 && Math.abs(r.to - to) <= 0.5 && r.pct <= pct + 0.05),
      `expected a run near θ ${from}–${to} at ≤ ${pct}%, got ${JSON.stringify(runs)}`,
    )
  const T = railTable()
  const inRun = (deg: number) => runs.some((r) => deg >= r.from - 0.2 && deg <= r.to + 0.2)
  let worst = 0, worstAt = 0
  for (let i = 0; i < BINS; i++) {
    const j = (i + 1) % BINS
    const ds = (j ? T.S[j] : L) - T.S[i]
    const g = Math.abs(T.BED[j] - T.BED[i]) / ds
    if (inRun(i * 0.1)) assert.ok(g <= 0.0505, `${(g * 100).toFixed(2)}% at θ ${(i * 0.1).toFixed(1)}`)
    else if (g > worst) {
      worst = g
      worstAt = i * 0.1
    }
  }
  assert.ok(worst <= 0.025 + 1e-6, `${(worst * 100).toFixed(3)}% at θ ${worstAt.toFixed(1)}, outside the accepted runs`)
})

test('railBlocked: the corridor, the halt reserves and Central, and nothing else', () => {
  // far from the line
  assert.equal(railBlocked(0, 0), false, 'the tree')
  assert.equal(railBlocked(0, 336), false, 'spawn')
  assert.equal(railBlocked(0, -150), false, 'inside the ring')
  assert.equal(railBlocked(340, 0), false, 'outside the ring')
  // open line (no halt, no Central): 4.5 m either side, widened by pad
  for (const deg of [100, 170, 265]) {
    for (const d of [0, 4.4, -4.4]) assert.equal(blocked(deg, d), true, `θ ${deg}, d ${d}`)
    for (const d of [4.6, -4.6]) assert.equal(blocked(deg, d), false, `θ ${deg}, d ${d}`)
    assert.equal(blocked(deg, 6, 2), true, `θ ${deg}, d 6, pad 2`)
    assert.equal(blocked(deg, 6.6, 2), false, `θ ${deg}, d 6.6, pad 2`)
  }
  // a halt's reserve reaches 11 m outward along its platform; inward it is the plain 4.5 m
  for (const [a, b] of HALT_RANGES) {
    const mid = (a + b) / 2
    assert.equal(blocked(mid, 10.9), true, `halt θ ${mid}, d 10.9`)
    assert.equal(blocked(mid, 11.1), false, `halt θ ${mid}, d 11.1`)
    assert.equal(blocked(mid, -4.6), false, `halt θ ${mid}, d −4.6`)
  }
  // Central: the whole platform span (P1, track 1, P2) and the forecourt
  for (let deg = 143.5; deg <= 156.5; deg += 0.25)
    for (let d = -6.4; d <= 9.6; d += 0.4) assert.equal(blocked(deg, d), true, `Central θ ${deg}, d ${d.toFixed(1)}`)
  const u = 210 // the forecourt, on the station's axis (θ 150)
  assert.equal(railBlocked(u * Math.sin(150 * DEG), -u * Math.cos(150 * DEG)), true, 'the forecourt')
})

test('the corridor costs at most 8 ms per 100k groundHeight calls', async (t) => {
  const N = 100_000
  const xs = new Float64Array(N), zs = new Float64Array(N)
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  // every point inside the rail band, where the wrapper does all its work (outside it, one compare)
  for (let i = 0; i < N; i++) {
    const th = rnd() * 2 * Math.PI, r = 188 + rnd() * 134
    xs[i] = Math.sin(th) * r
    zs[i] = -Math.cos(th) * r
  }
  let sink = 0
  const withRail = () => {
    const t0 = performance.now()
    for (let i = 0; i < N; i++) sink += groundHeight(xs[i], zs[i])
    return performance.now() - t0
  }
  const without = () => {
    const t0 = performance.now()
    for (let i = 0; i < N; i++) sink += baseHeight(xs[i], zs[i])
    return performance.now() - t0
  }
  for (let k = 0; k < 3; k++) {
    withRail()
    without()
  }
  // best of 9 each: the machine is shared, and the minimum is the cost without interference. Up to 3 rounds, 250 ms
  // apart: when other suites crowd the machine, the optimizing compiler can reach groundHeight late and spoil a whole
  // round, while a real regression fails all three
  let g = Infinity, b = Infinity
  for (let round = 0; round < 3 && !(g - b <= 8); round++) {
    if (round > 0) await new Promise((r) => setTimeout(r, 250))
    let rg = Infinity, rb = Infinity
    for (let k = 0; k < 9; k++) {
      rg = Math.min(rg, withRail())
      rb = Math.min(rb, without())
    }
    if (round === 0 || rg - rb < g - b) {
      g = rg
      b = rb
    }
  }
  t.diagnostic(`groundHeight ${g.toFixed(1)} ms, baseHeight ${b.toFixed(1)} ms per 100k in the band: +${(g - b).toFixed(1)} ms`)
  assert.ok(Number.isFinite(sink))
  assert.ok(g - b <= 8, `the wrapper costs ${(g - b).toFixed(1)} ms per 100k calls`)
})
