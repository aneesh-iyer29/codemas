/**
 * Surfaces, picking and the rules (gingerbread.md §3.2–§3.6, §12): rays find every surface of every roof style, miss
 * outside, pieces win nearer hits, `canPlace` gives each reason, and `remapPieces` keeps, nudges or drops pieces.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { K, S, UNIT, starter, surfaceExists, type HouseBody, type PieceV1, type ShellV1 } from '../../src/features/gingerbread/format.ts'
import {
  canPlace,
  dims,
  frameAt,
  hitPiece,
  hitSurface,
  newFrame,
  pieceMatrix,
  reasonText,
  remapPieces,
  snap,
  surfaceSdf,
  surfaceSpan,
  type SurfaceHit,
} from '../../src/features/gingerbread/surfaces.ts'

const base = starter('blank').shell
const sh = (o: Partial<ShellV1>): ShellV1 => ({ ...base, ...o })
const SHELLS: [string, ShellV1][] = [
  ['gable', sh({ roof: 'gable' })],
  ['gable turned', sh({ roof: 'gable', gf: 1 })],
  ['steep', sh({ roof: 'steep', w: 9, d: 5 })],
  ['steep turned', sh({ roof: 'steep', gf: 1, st: 2 })],
  ['hip', sh({ roof: 'hip', w: 9, d: 6 })],
  ['hip square', sh({ roof: 'hip', w: 7, d: 7 })],
  ['hip deep', sh({ roof: 'hip', w: 5, d: 9 })],
  ['flat', sh({ roof: 'flat', st: 2 })],
  ['cone', sh({ plan: 'round', roof: 'cone', w: 7 })],
  ['dome', sh({ plan: 'round', roof: 'dome', w: 6, st: 2 })],
  ['square board', sh({ board: 'square' })],
]

/** Interior test points of a surface (m): its middle, and part way to each side. */
function samplePoints(s: ShellV1, id: number): [number, number][] {
  const span = surfaceSpan(s, id)!
  if (id === S.board) return [[0, 2.8], [2.6, 1.6], [-2.6, 1.6], [0, -3.1]]
  const mid = (span.v0 + span.v1) / 2
  const pts: [number, number][] = [[0, mid], [span.u * 0.4, mid * 0.8], [-span.u * 0.4, mid * 1.1]]
  return pts.filter(([u, v]) => surfaceSdf(s, id, u, v) < -0.1)
}

const F = newFrame()
const hit: SurfaceHit = { surface: -1, u: 0, v: 0, t: 0 }

test('a ray straight at any point of any surface hits that surface there', () => {
  for (const [name, s] of SHELLS)
    for (let id = 0; id <= 9; id++) {
      if (!surfaceExists(s, id)) continue
      const pts = samplePoints(s, id)
      assert.ok(pts.length > 0, `${name} ${id} has test points`)
      for (const [u, v] of pts) {
        assert.ok(frameAt(s, id, u, v, F))
        const ro = { x: F.p.x + F.n.x * 6, y: F.p.y + F.n.y * 6, z: F.p.z + F.n.z * 6 }
        const rd = { x: -F.n.x, y: -F.n.y, z: -F.n.z }
        assert.ok(hitSurface(s, ro, rd, hit), `${name} surface ${id} at ${u}, ${v}: no hit`)
        assert.equal(hit.surface, id, `${name} surface ${id} at ${u}, ${v}: hit ${hit.surface}`)
        assert.ok(Math.abs(hit.u - u) < 1e-3 && Math.abs(hit.v - v) < 1e-3, `${name} ${id}: (${hit.u}, ${hit.v}) for (${u}, ${v})`)
        assert.ok(Math.abs(hit.t - 6) < 1e-3)
      }
    }
})

