/**
 * The pile's rules (fishing.md §4, build-lake.md "Tests"): where a catch goes, the replace rule and its ties, the
 * golden caps, the wraps (the presents' twelve papers), the demo's seed, untrusted storage, and two hours of four
 * players fishing through the rules.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  chooseSlot,
  cleanPile,
  BOT_HOLE,
  emptyPile,
  FAKE_FISHERS,
  FAKE_HOLES,
  FAKE_MAX,
  fakeDelay,
  fakeGift,
  GOLDEN_CAP,
  GOLDEN_ODDS,
  GOLDEN_PER_PLAYER,
  oklab,
  PAPERS,
  pickWrap,
  PILE_CAP,
  pileCount,
  REVEAL_CODE,
  rollGolden,
  seedCount,
  seedPile,
  validGift,
  WRAP_GOLDEN,
  wrapName,
} from '../../src/features/lake/lakePile.ts'
import type { LakeGift, Pile } from '../../src/features/lake/types.ts'
import { determinism, pileRun } from './harness.ts'

const gift = (slot: number, userId: string, caughtAt: number, o: Partial<LakeGift> = {}): LakeGift => ({
  slot,
  userId,
  username: userId,
  coat: '#c8324a',
  wrap: 0,
  golden: false,
  hole: 'poi-1',
  caughtAt,
  ...o,
})
/** A full pile whose slot s belongs to owner(s) = [userId, caughtAt]. */
const full = (owner: (s: number) => [string, number]): Pile =>
  Array.from({ length: PILE_CAP }, (_, s) => {
    const [u, t] = owner(s)
    return gift(s, u, t)
  })

test('a catch takes the lowest empty slot that is not avoided', () => {
  const pile = emptyPile()
  assert.deepEqual(chooseSlot(pile), { slot: 0, replaced: null })
  pile[0] = gift(0, 'a', 1)
  assert.deepEqual(chooseSlot(pile), { slot: 1, replaced: null })
  assert.deepEqual(chooseSlot(pile, [1, 2]), { slot: 3, replaced: null })
})

test('a full pile replaces the oldest gift of whoever has the most', () => {
  // a holds 70 (caught later), b 50 (caught earlier): the count decides, not the age
  const pile = full((s) => (s < 50 ? ['b', 1000 + s] : ['a', 5000 + (PILE_CAP - s)]))
  const pick = chooseSlot(pile)
  assert.ok(pick)
  assert.equal(pick.replaced?.userId, 'a')
  assert.equal(pick.slot, PILE_CAP - 1, "a's oldest gift is in the last slot")
})

test('ties on the count go to whose oldest gift is oldest, then the lower id', () => {
  const older = full((s) => (s % 2 ? ['a', 2000 + s] : ['b', 1000 + s]))
  assert.equal(chooseSlot(older)?.replaced?.userId, 'b')
  const same = full((s) => (s % 2 ? ['b', 1000 + (s >> 1)] : ['a', 1000 + (s >> 1)]))
  const pick = chooseSlot(same)
  assert.equal(pick?.replaced?.userId, 'a')
  assert.equal(pick?.slot, 0)
  // two of one player's gifts caught at once: the lower slot goes
  const twin = full((s) => ['a', s < 2 ? 500 : 1000 + s])
  assert.equal(chooseSlot(twin)?.slot, 0)
})

test('the replace rule runs on the whole pile, so an avoid list never picks which gift goes', () => {
  const pile = full((s) => (s < 70 ? ['a', 1000 + s] : ['b', 100 + s]))
  // a's oldest (slot 0) is avoided: it goes all the same, as with no list (0008: a '{0}' catch on a full pile
  // replaces slot 0)
  assert.equal(chooseSlot(pile, [0])?.slot, 0)
  assert.deepEqual(chooseSlot(pile, [0]), chooseSlot(pile))
  // all of a's gifts, or every slot, avoided: still a's oldest
  assert.equal(chooseSlot(pile, Array.from({ length: 70 }, (_, i) => i))?.slot, 0)
  assert.equal(chooseSlot(pile, Array.from({ length: PILE_CAP }, (_, i) => i))?.slot, 0)
  // nowhere only for an empty pile with every slot avoided
  assert.equal(chooseSlot(emptyPile(), Array.from({ length: PILE_CAP }, (_, i) => i)), null)
})

test('an empty slot that is avoided falls to the replace rule, so the count never passes the cap', () => {
  const pile = full((s) => [s < 60 ? 'a' : 'b', 1000 + s])
  pile[7] = null
  const pick = chooseSlot(pile, [7])
  assert.ok(pick?.replaced, 'replaces rather than filling the avoided slot')
  // the rule on the whole pile: b has 60 to a's 59, and b's oldest is slot 60
  assert.equal(pick?.slot, 60)
})

test('golden: the odds by quality, doubled at the tarn, under both caps', () => {
  const pile = emptyPile()
  for (const q of [0, 1, 2] as const) {
    assert.equal(rollGolden(pile, 'a', q, 'poi-1', GOLDEN_ODDS[q] - 1e-9), true)
    assert.equal(rollGolden(pile, 'a', q, 'poi-1', GOLDEN_ODDS[q]), false)
    assert.equal(rollGolden(pile, 'a', q, 'tarn-1', GOLDEN_ODDS[q] * 2 - 1e-9), true)
    assert.equal(rollGolden(pile, 'a', q, 'long-1', GOLDEN_ODDS[q] * 1.5), false)
  }
  for (let i = 0; i < GOLDEN_PER_PLAYER; i++) pile[i] = gift(i, 'a', i, { golden: true })
  assert.equal(rollGolden(pile, 'a', 2, 'poi-1', 0), false, 'a has their three')
  assert.equal(rollGolden(pile, 'b', 2, 'poi-1', 0), true)
  for (let i = GOLDEN_PER_PLAYER; i < GOLDEN_CAP; i++) pile[i] = gift(i, `p${i}`, i, { golden: true })
  assert.equal(rollGolden(pile, 'b', 2, 'poi-1', 0), false, 'the pile has its twelve')
})

