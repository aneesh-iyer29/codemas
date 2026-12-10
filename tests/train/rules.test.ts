/**
 * The ride's rules (build-central.md "Tests"): assignSeat gives unique seats, every way off the train lands on a
 * platform, and the destination picker lists every halt, with times that match the timetable.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import '../../src/world/shape.ts' // the rail bed on the real terrain (stand spots and platform heights read it)
import { HEADWAY, PERIOD, STOPS, TRAINS, assignSeat, nextArrival, trainState } from '../../src/world/rail/timetable.ts'
import { ringLength, trackCoords } from '../../src/world/rail/route.ts'
import {
  ARRIVING_SEC,
  BOARD_CUTOFF,
  SKIP_WAIT_MIN,
  TRAIN_NAMES,
  arrivalToast,
  boardingAt,
  clock,
  decodeSeat,
  doorIndex,
  dwellLeft,
  exitStopOf,
  freeSeat,
  nextStopOf,
  offersSkipWait,
  pickRows,
  platformStatus,
  rideRows,
  rideStatus,
  rideTime,
  rideYaw,
  RIDE_YAW_STEP,
  seatCode,
  skipTarget,
  standingAt,
  stopIndex,
  stopWindow,
  tau,
  untilArrival,
  yieldSeat,
} from '../../src/features/train/rules.ts'

const L = ringLength()
const N = STOPS.length
const mod = (a: number, n: number) => ((a % n) + n) % n
const st = () => ({ k: 0, frontS: 0, speed: 0, stop: 0, nextStop: 0, etaNext: 0, dwellLeft: 0 })
const noSites = () => null
/** Some rail time well after the epoch, on no particular boundary. */
const T0 = 9 * 86400 + 3600 * 17 + 13.37

test('stop ids and indices both name a stop', () => {
  assert.equal(stopIndex('central'), 0)
  assert.equal(stopIndex('lake'), STOPS.findIndex((s) => s.id === 'lake'))
  assert.equal(stopIndex(3), 3)
  assert.equal(stopIndex('3'), 3)
  assert.equal(stopIndex(12), -1)
  assert.equal(stopIndex('nowhere'), -1)
  assert.equal(stopIndex(undefined), -1)
})

test('assignSeat gives every rider their own seat up to 48, the same answer on every client', () => {
  const riders = Array.from({ length: 48 }, (_, i) => ({ id: `local-rider${i * 7 + 3}`, since: 1000 + (i % 5) * 10 }))
  const seats = riders.map((r) => assignSeat(1, r.id, riders))
  assert.equal(new Set(seats).size, 48, 'all 48 seats are different')
  for (const s of seats) assert.ok(s >= 0 && s < 48)
  // the first 24 to board (by since, then id) get window seats
  const order = riders.slice().sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1))
  for (const r of order.slice(0, 24)) assert.ok(assignSeat(1, r.id, riders) < 24, `${r.id} has a window seat`)
  // another client lists the riders in another order: same seats
  const shuffled = riders.slice().reverse()
  for (const r of riders) assert.equal(assignSeat(1, r.id, shuffled), assignSeat(1, r.id, riders))
  // a rider not yet in the list counts as the latest to board
  const me = assignSeat(1, 'local-newcomer', riders.slice(0, 10))
  assert.ok(!riders.slice(0, 10).map((r) => assignSeat(1, r.id, riders.slice(0, 10))).includes(me))
})

test('the boarding train is the one standing with its doors open, else the next to arrive', () => {
  const b = boardingAt(0, 0)
  for (let i = 0; i < N; i++)
    for (let t = T0; t < T0 + PERIOD; t += 0.7) {
      boardingAt(i, t, b)
      assert.ok(b.k >= 0 && b.k < TRAINS)
      const s = trainState(b.k, t, st())
      if (b.open) {
        assert.equal(s.stop, i, `train ${b.k} stands at ${STOPS[i].id} at ${t}`)
        assert.ok(s.dwellLeft >= BOARD_CUTOFF - 1e-9)
        assert.ok(Math.abs(s.dwellLeft - b.leaveIn) < 1e-6)
      } else {
        const na = nextArrival(i, t)
        // the next arrival is that train, unless one stands there with its doors already closed
        assert.ok(Math.abs(b.inSec - na.inSec) < 1e-6 || na.inSec > HEADWAY - 15 - 1e-6, `${STOPS[i].id} at ${t}: ${b.inSec} vs ${na.inSec}`)
        const later = trainState(b.k, t + b.inSec + 0.05, st())
        assert.equal(later.stop, i, `train ${b.k} arrives at ${STOPS[i].id} in ${b.inSec} s`)
      }
    }
})

