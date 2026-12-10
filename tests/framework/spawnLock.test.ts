/**
 * The pre-launch spawn lock (spawnLock.ts): which builds lock, when the plaza opens and by whose clock, and how that
 * clock is read.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LAUNCH, SPAWN } from '../../src/lib/config.ts'
import {
  baseGood,
  baseStale,
  insideSpawnPlaza,
  lockedAt,
  lockFlag,
  nextReadingIn,
  readingBase,
  SPAWN_PLAZA,
  standsInsidePlaza,
  WAIT_MS,
  type LockClock,
} from '../../src/lib/spawnLock.ts'

const L = LAUNCH.getTime()
const DAY = 86_400_000
const local: LockClock = { measuring: false, startedMono: 0, base: null, opened: false }
const waiting: LockClock = { measuring: true, startedMono: 1_000, base: null, opened: false }
const answered = (server: number, mono: number, wall = mono): LockClock => ({
  measuring: true,
  startedMono: 0,
  base: { server, mono, wall },
  opened: false,
})

/** A second copy of the module, loaded with ?lock in the page's address so that it locks. */
async function lockedCopy(tag: string) {
  const g = globalThis as { location?: { search: string } }
  const had = 'location' in g
  const old = g.location
  g.location = { search: '?lock' }
  try {
    return await import(`../../src/lib/spawnLock.ts?copy=${tag}`)
  } finally {
    if (had) g.location = old
    else delete g.location
  }
}

const flush = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r))
}

test('the real site locks by default; the demo, dev and a test build with VITE_LOCK_SPAWN=0 do not', () => {
  assert.equal(lockFlag({ PROD: true }, ''), true)
  assert.equal(lockFlag({ PROD: true, VITE_DEMO: '1' }, ''), false)
  assert.equal(lockFlag({ PROD: false }, ''), false)
  assert.equal(lockFlag({}, ''), false)
  assert.equal(lockFlag({ PROD: true, VITE_LOCK_SPAWN: '0' }, ''), false)
  assert.equal(lockFlag({ PROD: false, VITE_LOCK_SPAWN: '1' }, ''), true)
})

test('?lock previews the lock anywhere, and nothing in the URL turns it off', () => {
  assert.equal(lockFlag({ PROD: true, VITE_DEMO: '1' }, '?lock'), true)
  assert.equal(lockFlag({}, '?as=tester&lock=1'), true)
  for (const q of ['?lock=0', '?lock=false', '?unlock', '?nolock=1', '?VITE_LOCK_SPAWN=0'])
    assert.equal(lockFlag({ PROD: true }, q), true, q)
})

test('a build that does not lock never locks', () => {
  assert.equal(lockedAt(false, local, L - DAY, 0), false)
  assert.equal(lockedAt(false, answered(L - DAY, 0), L - DAY, 0), false)
})

test('without a server (local and demo backends) the client clock decides, opening exactly at launch', () => {
  assert.equal(lockedAt(true, local, L - 1, 0), true)
  assert.equal(lockedAt(true, local, L, 0), false)
  assert.equal(lockedAt(true, local, L + DAY, 0), false)
})

test("once the server has answered its clock decides, however far the computer's clock is set", () => {
  // the server says an hour before launch; the device claims a week later
  const c = answered(L - 3_600_000, 50_000)
  assert.equal(lockedAt(true, c, L + 7 * DAY, 50_000), true)
  // an hour on, by the page's monotonic clock, it opens, even with the device clock set back
  assert.equal(lockedAt(true, c, L - 30 * DAY, 50_000 + 3_600_000 - 1), true)
  assert.equal(lockedAt(true, c, L - 30 * DAY, 50_000 + 3_600_000), false)
  // and after launch a device clock set back doesn't shut it again
  assert.equal(lockedAt(true, answered(L + 60_000, 0), L - DAY, 0), false)
})

test("once the server's time has opened the plaza, a later reading can't shut it", () => {
  const reopened = { ...answered(L - 60_000, 0), opened: true }
  assert.equal(lockedAt(true, reopened, L - DAY, 0), false)
})

