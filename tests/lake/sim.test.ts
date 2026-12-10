/**
 * The fishing sim (fishing.md §2–3): each phase's way in and out, the first-ever catch, the assists, and the balance
 * targets for the three bot profiles (scripts/fish-sim.mjs prints the same numbers at 10 000 attempts).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFish, EV, KIND, nextCast, PH, stepFish, TUNING, type FishState } from '../../src/features/lake/sim.ts'
import { rng } from '../../src/features/lake/lakePile.ts'
import { balance, BALANCE_TARGETS } from './harness.ts'

const DT = 1 / 60

/** Steps until `until(s)` (checked after each step) or `max` seconds; returns every event bit seen. */
function run(s: FishState, R: () => number, input: (s: FishState) => { hold: boolean; press: boolean }, until: (s: FishState) => boolean, max = 60): number {
  let seen = 0
  for (let t = 0; t < max; t += DT) {
    const { hold, press } = input(s)
    stepFish(s, hold, press, DT, R)
    seen |= s.events
    if (until(s)) return seen
  }
  throw new Error(`timed out in phase ${s.phase}`)
}

/** Drops for `secs` seconds and lets go. */
function drop(s: FishState, R: () => number, secs: number): number {
  let t = 0
  return run(s, R, () => ({ hold: (t += DT) <= secs, press: false }), (x) => x.phase !== PH.DROP)
}

test("the first catch ever is a gift with a long strike window, landed by reeling between the tugs", () => {
  const R = rng(11)
  const s = createFish({ firstEver: true }, R)
  assert.equal(s.phase, PH.DROP)
  const set = drop(s, R, 2)
  assert.ok(set & EV.SET)
  assert.equal(s.phase, PH.WAIT)
  assert.ok(Math.abs(s.depth - TUNING.sink * 2) < 0.1)
  run(s, R, () => ({ hold: false, press: false }), (x) => x.phase === PH.BITE)
  assert.equal(s.kind, KIND.GIFT)
  assert.equal(s.window, TUNING.strikeFirst)
  let pressed = false
  run(s, R, () => ({ hold: false, press: !pressed && (pressed = true) }), (x) => x.phase === PH.REEL)
  // reel, letting go from the warning until the tug ends
  const ev = run(s, R, (x) => ({ hold: !(x.warned || x.tugging), press: false }), (x) => x.phase === PH.LANDED)
  assert.ok(ev & EV.LANDED)
  assert.equal(ev & (EV.SNAP | EV.ESCAPE), 0)
  assert.equal(s.kind, KIND.GIFT)
  assert.equal(s.quality, 2, 'never in the red: perfect')
  assert.equal(s.firstEver, false)
  nextCast(s, R)
  assert.equal(s.phase, PH.DROP)
})

test('a drop shorter than the minimum does not set', () => {
  const R = rng(3)
  const s = createFish({}, R)
  let t = 0
  run(s, R, () => ({ hold: (t += DT) <= 0.1, press: false }), () => t > 1, 2)
  assert.equal(s.phase, PH.DROP, 'still waiting for a longer drop')
  assert.ok(s.line < TUNING.minSet)
})

test('striking early or late scares the fish off at the same depth; two misses turn the assists on', () => {
  const R = rng(5)
  const s = createFish({}, R)
  drop(s, R, 2.4)
  const depth = s.depth
  stepFish(s, false, true, DT, R)
  assert.ok(s.events & EV.EARLY)
  assert.equal(s.phase, PH.WAIT)
  assert.equal(s.depth, depth)
  assert.equal(s.assist, false)
  run(s, R, () => ({ hold: false, press: false }), (x) => x.phase === PH.BITE)
  const ev = run(s, R, () => ({ hold: false, press: false }), (x) => x.phase === PH.WAIT)
  assert.ok(ev & EV.LATE)
  assert.equal(s.assist, true)
  assert.equal(s.fails, 2)
  // what they do: a longer strike window at the next bite, then a wider glint and a slower sink on the next cast
  run(s, R, () => ({ hold: false, press: false }), (x) => x.phase === PH.BITE)
  assert.equal(s.window, TUNING.strikeAssist)
  assert.ok(TUNING.strikeAssist > TUNING.strike)
  nextCast(s, R)
  assert.equal(s.phase, PH.DROP)
  assert.ok(Math.abs(s.bandHi - s.bandLo - TUNING.bandAssist) < 1e-9)
  assert.ok(TUNING.bandAssist > TUNING.band)
  const line0 = s.line
  stepFish(s, true, false, DT, R)
  assert.ok(Math.abs(s.line - line0 - TUNING.sinkAssist * DT) < 1e-9)
  assert.ok(TUNING.sinkAssist < TUNING.sink)
})

test('holding through the tugs snaps the line; never reeling lets the catch escape', () => {
  const R = rng(9)
  const s = createFish({ firstEver: true }, R)
  drop(s, R, 3)
  run(s, R, () => ({ hold: false, press: false }), (x) => x.phase === PH.BITE)
  stepFish(s, false, true, DT, R)
  assert.equal(s.phase, PH.REEL)
  // hold just as long as it takes the first tug to snap it (short of landing)
  const snap = run(s, R, () => ({ hold: true, press: false }), (x) => x.phase !== PH.REEL)
  assert.ok(snap & EV.SNAP, 'the line snapped')
  assert.equal(s.phase, PH.DROP)

  const s2 = createFish({ firstEver: true }, R)
  drop(s2, R, 3)
  run(s2, R, () => ({ hold: false, press: false }), (x) => x.phase === PH.BITE)
  stepFish(s2, false, true, DT, R)
  const esc = run(s2, R, () => ({ hold: false, press: false }), (x) => x.phase !== PH.REEL)
  assert.ok(esc & EV.ESCAPE)
  assert.equal(s2.phase, PH.WAIT)
})

for (const name of ['sloppy', 'average', 'sharp'] as const) {
  test(`balance: the ${name} bot meets its targets`, () => {
    const r = balance(name, 10000, 1)
    assert.deepEqual(BALANCE_TARGETS(name, r), [], JSON.stringify(r))
  })
}
