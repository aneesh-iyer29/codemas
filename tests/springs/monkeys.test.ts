/**
 * Visiting monkeys (src/features/springs/monkeys.ts; springs.md §3.9): the arrivals at t0 + 5, 16 and 35 s (the third
 * a juvenile), the walk over the measured ground, the hop onto the lip and along its top, and the slide in, sitting at
 * the spot by the seat with the chest
 * at the water line, the lean at t0 + 60, the limits (3 a seat, 6 a pool, 10 in all, by t0 then id), the way home 8 s
 * after the soaker gets out, a late place (`since`), none for the tub, and the same answer on every client.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groundPoints, visitingMonkeys, GROUND_N, MONKEY_SEATS, type MonkeyPose, type Soaker } from '../../src/features/springs/monkeys'
import { SOAK_POOLS, ellipseRadius, seatOf } from '../../src/world/sectors/springs/seats'

const T = 1_800_000_000_000
const at = (soakers: Soaker[], s: number, opts = {}) => visitingMonkeys(soakers, T + s * 1000, [] as MonkeyPose[], opts).map((m) => ({ ...m }))
const one = (seat = 'poi-lower-a', left?: number): Soaker[] => [{ id: 'p1', seat, t0: T, left: left === undefined ? undefined : T + left * 1000 }]

test('arrivals at t0 + 5, 16 and 35 s, the third a juvenile; each sets out from a den of its pool', () => {
  assert.equal(at(one(), 4.9).length, 0)
  const a = at(one(), 5.1)
  assert.equal(a.length, 1)
  assert.equal(a[0].key, 'p1:0')
  assert.equal(a[0].walking, true)
  const dens = SOAK_POOLS[seatOf('poi-lower-a')!.pool].dens
  assert.ok(dens.some((d) => Math.hypot(a[0].x - d.x, a[0].z - d.z) < 0.15), 'near its den')
  assert.equal(at(one(), 16.1).length, 2)
  const c = at(one(), 35.1)
  assert.equal(c.length, 3)
  assert.deepEqual(
    c.map((m) => m.scale),
    [1, 1, 0.7],
  )
})

test('it walks in and sits by the seat, chest at the water line, facing the soaker within 25°', () => {
  const seat = seatOf('poi-monkey-a')!
  const m = at(one('poi-monkey-a'), 58)
  assert.equal(m.length, 3)
  for (const k of m) {
    assert.equal(k.walking, false, `${k.key} sitting`)
    // the bob is 3 cm, a dunk goes 25 cm under
    assert.ok(k.y <= seat.water - 0.36 + 0.031 && k.y >= seat.water - 0.36 - 0.26, `${k.key} y ${k.y.toFixed(3)}`)
    const d = Math.hypot(k.x - seat.x, k.z - seat.z)
    assert.ok(d > 0.5 && d < 1.3, `${k.key} ${d.toFixed(2)} m from the seat`)
    const face = Math.atan2(seat.x - k.x, seat.z - k.z)
    const off = Math.abs(((k.yaw - face + Math.PI * 3) % (Math.PI * 2)) - Math.PI)
    assert.ok(off < (25 * Math.PI) / 180 + 0.26, `${k.key} faces the soaker (${off.toFixed(2)} rad off)`)
  }
})

test('at t0 + 60 the first one leans in: 0.55 m from the seat, tilted 12°', () => {
  const seat = seatOf('poi-lower-b')!
  const m = at(one('poi-lower-b'), 62)
  const k0 = m.find((k) => k.key === 'p1:0')!
  assert.ok(Math.abs(Math.hypot(k0.x - seat.x, k0.z - seat.z) - 0.55) < 0.01)
  assert.ok(k0.tilt >= (12 * Math.PI) / 180 - 1e-9)
})

test('the limits: 6 a pool and 10 in all, filled by t0 then id; none for the tub', () => {
  const lower: Soaker[] = [
    { id: 'c', seat: 'poi-lower-c', t0: T },
    { id: 'a', seat: 'poi-lower-a', t0: T },
    { id: 'b', seat: 'poi-lower-b', t0: T },
  ]
  const m = at(lower, 50)
  assert.equal(m.length, 6)
  assert.deepEqual([...new Set(m.map((k) => k.key.split(':')[0]))].sort(), ['a', 'b'])
  const all: Soaker[] = MONKEY_SEATS.map((seat, i) => ({ id: `s${i}`, seat, t0: T + i }))
  assert.equal(all.length, 10)
  assert.equal(at(all, 50).length, 10)
  assert.equal(at([{ id: 't', seat: 'poi-tub', t0: T }], 50).length, 0)
})

test('8 s after the soaker gets out they walk home the way they came, and go', () => {
  const left = 70
  assert.equal(at(one('poi-middle-a', left), left + 7.9).filter((k) => !k.walking).length, 3)
  const back = at(one('poi-middle-a', left), left + 9)
  assert.equal(back.length, 3)
  assert.ok(back.every((k) => k.walking), 'walking home')
  assert.equal(at(one('poi-middle-a', left), left + 8 + 120).length, 0)
  // one who hadn't set out when the soaker left never comes
  const early = at(one('poi-middle-a', 10), 20)
  assert.deepEqual(
    early.map((k) => k.key),
    ['p1:0'],
  )
})

test('a place that frees up later starts its monkey then, at its den, never mid-walk', () => {
  const sinceOf = (key: string) => (key === 'p1:0' ? T + 30_000 : undefined)
  assert.equal(at(one(), 29, { sinceOf }).filter((k) => k.key === 'p1:0').length, 0)
  const m = at(one(), 30.1, { sinceOf }).find((k) => k.key === 'p1:0')!
  const dens = SOAK_POOLS[seatOf('poi-lower-a')!.pool].dens
  assert.ok(dens.some((d) => Math.hypot(m.x - d.x, m.z - d.z) < 0.15))
})

test('every client gets the same monkeys from the same soakers, whatever order they arrive in', () => {
  const s: Soaker[] = [
    { id: 'q', seat: 'poi-upper-a', t0: T + 400 },
    { id: 'p', seat: 'poi-lower-d', t0: T },
  ]
  for (const sec of [6, 18, 40, 61, 90]) assert.deepEqual(at(s, sec), at([...s].reverse(), sec))
})

test('the walk: over the measured ground to the wall, a hop up onto the lip, along its top, then in', () => {
  const seat = seatOf('poi-lower-c')!
  const pool = SOAK_POOLS[seat.pool]
  const ground = [0.1, 0.12, 0.14, 0.16, 0.18, 0.2]
  assert.equal(ground.length, GROUND_N)
  assert.equal(groundPoints(seat.pool, 0).length, GROUND_N)
  assert.deepEqual(groundPoints(4, 0), [])
  const levels = { ground: SOAK_POOLS.map((p) => p.dens.map(() => ground)) }
  let onGround = 0
  let onLip = 0
  let top = -Infinity
  for (let s = 5; s < 40; s += 0.05) {
    const m = at(one('poi-lower-c'), s, { levels }).find((k) => k.key === 'p1:0')
    if (!m?.walking) continue
    top = Math.max(top, m.y)
    if (m.y <= 0.2 + 1e-9) {
      assert.ok(m.y >= 0.1 - 1e-9, `${m.y} under the ground`)
      onGround++
      continue
    }
    // the lip's top is 0.10–0.18 m above the water, on the outline (±12% scallops)
    const r = ellipseRadius(pool, m.x, m.z)
    if (m.y >= pool.water + 0.1 && m.y <= pool.water + 0.18 && r > 0.85 && r < 1.2) onLip++
  }
  assert.ok(onGround > 20 && onLip > 20, `${onGround} samples on the ground, ${onLip} on the lip`)
  assert.ok(top < pool.water + 0.5, `the hop tops out at ${top.toFixed(2)}`)
})
