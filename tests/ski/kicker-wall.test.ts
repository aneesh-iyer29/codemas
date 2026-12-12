/**
 * A park kicker's side too tall to step up is a wall to the skis (physics.ts' step rule): kickerFace gives its normal
 * from the kicker's own frame, and a skier glancing into it, on the snow, tumbling or in the air, slides on along it,
 * never stands still against it showing speed, never gets in over it and is never lifted onto the table by more than
 * SKI.step. No colliders for that: the rule alone (scripts/ski-sim.mjs runs the same entries with the sector's
 * colliders). And against colliders in the air (a stand-in caster for two walls): a skier driven into a corner still
 * falls along it to the snow, not held up there until its ghost lets it through.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSki, stepSki, type CastHit } from '../../src/features/ski/physics.ts'
import { surfaceHeight } from '../../src/features/ski/surface.ts'
import { SKI } from '../../src/features/ski/tuning.ts'
import { KICKER, kickerFace, kickerProfile, parkKickers, type ParkKicker } from '../../src/world/sectors/ski/kickers.ts'

const K = KICKER
/** World (x, z) of a kicker's local (u across, w along its line). */
const at = (k: ParkKicker, u: number, w: number): [number, number] => [k.x + u * k.c + w * k.s, k.z - u * k.s + w * k.c]

test("kickerFace: a side's or an end's outward normal from the kicker's frame, the face crossed last at a corner", () => {
  const f = { nx: 0, nz: 0 }
  const face = (k: ParkKicker, u0: number, w0: number, u1: number, w1: number) => {
    const [x0, z0] = at(k, u0, w0), [x1, z1] = at(k, u1, w1)
    return kickerFace(x0, z0, x1, z1, f) ? [f.nx, f.nz] : null
  }
  const near = (got: number[] | null, want: number[], what: string) => {
    assert.ok(got, `${what}: no face`)
    assert.ok(Math.hypot(got[0] - want[0], got[1] - want[1]) < 1e-12, `${what}: (${got[0]}, ${got[1]}), want (${want[0]}, ${want[1]})`)
  }
  for (const [n, k] of parkKickers().entries()) {
    // local u runs along the world's (c, −s), w along (s, c)
    const U = [k.c, -k.s], W = [k.s, k.c]
    for (const w of [-7.5, -5, -2, 0, 3, 7.5])
      for (const d of [1, -1]) near(face(k, d * (K.half + 0.4), w, d * (K.half - 0.1), w + 0.05), [d * U[0], d * U[1]], `kicker ${n + 1}, the ${d > 0 ? '+' : '−'}u side at w ${w}`)
    for (const u of [-2.5, 0, 2.5]) {
      near(face(k, u, K.end + 0.3, u + 0.05, K.end - 0.1), W, `kicker ${n + 1}, its far end at u ${u}`)
      near(face(k, u, K.start - 0.3, u - 0.05, K.start + 0.1), [-W[0], -W[1]], `kicker ${n + 1}, its near end at u ${u}`)
    }
    // a corner: the side is crossed at 3/4 of the way, the end at 1/6, so it came in by the side; and the other way round
    near(face(k, K.half + 0.3, K.end + 0.1, K.half - 0.1, K.end - 0.5), U, `kicker ${n + 1}, in at a corner by its side`)
    near(face(k, K.half + 0.1, K.end + 0.3, K.half - 0.5, K.end - 0.1), W, `kicker ${n + 1}, in at a corner by its end`)
    // already on it, ending off it, or nowhere near it: no face
    assert.equal(face(k, 0, 0, 0.1, 0.1), null, 'moving on the table')
    assert.equal(face(k, K.half - 0.1, 0, K.half + 0.3, 0), null, 'leaving by a side')
    assert.equal(face(k, K.half + 2, 0, K.half + 1, 0), null, 'beside it')
  }
})