test("the papers are the presents' twelve, in order", () => {
  const src = readFileSync(new URL('../../src/world/Presents.tsx', import.meta.url), 'utf8')
  const body = src.slice(src.indexOf('export const WRAPS'), src.indexOf(']\n', src.indexOf('export const WRAPS')))
  const pairs = [...body.matchAll(/\['(#[0-9a-fA-F]{6})',\s*'(#[0-9a-fA-F]{6})'\]/g)].map((m) => [m[1].toLowerCase(), m[2].toLowerCase()])
  assert.equal(pairs.length, 12)
  assert.deepEqual(
    PAPERS.map((p) => [p.hex.toLowerCase(), p.ink.toLowerCase()]),
    pairs,
  )
})

test('a wrap never uses a paper close to the catcher’s coat', () => {
  for (const p of PAPERS) {
    const c = oklab(p.hex)
    for (let i = 0; i < 40; i++) {
      const w = pickWrap(p.hex, i / 40, (i * 7) % 4 / 4)
      assert.ok(Number.isInteger(w) && w >= 0 && w <= 47)
      const q = oklab(PAPERS[w >> 2].hex)
      assert.ok(Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) >= 0.1, `${p.name} coat got ${PAPERS[w >> 2].name}`)
    }
  }
  // an unreadable coat may get any paper
  assert.equal(pickWrap('red', 0, 0), 0)
  assert.equal(pickWrap('red', 0.999, 0.999), 47)
  assert.equal(wrapName(25), `${PAPERS[6].name} polka dots`)
  assert.equal(wrapName(WRAP_GOLDEN), 'golden foil')
})

test("the demo's seed: the day's count in the lowest slots, at most 3 golden, in the window, the same every time", () => {
  const nowMs = Date.UTC(2026, 11, 16, 20)
  const d1 = Date.UTC(2026, 11, 14, 17)
  for (const day of [0, 1, 3, 6, 12]) {
    const pile = seedPile(day, nowMs, d1)
    const n = seedCount(day)
    assert.equal(pileCount(pile), n)
    assert.ok(pile.slice(0, n).every((g, i) => validGift(g, i)))
    assert.ok(pile.slice(n).every((g) => g === null))
    assert.ok(pile.filter((g) => g?.golden).length <= 3)
    for (const g of pile) if (g) assert.ok(g.caughtAt <= nowMs - 10 * 60_000 && g.caughtAt >= Math.min(d1, nowMs - 70 * 60_000))
    assert.deepEqual(seedPile(day, nowMs, d1), pile)
  }
  assert.equal(seedCount(3), 36)
  assert.equal(seedCount(12), 60)
  for (let k = 0; k < 30; k++) assert.ok(fakeDelay(k) >= 75_000 && fakeDelay(k) <= 150_000)
})

test("the demo's fake gifts take turns at the three holes, and the bot's hole's are frostbyte's", () => {
  assert.equal(BOT_HOLE, 'long-2')
  assert.equal(FAKE_FISHERS[0].username, 'frostbyte')
  let theirs = 0
  for (let k = 0; k < FAKE_MAX * 3; k++) {
    const slot = (k * 7) % PILE_CAP
    const g = fakeGift(k, slot, 1_000_000 + k)
    assert.ok(validGift(g, slot))
    assert.equal(g.hole, FAKE_HOLES[k % FAKE_HOLES.length])
    assert.equal(g.golden, false)
    if (g.hole === BOT_HOLE) {
      theirs++
      assert.equal(g.userId, FAKE_FISHERS[0].id)
      assert.equal(g.coat, FAKE_FISHERS[0].coat)
    }
  }
  assert.equal(theirs, FAKE_MAX)
  // what a reveal says came up (fishing.md §6): a wrap, then golden, a boot, a fish
  assert.deepEqual(REVEAL_CODE, { GOLDEN: WRAP_GOLDEN, BOOT: 49, FISH: 50 })
})

test('a pile read from storage keeps only well-formed gifts in their own slots', () => {
  assert.deepEqual(cleanPile('nope'), emptyPile())
  const raw: unknown[] = emptyPile()
  raw[0] = gift(0, 'a', 1)
  raw[1] = gift(2, 'a', 1) // the wrong slot
  raw[2] = { ...gift(2, 'a', 1), wrap: 48 } // golden is a flag, not a wrap
  raw[3] = { ...gift(3, 'a', 1), coat: 'red' }
  raw[4] = { ...gift(4, 'a', 1), caughtAt: Number.NaN }
  raw[5] = gift(5, 'b', 2, { golden: true, wrap: 47 })
  const pile = cleanPile(raw)
  assert.equal(pileCount(pile), 2)
  assert.ok(pile[0] && pile[5])
})

test('two hours of four players: the cap, one gift a slot, the caps on golden, only the top holder replaced', () => {
  const r = pileRun(2)
  assert.deepEqual(r.errors, [])
  assert.ok(r.count <= PILE_CAP)
  assert.ok(r.replaced > 0, 'the pile filled and kept turning over')
  assert.ok(r.byPlayer['u-new'] >= 1, 'the newcomer has a gift under the tree')
  assert.deepEqual(determinism(), [])
})
