/**
 * The house door's rules (src/features/sled/door.ts, state.ts): the latch never closes on anyone, the swing's ease,
 * the knock prompt's distance from the hiding spots behind the wall, and "no hard locks" (three failed loads of the
 * ride open the door for the day). build-sled.md verification 6 and item 18; sled.md §3.9.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { KNOCK, nextShut, OPEN_ANGLE, panelEase } from '../../src/features/sled/door'
import { changeDay, doorOpenToday, failOpenToday, noteLoad } from '../../src/features/sled/state'
import { HOUSE, HOUSE_SPOTS } from '../../src/world/sectors/mill/house'
import { DOOR } from '../../src/world/sectors/mill/anchors'

test('the latch opens at once, wherever the player is', () => {
  for (const [x, z] of [[0, 6.4], [0, 0], [6, 21.5], [0, 30]]) assert.equal(nextShut(true, true, x, z), false)
})

test('once shut it stays shut while the door is closed for the player', () => {
  assert.equal(nextShut(true, false, 0, 6.4), true)
  assert.equal(nextShut(true, false, 0, 0), true)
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