test('the picker lists every halt but this one, in the order the train reaches them, with times the timetable keeps', () => {
  for (let i = 0; i < N; i++)
    for (let t = T0; t < T0 + PERIOD; t += 3.1) {
      const b = boardingAt(i, t)
      const rows = pickRows(i, t, noSites, b)
      assert.equal(rows.length, N - 1)
      assert.deepEqual(new Set(rows.map((r) => r.j)), new Set(STOPS.map((_, j) => j).filter((j) => j !== i)))
      for (let n = 1; n < rows.length; n++) assert.ok(rows[n].sec > rows[n - 1].sec, 'later stops take longer')
      for (const r of rows) {
        assert.equal(r.name, STOPS[r.j].name)
        assert.ok(r.sec > 0 && r.sec < PERIOD + HEADWAY)
        // the train really stands at that stop then
        const s = trainState(b.k, t + r.sec + 0.05, st())
        assert.equal(s.stop, r.j, `from ${STOPS[i].id} at ${t}: train ${b.k} reaches ${r.id} after ${r.sec} s`)
        assert.ok(Math.abs(rideTime(i, r.j, b, t) - r.sec) < 1e-9)
      }
    }
})

test('halt names give nothing away; a site shows only once discovered', () => {
  const sites: Record<string, string> = { lake: 'Frozen Lake' }
  const rows = pickRows(0, T0, (poi) => sites[poi] ?? null)
  for (const r of rows) {
    if (r.id === 'lake') assert.equal(r.site, 'Frozen Lake')
    else assert.equal(r.site, null)
  }
  assert.ok(!rows.some((r) => /lake|castle|rushmore|library|bakery|observatory|lighthouse|springs|ski/i.test(r.name)))
})

test('Skip the wait is offered exactly when the next train is more than 20 s away', () => {
  for (let i = 0; i < N; i++)
    for (let t = T0; t < T0 + HEADWAY; t += 0.5) {
      const b = boardingAt(i, t)
      assert.equal(offersSkipWait(b), !b.open && b.inSec > SKIP_WAIT_MIN)
    }
  // a mean wait of 60 s: most moments offer it
  let offered = 0, n = 0
  for (let t = T0; t < T0 + HEADWAY; t += 0.25, n++) if (offersSkipWait(boardingAt(5, t))) offered++
  assert.ok(offered / n > 0.5, `offered ${offered} of ${n}`)
})

test('every way off the train lands on a platform: the stop it stands at, else the next one, by the nearest door', () => {
  const seats = [...Array.from({ length: 48 }, (_, i) => i), 90, 95]
  const tc = { s: 0, d: 0 }
  for (let k = 0; k < TRAINS; k++)
    for (let t = T0; t < T0 + PERIOD; t += 1.3) {
      const tk = tau(k, t)
      const j = exitStopOf(tk)
      const s = trainState(k, t, st())
      assert.equal(j, s.stop >= 0 ? s.stop : s.nextStop, `train ${k} at ${t}`)
      for (const seat of seats) {
        const stand = STOPS[j].stands[doorIndex(seat)]
        assert.ok(stand, `a stand for seat ${seat}`)
        const p = STOPS[j].platform
        trackCoords(stand[0], stand[2], tc)
        const along = mod(tc.s - p.s0, L), len = mod(p.s1 - p.s0, L)
        assert.ok(along >= 0 && along <= len, `seat ${seat} at ${STOPS[j].id}: ${along} along a ${len} m platform`)
        assert.ok(tc.d >= p.d0 && tc.d <= p.d1, `seat ${seat} at ${STOPS[j].id}: d ${tc.d}`)
        assert.ok(Math.abs(stand[1] - p.y) < 1e-6, 'on the platform top')
      }
    }
})

test('the door nearest a seat: front half by the front door, rear half by the rear, the balcony at the back', () => {
  assert.equal(doorIndex(0), 0) // coach 2, bay 0 (front)
  assert.equal(doorIndex(6), 1) // coach 2, bay 3 (rear)
  assert.equal(doorIndex(8), 2) // coach 3, front
  assert.equal(doorIndex(23), 5) // coach 4, rear
  assert.equal(doorIndex(24), 0) // the aisle seats follow the same bays
  assert.equal(doorIndex(90), 5) // the rear balcony
  assert.equal(doorIndex(95), 0) // the footplate
})

test('dwell, arrival and next stop agree with trainState for every train all period', () => {
  for (let k = 0; k < TRAINS; k++)
    for (let t = T0; t < T0 + PERIOD; t += 0.9) {
      const s = trainState(k, t, st())
      const tk = tau(k, t)
      assert.equal(standingAt(tk), s.stop)
      assert.equal(nextStopOf(tk), s.nextStop)
      if (s.stop >= 0) assert.ok(Math.abs(dwellLeft(s.stop, tk) - s.dwellLeft) < 1e-6)
      else assert.ok(Math.abs(untilArrival(s.nextStop, tk) - s.etaNext) < 1e-6)
    }
})