test('frames are right-handed and unit length, normals point out', () => {
  for (const [name, s] of SHELLS)
    for (let id = 0; id <= 9; id++) {
      if (!surfaceExists(s, id)) continue
      for (const [u, v] of samplePoints(s, id)) {
        frameAt(s, id, u, v, F)
        const { t, b, n } = F
        const cx = t.y * b.z - t.z * b.y
        const cy = t.z * b.x - t.x * b.z
        const cz = t.x * b.y - t.y * b.x
        assert.ok(Math.abs(cx - n.x) + Math.abs(cy - n.y) + Math.abs(cz - n.z) < 1e-6, `${name} ${id}: t × b ≠ n`)
        assert.ok(Math.abs(Math.hypot(n.x, n.y, n.z) - 1) < 1e-6)
        const D = dims(s)
        // outward: away from the footprint's axis, or up
        const out = id === 0 || id === 9 ? n.y : (F.p.x * n.x + (F.p.z - D.zc) * n.z) / Math.max(1e-6, Math.hypot(F.p.x, F.p.z - D.zc)) + n.y
        assert.ok(out > 0, `${name} ${id}: normal points in`)
      }
    }
})

test('rays outside the surfaces miss', () => {
  for (const [name, s] of SHELLS) {
    assert.equal(hitSurface(s, { x: 0, y: 20, z: 20 }, { x: 0, y: 0, z: -1 }, hit), false, `${name}: over the house`)
    assert.equal(hitSurface(s, { x: 9, y: 1, z: 9 }, { x: 1, y: 0, z: 0 }, hit), false, `${name}: pointing away`)
    assert.equal(hitSurface(s, { x: 5, y: 3, z: 6 }, { x: 0, y: 1, z: 0 }, hit), false, `${name}: pointing up`)
    // down beside the board
    assert.equal(hitSurface(s, { x: 3.7, y: 5, z: 3.7 }, { x: 0, y: -1, z: 0 }, hit), false, `${name}: past the board`)
  }
})

test('a piece in front of its surface wins the nearer t', () => {
  const h: HouseBody = { v: 1, shell: base, pieces: [[K.gumdrop, S.front, 0, 10, 0, 0, 2]] }
  const ro = { x: 0, y: 1.25, z: 8 }
  const rd = { x: 0, y: 0, z: -1 }
  assert.ok(hitSurface(base, ro, rd, hit))
  const p = hitPiece(h, ro, rd)
  assert.ok(p)
  assert.equal(p.index, 0)
  assert.ok(p.t < hit.t)
  assert.equal(hitPiece(h, { x: 3, y: 1.25, z: 8 }, rd), null)
  // a line is picked along its beads
  const line: HouseBody = { v: 1, shell: base, pieces: [[K.piping, S.front, -8, 12, 0, 0, 12]] }
  assert.equal(hitPiece(line, { x: 0.3, y: 1.5, z: 8 }, rd)?.index, 0)
  assert.equal(hitPiece(line, { x: 0.3, y: 0.6, z: 8 }, rd), null)
})

test('snap: grid, fine grid, doors to the bottom, windows by their bottom edge, round walls wrap', () => {
  const at = (surface: number, u: number, v: number): SurfaceHit => ({ surface, u, v, t: 1 })
  assert.deepEqual(snap(base, at(S.front, 0.37, 1.13), K.gumdrop, false), [2, 10])
  assert.deepEqual(snap(base, at(S.front, 0.37, 1.13), K.gumdrop, true), [3, 9])
  assert.deepEqual(snap(base, at(S.front, 0.37, 1.13), K.door, false), [2, 0])
  assert.deepEqual(snap(base, at(S.front, 0, 1.4), K.window, false, 0), [0, 8])
  const round = sh({ plan: 'round', roof: 'cone', w: 6 })
  const half = Math.PI * 1.5
  assert.deepEqual(snap(round, at(S.front, half + 0.25, 1), K.gumdrop, false), [Math.round((-half + 0.25) / UNIT / 2) * 2, 8])
})

