/**
 * The obstacle sweep (build-ski change 11, physics.ts move()): skiing straight into something solid at speed is a
 * crash, and brushing along a wall or fence keeps you going along it. The caster here is a vertical wall with a
 * ball swept against it, giving what the game's rapier caster gives: the time of impact and the obstacle's normal,
 * facing the skier.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSki, stepSki, type Caster, type SkiInput } from '../../src/features/ski/physics.ts'
import { route, routePoint } from '../../src/features/ski/routes.ts'
import { surfaceHeight } from '../../src/features/ski/surface.ts'
import { SKI } from '../../src/features/ski/tuning.ts'

const R = SKI.hit.radius
const NONE: SkiInput = { steer: 0, throttle: 0, pop: false, crouch: false }

/** A wall through (wx, wz) whose face looks along (nx, nz) (unit, horizontal). */
function wall(wx: number, wz: number, nx: number, nz: number): Caster {
  return (x, _y, z, dx, _dy, dz, out) => {
    const dist = (x - wx) * nx + (z - wz) * nz // the ball centre's distance from the face
    const into = -(dx * nx + dz * nz) // how far this step carries it toward the face
    if (into <= 0) return false
    const toi = Math.max(0, (dist - R) / into)
    if (toi > 1) return false
    out.toi = toi
    out.nx = nx
    out.ny = 0
    out.nz = nz
    return true
  }
}

/** A spot on the Summit Run, with its fall line (downhill, unit) and the way across the slope. */
function spot() {
  const p = { x: 0, z: 0, yaw: 0 }
  routePoint(route('summit'), 150, p)
  const e = 0.5
  const gx = surfaceHeight(p.x + e, p.z) - surfaceHeight(p.x - e, p.z)
  const gz = surfaceHeight(p.x, p.z + e) - surfaceHeight(p.x, p.z - e)
  const l = Math.hypot(gx, gz)
  return { x: p.x, z: p.z, down: { x: -gx / l, z: -gz / l }, across: { x: -gz / l, z: gx / l } }
}
const yawOf = (fx: number, fz: number) => Math.atan2(-fx, -fz)

test('skiing straight into a wall at 12 m/s is a crash, and the skier stays on this side of it', () => {
  const p = spot()
  // the wall 3 m down the fall line, its face looking back up at the skier
  const wx = p.x + p.down.x * (3 + R), wz = p.z + p.down.z * (3 + R)
  const cast = wall(wx, wz, -p.down.x, -p.down.z)
  const s = createSki(p.x, p.z, yawOf(p.down.x, p.down.z), 12)
  let closest = Infinity
  for (let i = 0; i < 120; i++) {
    stepSki(s, NONE, 1 / 120, cast)
    closest = Math.min(closest, (s.x - wx) * -p.down.x + (s.z - wz) * -p.down.z)
  }
  assert.equal(s.crashes, 1, 'one crash')
  assert.ok(closest > R - 0.05, `the ball never went through the wall (closest ${closest.toFixed(3)} m)`)
})

test('skis pointed a little into a wall slide along it instead of sticking to it', () => {
  const p = spot()
  // the wall just below the skier; the skis point 20° into it, so their grip turns the skier back into it every step
  const wx = p.x + p.down.x * (R + 0.01), wz = p.z + p.down.z * (R + 0.01)
  const cast = wall(wx, wz, -p.down.x, -p.down.z)
  const a = 20 * (Math.PI / 180)
  const fx = p.across.x * Math.cos(a) + p.down.x * Math.sin(a), fz = p.across.z * Math.cos(a) + p.down.z * Math.sin(a)
  const s = createSki(p.x, p.z, yawOf(fx, fz), 10)
  let closest = Infinity
  for (let i = 0; i < 120; i++) {
    stepSki(s, NONE, 1 / 120, cast)
    closest = Math.min(closest, (s.x - wx) * -p.down.x + (s.z - wz) * -p.down.z)
  }
  const along = (s.x - p.x) * p.across.x + (s.z - p.z) * p.across.z
  assert.equal(s.crashes, 0, 'no crash')
  assert.ok(along > 6, `slid ${along.toFixed(1)} m along the wall in a second (from 10 m/s)`)
  assert.ok(closest > R - 0.05, `the ball never went through the wall (closest ${closest.toFixed(3)} m)`)
})
