/**
 * The bakery's samples (gingerbread.md §6.4, build-gingerbread.md change 11): 12 houses, each piece legal where it sits
 * when placed in order, original names that pass the name check, and dates and hearts that follow the clock.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ALWAYS, SAMPLES, sampleBakedAt, sampleHearts, sampleScheduled } from '../../src/features/gingerbread/demo.ts'
import { LIMITS, parseHouse, serializeHouse, sugarOf } from '../../src/features/gingerbread/format.ts'
import { canPlace, reasonText } from '../../src/features/gingerbread/surfaces.ts'
import { houseNameProblem } from '../../src/features/gingerbread/moderation.ts'

test('12 samples, every piece placeable in order, within the limits', () => {
  assert.equal(SAMPLES.length, 12)
  const problems: string[] = []
  for (const s of SAMPLES) {
    const h = { v: 1 as const, shell: s.body.shell, pieces: [] as typeof s.body.pieces }
    s.body.pieces.forEach((p, i) => {
      const r = canPlace(h, p)
      if (!r.ok) problems.push(`${s.name} piece ${i} ${JSON.stringify(p)}: ${reasonText(r.reason, p[0])}`)
      h.pieces.push(p)
    })
    assert.ok(sugarOf(s.body) <= LIMITS.sugar, s.name)
    assert.equal(serializeHouse(parseHouse(serializeHouse(s.body))!), serializeHouse(s.body), s.name)
  }
  assert.deepEqual(problems, [])
})

test('sample names and bakers are unique, and the names pass the name check', () => {
  assert.equal(new Set(SAMPLES.map((s) => s.name)).size, 12)
  assert.equal(new Set(SAMPLES.map((s) => s.baker)).size, 12)
  for (const s of SAMPLES) assert.equal(houseNameProblem(s.name), null, s.name)
})

test('the first 7 samples are always on hand, the rest arrive 9 hours apart, and hearts grow to at most 99', () => {
  const day1 = Date.UTC(2026, 11, 14, 17)
  const H = 3_600_000
  const early = day1 - 10 * 86_400_000
  for (let i = 0; i < ALWAYS; i++) assert.ok(sampleBakedAt(i, day1, early) <= early, `sample ${i + 1} on hand early`)
  for (let i = 1; i < ALWAYS; i++) assert.ok(sampleBakedAt(i, day1, early) > sampleBakedAt(i - 1, day1, early), 'still in order')
  assert.ok(sampleBakedAt(ALWAYS, day1, early) > early, 'sample 8 not yet')
  const late = day1 + 10 * 86_400_000
  assert.equal(sampleBakedAt(4, day1, late), day1)
  assert.equal(sampleBakedAt(5, day1, late) - sampleBakedAt(4, day1, late), 9 * H)
  assert.equal(sampleHearts(0, sampleScheduled(0, day1), day1), 31)
  assert.equal(sampleHearts(0, sampleScheduled(0, day1) + 7 * H, day1), 32)
  assert.equal(sampleHearts(0, early, day1), 31)
  assert.equal(sampleHearts(11, day1 + 400 * 86_400_000, day1), 99)
  // the loved order holds at the start: bases fall with the sample number
  for (let i = 1; i < 12; i++) assert.ok(SAMPLES[i].base < SAMPLES[i - 1].base)
})
