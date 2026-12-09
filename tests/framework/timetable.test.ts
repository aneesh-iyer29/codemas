/**
 * The ring railway's timetable (FEATURES.md §2.13; train.md §3 and §9.2): departures on even minutes, the spacing
 * between trains, the parked trains' clearance, and the dwells (platforms and crossings).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import '../../src/world/shape.ts' // the rail bed on the real terrain (car poses read it)
import {
  CONSIST,
  CROSSINGS,
  CROSSING_WINDOWS,
  DWELL,
  EPOCH_MS,
  HALTS,
  HEADWAY,
  PARKED,
  PARKED_TRACKS,
  PERIOD,
  STOPS,
  TRAINS,
  carPose,
  crossingPhase,
  nextArrival,
  trainState,
} from '../../src/world/rail/timetable.ts'
import { ringLength, trackCoords } from '../../src/world/rail/route.ts'

const L = ringLength()
const mod = (a: number, n: number) => ((a % n) + n) % n
const state = () => ({ k: 0, frontS: 0, speed: 0, stop: 0, nextStop: 0, etaNext: 0, dwellLeft: 0 })
const HALF_WIDTH = 1.35 // train.md §5: cars are 2.7 m wide

test('the timetable adds up: runs make one loop, the period is 480 s, Central dwells 39 s', () => {
  const runs = STOPS.reduce((sum, s, i) => sum + mod(STOPS[(i + 1) % STOPS.length].frontS - s.frontS, L), 0)
  assert.ok(Math.abs(runs - L) < 1e-6, `runs add up to ${runs} m`)
  for (const s of STOPS.slice(1)) assert.ok(Math.abs(s.dep - s.arr - DWELL) < 1e-9, `${s.id} dwells ${s.dep - s.arr} s`)
  assert.equal(STOPS[0].dep, 0)
  assert.ok(Math.abs(PERIOD - STOPS[0].arr - 39) < 0.05, `Central dwells ${PERIOD - STOPS[0].arr} s`)
})

test('one train leaves Central at every even UTC minute, and only then', () => {
  const t0 = new Date(EPOCH_MS)
  assert.equal(t0.getUTCSeconds() + t0.getUTCMilliseconds(), 0)
  assert.equal(t0.getUTCMinutes() % 2, 0)
  const a = state(), b = state()
  const departures: { k: number; t: number }[] = []
  // two periods at 0.1 s: a departure is a step from standing at Central (stop 0) to running
  for (let k = 0; k < TRAINS; k++)
    for (let i = 0; i < 2 * PERIOD * 10; i++) {
      trainState(k, i / 10, a)
      trainState(k, (i + 1) / 10, b)
      if (a.stop === 0 && b.stop !== 0) {
        assert.equal(b.stop, -1)
        assert.equal(b.nextStop, 1)
        departures.push({ k, t: (i + 1) / 10 })
      }
    }
  departures.sort((x, y) => x.t - y.t)
  assert.deepEqual(
    departures.map((d) => d.t),
    [120, 240, 360, 480, 600, 720, 840, 960],
  )
  for (const d of departures) {
    assert.equal(d.k, (d.t / HEADWAY) % TRAINS, `train ${d.k} at ${d.t}`)
    const when = new Date(EPOCH_MS + d.t * 1000)
    assert.equal(when.getUTCSeconds(), 0)
    assert.equal(when.getUTCMinutes() % 2, 0)
  }
  // the departure board: the next train at Central arrives its dwell (39 s) before an even minute
  const next = { k: 0, inSec: 0, atMs: 0 }
  for (let t = 0; t < PERIOD; t += 7.3) {
    nextArrival(0, t, next)
    assert.ok(next.inSec >= 0 && next.inSec < HEADWAY)
    const off = mod((next.atMs - EPOCH_MS) / 1000 - STOPS[0].arr, HEADWAY)
    assert.ok(Math.min(off, HEADWAY - off) < 1e-6, `arrives ${off} s off the timetable`)
    trainState(next.k, t + next.inSec + 0.05, a)
    assert.equal(a.stop, 0, `train ${next.k} is at Central just after it was due`)
  }
})

test('trains stay at least 270 m apart, rear to front, every 0.1 s of the period', (t) => {
  const lead = state(), follow = state()
  let min = Infinity, when = 0
  for (let i = 0; i < PERIOD * 10; i++) {
    const s = i / 10
    for (let k = 0; k < TRAINS; k++) {
      trainState(k, s, lead)
      trainState((k + 1) % TRAINS, s, follow) // train k + 1 runs 120 s behind train k
      const gap = mod(lead.frontS - CONSIST.total - follow.frontS, L)
      if (gap < min) {
        min = gap
        when = s
      }
    }
  }
  t.diagnostic(`smallest gap ${min.toFixed(1)} m, at t = ${when} s`)
  assert.ok(min >= 270, `smallest gap ${min.toFixed(1)} m at t = ${when} s`)
})

/** The closest approach of two segments in the plane, [x0, z0, x1, z1] each. */
function segDist(a: number[], b: number[]) {
  const pt = (px: number, pz: number, s: number[]) => {
    const dx = s[2] - s[0], dz = s[3] - s[1]
    const len2 = dx * dx + dz * dz
    const u = len2 ? Math.max(0, Math.min(1, ((px - s[0]) * dx + (pz - s[1]) * dz) / len2)) : 0
    return Math.hypot(px - (s[0] + u * dx), pz - (s[1] + u * dz))
  }
  const cross = (o: number[], p: number[], q: number[]) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
  const A = [a[0], a[1]], B = [a[2], a[3]], C = [b[0], b[1]], D = [b[2], b[3]]
  if (cross(A, B, C) * cross(A, B, D) < 0 && cross(C, D, A) * cross(C, D, B) < 0) return 0
  return Math.min(pt(a[0], a[1], b), pt(a[2], a[3], b), pt(b[0], b[1], a), pt(b[2], b[3], a))
}