test('the ride card: next stop, your stop, at a stop, getting off', () => {
  // find a moment train 2 runs between stops, far from its next one
  let t = T0
  while (standingAt(tau(2, t)) >= 0 || untilArrival(nextStopOf(tau(2, t)), tau(2, t)) < 20) t += 1
  const next = nextStopOf(tau(2, t))
  const r = rideStatus(2, t, -1)
  assert.equal(r.at, -1)
  assert.equal(r.next, next)
  assert.equal(r.line, `Next stop: ${STOPS[next].name} in ${clock(r.nextIn)}`)
  assert.equal(r.hint, null)
  const far = (next + 4) % N
  const c = rideStatus(2, t, far)
  assert.equal(c.line, `Your stop: ${STOPS[far].name} in ${clock(c.chosenIn)}`)
  assert.equal(skipTarget(2, t, far), far)
  assert.equal(skipTarget(2, t, -1), next)
  // in the last 15 s before the chosen stop, the hint says so
  const near = rideStatus(2, t + r.nextIn - ARRIVING_SEC + 1, next)
  assert.equal(near.hint, `Arriving at ${STOPS[next].name}`)
  // standing there
  const at = rideStatus(2, t + r.nextIn + 2, -1)
  assert.equal(at.at, next)
  assert.equal(at.line, `At ${STOPS[next].name}. Leaving in ${clock(at.leaveIn)}.`)
  const arriving = rideStatus(2, t + r.nextIn + 0.5, next)
  assert.ok(arriving.arriving)
  assert.equal(arriving.line, `Getting off at ${STOPS[next].name}`)
  // the ride list has all twelve, starting where it stands (Now)
  const rows = rideRows(2, t + r.nextIn + 2, noSites)
  assert.equal(rows.length, N)
  assert.equal(rows[0].j, next)
  assert.ok(rows[0].now)
  assert.ok(rows.slice(1).every((x) => !x.now && x.sec > 0))
})

test('the stop window: when the train reaches a stop and leaves it', () => {
  for (let k = 0; k < TRAINS; k++)
    for (let j = 0; j < N; j++) {
      const w = stopWindow(k, j, T0)
      assert.ok(w.dep > T0)
      assert.equal(trainState(k, w.arr + 0.05, st()).stop, j)
      assert.equal(trainState(k, w.dep - 0.05, st()).stop, j)
      assert.notEqual(trainState(k, w.dep + 0.05, st()).stop, j)
    }
})

test('copy: countdowns, the platform status and the arrival toast', () => {
  assert.equal(clock(72.2), '1:13')
  assert.equal(clock(0), '0:00')
  assert.equal(clock(0.2), '0:01')
  assert.equal(clock(60), '1:00')
  assert.equal(clock(480), '8:00')
  assert.equal(platformStatus({ k: 2, open: true, leaveIn: 9.2, inSec: 0 }), `${TRAIN_NAMES[2]} is boarding. Leaves in 0:10.`)
  assert.equal(platformStatus({ k: 0, open: false, leaveIn: 0, inSec: 71.5 }), 'Next train in 1:12')
  assert.equal(platformStatus({ k: 0, open: false, leaveIn: 0, inSec: 12 }), 'Train arriving')
  const lake = STOPS.findIndex((s) => s.id === 'lake')
  assert.deepEqual(arrivalToast(lake, null, null), { title: 'Arrived at Icemere' })
  assert.deepEqual(arrivalToast(lake, 'Frozen Lake', 'Ice fishing on the lake'), { title: 'Arrived at Icemere', body: 'Frozen Lake. Ice fishing on the lake.' })
  for (const s of [...TRAIN_NAMES, ...STOPS.map((x) => x.name)]) assert.ok(!/[·•]/.test(s) && s !== s.toUpperCase())
})

test('seat codes round trip, and junk is refused', () => {
  for (let k = 0; k < TRAINS; k++)
    for (const seat of [0, 23, 24, 47, 90, 95]) assert.deepEqual(decodeSeat(seatCode(k, seat)), { train: k, seat })
  assert.equal(decodeSeat(undefined), null)
  assert.equal(decodeSeat(-1), null)
  assert.equal(decodeSeat(NaN), null)
  assert.equal(decodeSeat(160), null) // seat 60 doesn't exist
  assert.equal(decodeSeat(900), null) // no train 9
})