test('pieceMatrix stands upright pieces on world up and lays flush pieces on their surface', () => {
  const m = new Float32Array(16)
  assert.ok(pieceMatrix(base, [K.lollipop, S.board, 0, 20, 2, 0, 0], m))
  assert.deepEqual([m[4], m[5], m[6]].map((x) => Math.round(x * 1e6) / 1e6), [0, 1, 0])
  assert.ok(Math.abs(m[14] - 2.5) < 1e-6)
  assert.ok(pieceMatrix(base, [K.peppermint, S.front, 0, 8, 0, 0], m))
  const D = dims(base)
  assert.deepEqual([m[8], m[9], m[10]].map((x) => Math.round(x * 1e6) / 1e6), [0, 0, 1])
  assert.ok(Math.abs(m[14] - (D.zc + D.b)) < 1e-6 && Math.abs(m[13] - 1) < 1e-6)
  assert.equal(pieceMatrix(base, [K.lollipop, S.front, 0, 8, 0, 0, 0], m), false)
})

const house = (pieces: PieceV1[], o: Partial<ShellV1> = {}): HouseBody => ({ v: 1, shell: sh(o), pieces })
const reason = (h: HouseBody, p: PieceV1, ignore?: number) => {
  const r = canPlace(h, p, ignore)
  return r.ok ? 'ok' : r.reason
}

test('canPlace gives each reason', () => {
  const empty = house([])
  assert.equal(reason(empty, [K.gumdrop, S.front, 0, 8, 0, 0, 1]), 'ok')
  assert.equal(reason(empty, [K.lollipop, S.front, 0, 8, 0, 0, 0]), 'surface')
  assert.equal(reason(empty, [K.gumdrop, S.roofC, 0, 4, 0, 0, 1]), 'surface', 'no hip planes on a gable')
  assert.equal(reason(empty, [K.door, S.front, 0, 4, 0, 0, 0]), 'door-bottom')
  assert.equal(reason(empty, [K.gumdrop, S.front, 13, 8, 0, 0, 1]), 'edge', 'too near the corner')
  assert.equal(reason(empty, [K.window, S.front, 0, 1, 0, 0, 0]), 'edge', 'a window needs 0.3 m below it')
  assert.equal(reason(empty, [K.chimney, S.roofA, 0, 1, 0, 0, 0]), 'edge', 'chimneys keep 0.35 m from roof edges')
  assert.equal(reason(empty, [K.gumdrop, S.board, 0, 27, 0, 0, 1]), 'edge', 'board pieces keep 0.1 m from the rim')
  assert.equal(reason(empty, [K.lollipop, S.board, 0, 8, 0, 0, 0]), 'inside')
  assert.equal(reason(empty, [K.peppermint, S.board, 0, -4, 0, 0]), 'inside', 'flush under the house')
  const win = house([[K.window, S.front, 0, 8, 0, 0, 0]])
  assert.equal(reason(win, [K.window, S.front, 4, 8, 0, 0, 0]), 'overlap')
  assert.equal(reason(win, [K.window, S.front, 7, 8, 0, 0, 0]), 'ok', '0.175 m apart')
  assert.equal(reason(win, [K.gumdrop, S.front, 0, 10, 0, 0, 1]), 'ok', 'candies may cover openings')
  const gum = house([[K.gumdrop, S.front, 0, 8, 0, 0, 1]])
  assert.equal(reason(gum, [K.gumdrop, S.front, 0, 8, 0, 3, 2]), 'dup')
  assert.equal(reason(gum, [K.gumdrop, S.front, 1, 8, 0, 3, 2]), 'ok', '0.125 m apart')
  assert.equal(reason(gum, [K.gumdrop, S.front, 0, 8, 0, 3, 2], 0), 'ok', 'moving a piece onto itself')
  const doors = house([[K.door, S.front, -6, 0, 0, 0, 0], [K.door, S.back, 0, 0, 0, 0, 0]])
  assert.equal(reason(doors, [K.door, S.right, 0, 0, 0, 0, 0]), 'cap-doors')
  const chim = house([[K.chimney, S.roofA, -6, 9, 0, 0, 0], [K.chimney, S.roofB, 6, 9, 0, 0, 0]])
  assert.equal(reason(chim, [K.chimney, S.roofA, 6, 9, 0, 0, 0]), 'cap-chimneys')
  const wins: PieceV1[] = []
  for (const s of [S.front, S.back]) for (const u of [-10, 0, 10]) for (const v of [3, 10]) wins.push([K.window, s, u, v, 0, 0, 0])
  const twelve = house(wins, { st: 2 })
  assert.equal(twelve.pieces.every((p, i) => canPlace({ ...twelve, pieces: twelve.pieces.slice(0, i) }, p).ok), true)
  assert.equal(reason(twelve, [K.window, S.right, 0, 10, 0, 0, 0]), 'cap-windows')
  const sweet = house(Array.from({ length: 60 }, (_, i) => [K.lollipop, S.board, (i % 15) * 2 - 14, 18 + Math.floor(i / 15) * 2, 0, 0, 0] as PieceV1))
  assert.equal(reason(sweet, [K.gumdrop, S.front, 0, 8, 0, 0, 1]), 'sugar')
  assert.equal(reason(sweet, [K.door, S.front, 0, 0, 0, 0, 0]), 'ok', 'doors are free')
  // 140 pieces can't fit in 120 sugar, so this house is over both; the piece count is checked first
  const lots = house(Array.from({ length: 140 }, (_, i) => [K.piping, S.front, -8, (i % 16) + 1, 0, i % 16, 1] as PieceV1))
  assert.equal(reason(lots, [K.door, S.front, 0, 0, 0, 0, 0]), 'pieces')
  for (const r of ['surface', 'edge', 'door-bottom', 'overlap', 'inside', 'dup', 'sugar', 'cap-doors', 'cap-windows', 'cap-chimneys', 'pieces'] as const)
    assert.match(reasonText(r, K.gumdrop), /^[A-Z][^.]*[a-z0-9]$/, r)
})