test('the parked trains stand on tracks 2 and 3, clear of each other and of every passing train', (t) => {
  const p = { x: 0, y: 0, z: 0, yaw: 0, grade: 0 }
  const axis = (k: number, car: number, time: number) => {
    carPose(k, car, time, p)
    const half = CONSIST.length[car] / 2, fx = Math.cos(p.yaw), fz = -Math.sin(p.yaw)
    return [p.x - fx * half, p.z - fz * half, p.x + fx * half, p.z + fz * half]
  }
  const parked: number[][] = []
  const c = { s: 0, d: 0 }
  for (let j = 0; j < PARKED; j++)
    for (let car = 0; car < CONSIST.length.length; car++) {
      parked.push(axis(TRAINS + j, car, 0))
      trackCoords(p.x, p.z, c)
      assert.ok(Math.abs(c.d - PARKED_TRACKS[j]) < 0.05, `parked train ${j} car ${car} stands at d ${c.d.toFixed(2)}`)
    }
  // the two parked trains
  let between = Infinity
  for (const a of parked.slice(0, 5)) for (const b of parked.slice(5)) between = Math.min(between, segDist(a, b))
  assert.ok(between - 2 * HALF_WIDTH >= 2, `the parked trains are ${(between - 2 * HALF_WIDTH).toFixed(2)} m apart`)
  // every running car, every 0.5 s of the period
  let min = Infinity
  for (let i = 0; i < PERIOD * 2; i++)
    for (let k = 0; k < TRAINS; k++)
      for (let car = 0; car < CONSIST.length.length; car++) {
        const a = axis(k, car, i / 2)
        for (const b of parked) min = Math.min(min, segDist(a, b))
      }
  const clear = min - 2 * HALF_WIDTH
  t.diagnostic(`a passing car comes within ${clear.toFixed(2)} m of a parked one`)
  assert.ok(clear >= 2, `a passing car comes within ${clear.toFixed(2)} m of a parked one`)
})

