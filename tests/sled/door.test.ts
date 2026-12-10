/**
 * The house door's rules (src/features/sled/door.ts, state.ts): the latch never closes on anyone and never holds
 * anyone in, the swing's ease and its step (nobody walks through a door still drawn shut), the knock prompt's distance
 * from the hiding spots behind the wall, the arrival toast across noon, and "no hard locks" (three failed loads of
 * the ride open the door for the day). build-sled.md verification 6 and item 18; sled.md §3.8 and §3.9.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrivalToast, CLEAR_ANGLE, doorState, KNOCK, nextShut, OPEN_ANGLE, OPEN_WAIT, panelEase, stepDoor, SWING_S } from '../../src/features/sled/door'
import { changeDay, doorOpenSince, doorOpenToday, failOpenToday, noteLoad, today } from '../../src/features/sled/state'
import { setNow } from '../../src/lib/clock'
import { releaseAt } from '../../src/lib/config'
import { HOUSE, HOUSE_SPOTS } from '../../src/world/sectors/mill/house'
import { DOOR } from '../../src/world/sectors/mill/anchors'

test('the latch opens at once, wherever the player is', () => {
  for (const [x, z] of [[0, 6.4], [0, 0], [6, 21.5], [0, 30]]) assert.equal(nextShut(true, true, x, z), false)
})

test('once shut it stays shut while the door is closed for the player and they are outside', () => {
  for (const [x, z, where] of [[0, 6.4, 'pressed against the door'], [0.6, 6.45, 'against the door, off centre'], [0, 7.3, 'on the porch'], [6, 21.5, 'at the red sled']] as [number, number, string][])
    assert.equal(nextShut(true, false, x, z), true, where)
})

test('never held in: anyone in the room or the doorway gets the door open, whatever the record', () => {
  for (const [x, z, where] of [[0, 0, 'in the room'], [0, 5.85, 'in the doorway'], [-3.9, -4.6, 'in a far corner'], [0, 5.3, 'just inside']] as [number, number, string][]) {
    assert.equal(nextShut(true, false, x, z), false, where)
    assert.equal(nextShut(true, false, x, z, true), false, `${where}, as the door appears`)
  }
})

test('it never shuts on someone in the room, in its 0.5 m margin, or within 4 m of the doorway', () => {
  const cases: [number, number, string][] = [
    [0, 0, 'in the room'],
    [0, 5.9, 'in the doorway'],
    [0, 6.5, 'on the porch'],
    [0, DOOR.z + 3.9, '3.9 m out'],
    [2.5, 8.5, 'at the porch steps, off to one side'],
    [4.6, 0, 'against the side wall, inside the 0.5 m margin'],
  ]
  for (const [x, z, where] of cases) assert.equal(nextShut(false, false, x, z), false, where)
})

test('it shuts once the player is well away and outside', () => {
  const cases: [number, number, string][] = [
    [0, DOOR.z + 4.1, '4.1 m out'],
    [6, 21.5, 'at the red sled'],
    [4.8, 0, 'beside the side wall, past the margin'],
    [0, -12, 'behind the house'],
  ]
  for (const [x, z, where] of cases) assert.equal(nextShut(false, false, x, z), true, where)
})

test('when the door first appears it starts shut unless the player is in the room or the doorway itself', () => {
  for (const [x, z, where] of [[0, 7.6, 'on the porch, 1.6 m out'], [0, 6.7, 'at the door, 0.7 m out'], [6, 21.5, 'at the red sled']] as [number, number, string][])
    assert.equal(nextShut(false, false, x, z, true), true, where)
  for (const [x, z, where] of [[0, 0, 'in the room'], [0, 5.85, 'in the doorway'], [0.5, 6.4, 'against the door'], [0, 5.3, 'just inside']] as [number, number, string][])
    assert.equal(nextShut(false, false, x, z, true), false, where)
  // and an open record still opens it
  assert.equal(nextShut(false, true, 0, 7.6, true), false)
})

test('the swing: 100°, on an ease from 0 to 1 that moves most of the way early', () => {
  assert.ok(Math.abs(OPEN_ANGLE - (100 * Math.PI) / 180) < 1e-9)
  assert.equal(panelEase(0), 0)
  assert.equal(panelEase(1), 1)
  let prev = 0
  for (let i = 1; i <= 100; i++) {
    const y = panelEase(i / 100)
    assert.ok(y >= prev - 1e-9, `monotone at ${i / 100}`)
    assert.ok(y <= 1 + 1e-9)
    prev = y
  }
  assert.ok(panelEase(0.25) > 0.6, `front-loaded: ${panelEase(0.25)}`)
})

test('the knock prompt keeps more than its radius + 1 m from every hiding spot in the house', () => {
  for (const [id, p] of Object.entries(HOUSE_SPOTS)) {
    const d = Math.hypot(HOUSE.x + p[0] - KNOCK.x, p[1] - KNOCK.y, HOUSE.z + p[2] - KNOCK.z)
    assert.ok(d > KNOCK.radius + 1, `${id}: ${d.toFixed(2)} m`)
  }
})

test('no hard locks: three failed loads in a row open the door for the day; a load that works clears the count', async () => {
  assert.equal(doorOpenToday(), false)
  noteLoad(false)
  noteLoad(false)
  noteLoad(true)
  noteLoad(false)
  noteLoad(false)
  assert.equal(failOpenToday(), false)
  const err = console.error
  const logged: unknown[] = []
  console.error = (...a: unknown[]) => void logged.push(a)
  try {
    noteLoad(false)
  } finally {
    console.error = err
  }
  assert.equal(failOpenToday(), true)
  assert.equal(doorOpenToday(), true)
  assert.equal(logged.length, 1)
  noteLoad(true)
  assert.equal(doorOpenToday(), false)
  // arriving opens it too
  changeDay((d) => void (d.arrived = true))
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(doorOpenToday(), true)
})

// ---- the step: the latch and the swing, frame by frame ------------------------------------------------------------

const FRAME = 1 / 60
/** Steps the door until `until` s, checking the doorway is blocked whenever the drawn leaves are under CLEAR_ANGLE. */
function run(S: ReturnType<typeof doorState>, until: number, latch: (shut: boolean) => boolean, opts: { riding?: boolean; veiled?: boolean } = {}) {
  const trace: { t: number; ang: number; blocked: boolean; changed: boolean }[] = []
  for (let t = FRAME; t <= until + 1e-9; t += FRAME) {
    const was = S.blocked
    const changed = stepDoor(S, FRAME, opts.riding ?? false, latch, opts.veiled ?? false)
    assert.equal(changed, S.blocked !== was, 'it reports a change of colliders exactly when there is one')
    if (!S.shut && S.ang < CLEAR_ANGLE) assert.equal(S.blocked, true, `blocked at ${S.ang.toFixed(2)} rad (t ${t.toFixed(3)})`)
    trace.push({ t, ang: S.ang, blocked: S.blocked, changed })
  }
  return trace
}

