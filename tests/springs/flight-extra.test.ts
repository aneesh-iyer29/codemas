/**
 * More of the geyser's flight (src/features/springs/flight.ts, tuning.ts), each checked against a value worked out
 * from springs.md, not read from tuning.ts:
 * - frame rates that leave a remainder every frame (144, 90 fps), the driver's 1/15 s cap (8 steps a frame) and a
 *   cadence that mixes capped frames with short ones;
 * - the sideways rates: the column's axis pull, ride and hop steering, the glide's sink ease and acceleration, fold
 *   steering and drag, Land's fade; the 75 s limit and the 0.3 s bleed as the design states them;
 * - a push on the world clock: a long frame never leaves the climb below the shared curve, a clock stepped back holds
 *   it, a long hitch catches up half a second a frame;
 * - a late launch: the push ends at the drawn top of a column that is already falling.
 * The first ten are the S1 review's extra tests (which kill every single-change mutant it tried), with the apex at
 * 18.5 + 20²/28 = 32.79 m (the design's 32.9 is a rounding slip).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blankFlight, FlightSim, PH, type FlightInput } from '../../src/features/springs/flight'
import { ascentApex, ascentY, geyserState, hopApex, hopHoldEnd, HOP, rideHoldEnd, rideHoldEndAt } from '../../src/features/springs/tuning'

const within = (got: number, want: number, frac: number, what: string) =>
  assert.ok(Math.abs(got - want) <= Math.abs(want) * frac, `${what}: ${got.toFixed(3)} against ${want.toFixed(3)} (±${(frac * 100).toFixed(1)}%)`)
const input = (sx = 0, sz = 0, clear = Infinity): FlightInput => ({ sx, sz, sink: 2, clear })
const ride = (sim: FlightSim, x = 0, s = 1, t2 = rideHoldEnd(s)) => Object.assign(sim.f, blankFlight(), { ph: PH.ride, vs: 20 * s, t2, x })
const glide = (sim: FlightSim, y: number) => Object.assign(sim.f, blankFlight(), { ph: PH.glide, y })
function run(sim: FlightSim, fps: number | (() => number), seconds: number, inp: () => FlightInput, each: (t: number) => boolean | void) {
  let t = 0
  for (let k = 0; typeof fps === 'number' ? k < Math.round(seconds * fps) : t < seconds; k++) {
    const dt = typeof fps === 'number' ? 1 / fps : fps()
    sim.frame(dt, inp())
    t += dt
    if (each(t)) break
  }
  return t
}

// 144 and 90 fps leave a remainder every frame; 15 fps is the driver's cap (8 steps a frame); the last mixes capped frames
const rates: [string, number | (() => number)][] = [
  ['144 fps', 144],
  ['90 fps', 90],
  ['15 fps', 15],
  ['1/15 s spikes', ((k) => () => (k++ % 3 ? 1 / 144 : 1 / 15))(0)],
]
for (const [name, fps] of rates) {
  test(`the ascent at ${name}: the apex 32.79 m at 2.48 s, within 2%`, () => {
    const sim = new FlightSim()
    ride(sim)
    let best = -Infinity
    let bestT = 0
    run(sim, fps, 4, () => input(), (t) => void (sim.f.y > best && ((best = sim.f.y), (bestT = t))))
    within(best, 32.79, 0.02, 'apex height')
    within(bestT, 2.48, 0.02, 'apex time')
  })
}

test('off the axis: a ride launched 1.5 m out is pulled in at 2/s, 1.5·e^-2.1 m out at the column top', () => {
  const sim = new FlightSim()
  ride(sim, 1.5)
  let x = NaN
  run(sim, 60, 2, () => input(), () => (sim.f.y >= 18.5 ? ((x = sim.f.x), true) : false))
  within(x, 1.5 * Math.exp(-2 * 1.05), 0.05, 'x at the column top')
})

test('ride steering: 6 m/s² up to 2 m/s, against the pull inside the column, about 3.68 m out at the apex', () => {
  const sim = new FlightSim()
  ride(sim)
  run(sim, 60, 4, () => input(1, 0), () => sim.f.ph !== PH.ride)
  // closed form of x' = vx − 2x with vx = min(6t, 2) to 1.05 s, then x' = 2 to the apex
  const x13 = 3 / 3 - 1.5 + 1.5 * Math.exp(-2 / 3)
  const xTop = 1 + (x13 - 1) * Math.exp(-2 * (1.05 - 1 / 3))
  within(sim.f.x, xTop + 2 * (ascentApex(1).t - 1.05), 0.03, 'x at the apex')
})

test('hop steering: input adds up to 4 m/s at 6 m/s²', () => {
  const sim = new FlightSim()
  Object.assign(sim.f, blankFlight(), { ph: PH.hop, vs: HOP.vs, t2: hopHoldEnd() })
  run(sim, 60, 3, () => input(1, 0), () => sim.f.ph !== PH.hop)
  const t = hopApex().t
  const tr = 4 / 6
  within(sim.f.x, 0.5 * 6 * tr * tr + 4 * (t - tr), 0.03, 'x at the hop apex')
})

test('the glide: vy eases from 0 toward −2 at 4/s; speed builds at 7 m/s²', () => {
  const sim = new FlightSim()
  glide(sim, 500)
  run(sim, 120, 0.25, () => input(1, 0), () => {})
  within(sim.f.vy, -2 * (1 - Math.exp(-1)), 0.02, 'vy 0.25 s after the pop')
  within(sim.f.vx, 7 * 0.25, 0.02, 'speed 0.25 s in')
})

test('fold: drag 1 m/s² hands off, steering 3 m/s²; Land: sideways fades at 6 m/s²', () => {
  for (const [ph, vx0, sx, want, what] of [
    [PH.fold, 8.5, 0, 7.5, 'fold drag'],
    [PH.fold, 0, 1, 3, 'fold steer'],
    [PH.land, 8.5, 1, 2.5, 'Land fade'],
  ] as const) {
    const sim = new FlightSim()
    glide(sim, 500)
    Object.assign(sim.f, { ph, vx: vx0, vy: -2 })
    run(sim, 120, 1, () => input(sx, 0), () => {})
    within(sim.f.vx, want, 0.02, what)
    if (ph === PH.land) within(sim.f.vy, -12, 0.001, 'Land falls at 12 m/s')
  }
})

test('the 75 s limit and the 0.3 s bleed, as the design states them', () => {
  {
    const sim = new FlightSim()
    glide(sim, 10_000)
    let t75 = NaN
    run(sim, 30, 80, () => input(1, 0), (t) => (sim.f.ph === PH.land ? ((t75 = t), true) : false))
    within(t75, 75, 0.002, 'Land after')
  }
  {
    const sim = new FlightSim()
    glide(sim, 3)
    Object.assign(sim.f, { vx: 8.5, vy: -2 })
    let at035 = NaN
    run(sim, 60, 5, () => input(1, 0, Math.max(0, sim.f.y)), () => {
      if (Number.isNaN(at035) && sim.f.y <= 2 * 0.35) at035 = Math.hypot(sim.f.vx, sim.f.vz)
      return sim.f.y <= 1e-6
    })
    assert.ok(at035 > 8.5 * 0.95, `full speed 0.35 s out (${at035})`)
  }
})

// ---- the push on the world clock ---------------------------------------------------------------------------------
/** One step's climb at the held 20 m/s: how far the steps may trail the clock's curve. */
const ONE_STEP = 20 / 120 + 1e-6

