/**
 * The chairlift ride's places (ski.md §3.10, build-ski changes 14 and 15): the chair that comes for a waiting rider
 * scoops them up where they stand, carries them up the line facing the way it travels and sets them over the summit
 * deck; and the place every client works out for a remote rider (wait, sit, deck) from the shared clock alone.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LOAD_STAND, liftPeriod, nextChair, rideProgress, rideTime, riderPlace, seatPose, UNLOAD_DECK, UNLOAD_HEADING } from '../../src/world/sectors/ski/liftTiming.ts'

const out = [0, 0, 0, 0]
/** The avatar faces (−sin yaw, −cos yaw). */
const facing = (yaw: number) => [-Math.sin(yaw), -Math.cos(yaw)]

test('the next chair scoops a waiting rider up where they stand and sets them over the summit deck', () => {
  const ride = rideTime()
  for (const T0 of [0, 31.7, 1234.5, 2.5e6 + 0.25]) {
    const { chair, wait } = nextChair(T0, 0.6)
    assert.ok(wait >= 0.6 && wait < 0.6 + 4, `wait ${wait.toFixed(2)} s`)
    const board = T0 + wait
    // progress wraps round the loop, so right at the line it reads 0 or just under its top (period / ride)
    const p = rideProgress(chair, board)
    assert.ok(p < 1e-3 || liftPeriod() / ride - p < 1e-3, `progress at boarding ${p}`)
    for (const slot of [0, 1]) {
      // the seat arrives under the rider's feet at the yellow line (no sideways hop), about 1.2 m over the platform
      seatPose(chair, slot, board, out)
      const dx = out[0] - LOAD_STAND.x, dz = out[2] - LOAD_STAND.z(slot)
      assert.ok(Math.hypot(dx, dz) < 0.15, `slot ${slot}: seat ${out[0].toFixed(2)}, ${out[2].toFixed(2)} vs stand ${LOAD_STAND.x}, ${LOAD_STAND.z(slot).toFixed(2)}`)
      const lift = out[1] - LOAD_STAND.y
      assert.ok(lift > 0.8 && lift < 1.5, `seat ${lift.toFixed(2)} m over the platform`)
      // seated facing up the line (+x)
      const yaw = riderPlace(chair, slot, board + 0.01, out) === 'sit' ? out[3] : NaN
      const [fx, fz] = facing(yaw)
      assert.ok(fx > 0.99 && Math.abs(fz) < 0.1, `facing ${fx.toFixed(2)}, ${fz.toFixed(2)}`)
      // and at the top, over the deck
      seatPose(chair, slot, board + ride, out)
      const d = UNLOAD_DECK.world()
      assert.ok(out[0] > d.x0 && out[0] < d.x1 && out[2] > d.z0 && out[2] < d.z1, `unload seat ${out[0].toFixed(2)}, ${out[2].toFixed(2)} not over the deck`)
      assert.ok(out[1] - d.top > 0.2 && out[1] - d.top < 1.6, `unload seat ${(out[1] - d.top).toFixed(2)} m over the deck`)
    }
  }
})

test('a remote rider waits at the line, sits for the ride, then stands on the deck for a few seconds', () => {
  const ride = rideTime()
  const T0 = 5000
  const { chair, wait } = nextChair(T0, 0.6)
  const board = T0 + wait
  assert.equal(riderPlace(chair, 0, board - 0.3, out), 'wait')
  assert.deepEqual([out[0], out[1], out[2]], [LOAD_STAND.x, LOAD_STAND.y, LOAD_STAND.z(0)])
  for (const f of [0.001, 0.25, 0.5, 0.999]) assert.equal(riderPlace(chair, 1, board + f * ride, out), 'sit')
  assert.equal(riderPlace(chair, 1, board + ride + 3, out), 'deck')
  const d = UNLOAD_DECK.world()
  assert.equal(out[1], d.top)
  const [fx, fz] = facing(out[3])
  const hl = Math.hypot(UNLOAD_HEADING.x, UNLOAD_HEADING.z)
  assert.ok(Math.abs(fx - UNLOAD_HEADING.x / hl) < 1e-6 && Math.abs(fz - UNLOAD_HEADING.z / hl) < 1e-6, `deck facing ${fx.toFixed(3)}, ${fz.toFixed(3)}`)
  assert.equal(riderPlace(chair, 1, board + ride + 7, out), 'wait')
  // two seats a chair: side by side, 0.72 m apart, the same height
  const a = [0, 0, 0, 0], b = [0, 0, 0, 0]
  seatPose(chair, 0, board + 10, a)
  seatPose(chair, 1, board + 10, b)
  assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[2] - b[2]) - 0.72) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-9)
})