test("the glide's own end: the leaves swing at once, and the doorway stays blocked until they pass 60°", () => {
  const S = doorState(true)
  S.acc = 9 // the latch's clock ran on through the ride, so it looks on the first frame after the hand-back
  const trace = run(S, 1.5, () => false)
  assert.ok(trace[0].ang > 0, 'the swing starts on the first frame')
  const clear = trace.find((f) => !f.blocked)
  assert.ok(clear && clear.t < 0.3, `the open colliders go in by 0.3 s (at ${clear?.t.toFixed(3)} s)`)
  assert.ok(clear.ang >= CLEAR_ANGLE)
  assert.equal(trace.filter((f) => f.changed).length, 1)
  assert.ok(Math.abs(S.ang - OPEN_ANGLE) < 1e-9 && S.t === -1, 'fully open and still after the swing')
})

test("behind the ride's veil the leaves wait for it to lift, still blocked", () => {
  const S = doorState(true)
  S.acc = 9
  const trace = run(S, 1.8, () => false, { veiled: true })
  for (const f of trace) if (f.t < OPEN_WAIT - FRAME) assert.equal(f.ang, 0, `still shut at ${f.t.toFixed(3)} s`)
  const clear = trace.find((f) => !f.blocked)
  assert.ok(clear && clear.t > OPEN_WAIT && clear.t < OPEN_WAIT + 0.3, `${clear?.t.toFixed(3)} s`)
})

test('a ride holds the latch as it was', () => {
  const S = doorState(true)
  let asked = 0
  run(S, 2, () => (asked++, false), { riding: true })
  assert.equal(asked, 0)
  assert.equal(S.shut, true)
  assert.equal(S.blocked, true)
  assert.equal(S.ang, 0)
})

test('closing puts the shut collider back at once while the leaves swing to', () => {
  const S = doorState(false)
  assert.equal(S.blocked, false)
  S.acc = 9
  const trace = run(S, SWING_S + 0.2, () => true)
  assert.equal(trace[0].blocked, true)
  assert.ok(trace[0].ang < OPEN_ANGLE && trace[0].ang > 0, 'the leaves begin to swing to')
  assert.equal(S.ang, 0)
})

test('the latch is asked four times a second', () => {
  const S = doorState(true)
  let asked = 0
  run(S, 1, () => (asked++, true))
  assert.ok(asked >= 3 && asked <= 4, `${asked}`)
})

// ---- the arrival toast across noon --------------------------------------------------------------------------------

test("a finish in the last seconds before noon: the new day's door is shut, and the toast says so", async () => {
  const n = 3
  try {
    setNow(new Date(releaseAt(n + 1).getTime() - 2000))
    const arrivedOn = today()
    assert.equal(arrivedOn, n)
    changeDay((d) => void (d.arrived = true))
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(doorOpenSince(arrivedOn), true, 'open while the day lasts')
    assert.equal(arrivalToast(doorOpenSince(arrivedOn), 'Down in 0:52.8, your best today.', 'Down in 0:52.8.').title, 'The door is open')
    // the glide ends after noon
    setNow(new Date(releaseAt(n + 1).getTime() + 4000))
    assert.equal(today(), n + 1)
    assert.equal(doorOpenSince(arrivedOn), false)
    const t = arrivalToast(doorOpenSince(arrivedOn), 'Down in 0:52.8, your best today.', 'Down in 0:52.8.')
    assert.equal(t.title, 'A new day began on your way down')
    assert.equal(t.body, 'Ride the red sled again to open the door for today. Down in 0:52.8.')
  } finally {
    setNow(new Date())
  }
})