test('a skier glancing into a kicker side slides on along it: never pinned, never in over it, never lifted past SKI.step', () => {
  const dt = 1 / 120
  let runs = 0, met = 0
  for (const [n, k] of parkKickers().entries())
    for (const d of [1, -1])
      for (let w = -6.5; w <= 7.5; w += 1) {
        // only where the side stands well over the snow beside it (its base is level, so uphill the ramp is partly buried)
        const [ox, oz] = at(k, d * (K.half + 0.3), w)
        if (k.y + kickerProfile(w) - surfaceHeight(ox, oz) < SKI.step + 0.1) continue
        for (const a of [15, 45])
          for (const along of [1, -1])
            for (const v of [6, 12, 16])
              for (const hop of v >= 12 ? [false, true] : [false]) {
                const what = `kicker ${n + 1}, the ${d > 0 ? '+' : '−'}u side at w ${w}, ${a}° ${along > 0 ? 'down' : 'up'} its line at ${v} m/s${hop ? ', hopping' : ''}`
                const ar = (a * Math.PI) / 180, du = -d * Math.sin(ar), dw = along * Math.cos(ar)
                const [x0, z0] = at(k, d * K.half - 3 * du, w - 3 * dw)
                const s = createSki(x0, z0, k.yaw + Math.PI + Math.atan2(du, dw), v)
                const inp = { steer: 0, throttle: 0, pop: hop, crouch: false }
                let pu = d * K.half - 3 * du, py = s.y, run = 0, pin = 0, hit = false
                for (let i = 0; i < 360; i++) {
                  const px = s.x, pz = s.z, vy0 = s.vy
                  s.ev = 0
                  stepSki(s, inp, dt)
                  inp.pop = false
                  const dx = s.x - k.x, dz = s.z - k.z
                  const u = dx * k.c - dz * k.s, lw = dx * k.s + dz * k.c
                  const climb = Math.max(0, vy0, s.vy) * dt
                  if (Math.abs(pu) > K.half && Math.abs(u) <= K.half && lw >= K.start && lw <= K.end)
                    assert.ok(k.y + kickerProfile(lw) - py <= SKI.step + climb, `${what}: in over a ${(k.y + kickerProfile(lw) - py).toFixed(2)} m wall at #${i}`)
                  assert.ok(s.y - py - climb <= SKI.step + 1e-9, `${what}: lifted ${(s.y - py).toFixed(2)} m at #${i}`)
                  if (Math.hypot(s.x - px, s.y - py, s.z - pz) < 1e-3 && s.speed > 0.3) pin = Math.max(pin, ++run)
                  else run = 0
                  if (s.ev) hit = true
                  pu = u
                  py = s.y
                }
                assert.ok(pin <= 4, `${what}: still for ${pin} substeps, showing speed`)
                runs++
                if (hit) met++
              }
      }
  assert.ok(runs > 300 && met > runs / 4, `${runs} runs, ${met} met a side`)
})

test("an airborne skier driven into a wall's inside corner falls along it to the snow, never held up or ghosted through", () => {
  const dt = 1 / 120
  // a level spot by the lodge
  let x0 = 0, z0 = 0
  for (let x = 300; x <= 340 && !x0; x += 2)
    for (let z = -12; z <= 12 && !x0; z += 2) {
      const e = 0.5
      if (Math.abs(surfaceHeight(x + e, z) - surfaceHeight(x - e, z)) + Math.abs(surfaceHeight(x, z + e) - surfaceHeight(x, z - e)) < 2e-3) [x0, z0] = [x, z]
    }
  assert.ok(x0, 'a level spot')
  const h0 = surfaceHeight(x0, z0)
  // two walls meeting at (x0 + 2, z0 − 2): x ≤ X0 and z ≥ Z0 are open, the hip ball (SKI.hit.radius) can't cross them
  const X0 = x0 + 2, Z0 = z0 - 2, r = SKI.hit.radius
  const cast = (x: number, _y: number, z: number, dx: number, _dy: number, dz: number, out: CastHit) => {
    let toi = Infinity
    if (dx > 0) {
      const t = Math.max(0, (X0 - (x + r)) / dx)
      if (t <= 1 && t < toi) [toi, out.nx, out.ny, out.nz] = [t, -1, 0, 0]
    }
    if (dz < 0) {
      const t = Math.max(0, (z - r - Z0) / -dz)
      if (t <= 1 && t < toi) [toi, out.nx, out.ny, out.nz] = [t, 0, 0, 1]
    }
    if (toi > 1) return false
    out.toi = toi
    return true
  }
  for (const v of [6, 9, 12]) {
    // flying into the corner from 3 m up, heading between the walls (yaw: facing (1, 0, −1)), no vertical speed
    const s = createSki(x0, z0, -Math.PI / 4, v)
    s.y = h0 + 3
    s.vy = 0
    s.grounded = false
    const inp = { steer: 0, throttle: 0, pop: false, crouch: false }
    let met = false, t = 0
    for (; t < 240 && !s.grounded; t++) {
      const y = s.y, vy = s.vy
      s.ev = 0
      stepSki(s, inp, dt, cast)
      if (s.ev) met = true
      assert.equal(s.ghost, 0, `${v} m/s: ghosted at #${t}, ${(s.y - h0).toFixed(2)} m up`)
      assert.ok(s.x + r <= X0 + 1e-6 && s.z - r >= Z0 - 1e-6, `${v} m/s: through a wall at #${t}`)
      // against the walls it still falls (F5: the move's vertical part is kept), at least half of what vy carries
      if (!s.grounded && vy < -0.5) assert.ok(s.y - y <= 0.5 * vy * dt, `${v} m/s: held up at ${(s.y - h0).toFixed(3)} m at #${t}: fell ${(y - s.y).toFixed(4)} m of ${(-vy * dt).toFixed(4)}`)
    }
    assert.ok(met, `${v} m/s: met the walls`)
    assert.ok(s.grounded, `${v} m/s: still in the air after ${t} substeps`)
  }
})
