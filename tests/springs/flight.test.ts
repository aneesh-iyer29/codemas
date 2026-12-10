/**
 * The geyser's flight (src/features/springs/flight.ts, tuning.ts; springs.md §3.3–3.6, build-springs.md 1 and 5): the
 * closed curves against the design's numbers, the same flight at 30, 60 and 120 frames a second through the activity's
 * own Substepper, the glide's reach, fold, reopen, Land, the stopping distances, the touchdown bleed and the 75 s limit.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BLEED, blankFlight, FlightSim, PH, type FlightInput } from '../../src/features/springs/flight'
import { ascentApex, ascentY, GLIDE, glideReach, hopApex, hopHoldEnd, HOP, RIDE, rideHoldEnd } from '../../src/features/springs/tuning'

const within = (got: number, want: number, frac: number, what: string) =>
  assert.ok(Math.abs(got - want) <= Math.abs(want) * frac, `${what}: ${got.toFixed(3)} against ${want.toFixed(3)} (±${(frac * 100).toFixed(1)}%)`)

const input = (sx = 0, sz = 0, clear = Infinity): FlightInput => ({ sx, sz, sink: GLIDE.sink, clear })

function ride(sim: FlightSim, s = 1) {
  Object.assign(sim.f, blankFlight(), { ph: PH.ride, vs: RIDE.vs * s, t2: rideHoldEnd(s) })
}
function hop(sim: FlightSim) {
  Object.assign(sim.f, blankFlight(), { ph: PH.hop, vs: HOP.vs, t2: hopHoldEnd() })
}
/** A glide at rest at height y (the apex). */
function glide(sim: FlightSim, y: number) {
  Object.assign(sim.f, blankFlight(), { ph: PH.glide, y })
}
/** Runs whole frames of 1/fps s; `each` returns true to stop. Returns the frame time. */
function run(sim: FlightSim, fps: number, seconds: number, inp: (sim: FlightSim) => FlightInput, each: (t: number) => boolean | void) {
  const dt = 1 / fps
  let t = 0
  for (let k = 0; k < seconds * fps; k++) {
    sim.frame(dt, inp(sim))
    t += dt
    if (each(t)) break
  }
  return t
}

test("the closed forms match the design's apexes", () => {
  const full = ascentApex(1), late = ascentApex(0.85), h = hopApex()
  within(full.y, 32.9, 0.02, 'apex at s = 1')
  within(full.t, 2.48, 0.02, 'apex time at s = 1')
  within(late.y, 28.9, 0.02, 'apex at s = 0.85')
  within(late.t, 2.42, 0.02, 'apex time at s = 0.85')
  within(h.y, 11.9, 0.02, 'hop apex')
  within(h.t, 1.43, 0.02, 'hop apex time')
  // the ramp and the column: 0.25 s and 2.5 m, the top at 1.05 s
  within(ascentY(0.25), 2.5, 0.001, 'ramp')
  within(rideHoldEnd(1), 1.05, 0.001, 'column top time')
  within(ascentY(rideHoldEnd(1)), 18.5, 0.001, 'column top')
})

for (const fps of [30, 60, 120]) {
  test(`the ascent at ${fps} fps: the curve at every frame, the apex within 2%`, () => {
    for (const s of [1, 0.85]) {
      const sim = new FlightSim()
      ride(sim, s)
      let best = -Infinity, bestT = 0
      run(sim, fps, 4, () => input(), (t) => {
        if (sim.f.ph === PH.ride) assert.ok(Math.abs(sim.f.y - ascentY(sim.steps / 120, s)) < 1e-9, 'on the curve')
        if (sim.f.y > best) (best = sim.f.y), (bestT = t)
      })
      const apex = ascentApex(s)
      within(best, apex.y, 0.02, `apex height at s = ${s}`)
      within(bestT, apex.t, 0.02, `apex time at s = ${s}`)
      assert.equal(sim.f.ph, PH.glide, 'the parasol opened at the apex')
    }
  })
  test(`a stair vent's hop at ${fps} fps reaches 11.9 m ± 2%`, () => {
    const sim = new FlightSim()
    hop(sim)
    let best = -Infinity
    run(sim, fps, 3, () => input(), () => void (best = Math.max(best, sim.f.y)))
    within(best, 11.9, 0.02, 'hop apex')
  })
}

test('the same flight at 30, 60 and 120 fps lands in the same place', () => {
  const land: number[] = []
  for (const fps of [30, 60, 120]) {
    const sim = new FlightSim()
    ride(sim)
    let landed = NaN
    // steer straight ahead (+x) the whole way; flat ground at y 0
    run(sim, fps, 40, (s) => input(1, 0, Math.max(0, s.f.y)), () => {
      if (sim.f.ph !== PH.ride && sim.f.y <= 0) return void (landed = sim.f.x) || true
    })
    assert.ok(Number.isFinite(landed), `landed at ${fps} fps`)
    land.push(landed)
  }
  assert.ok(Math.max(...land) - Math.min(...land) < 0.3, `landing spots ${land.map((x) => x.toFixed(2)).join(', ')}`)
})