test('before the server answers the gate stays shut for WAIT_MS, then goes by the device clock', () => {
  assert.equal(lockedAt(true, waiting, L - 1, 1_000), true)
  assert.equal(lockedAt(true, waiting, L - 1, 1_000 + WAIT_MS * 10), true) // device before launch: shut regardless
  assert.equal(lockedAt(true, waiting, L + DAY, 1_000), true) // device after launch: shut while waiting...
  assert.equal(lockedAt(true, waiting, L + DAY, 1_000 + WAIT_MS - 1), true)
  assert.equal(lockedAt(true, waiting, L + DAY, 1_000 + WAIT_MS), false) // ...then the device clock
})

test('a reading goes stale when wall and monotonic time drift apart: a sleep, or a moved device clock', () => {
  const c = answered(L - DAY, 1_000, 5_000)
  assert.equal(baseStale(c, 5_000 + 60_000, 1_000 + 60_000), false) // a minute on both clocks
  assert.equal(baseStale(c, 5_000 + 3_600_000, 1_000 + 60_000), true) // an hour of wall time but a minute awake: a sleep
  assert.equal(baseStale(c, 5_000 - 30_000, 1_000 + 1_000), true) // the device clock set back
  assert.equal(baseStale(local, 0, 0), false)
})

test('a slow reading never replaces a good base, only a stale one or none, and one slept through is dropped', () => {
  // the server read its clock halfway through the round trip
  assert.deepEqual(readingBase(waiting, L - DAY, 1_000, 1_200, 1_000, 1_200), { server: L - DAY + 100, mono: 1_200, wall: 1_200, slow: false })
  // a 3 s round trip is slow: kept out while there's a good base, taken when there's none, at most 1 s in
  assert.equal(readingBase(answered(L - DAY, 1_000), L, 2_000, 5_000, 2_000, 5_000), null)
  assert.deepEqual(readingBase(waiting, L, 2_000, 5_000, 2_000, 5_000), { server: L + 1_000, mono: 5_000, wall: 5_000, slow: true })
  // ...or when the base is stale: the device slept an hour since it was read
  assert.deepEqual(readingBase(answered(L - DAY, 1_000), L, 2_000, 5_000, 3_602_000, 3_605_000), {
    server: L + 1_000,
    mono: 5_000,
    wall: 3_605_000,
    slow: true,
  })
  // a request the device slept through (an hour of wall time in 100 ms awake) can't be placed, nor a junk answer
  assert.equal(readingBase(waiting, L, 2_000, 2_100, 2_000, 3_602_100), null)
  assert.equal(readingBase(waiting, Number.NaN, 0, 100, 0, 100), null)
})

test('an answer held for 45 s puts the server at most 1 s ahead, not 22 s', () => {
  // sent 70 s before launch; the server read its clock 50 ms before the answer came back
  const b = readingBase(waiting, L - 25_050, 1_000, 46_000, 1_000, 46_000)
  assert.deepEqual(b, { server: L - 24_050, mono: 46_000, wall: 46_000, slow: true })
  assert.ok(b && b.server - (L - 25_000) <= 1_000)
})

test('a slow reading replaces a slow base only when it puts the server further ahead; a quick one always does', () => {
  const slowly: LockClock = { ...answered(0, 0), base: { server: L - 30_000, mono: 10_000, wall: 10_000, slow: true } }
  assert.equal(readingBase(slowly, L - 26_000, 12_000, 15_000, 12_000, 15_000), null) // just as far ahead
  assert.equal(readingBase(slowly, L - 27_000, 12_000, 15_000, 12_000, 15_000), null) // behind it
  assert.deepEqual(readingBase(slowly, L - 25_500, 12_000, 15_000, 12_000, 15_000), { server: L - 24_500, mono: 15_000, wall: 15_000, slow: true })
  assert.deepEqual(readingBase(slowly, L - 40_000, 14_000, 14_200, 14_000, 14_200), { server: L - 39_900, mono: 14_200, wall: 14_200, slow: false })
  // only a quick reading since the last sleep is a good one
  assert.equal(baseGood(answered(L, 1_000), 1_000, 1_000), true)
  assert.equal(baseGood(slowly, 10_000, 10_000), false)
  assert.equal(baseGood(answered(L, 1_000), 3_601_000, 1_000), false)
  assert.equal(baseGood(waiting, 0, 0), false)
})

