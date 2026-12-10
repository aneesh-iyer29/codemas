/**
 * The lane (gingerbread.md §3.8, build-gingerbread.md changes 1 and 14) with the 7 real plots: yours first, the quotas,
 * no duplicates, samples filling short lanes, hidden houses kept off but yours, the hourly spotlight, the visitor plot
 * and the plates' lines.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { composeLane, hourKey, pickLane, placeVisitor, plateLines, canHeart, canReport } from '../../src/features/gingerbread/lane.ts'
import { PLOTS } from '../../src/features/gingerbread/plots.ts'
import { starter } from '../../src/features/gingerbread/format.ts'
import type { GbRow } from '../../src/features/gingerbread/types.ts'

const SLOTS = PLOTS.length
const T0 = Date.UTC(2026, 11, 16, 10)
const row = (owner: string, hearts: number, hoursAgo: number, o: Partial<GbRow> = {}): GbRow => ({
  owner,
  username: owner,
  name: `House ${owner}`,
  hearts,
  rev: 1,
  created_at: new Date(T0 - hoursAgo * 3_600_000).toISOString(),
  body: starter('cottage'),
  mine: false,
  hearted: false,
  hidden: false,
  ...o,
})
const samples = Array.from({ length: 12 }, (_, i) => row(`sample:${i + 1}`, 0, 100 - i, { demo: true, username: '' }))

test('the lane has 7 plots', () => assert.equal(SLOTS, 7))

test('picks: 4 most loved (then oldest), 3 newest, 4 spotlights, no hidden, no repeats', () => {
  const rows = [
    row('a', 5, 10),
    row('b', 9, 20),
    row('c', 5, 30),
    row('d', 1, 5),
    row('e', 2, 1, { hidden: true }),
    row('f', 0, 2),
    row('g', 0, 3),
    row('h', 0, 4),
    row('i', 0, 50),
    ...Array.from({ length: 8 }, (_, i) => row(`s${i}`, 0, 60 + i)),
  ]
  const p = pickLane(rows, T0)
  assert.deepEqual(p.slice(0, 4).map((r) => r.owner), ['b', 'c', 'a', 'd'])
  assert.deepEqual(p.slice(4, 7).map((r) => r.owner), ['f', 'g', 'h'])
  assert.equal(p.length, 11)
  assert.deepEqual(p.map((r) => r.reason), [...Array(4).fill('loved'), ...Array(3).fill('new'), ...Array(4).fill('spotlight')])
  assert.equal(new Set(p.map((r) => r.owner)).size, 11)
  assert.ok(!p.some((r) => r.owner === 'e'))
})

test('compose: yours first (even hidden), then the picks in order, then samples, never twice', () => {
  const mine = row('me', 0, 1, { mine: true, hidden: true })
  const raw = pickLane([row('a', 3, 5), row('b', 2, 6), mine, row('c', 0, 1), row('d', 0, 2)], T0)
  const lane = composeLane(raw, mine, samples, SLOTS)
  assert.equal(lane.length, SLOTS)
  assert.deepEqual(lane.map((r) => r.owner), ['me', 'a', 'b', 'c', 'd', 'sample:1', 'sample:2'])
  assert.deepEqual(lane.map((r) => r.reason), ['yours', 'loved', 'loved', 'new', 'new', 'demo', 'demo'])
})

test('compose with 0, 3 and 10 real houses', () => {
  assert.deepEqual(composeLane([], null, samples, SLOTS).map((r) => r.owner), samples.slice(0, SLOTS).map((r) => r.owner))
  const three = pickLane([row('a', 1, 3), row('b', 0, 2), row('c', 0, 1)], T0)
  assert.deepEqual(composeLane(three, null, samples, SLOTS).map((r) => r.owner), ['a', 'c', 'b', 'sample:1', 'sample:2', 'sample:3', 'sample:4'])
  const ten = Array.from({ length: 10 }, (_, i) => row(`r${i}`, i < 6 ? 10 - i : 0, i))
  const mine = ten[9]
  const lane = composeLane(pickLane(ten, T0), { ...mine, mine: true }, samples, SLOTS)
  assert.deepEqual(lane.map((r) => r.reason), ['yours', 'loved', 'loved', 'loved', 'loved', 'new', 'new'])
  assert.ok(!lane.some((r) => r.demo))
  assert.equal(new Set(lane.map((r) => r.owner)).size, SLOTS)
})

test('a hidden house never shows unless it is yours', () => {
  const lane = composeLane([{ ...row('x', 4, 1, { hidden: true }), reason: 'loved' }], null, samples, SLOTS)
  assert.ok(!lane.some((r) => r.owner === 'x'))
})

test('the spotlight is stable within an hour and changes at the hour', () => {
  const many = Array.from({ length: 40 }, (_, i) => row(`p${i}`, 0, 100 + i))
  const at = (ms: number) => pickLane(many, ms).filter((r) => r.reason === 'spotlight').map((r) => r.owner).join()
  const h = Date.UTC(2026, 11, 16, 10)
  assert.equal(at(h), at(h + 59 * 60_000 + 59_000))
  assert.notEqual(at(h), at(h + 3_600_000))
  assert.equal(hourKey(h + 3_599_999), '2026121610')
  assert.equal(hourKey(h + 3_600_000), '2026121611')
})

test('the visitor plot: after yours, else the first; a house already on the lane stays where it is', () => {
  const mine = row('me', 0, 1, { mine: true })
  const lane = composeLane([], mine, samples, SLOTS)
  const v = row('zed', 2, 3)
  const a = placeVisitor(lane, v)
  assert.equal(a.slot, 1)
  assert.equal(a.lane[1].owner, 'zed')
  assert.equal(a.lane[1].reason, 'visitor')
  assert.equal(a.lane.length, SLOTS)
  const b = placeVisitor(composeLane([], null, samples, SLOTS), v)
  assert.equal(b.slot, 0)
  const c = placeVisitor(lane, samples[2])
  assert.equal(c.slot, 3)
  assert.equal(c.lane, lane)
})

test('plates: samples read "A bakery sample" with no hearts outside the demo', () => {
  assert.deepEqual(plateLines(row('ann', 3, 1), false, false), ['House ann', 'by ann', '3 hearts'])
  assert.deepEqual(plateLines(row('ann', 1, 1), false, false), ['House ann', 'by ann', '1 heart'])
  assert.deepEqual(plateLines(row('me', 0, 1, { mine: true }), false, false), ['House me', 'Your house', '0 hearts'])
  assert.deepEqual(plateLines(samples[0], false, false), ['House sample:1', 'A bakery sample', null])
  assert.deepEqual(plateLines({ ...samples[0], username: 'frostbyte', hearts: 31 }, true, true), ['House sample:1', 'by frostbyte', '31 hearts'])
  // the Supabase demo names the bakers but counts no hearts on samples, so it shows none and offers none
  assert.deepEqual(plateLines({ ...samples[0], username: 'frostbyte' }, true, false), ['House sample:1', 'by frostbyte', null])
  assert.equal(canHeart(samples[0], false), false)
  assert.equal(canHeart(samples[0], true), true)
  assert.equal(canHeart(row('me', 0, 1, { mine: true }), true), false)
  assert.equal(canReport(samples[0]), false)
  assert.equal(canReport(row('ann', 3, 1)), true)
})
