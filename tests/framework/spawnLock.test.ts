/**
 * The pre-launch spawn lock (spawnLock.ts): which builds lock, and when the plaza opens, by whose clock.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LAUNCH, SPAWN } from '../../src/lib/config.ts'
import { insideSpawnPlaza, lockedAt, lockFlag, SPAWN_PLAZA, WAIT_MS, type LockClock } from '../../src/lib/spawnLock.ts'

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
  assert.deepEqual(SPAWN_PLAZA, { x: SPAWN.x, z: SPAWN.z - 12, r: 34 })
  assert.equal(insideSpawnPlaza(SPAWN.x, SPAWN.z), true)
  assert.equal(insideSpawnPlaza(SPAWN_PLAZA.x + 33.9, SPAWN_PLAZA.z), true)
  assert.equal(insideSpawnPlaza(SPAWN_PLAZA.x, SPAWN_PLAZA.z - 34.5), false)
  assert.equal(insideSpawnPlaza(SPAWN_PLAZA.x, SPAWN_PLAZA.z - 34.5, 1), true)
})
