/**
 * The pocket's books (tesseract.md §5, the wall texture): the tile's layout, the lookup the aim uses, and the atlas
 * painted from them. Pure: no DOM, no WebGL.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ATLAS, bookAt, buildAtlas, GAP_GLOW, layout, shelfAt, UPRIGHT_W, WALL_H } from '../../src/features/tesseract/books.ts'
import { BAY, ROWS, TILE } from '../../src/features/tesseract/lattice.ts'

test('a shelf on every row, its books in order inside the bays, 4.5–10.5 cm wide and 20–45 cm tall', () => {
  const L = layout()
  assert.equal(L.length, ROWS.length)
  let books = 0
  for (const s of L) {
    let last = -Infinity
    for (const b of s.books) {
      assert.ok(b.x0 > last, 'in order, apart')
      last = b.x1
      const w = b.x1 - b.x0
      assert.ok(w >= 0.045 - 1e-9 && w <= 0.105 + 1e-9, `width ${w}`)
      assert.ok(b.h >= 0.2 - 1e-9 && b.h <= 0.45 + 1e-9 && b.h <= s.room, `height ${b.h}`)
      for (const u of [0, BAY, TILE]) assert.ok(b.x1 <= u - UPRIGHT_W / 2 || b.x0 >= u + UPRIGHT_W / 2, 'clear of the uprights')
      books++
    }
  }
  assert.ok(books > 300, `${books} books on a tile`)
  assert.equal(layout(), L, 'laid out once')
})

test('bookAt finds every book at its middle, along the wall either way, and nothing above it or on an upright', () => {
  layout().forEach((s, row) =>
    s.books.forEach((b, i) => {
      const u = (b.x0 + b.x1) / 2
      assert.equal(bookAt(row, u), i)
      assert.equal(bookAt(row, u + 3 * TILE), i)
      assert.equal(bookAt(row, u - TILE), i)
      assert.equal(bookAt(row, u, s.y + b.h / 2), i)
      assert.equal(bookAt(row, u, s.y + b.h + 0.01), -1)
    }),
  )
  assert.equal(bookAt(0, 0), -1)
  assert.equal(bookAt(0, BAY), -1)
  assert.equal(bookAt(ROWS.length, 1), -1)
})

test('shelfAt: a height among a shelf’s books names it; one on a board names none', () => {
  layout().forEach((s, row) => assert.equal(shelfAt(s.y + 0.1), row))
  assert.equal(shelfAt(ROWS[1]), -1)
  assert.equal(shelfAt(0.02), -1)
})

test('the atlas: books opaque in both bands, the gap above a book see-through and amber in the fore band', () => {
  const tex = buildAtlas()
  const d = tex.image.data as Uint8Array
  const { w: W, band: B } = ATLAS
  const at = (band: 0 | 1, u: number, y: number) => ((band * B + Math.floor((y / WALL_H) * B)) * W + Math.floor((u / TILE) * W)) * 4
  const amber = [0xff, 0xb4, 0x5e]
  assert.equal(GAP_GLOW, '#ffb45e')
  let gaps = 0
  for (const s of layout())
    for (const b of s.books) {
      const u = (b.x0 + b.x1) / 2
      for (const band of [0, 1] as const) assert.equal(d[at(band, u, s.y + b.h / 2) + 3], 255)
      if (b.h + 0.06 < s.room) {
        const o = at(1, u, s.y + b.h + 0.05)
        assert.equal(d[o + 3], 0)
        for (let c = 0; c < 3; c++) assert.ok(Math.abs(d[o + c] - amber[c]) <= 2, `amber ${d[o]},${d[o + 1]},${d[o + 2]}`)
        assert.equal(d[at(0, u, s.y + b.h + 0.05) + 3], 0)
        gaps++
      }
    }
  assert.ok(gaps > 300)
  tex.dispose()
})
