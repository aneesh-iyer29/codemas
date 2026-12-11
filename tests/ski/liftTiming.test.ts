/**
 * The chairlift's timing (build-ski verification 3): periodic and deterministic in world time, chairs evenly spaced,
 * 5 m/s on the line and 1 m/s in the stations, a ride of about 47 s, and the next chair for a waiting rider.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chairPose, chairS, chairTau, LIFT_TIMING, liftPeriod, nextChair, rideProgress, rideTime } from '../../src/world/sectors/ski/liftTiming.ts'
import * as timing from '../../src/world/sectors/ski/liftTiming.ts'
import { expressRope } from '../../src/world/sectors/ski/rope.ts'

test('chairlift timing', () => {
  const P = liftPeriod()
  const len = expressRope().loop.len
  assert.ok(P > 100 && P < 130, `period ${P.toFixed(1)} s`)
  const ride = rideTime()
  assert.ok(ride > 42 && ride < 52, `ride ${ride.toFixed(1)} s`)

  // periodic (deterministic: the next test)
  for (const T of [0, 12.34, 1e6 + 0.5, 3.1e6]) {
    for (const i of [0, 7, 31]) {
      assert.ok(Math.abs(chairS(i, T) - chairS(i, T + P)) < 1e-6 || Math.abs(Math.abs(chairS(i, T) - chairS(i, T + P)) - len) < 1e-6)
    }
  }
  // evenly spaced in time: chair i+1 is where chair i will be P/32 s later
  for (const i of [0, 5, 30]) assert.ok(Math.abs(chairTau(i + 1, 100) - ((chairTau(i, 100) + P / LIFT_TIMING.count) % P)) < 1e-6)

  // speeds: 5 m/s on the line (mid-way up), 1 m/s in the base station
  const out = [0, 0, 0, 0]
  const speedAt = (x: number) => {
    // find a time when chair 0 is near world x on the up line, then measure
    for (let T = 0; T < P; T += 0.05) {
      chairPose(0, T, out)
      if (Math.abs(out[0] - x) < 0.2 && out[2] > 11) {
        const a = [...out], b = [0, 0, 0, 0]
        chairPose(0, T + 0.1, b)
        return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.1
      }
    }
    return NaN
  }
  const line = speedAt(440), station = speedAt(335.5)
  assert.ok(Math.abs(line - 5) < 0.05, `line speed ${line}`)
  assert.ok(Math.abs(station - 1) < 0.05, `station speed ${station}`)

  // the next chair: at least 0.6 s away, no more than one spacing; boarding at progress 0, stepping off at 1
  for (const T of [0, 3.3, 77.7]) {
    const { chair, wait } = nextChair(T)
    assert.ok(chair >= 0 && wait >= 0.6 && wait <= 0.6 + P / LIFT_TIMING.count + 1e-6, `wait ${wait}`)
    assert.ok(Math.abs(rideProgress(chair, T + wait)) < 1e-6)
    assert.ok(Math.abs(rideProgress(chair, T + wait + ride) - 1) < 1e-6)
  }
})

test('chairs depend only on the chair and the world clock: not on what was asked before, nor on which copy asks', async () => {
  type Timing = typeof timing
  const answer = (m: Timing, i: number, T: number) => {
    const pose = [0, 0, 0, 0], seat = [0, 0, 0, 0]
    m.chairPose(i, T, pose)
    m.seatPose(i, 1, T, seat)
    return [m.chairS(i, T), m.rideProgress(i, T), m.untilLoad(i, T), ...pose, ...seat]
  }
  // another client: a fresh copy of the module (a query string makes one), its tables built from another first question
  const other: Timing = await import(`${new URL('../../src/world/sectors/ski/liftTiming.ts', import.meta.url).href}?client=2`)
  other.nextChair(777.7)
  const out = [0, 0, 0, 0]
  for (const T of [0, 12.34, 1e6 + 0.5, 3.1e6]) {
    for (const i of [0, 7, 31]) {
      const theirs = answer(other, i, T)
      // asked here right after questions about the same chair a moment either side
      timing.chairS(i, T + 0.5)
      timing.rideProgress(i, T - 0.3)
      timing.riderPlace(i, 0, T + 0.2, out)
      timing.nextChair(T)
      assert.deepEqual(answer(timing, i, T), theirs, `chair ${i} at T ${T}`)
    }
  }
})
