/**
 * The pre-launch spawn lock (spawnLock.ts): which builds lock, and when the plaza opens, by whose clock.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LAUNCH, SPAWN } from '../../src/lib/config.ts'
import { insideSpawnPlaza, lockedAt, lockFlag, SPAWN_PLAZA, standsInsidePlaza, WAIT_MS, type LockClock } from '../../src/lib/spawnLock.ts'

const L = LAUNCH.getTime()
const DAY = 86_400_000
const local: LockClock = { measuring: false, startedMono: 0, base: null }
const waiting: LockClock = { measuring: true, startedMono: 1_000, base: null }
const answered = (server: number, mono: number): LockClock => ({ measuring: true, startedMono: 0, base: { server, mono } })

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

test('before the server answers the gate stays shut for WAIT_MS, then goes by the device clock', () => {
  assert.equal(lockedAt(true, waiting, L - 1, 1_000), true)
  assert.equal(lockedAt(true, waiting, L - 1, 1_000 + WAIT_MS * 10), true) // device before launch: shut regardless
  assert.equal(lockedAt(true, waiting, L + DAY, 1_000), true) // device after launch: shut while waiting...
  assert.equal(lockedAt(true, waiting, L + DAY, 1_000 + WAIT_MS - 1), true)
  assert.equal(lockedAt(true, waiting, L + DAY, 1_000 + WAIT_MS), false) // ...then the device clock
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
