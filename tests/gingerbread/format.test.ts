/**
 * The house format (gingerbread.md §3, §12): round trips, rejects, clamps, dropped pieces, caps, and a fuzz that
 * never throws.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  COST,
  K,
  KINDS,
  LIMITS,
  S,
  houseHash,
  parseHouse,
  serializeHouse,
  starter,
  sugarOf,
  type HouseBody,
  type PieceV1,
} from '../../src/features/gingerbread/format.ts'
import { keepOnShell } from '../../src/features/gingerbread/surfaces.ts'
import { SAMPLES } from '../../src/features/gingerbread/demo.ts'

const body = (h: HouseBody) => ({ v: 1 as const, shell: h.shell, pieces: h.pieces })

test('every starter and sample survives a round trip unchanged', () => {
  const all = [...(['cottage', 'tower', 'chalet', 'blank'] as const).map((k) => starter(k)), ...SAMPLES.map((s) => s.body)]
  for (const h of all) {
    const text = serializeHouse(h)
    const back = parseHouse(text)
    assert.ok(back, text)
    assert.deepEqual(body(back), body(h))
    assert.equal(serializeHouse(back), text)
    assert.equal(houseHash(back), houseHash(h))
  }
})

test('the starters cost 6 sugar or less', () => {
  for (const k of ['cottage', 'tower', 'chalet', 'blank'] as const) assert.ok(sugarOf(starter(k)) <= 6, k)
})

test('rejects what isn’t a house', () => {
  for (const x of [null, undefined, 3, 'x', [], [1, 2], {}, { v: 2, shell: {}, pieces: [] }, { v: 1, shell: {} }, { v: 1, pieces: {} }])
    assert.equal(parseHouse(x), null, JSON.stringify(x))
  assert.equal(parseHouse('{"v":1,'), null, 'broken JSON')
  assert.equal(parseHouse('x'.repeat(LIMITS.bytes * 2 + 1)), null, 'oversize text')
  const many = { v: 1, shell: {}, pieces: Array.from({ length: LIMITS.pieces + 1 }, () => [K.gumdrop, S.board, 20, 20, 0, 0, 0]) }
  assert.equal(parseHouse(many), null, 'more than 140 pieces')
})

test('clamps or defaults every shell field', () => {
  const h = parseHouse({
    v: 1,
    shell: { plan: 'oval', w: 99, d: -4, st: 3, roof: 'dome', gf: 7, wall: 40, wp: 'x', rt: -1, rp: 9, ic: null, icc: 3.6, snow: 5, board: 'hex', bc: 9, lights: 2 },
    pieces: [],
  })
  assert.ok(h)
  assert.deepEqual(h.shell, {
    plan: 'rect',
    w: 9,
    d: 5,
    st: 2,
    roof: 'gable',
    gf: 1,
    wall: 5,
    wp: 'plain',
    rt: 0,
    rp: 'smooth',
    ic: 'drips',
    icc: 4,
    snow: 2,
    board: 'round',
    bc: 3,
    lights: 1,
  })
  assert.equal(parseHouse({ v: 1, shell: { plan: 'round', roof: 'gable' }, pieces: [] })?.shell.roof, 'cone')
})

test('drops unknown or invalid pieces instead of throwing', () => {
  const h = parseHouse({
    v: 1,
    shell: { plan: 'rect', roof: 'gable' },
    pieces: [
      [K.gumdrop, S.board, 16, 16, 0, 3, 1], // fine: on the board, clear of the house
      [99, S.board, 20, 20, 0, 3], // unknown kind
      [K.gumdrop, 12, 20, 20, 0, 3, 1], // no such surface
      [K.door, S.board, 0, 0, 0, 0, 0], // doors go on walls
      [K.gumdrop, S.roofC, 0, 4, 0, 0, 1], // 7 exists only on a hip roof
      [K.gumdrop, S.board, 1.5, 20, 0, 3, 1], // not an integer
      [K.gumdrop, S.board, 200, 20, 0, 3, 1], // u out of range
      [K.gumdrop, S.board, 20, 20, 9, 3, 1], // rot out of range
      [K.gumdrop, S.board, 20, 20, 0, 16, 1], // colour out of range
      [K.gumdrop, S.board, 20, 20, 0, 3, 1, 5], // too long
      'gumdrop',
      { k: 3 },
      [K.peppermint, S.board, 10, 20, 0, 3, 5], // no extra for peppermints: dropped extra
      [K.piping, S.board, -16, 20, 0, 3, 40], // clamped length, 4 m along the front
      [K.piping, S.front, 0, 12, 0, 3], // default length
      [K.door, S.front, 0, 6, 0, 0, 9], // back to the bottom, variant clamped
    ],
  })
  assert.ok(h)
  assert.deepEqual(h.pieces, [
    [K.gumdrop, S.board, 16, 16, 0, 3, 1],
    [K.peppermint, S.board, 10, 20, 0, 3],
    [K.piping, S.board, -16, 20, 0, 3, 16],
    [K.piping, S.front, 0, 12, 0, 3, 4],
    [K.door, S.front, 0, 0, 0, 0, 2],
  ])
  assert.equal(keepOnShell(h), h, 'each piece kept has room on its shell')
})

test('drops pieces past the caps and the sugar limit, in order', () => {
  const doors: PieceV1[] = [-12, 0, 12].map((u) => [K.door, S.front, u, 0, 0, 0, 0])
  // on the front lawn, clear of the house
  const lollies: PieceV1[] = Array.from({ length: 70 }, (_, i) => [K.lollipop, S.board, (i % 10) * 2 - 9, 12 + Math.floor(i / 10) * 2, 0, 0, 0])
  const h = parseHouse({ v: 1, shell: {}, pieces: [...doors, ...lollies] })
  assert.ok(h)
  assert.equal(keepOnShell(h), h)
  assert.equal(h.pieces.filter((p) => p[0] === K.door).length, LIMITS.doors)
  assert.equal(sugarOf(h), LIMITS.sugar)
  assert.equal(h.pieces.length, LIMITS.doors + LIMITS.sugar / 2)
})

test('a name is trimmed, collapsed and cut to 32 characters', () => {
  assert.equal(parseHouse({ v: 1, shell: {}, pieces: [] }, '  Gumdrop    Manor ')?.name, 'Gumdrop Manor')
  assert.equal(parseHouse({ v: 1, shell: {}, pieces: [], name: 'x'.repeat(40) })?.name.length, LIMITS.name)
})

test('COST covers every kind, and lines cost 1 per started metre', () => {
  assert.equal(COST.length, KINDS.length)
  const h = (ex: number): HouseBody => ({ v: 1, shell: starter('blank').shell, pieces: [[K.piping, S.front, 0, 8, 0, 0, ex]] })
  assert.deepEqual([1, 4, 5, 8, 9, 16].map((ex) => sugarOf(h(ex))), [1, 1, 2, 2, 3, 4])
})

function rng(seed: number) {
  let s = seed >>> 0
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32)
}
function junk(r: () => number, depth = 0): unknown {
  const x = r()
  if (depth > 3 || x < 0.2) return [null, true, -1, 0, 3.5, 1e9, 'v', '', NaN][Math.floor(r() * 9)]
  if (x < 0.5) return Array.from({ length: Math.floor(r() * 8) }, () => junk(r, depth + 1))
  if (x < 0.6) return Array.from({ length: Math.floor(r() * 8) }, () => Math.floor(r() * 40) - 10)
  const o: Record<string, unknown> = {}
  const keys = ['v', 'shell', 'pieces', 'plan', 'w', 'roof', 'name', 'x']
  for (let i = 0; i < 1 + r() * 5; i++) o[keys[Math.floor(r() * keys.length)]] = junk(r, depth + 1)
  if (r() < 0.5) o.v = 1
  if (r() < 0.5) o.pieces = Array.from({ length: Math.floor(r() * 30) }, () => Array.from({ length: 5 + Math.floor(r() * 4) }, () => Math.floor(r() * 30) - 5))
  return o
}

test('fuzz: 10k random blobs never throw, and whatever parses is stable and within the limits', () => {
  const r = rng(12345)
  let parsed = 0
  for (let i = 0; i < 10_000; i++) {
    const x = junk(r)
    const h = parseHouse(r() < 0.3 ? JSON.stringify(x) ?? 'null' : x)
    if (!h) continue
    parsed++
    assert.ok(sugarOf(h) <= LIMITS.sugar && h.pieces.length <= LIMITS.pieces)
    assert.ok(serializeHouse(h).length <= LIMITS.bytes)
    assert.equal(serializeHouse(parseHouse(serializeHouse(h))!), serializeHouse(h))
  }
  assert.ok(parsed > 1000, `only ${parsed} parsed`)
})