test('readings come every minute before launch and every ten after, with quick retries after a failure', () => {
  assert.equal(nextReadingIn(0, false), 60_000)
  assert.equal(nextReadingIn(0, true), 600_000)
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((f) => nextReadingIn(f, false)), [3_000, 6_000, 12_000, 24_000, 48_000, 60_000])
  assert.equal(nextReadingIn(9, true), 600_000)
  // with no good reading (none yet, or a stale one) the gate may be on the wrong clock: retry every 3 s
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((f) => nextReadingIn(f, false, false)), [3_000, 3_000, 3_000, 3_000, 3_000, 3_000])
  assert.equal(nextReadingIn(9, true, false), 3_000)
  assert.equal(nextReadingIn(0, true, false), 600_000)
})

test("the plaza opens by the server's time and stays open, and serverNow carries that time forward", async () => {
  const m = await lockedCopy('latch')
  assert.equal(m.LOCK_SPAWN, true)
  const c = m.lockClockForTests as LockClock
  c.measuring = true
  c.base = { server: L - 60_000, mono: performance.now(), wall: Date.now() }
  assert.equal(m.spawnLocked(), true)
  assert.ok(Math.abs(m.serverNow() - (L - 60_000)) < 1_000)
  c.base = { server: L + 1_000, mono: performance.now(), wall: Date.now() }
  assert.equal(m.spawnLocked(), false)
  assert.equal(c.opened, true)
  // a late reading that puts the server's time back before launch doesn't shut it again, nor restart a countdown
  c.base = { server: L - 2_000, mono: performance.now(), wall: Date.now() }
  assert.equal(m.spawnLocked(), false)
  assert.ok(m.serverNow() >= L)
})

test("serverNow is the device's clock where the lock reads nothing", async () => {
  const m = await import('../../src/lib/spawnLock.ts')
  assert.equal(m.LOCK_SPAWN, false)
  assert.ok(Math.abs(m.serverNow() - Date.now()) < 1_000)
})

test("a sleep or a moved device clock makes the lock read the server's clock again at once", async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const m = await lockedCopy('stale')
  let calls = 0
  m.startSpawnLockClock(() => {
    calls++
    return Promise.resolve(L - DAY)
  })
  await flush()
  assert.equal(calls, 1)
  assert.equal(m.spawnLocked(), true)
  assert.equal(calls, 1) // nothing stale yet
  // an hour of wall time passes in no time awake: the device slept, so the reading is an hour behind
  t.mock.timers.setTime(1_000_000 + 3_600_000)
  assert.equal(m.spawnLocked(), true) // still shut on the old reading...
  assert.equal(calls, 2) // ...while it reads the server's clock again
  await flush()
  assert.equal((m.lockClockForTests as LockClock).base?.wall, 1_000_000 + 3_600_000)
  m.serverNow()
  m.spawnLocked()
  assert.equal(calls, 2) // and the new reading isn't stale
})

test('a failed or stuck reading is retried every 3 s until there is a reading, then readings come once a minute', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const m = await lockedCopy('retry')
  let calls = 0
  m.startSpawnLockClock(() => {
    calls++
    if (calls === 1) return Promise.reject(new Error('offline'))
    if (calls === 2) return new Promise<number>(() => {}) // never answers
    return Promise.resolve(L - DAY)
  })
  await flush()
  assert.equal(calls, 1)
  t.mock.timers.tick(2_999)
  await flush()
  assert.equal(calls, 1)
  t.mock.timers.tick(1)
  await flush()
  assert.equal(calls, 2) // retried 3 s after the failure
  t.mock.timers.tick(5_000) // the stuck reading is given up...
  await flush()
  t.mock.timers.tick(2_999)
  await flush()
  assert.equal(calls, 2)
  t.mock.timers.tick(1)
  await flush()
  assert.equal(calls, 3) // ...and with no reading yet the next try comes 3 s later, and answers
  assert.ok((m.lockClockForTests as LockClock).base)
  t.mock.timers.tick(59_999)
  await flush()
  assert.equal(calls, 3)
  t.mock.timers.tick(1)
  await flush()
  assert.equal(calls, 4) // then once a minute
})