test('remap: shrinking keeps centred pieces, nudges near ones, drops the rest', () => {
  const prev = sh({ w: 9, d: 7 })
  const next = sh({ w: 7, d: 7 })
  const pieces: PieceV1[] = [
    [K.gumdrop, S.front, 0, 8, 0, 0, 1], // centred: kept
    [K.gumdrop, S.front, 12, 8, 0, 0, 1], // 1.5 m: just past the new wall's reach (1.495 m), nudged in
    [K.gumdrop, S.front, 16, 8, 0, 0, 1], // 2.0 m: gone
    [K.window, S.front, 0, 8, 0, 0, 0], // kept
  ]
  const r = remapPieces(prev, next, pieces)
  assert.deepEqual(r.removed, [[2, pieces[2]]])
  assert.equal(r.moved, 1)
  assert.deepEqual(r.pieces[0], pieces[0])
  assert.equal(r.pieces[1][2], 11)
  assert.deepEqual(r.pieces[2], pieces[3])
  for (const p of r.pieces) assert.ok(canPlace({ v: 1, shell: next, pieces: [] }, p).ok)
})

test('remap: a hip roof turned gable drops what sat on its side planes; removed keeps the indices', () => {
  const hip = sh({ roof: 'hip', w: 9, d: 7 })
  const gable = sh({ roof: 'gable', w: 9, d: 7 })
  const pieces: PieceV1[] = [
    [K.gumdrop, S.roofA, 0, 4, 0, 0, 1],
    [K.gumdrop, S.roofC, 0, 3, 0, 0, 1],
    [K.gumdrop, S.roofB, 0, 4, 0, 0, 1],
    [K.gumdrop, S.roofD, 0, 3, 0, 0, 1],
  ]
  const r = remapPieces(hip, gable, pieces)
  assert.deepEqual(r.removed.map(([i]) => i), [1, 3])
  // putting the removed pieces back at their indices gives the original list
  const back = [...r.pieces]
  for (const [i, p] of r.removed) back.splice(i, 0, p)
  assert.deepEqual(back, pieces)
  // and a flat roof drops every roof piece
  assert.equal(remapPieces(hip, sh({ roof: 'flat', w: 9, d: 7 }), pieces).pieces.length, 0)
})