test('dwells: each train stands still at its platform, its coaches inside it, and the crossings around it behave', () => {
  const s = state()
  for (const [i, stop] of STOPS.entries()) {
    const arr = stop.arr, dep = i === 0 ? PERIOD : stop.dep
    for (let k = 0; k < TRAINS; k++)
      for (let tau = arr + 0.05; tau < dep - 0.01; tau += 0.5) {
        trainState(k, tau + HEADWAY * k, s)
        assert.equal(s.stop, i, `train ${k} at ${stop.id}, τ ${tau}`)
        assert.equal(s.speed, 0)
        assert.ok(Math.abs(s.frontS - stop.frontS) < 1e-9)
        assert.ok(Math.abs(s.dwellLeft - (dep - tau)) < 1e-6)
      }
    // no jump on arriving or leaving
    const before = state(), after = state()
    trainState(0, arr - 0.01, before)
    trainState(0, arr + 0.01, after)
    assert.ok(Math.abs(mod(after.frontS - before.frontS + L / 2, L) - L / 2) < 0.01, `${stop.id}: arrival is smooth`)
    // every coach between the platform's ends (Central's span covers both faces)
    const { s0, s1 } = stop.platform
    const span = mod(s1 - s0, L)
    for (const coach of CONSIST.coaches) {
      const front = mod(stop.frontS - CONSIST.front[coach], L), rear = mod(front - CONSIST.length[coach], L)
      assert.ok(mod(front - s0, L) <= span && mod(rear - s0, L) <= span, `${stop.id}: coach ${coach} overhangs its platform`)
    }
  }
  // crossings beside a halt (train.md §3.5): an upstream halt stops 6 m short of its crossing, which stays open
  // through the dwell and closes about 4 s before departure; a downstream halt stops 6 m past its, which stays open
  const lamps = (ci: number, t: number) => crossingPhase(ci, t).lamps
  let upstream = 0, downstream = 0
  for (const h of HALTS) {
    const stop = STOPS.find((x) => x.id === h.stop)!
    const ahead = CROSSINGS.findIndex((c) => Math.abs(mod(c.s - stop.frontS, L) - 6) < 1)
    const behind = CROSSINGS.findIndex((c) => Math.abs(mod(stop.frontS - CONSIST.total - c.s, L) - 6) < 1)
    assert.equal(ahead >= 0, h.upstream, `${h.stop}: upstream is ${h.upstream}`)
    if (ahead >= 0) {
      upstream++
      for (let t = stop.arr; t <= stop.dep - 4.5; t += 0.1) assert.equal(lamps(ahead, t), false, `${h.stop}: ${CROSSINGS[ahead].id} closed ${(stop.dep - t).toFixed(1)} s before departure`)
      for (let t = stop.dep - 3.5; t <= stop.dep; t += 0.1) assert.equal(lamps(ahead, t), true, `${h.stop}: ${CROSSINGS[ahead].id} open ${(stop.dep - t).toFixed(1)} s before departure`)
    }
    if (behind >= 0) {
      downstream++
      for (let t = stop.arr; t <= stop.dep; t += 0.1) assert.equal(lamps(behind, t), false, `${h.stop}: ${CROSSINGS[behind].id} closed during the dwell`)
    }
  }
  assert.equal(upstream, 4)
  assert.equal(downstream, 6) // every other halt but the village, whose avenue crossing (h6) is 45 m back
})

test('a crossing is closed, arms down, whenever a train is on it, matching train.md §3.5', () => {
  // train 0's closed windows, s in the period (train.md §3.5's table, to its rounding)
  const TABLE: Record<string, [number, number]> = {
    h1: [298.1, 313.4], h2: [312.0, 327.3], h3: [375.4, 390.8], h4: [412.5, 427.9], h6: [7.3, 21.2], h7: [45.0, 60.7],
    h8: [82.9, 98.3], h9: [120.2, 135.5], h10: [157.4, 172.8], h11: [220.9, 236.2], h12: [234.6, 250.0],
  }
  for (const [i, c] of CROSSINGS.entries()) {
    const w = CROSSING_WINDOWS[i], [a, b] = TABLE[c.id]
    assert.ok(Math.abs(w.start - a) <= 0.25 && Math.abs(w.start + w.dur - b) <= 0.25, `${c.id}: ${w.start.toFixed(1)}–${(w.start + w.dur).toFixed(1)}`)
  }
  const s = state(), phase = { lamps: false, arm: 0 }
  for (let i = 0; i < PERIOD * 4; i++) {
    const t = i / 4
    for (let k = 0; k < TRAINS; k++) {
      trainState(k, t, s)
      for (const [ci, c] of CROSSINGS.entries()) {
        if (mod(s.frontS - c.s, L) > CONSIST.total) continue // the crossing isn't under this train
        crossingPhase(ci, t, phase)
        assert.ok(phase.lamps && phase.arm === 1, `${c.id} at t ${t}: train ${k} on it, lamps ${phase.lamps}, arm ${phase.arm}`)
      }
    }
  }
})
