/**
 * The shared world clock (FEATURES.md §2.11): small corrections slew at 50 ms a second and never run the clock
 * backwards, large ones jump and are heard, the skew comes from the lowest round trip, and the dev `?wt=` modes.
 * Date and the timers are mocked, so every number is exact.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applySkew, onWorldClockJump, setWorldDev, startWorldClock, worldNow, worldSec, worldSkew, WORLD_EPOCH_MS } from '../../src/lib/worldTime.ts'

test('the world clock', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: Date.UTC(2026, 11, 8, 17) })
  const jumps: number[] = []
  onWorldClockJump((d) => jumps.push(d))
  const ahead = () => worldNow() - Date.now()
  /** Moves the mocked clock on and lets the awaiting code run. */
  const advance = async (ms: number) => {
    t.mock.timers.tick(ms)
    for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r))
  }

  await t.test('starts on the device clock', () => {
    assert.equal(ahead(), 0)
    assert.equal(worldSec(), (Date.now() - WORLD_EPOCH_MS) / 1000)
    assert.equal(new Date(WORLD_EPOCH_MS).toISOString(), '2026-12-01T00:00:00.000Z')
  })

  await t.test('a correction of 250 ms or less slews at 50 ms a second, never backwards, unheard', () => {
    applySkew(200)
    assert.equal(ahead(), 0, 'nothing applied at once')
    t.mock.timers.tick(1000)
    assert.equal(ahead(), 50)
    t.mock.timers.tick(3000)
    assert.equal(ahead(), 200)
    t.mock.timers.tick(1000)
    assert.equal(ahead(), 200, 'it holds at the target')
    applySkew(-40) // 240 ms back: the clock slows to 95% until it gets there
    let prev = worldNow()
    for (let i = 0; i < 60; i++) {
      t.mock.timers.tick(100)
      const now = worldNow()
      assert.ok(now > prev, 'the world clock never runs backwards')
      prev = now
    }
    assert.equal(ahead(), -40)
    assert.deepEqual(jumps, [])
  })

  await t.test('a correction over 250 ms jumps, and listeners hear the jump', () => {
    const before = worldNow()
    applySkew(5000)
    assert.deepEqual(jumps, [5040])
    assert.equal(worldNow() - before, 5040)
    applySkew(-1000)
    assert.deepEqual(jumps, [5040, -6000])
    assert.equal(ahead(), -1000)
  })

  await t.test('implausible samples are ignored', () => {
    applySkew(13 * 3600_000)
    applySkew(Number.NaN)
    applySkew(Number.POSITIVE_INFINITY)
    assert.equal(worldSkew().target, -1000)
    assert.equal(ahead(), -1000)
  })

  await t.test('the skew comes from the lowest round trip of three samples', async () => {
    // the server's clock runs 2000 ms ahead; slow replies answer early in their round trip, so only the fast one is right
    const plan = [
      { rtt: 400, at: 100 }, // reads 1900
      { rtt: 40, at: 20 }, // reads 2000
      { rtt: 300, at: 250 }, // reads 2100
    ]
    let n = 0
    const source = () => {
      const { rtt, at } = plan[n++]
      const t0 = Date.now()
      return new Promise<number>((resolve) => setTimeout(() => resolve(t0 + at + 2000), rtt))
    }
    jumps.length = 0
    startWorldClock(source)
    await advance(400)
    await advance(300) // the gap between samples
    await advance(40)
    await advance(300)
    await advance(300)
    assert.equal(n, 3)
    assert.equal(worldSkew().target, 2000)
    assert.deepEqual(jumps, [3000])
    assert.equal(ahead(), 2000)
  })

  await t.test('dev ?wt=: a seconds offset, an ISO instant that runs on, and freeze', () => {
    jumps.length = 0
    const before = worldNow()
    setWorldDev(60)
    assert.equal(worldNow() - before, 60_000)
    assert.deepEqual(jumps, [60_000])
    const iso = Date.parse('2026-12-24T18:00:00Z')
    setWorldDev('2026-12-24T18:00:00Z')
    assert.equal(worldNow(), iso)
    t.mock.timers.tick(1500)
    assert.equal(worldNow(), iso + 1500, 'an ISO instant runs on')
    jumps.length = 0
    applySkew(9000)
    assert.equal(worldNow(), iso + 1500, 'a measured skew does not move an anchored clock')
    assert.deepEqual(jumps, [], 'and is not heard')
    setWorldDev('2026-12-24T18:00:00Z', true)
    t.mock.timers.tick(5000)
    assert.equal(worldNow(), iso, 'freeze holds the instant')
    setWorldDev(null)
    assert.equal(ahead(), 9000, 'null returns to the real clock, with the measured skew')
  })
})