/** Moves the page's clocks on together: the mocked timers and Date, and a stand-in for the monotonic clock. */
function clocks(t: { mock: { method: (o: object, k: string, f: () => number) => unknown; timers: { tick: (ms: number) => void } } }, at = 1_000) {
  const c = { mono: at }
  t.mock.method(performance, 'now', () => c.mono)
  return {
    c,
    pass: async (ms: number) => {
      c.mono += ms
      t.mock.timers.tick(ms)
      await flush()
    },
  }
}

test('an answer that comes after the 5 s timeout still sets the clock when there was no reading', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const { pass } = clocks(t)
  const m = await lockedCopy('late')
  const answers: ((v: number) => void)[] = []
  m.startSpawnLockClock(() => new Promise<number>((r) => answers.push(r)))
  await flush()
  assert.equal(answers.length, 1)
  await pass(5_000) // given up waiting for...
  await pass(2_000)
  answers[0](L - DAY) // ...it answers 7 s after it was sent
  await flush()
  const c = m.lockClockForTests as LockClock
  assert.equal(c.base?.server, L - DAY + 1_000) // slow: placed 1 s into its round trip, not halfway
  assert.equal(c.base?.slow, true)
  assert.equal(m.spawnLocked(), true)
  // a slow reading is only a bound, so quick retries go on, 3 s after it rather than after the timeout
  await pass(2_999)
  assert.equal(answers.length, 1)
  await pass(1)
  assert.equal(answers.length, 2)
  answers[1](L - DAY + 10_000) // answers at once, and replaces it
  await flush()
  assert.deepEqual([c.base?.server, c.base?.slow], [L - DAY + 10_000, false])
  // then once a minute
  await pass(59_999)
  assert.equal(answers.length, 2)
  await pass(1)
  assert.equal(answers.length, 3)
})

test('requests held by a dead uplink: the first answer, 44 s late, keeps the plaza shut until a quick reading', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const { pass } = clocks(t)
  const m = await lockedCopy('held')
  const answers: ((v: number) => void)[] = []
  m.startSpawnLockClock(() => new Promise<number>((r) => answers.push(r)))
  await flush()
  // 70 s before launch; every request is given up after 5 s and the next sent 3 s later: at 0, 8, 16, 24, 32, 40 s
  for (let s = 0; s < 44; s++) await pass(1_000)
  assert.equal(answers.length, 6)
  // the uplink comes back and the first request is answered, the server having read its clock at 43.95 s
  answers[0](L - 70_000 + 43_950)
  await flush()
  const c = m.lockClockForTests as LockClock
  assert.equal(c.base?.slow, true)
  assert.ok(c.base!.server - (L - 70_000 + 44_000) <= 1_000) // at most 1 s ahead of the server
  assert.equal(m.spawnLocked(), true)
  // the newest request is given up at 45 s and the next goes 3 s later: it's quick and replaces the slow base
  for (let s = 44; s < 48; s++) await pass(1_000)
  assert.equal(answers.length, 7)
  answers[6](L - 70_000 + 48_000)
  await flush()
  assert.equal(c.base?.slow, false)
  // so the plaza opens at launch, not before
  await pass(21_999)
  assert.equal(m.spawnLocked(), true)
  await pass(1)
  assert.equal(m.spawnLocked(), false)
})

test('a trigger while a reading is out is never lost', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const { pass } = clocks(t)
  const m = await lockedCopy('triggers')
  const g = globalThis as { window?: EventTarget; document?: EventTarget & { visibilityState: string } }
  g.window = new EventTarget()
  g.document = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  t.after(() => {
    delete g.window
    delete g.document
  })
  const out: { resolve: (v: number) => void; reject: (e: Error) => void }[] = []
  m.startSpawnLockClock(() => new Promise<number>((resolve, reject) => out.push({ resolve, reject })))
  await flush()
  assert.equal(out.length, 1)
  // the tab comes back while the first reading is out: that one is fresh, so wait for it...
  await pass(500)
  g.document.dispatchEvent(new Event('visibilitychange'))
  await flush()
  assert.equal(out.length, 1)
  // ...and when it fails, the next goes at once rather than 3 s later
  out[0].reject(new Error('offline'))
  await flush()
  assert.equal(out.length, 2)
  // a reading out for over 2 s is overtaken by the next trigger
  await pass(2_500)
  g.document.dispatchEvent(new Event('visibilitychange'))
  await flush()
  assert.equal(out.length, 3)
  // and the network coming back overtakes even a fresh one, which was likely sent offline; the new answer counts
  await pass(500)
  g.window.dispatchEvent(new Event('online'))
  await flush()
  assert.equal(out.length, 4)
  out[3].resolve(L - DAY)
  await flush()
  assert.equal((m.lockClockForTests as LockClock).base?.server, L - DAY)
})