test('a push keeps the world clock: after one 250 ms frame the rider is still on the curve, and opens at 2.48 s', () => {
  const sim = new FlightSim()
  ride(sim)
  let tau = 0
  let opened = NaN
  // 60 fps to 0.5 s, one 250 ms hitch (the driver hands the activity 1/15 s of it), then 60 fps again
  const frames = [...Array<number>(30).fill(1 / 60), 0.25, ...Array<number>(150).fill(1 / 60)]
  for (const dt of frames) {
    tau += dt
    sim.frame(Math.min(dt, 1 / 15), input(), tau)
    if (sim.f.ph === PH.ride) {
      assert.ok(tau - sim.f.tau > -1e-9 && tau - sim.f.tau < 1 / 120 + 1e-9, `τ ${sim.f.tau.toFixed(4)} against the clock's ${tau.toFixed(4)}`)
      assert.ok(Math.abs(sim.f.y - ascentY(tau)) <= ONE_STEP, `height ${sim.f.y.toFixed(3)} against the curve's ${ascentY(tau).toFixed(3)} at τ ${tau.toFixed(3)}`)
    } else if (Number.isNaN(opened)) opened = tau
  }
  within(opened, 2.479, 0.008, 'the parasol opens at the apex, by the clock')
})

test('a clock stepped back holds the push still; it never runs backwards', () => {
  const sim = new FlightSim()
  ride(sim)
  sim.frame(1 / 60, input(), 0.5)
  within(sim.f.tau, 0.5, 1e-6, 'τ after catching up')
  const y = sim.f.y
  assert.equal(sim.frame(1 / 60, input(), 0.3), 0, 'no steps while the clock is behind')
  assert.equal(sim.f.y, y)
  assert.ok(sim.frame(1 / 60, input(), 0.5 + 1 / 60) >= 1, 'the clock past it again: steps')
})