test("the glide's reach from the apex: about 144 m, as glideReach says", () => {
  const apexY = ascentApex(1).y + 1.79 // the vent's ground is at y 1.79; the reach is measured down to y 0
  const sim = new FlightSim()
  glide(sim, apexY)
  let d = NaN, t = NaN
  run(sim, 60, 40, () => input(1, 0), (tt) => {
    if (sim.f.y <= 0) return void ((d = sim.f.x), (t = tt)) || true
  })
  const want = glideReach(apexY)
  within(d, want.d, 0.05, 'reach against glideReach')
  within(t, want.t, 0.05, 'time against glideReach')
  within(d, 144, 0.05, "reach against the design's 144 m")
  within(t, 17.6, 0.05, "time against the design's 17.6 s")
})

test('fold, reopen and Land reach their speeds over the design distances', () => {
  // fold from a steady glide: −2 to −30 m/s over 17.2 m
  {
    const sim = new FlightSim()
    glide(sim, 500)
    sim.f.vy = -GLIDE.sink
    sim.f.ph = PH.fold
    const y0 = sim.f.y
    let drop = NaN
    run(sim, 120, 5, () => input(), () => {
      if (sim.f.vy <= -GLIDE.foldMax + 1e-9) return void (drop = y0 - sim.f.y) || true
    })
    within(drop, (30 ** 2 - 2 ** 2) / (2 * 26), 0.03, 'fold drop to full speed')
  }
  // reopen from −30: braking at 25 back to −2, 1.1 s and 18 m
  {
    const sim = new FlightSim()
    glide(sim, 500)
    sim.f.vy = -GLIDE.foldMax
    const y0 = sim.f.y
    let drop = NaN, tt = NaN
    run(sim, 120, 5, () => input(), (t) => {
      if (sim.f.vy >= -GLIDE.sink - 1e-9) return void ((drop = y0 - sim.f.y), (tt = t)) || true
    })
    within(drop, 18, 0.03, 'reopen drop')
    within(tt, 1.1, 0.05, 'reopen time')
  }
  // Land from the apex: about 3 s to the vent's ground
  {
    const apex = ascentApex(1)
    const sim = new FlightSim()
    glide(sim, apex.y)
    sim.f.ph = PH.land
    let tt = NaN
    run(sim, 120, 10, () => input(), (t) => {
      if (sim.f.y <= 0) return void (tt = t) || true
    })
    within(tt, 3, 0.05, 'Land from the apex')
    assert.ok(Math.abs(sim.f.vy + GLIDE.landVy) < 1e-9, 'Land falls at 12 m/s')
  }
})

test('from full speed: 3.6 m to stop holding S, 9 m hands off', () => {
  for (const [sx, want] of [[-1, 3.6], [0, 9.0]] as const) {
    const sim = new FlightSim()
    glide(sim, 500)
    sim.f.vx = GLIDE.speed
    sim.f.vy = -GLIDE.sink
    let d = NaN
    run(sim, 120, 5, () => input(sx, 0), () => {
      if (sim.f.vx <= 1e-9) return void (d = sim.f.x) || true
    })
    within(d, want, 0.02, sx ? 'stop holding S' : 'stop hands off')
  }
})

test('the touchdown bleed: no sideways speed carries into the landing', () => {
  const sim = new FlightSim()
  glide(sim, 3)
  sim.f.vx = GLIDE.speed
  sim.f.vy = -GLIDE.sink
  let at03 = NaN, landedV = NaN
  run(sim, 60, 5, (s) => input(1, 0, Math.max(0, s.f.y)), () => {
    if (Number.isNaN(at03) && sim.f.y <= GLIDE.sink * BLEED + 0.05) at03 = Math.hypot(sim.f.vx, sim.f.vz)
    if (sim.f.y <= 1e-6) return void (landedV = Math.hypot(sim.f.vx, sim.f.vz)) || true
  })
  assert.ok(at03 > GLIDE.speed * 0.8, `still flying at 0.3 s out (${at03})`)
  assert.ok(landedV < 0.2, `sideways speed at touchdown ${landedV}`)
})

test('a glide switches to Land after 75 s', () => {
  const sim = new FlightSim()
  glide(sim, 10_000)
  let t75 = NaN
  run(sim, 30, 80, () => input(1, 0), (t) => {
    if (sim.f.ph === PH.land) return void (t75 = t) || true
  })
  within(t75, GLIDE.maxTime, 0.002, 'Land after')
})