test('after a sleep across launch, a slow answer replaces the stale reading and opens the plaza', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const { pass } = clocks(t)
  const m = await lockedCopy('sleep')
  const answers: ((v: number) => void)[] = []
  m.startSpawnLockClock(() => new Promise<number>((r) => answers.push(r)))
  await flush()
  answers[0](L - 600_000) // ten minutes before launch
  await flush()
  assert.equal(m.spawnLocked(), true)
  // the laptop sleeps an hour: wall time jumps, the monotonic clock doesn't
  t.mock.timers.setTime(1_000_000 + 3_600_000)
  assert.equal(m.spawnLocked(), true) // shut on the stale reading...
  assert.equal(answers.length, 2) // ...while it reads again
  // the network is slow after waking: the answer takes 6 s, past the timeout, and still counts
  await pass(6_000)
  answers[1](L + 3_000_000 + 3_000)
  await flush()
  assert.equal(m.spawnLocked(), false)
  assert.ok(m.serverNow() >= L)
})

test('the plaza is the circle Spawn.tsx fences: 34 m around a point 12 m in front of spawn', () => {
  assert.deepEqual(SPAWN_PLAZA, { x: SPAWN.x, z: SPAWN.z - 12, r: 34, inner: 32.5 })
  assert.equal(insideSpawnPlaza(SPAWN.x, SPAWN.z), true)
  assert.equal(insideSpawnPlaza(SPAWN_PLAZA.x + 33.9, SPAWN_PLAZA.z), true)
  assert.equal(insideSpawnPlaza(SPAWN_PLAZA.x, SPAWN_PLAZA.z - 34.5), false)
  assert.equal(insideSpawnPlaza(SPAWN_PLAZA.x, SPAWN_PLAZA.z - 34.5, 1), true)
})

test('a locked-plaza move lands only where a body fits inside the shut gate and the wall', () => {
  // Spawn.tsx's locked fence: a ring of 0.3 m half-thick walls on chords of the 34 m circle (about 3.2 m each), and the
  // gate's 0.3 m half-thick cuboid across the 10 m gap toward the tree. The player's capsule is 0.38 m in radius.
  const CAPSULE = 0.38
  const GATE_HALF = 5
  const gateInner = Math.sqrt(34 ** 2 - GATE_HALF ** 2) - 0.3
  const n = Math.round(((Math.PI * 2 - (2 * GATE_HALF) / 34) * 34) / 3.2)
  const wallInner = 34 * Math.cos((Math.PI * 2 - (2 * GATE_HALF) / 34) / n / 2) - 0.3
  assert.ok(SPAWN_PLAZA.inner + CAPSULE < gateInner, `inner ${SPAWN_PLAZA.inner} m clears the gate's face at ${gateInner.toFixed(2)} m`)
  assert.ok(SPAWN_PLAZA.inner + CAPSULE < wallInner, `inner ${SPAWN_PLAZA.inner} m clears the wall's face at ${wallInner.toFixed(2)} m`)
  assert.equal(standsInsidePlaza(SPAWN.x, SPAWN.z), true)
  assert.equal(standsInsidePlaza(SPAWN_PLAZA.x, SPAWN_PLAZA.z - 32.4), true)
  // just inside the fence's circle but in the shut gate, and just outside it: neither is a place to land
  assert.equal(standsInsidePlaza(SPAWN_PLAZA.x, SPAWN_PLAZA.z - 33.6), false)
  assert.equal(standsInsidePlaza(SPAWN_PLAZA.x - 24.3, SPAWN_PLAZA.z - 24.3), false)
})