test('a long hitch catches up half a second a frame', () => {
  const sim = new FlightSim()
  ride(sim)
  sim.frame(1 / 15, input(), 2)
  within(sim.f.tau, 0.5, 1e-6, 'τ after the first frame')
  sim.frame(1 / 15, input(), 2)
  within(sim.f.tau, 1, 1e-6, 'τ after the second')
})

// ---- the push's end under the column -----------------------------------------------------------------------------
test('launched at the burst or early in the window: pushed to the full column top (1.05 s; 85%: 1.19 s)', () => {
  for (const T0 of [0, 0.3, 1.2]) within(rideHoldEndAt(1, T0), 1.05, 1e-3, `hold end at T0 ${T0}`)
  // 85%: 17 m/s after 17/80 s and 17²/160 m, then held to 18.5 m
  within(rideHoldEndAt(0.85, 3), 17 / 80 + (18.5 - 289 / 160) / 17, 1e-3, 'hold end at 85%, T0 3')
  within(ascentApex(1, rideHoldEndAt(1, 0)).y, 32.79, 1e-3, 'apex from the burst')
})

test('a late launch: the push ends where the feet meet the falling column, near 14.8 m, and the apex is near 25.1 m', () => {
  const T0 = 5.9
  const t2 = rideHoldEndAt(0.85, T0)
  const y2 = ascentY(t2, 0.85, t2)
  assert.ok(Math.abs(y2 - 18.5 * geyserState(T0 + t2).h) < 0.01, `the push ends at ${y2.toFixed(3)} m, the column's top there ${(18.5 * geyserState(T0 + t2).h).toFixed(3)} m`)
  within(y2, 14.83, 0.01, 'height at the hold end')
  within(ascentApex(0.85, t2).y, 25.15, 0.01, 'apex')
  for (let tau = 0.02; tau < t2; tau += 0.01) assert.ok(ascentY(tau, 0.85, t2) <= 18.5 * geyserState(T0 + tau).h + 1e-6, `above the spray at τ ${tau.toFixed(2)}`)
  // the same answer however often it is asked (every client asks it of every rider's t0)
  assert.equal(rideHoldEndAt(0.85, T0), t2)
})

test('a start outside the window (only a dev start) rides the full column', () => {
  for (const T0 of [6.5, 12, 20]) within(rideHoldEndAt(1, T0), 1.05, 1e-3, `hold end at T0 ${T0}`)
})

test('a late launch through the sim at 144 fps lands on the same curve', () => {
  const t2 = rideHoldEndAt(0.85, 5.9)
  const sim = new FlightSim()
  ride(sim, 0, 0.85, t2)
  let best = -Infinity
  let tau = 0
  while (sim.f.ph === PH.ride && tau < 4) {
    tau += 1 / 144
    sim.frame(1 / 144, input(), tau)
    best = Math.max(best, sim.f.y)
  }
  within(best, 25.15, 0.01, 'apex through the sim')
})