test('a boarding rider takes the first seat nobody shows, from their own start, window seats first', () => {
  const none = () => false
  assert.equal(freeSeat(5, none), 5)
  // two tabs of one local account share a start: the second sees the first's seat taken and sits next to it
  const taken = new Set<number>([5])
  assert.equal(freeSeat(5, (s) => taken.has(s)), 6)
  // the window seats wrap round, then the aisle seats from the same start
  const windows = new Set(Array.from({ length: 24 }, (_, i) => i))
  assert.equal(freeSeat(22, (s) => windows.has(s) || s === 46), 47)
  assert.equal(freeSeat(23, (s) => s < 24 || s === 47), 24)
  // all 48 taken: share the start
  assert.equal(freeSeat(9, () => true), 9)
  // 48 riders boarding one after another, each seeing the ones before: 48 different seats
  const seats = new Set<number>()
  for (let i = 0; i < 48; i++) seats.add(freeSeat((i * 7) % 24, (s) => seats.has(s)))
  assert.equal(seats.size, 48)
  // the start is rail's assignSeat for me alone (hash mod 24), the same on every client
  assert.equal(assignSeat(2, 'local-abc', []), assignSeat(0, 'local-abc', []))
  assert.ok(assignSeat(2, 'local-abc', []) < 24)
})

test('a seat clash: the earlier claim keeps the seat, and only an exact tie is left to the coin', () => {
  const never = () => false, always = () => true
  assert.equal(yieldSeat(2000, 1000, never), true, 'they sat first: I move')
  assert.equal(yieldSeat(1000, 2000, always), false, 'I sat first: I stay, whatever the coin says')
  assert.equal(yieldSeat(1500, 1500, never), false)
  assert.equal(yieldSeat(1500, 1500, always), true)
  // claims compare in whole ms, as presence carries them: a fraction never decides
  assert.equal(yieldSeat(1500.7, 1501, always), true, '1500.7 is 1501 on the wire: a tie, so the coin decides')
  assert.equal(yieldSeat(1500.7, 1501, never), false)
  assert.equal(yieldSeat(1500.4, 1501, always), false, '1500.4 is 1500: I sat first')
  assert.equal(yieldSeat(1501.6, 1501.2, never), true, '1502 against 1501: they sat first')
})

test('a seat clash through the presence wire: both riders compare the same two whole-ms claims, the earlier keeps the seat, and a tie goes to each side\'s own coin', async () => {
  const { encodeState, decodeState } = await import('../../src/lib/backend.ts')
  /** A rider's claim as the activity takes it (whole ms, TrainActivity's claimNow) and as the other rider receives it. */
  const sit = (id: string, worldMs: number) => {
    const claim = Math.round(worldMs)
    const st = { id, username: '', avatar: null, p: [0, 0, 0], yaw: 0, moving: false, t: claim, act: { k: 'train', ph: 0, s: seatCode(2, 5), t0: claim } }
    const got = decodeState(JSON.parse(JSON.stringify(encodeState(st as never))), () => undefined)
    assert.ok(got?.act, `${id}'s packet decodes with its act`)
    assert.equal(got.act.t0, claim, 't0 arrives as sent')
    assert.equal(got.act.s, seatCode(2, 5))
    return { claim, seen: got.act.t0 as number }
  }
  // both board on the same opening, Supabase's fractional clock putting them in the same whole ms: a tie each side
  // sees alike, so each side's own coin decides. Here A's says move and B's says stay, so one moves; coins that agree
  // move both or neither, and each side draws again at its next check, so it settles within a few
  let A = sit('a', 1765400000123.6), B = sit('b', 1765400000123.7)
  assert.equal(yieldSeat(A.claim, B.seen, () => true), true)
  assert.equal(yieldSeat(B.claim, A.seen, () => false), false)
  // and the same if a claim were compared unrounded (the review's case: both fractions at or above .5 kept both seated)
  assert.equal(yieldSeat(1765400000123.6, B.seen, () => true), true)
  assert.equal(yieldSeat(1765400000123.7, A.seen, () => false), false)
  // a whole ms apart: the earlier keeps the seat whatever either coin says
  A = sit('a', 1765400000123.2)
  B = sit('b', 1765400000123.7)
  for (const coin of [() => true, () => false]) {
    assert.equal(yieldSeat(A.claim, B.seen, coin), false, 'A sat first and stays')
    assert.equal(yieldSeat(B.claim, A.seen, coin), true, 'B moves')
  }
})

test("a rider's reported heading moves in 30 degree steps, a few times a minute rather than every second", () => {
  // the coach turns about 0.04 rad/s round the ring (2.4 rad a minute): the presence sender's 0.01 rad aim rule would
  // fire on every check, the stepped yaw changes about 5 times a minute (0.08 packets a second against FEATURES' 0.5)
  let changes = 0, last = rideYaw(0.1)
  for (let s = 0; s <= 60; s += 0.25) {
    const y = rideYaw(0.1 + 0.04 * s)
    if (y !== last) changes++
    last = y
  }
  assert.ok(changes <= 5, `${changes} changes in a minute`)
  for (const y of [-3, -1, 0, 0.4, 2.9]) assert.ok(Math.abs(rideYaw(y) - y) <= RIDE_YAW_STEP / 2 + 1e-12)
})
