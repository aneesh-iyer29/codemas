/**
 * The chairlift ride's places (ski.md §3.10, build-ski changes 14 and 15): the chair that comes for a waiting rider
 * scoops them up where they stand, carries them up the line facing the way it travels and sets them over the summit
 * deck; and the place every client works out for a remote rider (wait, sit, deck) from the shared clock alone. No
 * chair passes through a rider waiting beside the line or standing on the deck (the review of 2026-12-10).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHAIR_LIFT, chairPose, DECK_STAND, LIFT_TIMING, LOAD_ASIDE, LOAD_STAND, liftPeriod, nextChair, rideProgress, rideTime, riderPlace, seatPose, UNLOAD_DECK, UNLOAD_HEADING, waitStand } from '../../src/world/sectors/ski/liftTiming.ts'
import { chairParts } from '../../src/world/sectors/ski/structures.ts'

const out = [0, 0, 0, 0]
/** The avatar faces (−sin yaw, −cos yaw). */
const facing = (yaw: number) => [-Math.sin(yaw), -Math.cos(yaw)]
/**
 * How far (x, z) is from the plan footprint of the chair whose grip pose is in g (chairParts: ±0.75 m across to the
 * armrests' outsides, from 0.15 m behind the grip to the footrest 1.0 m ahead).
 */
function fromChair(g: number[], x: number, z: number) {
  const dx = x - g[0], dz = z - g[2], c = Math.cos(g[3]), s = Math.sin(g[3])
  const lx = dx * c - dz * s, lz = dx * s + dz * c
  return Math.hypot(Math.max(0, Math.abs(lx) - 0.75), Math.max(0, -0.15 - lz, lz - 1.0))
}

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

test("a rider's hips sit on the seat's top as the chair is drawn, to a centimetre", () => {
  const seat = chairParts().find((p) => p.scale?.[0] === 1.42 && p.scale?.[1] === 0.1)
  assert.ok(seat?.pos && seat.scale, 'the seat in chairParts')
  const top = seat.pos[1] + seat.scale[1] / 2
  assert.ok(Math.abs(top - LIFT_TIMING.seatY) < 1e-9, `seat top ${top} in the chair's frame vs seatY ${LIFT_TIMING.seatY}`)
  const g = [0, 0, 0, 0]
  for (const T of [0, 17.3, 1234.5]) {
    for (const c of [0, 13]) {
      chairPose(c, T, g)
      for (const slot of [0, 1]) {
        seatPose(c, slot, T, out)
        const off = out[1] - (g[1] + CHAIR_LIFT + top)
        assert.ok(Math.abs(off) < 0.01, `chair ${c} seat ${slot}: hips ${(off * 100).toFixed(1)} cm off the seat`)
      }
    }
  }
})

test('a waiting rider stands beside the line while the chair ahead goes by, then steps onto the seat\'s spot', () => {
  const g = [0, 0, 0, 0], w = [0, 0, 0, 0]
  for (const T0 of [0, 31.7, 77.77, 1234.5, 2.5e6 + 0.25]) {
    const { chair, wait } = nextChair(T0, 0.6)
    const board = T0 + wait
    const ahead = (chair + 1) % LIFT_TIMING.count
    for (const slot of [0, 1]) {
      // from the longest wait there can be (lead 0.6 plus a chair's spacing) to boarding
      let near = Infinity
      for (let t = board - 4.4; t <= board; t += 0.005) {
        waitStand(slot, board - t, w)
        chairPose(ahead, t, g)
        near = Math.min(near, fromChair(g, w[0], w[2]))
      }
      // the rider's arms hang about 0.2 m out from their middle
      assert.ok(near > 0.2, `T0 ${T0} seat ${slot}: the chair ahead comes ${near.toFixed(2)} m from the rider's middle`)
      // a remote rider waits where the rider does
      assert.equal(riderPlace(chair, slot, board - 3, out), 'wait')
      waitStand(slot, 3, w)
      assert.deepEqual(out, w)
    }
  }
  for (const slot of [0, 1]) {
    waitStand(slot, 4, out)
    assert.equal(out[2], LOAD_ASIDE.z[slot])
    waitStand(slot, 0, out)
    assert.deepEqual([out[0], out[1], out[2]], [LOAD_STAND.x, LOAD_STAND.y, LOAD_STAND.z(slot)])
  }
})

test("a rider arriving at the top standing still stands on the deck, out of the chairs' sweep", () => {
  const d = UNLOAD_DECK.world()
  const g = [0, 0, 0, 0]
  for (const slot of [0, 1]) {
    const x = DECK_STAND.x(slot), z = DECK_STAND.z
    assert.ok(x > d.x0 + 0.3 && x < d.x1 - 0.3 && z > d.z0 + 0.3 && z < d.z1 - 0.3, `seat ${slot}: (${x}, ${z}) not on the deck`)
    // every chair runs the same loop: one chair all the way round
    let near = Infinity
    for (let t = 0; t < liftPeriod(); t += 0.01) {
      chairPose(0, t, g)
      near = Math.min(near, fromChair(g, x, z))
    }
    assert.ok(near > 0.3, `seat ${slot}: a chair comes ${near.toFixed(2)} m from the rider's middle`)
  }
  assert.ok(Math.abs(DECK_STAND.x(0) - DECK_STAND.x(1)) > 0.6, 'the two riders side by side')
})
