/**
 * The books on the lattice's walls (tesseract.md §5). One tile of shelving, TILE wide and 8.2 m tall, is laid out once
 * from a seed and repeats round every room. The atlas paints it twice, one 1024 × 1024 band each:
 * - the fore-edges seen from the corridor (v 0.5…1): parchment page blocks between thin cover edges, with the gaps
 *   between and above the books painted amber under alpha 0, so the far tier (drawn without an alpha test) shows lit
 *   gaps from the same texture;
 * - the spines seen from inside the room (v 0…0.5): leather with gilt bands.
 * Both bands use the same layout at the same u (the room-side quads run their u the other way), so a book is the same
 * book from both sides. The layout and the lookup are pure and touch no DOM, so the aim and the tests share them.
 */
import * as THREE from 'three'
import { LEATHERS } from '../../world/sectors/library/kit'
import { rand } from '../../world/sectors/library/asm'
import { BAY, ROWS, ROWS_LOWER, TIER_TOP, TILE } from './lattice'

const ROWS_LOWER_TOP = ROWS_LOWER[ROWS_LOWER.length - 1]

/** The wall's full height (the frieze's top), which one band spans. */
export const WALL_H = TIER_TOP.frieze
export const ATLAS = { w: 1024, band: 1024, h: 2048 }
/** v ranges of the two bands (a texel's margin each side, so mipmaps don't bleed one band into the other much). */
export const BAND = { fore: [0.5, 1] as const, spine: [0, 0.5] as const }

export const SPINES = [...LEATHERS, '#c9a23a', '#e0d2b0', '#3e6e6e', '#8e2b2b', '#2b3550']
const WOOD = '#5e3e28'
const WOOD_DK = '#3b2617'
const BOARD = '#4a3324'
const GILT = '#c9a23a'
/** Light through the gaps, as the far tier shows it. */
export const GAP_GLOW = '#ffb45e'

/** A shelf board's thickness and the uprights' width (as poi.ts's bookcases). */
export const BOARD_T = 0.06
export const UPRIGHT_W = 0.07

export type Book = {
  /** metres along the tile */
  x0: number
  x1: number
  /** height above its board's top */
  h: number
  /** index into SPINES */
  c: number
  /** the page block's shade (0…1 between #d9c8a4 and #f1e6cc) */
  page: number
  /** gilt bands on its spine */
  gilt: boolean
}
export type Shelf = {
  /** the board's top above the room floor (books stand here) */
  y: number
  /** the tallest a book may be on it */
  room: number
  books: Book[]
}

let _layout: Shelf[] | null = null
/** The tile's shelves, bottom to top, each with its books in order along the tile. */
export function layout(): Shelf[] {
  if (_layout) return _layout
  const r = rand(4114)
  // where each shelf's space ends: under the next board, or under the gallery beam and the frieze for the tiers' tops
  const last = ROWS.length - 1, lowerTop = ROWS.indexOf(ROWS_LOWER_TOP)
  const ceil = ROWS.map((_, i) => (i === lowerTop ? TIER_TOP.lower : i === last ? TIER_TOP.upper : ROWS[i + 1] - BOARD_T / 2))
  _layout = ROWS.map((y0, i) => {
    const y = y0 + BOARD_T / 2
    const room = ceil[i] - y - 0.02
    const books: Book[] = []
    for (const [a, b] of [
      [UPRIGHT_W / 2 + 0.008, BAY - UPRIGHT_W / 2 - 0.008],
      [BAY + UPRIGHT_W / 2 + 0.008, TILE - UPRIGHT_W / 2 - 0.008],
    ]) {
      let x = a
      while (true) {
        const w = 0.045 + r() * 0.06
        if (x + w > b) break
        if (r() < 0.035) {
          x += w + 0.004 // a missing book
          continue
        }
        const h = Math.min(room, 0.2 + r() * 0.25)
        books.push({ x0: x, x1: x + w, h, c: Math.floor(r() * SPINES.length), page: r(), gilt: r() < 0.55 })
        x += w + 0.003 + r() * 0.004
      }
    }
    return { y, room, books }
  })
  return _layout
}

/** The shelf whose books span height v above the room floor (between its board and the tallest book's room), or −1. */
export function shelfAt(v: number): number {
  const L = layout()
  for (let i = L.length - 1; i >= 0; i--) {
    if (v >= L[i].y) return v <= L[i].y + L[i].room ? i : -1
  }
  return -1
}

/** The book at u (metres along the tile, wrapped) and height v on shelf `row`, or −1 in a gap. */
export function bookAt(row: number, u: number, v?: number): number {
  const L = layout()
  const s = L[row]
  if (!s) return -1
  const x = ((u % TILE) + TILE) % TILE
  let lo = 0, hi = s.books.length - 1
  while (lo <= hi) {
    const m = (lo + hi) >> 1
    const b = s.books[m]
    if (x < b.x0) hi = m - 1
    else if (x > b.x1) lo = m + 1
    else return v === undefined || (v >= s.y && v <= s.y + b.h) ? m : -1
  }
  return -1
}

// ---- the atlas ----------------------------------------------------------------------------------------------------
const _c = new THREE.Color()
type RGB = [number, number, number]
/** A colour scaled by k (in linear light, as THREE.Color holds it) as sRGB bytes, which is what the texture stores. */
const srgb = (c: string | THREE.Color, k = 1): RGB => {
  ;(typeof c === 'string' ? _c.set(c) : _c.copy(c)).multiplyScalar(k).convertLinearToSRGB()
  return [Math.min(255, Math.round(_c.r * 255)), Math.min(255, Math.round(_c.g * 255)), Math.min(255, Math.round(_c.b * 255))]
}

/** Paints the atlas: about 2 million texels, some 15 ms. The caller disposes it. */
export function buildAtlas(maxAnisotropy = 1): THREE.DataTexture {
  const { w: W, band: B } = ATLAS
  const data = new Uint8Array(W * ATLAS.h * 4)
  const px = W / TILE // texels per metre across
  const py = B / WALL_H // and up
  const X = (m: number) => Math.round(m * px)
  const Y = (m: number) => Math.round(m * py)
  /** Fills a rectangle of band `b` (0 spines, 1 fore-edges) in texels, x wrapping round the tile. */
  const fill = (b: number, x0: number, x1: number, y0: number, y1: number, c: RGB, a = 255) => {
    const r0 = Math.max(0, y0), r1 = Math.min(B, y1)
    for (let y = r0; y < r1; y++) {
      const row = (b * B + y) * W
      for (let x = x0; x < x1; x++) {
        const o = (row + (((x % W) + W) % W)) * 4
        data[o] = c[0]
        data[o + 1] = c[1]
        data[o + 2] = c[2]
        data[o + 3] = a
      }
    }
  }
  // gaps: amber light from the corridor side's view, warm dark from the room's (both alpha 0)
  fill(1, 0, W, 0, B, srgb(GAP_GLOW), 0)
  fill(0, 0, W, 0, B, srgb(WOOD_DK, 0.8), 0)
  const L = layout()
  const pageLo = new THREE.Color('#d9c8a4'), pageHi = new THREE.Color('#f1e6cc'), page = new THREE.Color()
  for (const s of L) {
    for (const bk of s.books) {
      const x0 = X(bk.x0), x1 = Math.max(x0 + 2, X(bk.x1)), y0 = Y(s.y), y1 = Math.max(y0 + 2, Y(s.y + bk.h))
      const leather = SPINES[bk.c]
      // fore-edge: the covers' edges round a page block with its fine vertical lines (the pages stand upright)
      page.copy(pageLo).lerp(pageHi, bk.page)
      const p = srgb(page, 0.85), line = srgb(page, 0.85 * 0.94)
      fill(1, x0, x1, y0, y1, srgb(leather, 0.9))
      fill(1, x0 + 1, x1 - 1, y0 + 1, y1 - 2, p)
      for (let x = x0 + 2; x < x1 - 1; x += 3) fill(1, x, x + 1, y0 + 1, y1 - 2, line)
      // spine: leather, a little darker at the edges, gilt bands near the head and the tail
      const sp = srgb(leather), dk = srgb(leather, 0.72)
      fill(0, x0, x1, y0, y1, sp)
      fill(0, x0, x0 + 1, y0, y1, dk)
      fill(0, x1 - 1, x1, y0, y1, dk)
      if (bk.gilt && y1 - y0 > 12) {
        const g = srgb(GILT)
        for (const f of [0.12, 0.2, 0.8, 0.88]) {
          const yy = y0 + Math.round((y1 - y0) * f)
          fill(0, x0 + 1, x1 - 1, yy, yy + 1, g)
        }
      }
    }
  }
  // shelf boards, the plinth, the gallery beam and the frieze, then the uprights over everything
  for (const b of [0, 1]) {
    const wood = srgb(BOARD, b ? 0.95 : 1.05)
    for (const y0 of ROWS) fill(b, 0, W, Y(y0 - BOARD_T / 2), Y(y0 + BOARD_T / 2), wood)
    fill(b, 0, W, 0, Y(ROWS[0] - BOARD_T / 2), srgb(WOOD, 0.8))
    fill(b, 0, W, Y(TIER_TOP.lower), Y(TIER_TOP.beam), srgb(WOOD, 0.75))
    fill(b, 0, W, Y(TIER_TOP.upper), B, srgb(WOOD, 0.7))
    fill(b, 0, W, Y(TIER_TOP.frieze - 0.32), Y(TIER_TOP.frieze - 0.3), srgb(GILT, 0.8))
    const up = srgb(WOOD, b ? 0.9 : 1)
    for (const u of [0, BAY, TILE]) fill(b, X(u - UPRIGHT_W / 2), X(u + UPRIGHT_W / 2), 0, B, up)
  }
  const tex = new THREE.DataTexture(data, W, ATLAS.h, THREE.RGBAFormat, THREE.UnsignedByteType)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = Math.min(8, maxAnisotropy)
  tex.needsUpdate = true
  return tex
}

/** A wall height (m above the room floor) as v in a band. */
export const bandV = (band: 'fore' | 'spine', y: number) => {
  const [a, b] = BAND[band]
  return a + (b - a) * Math.min(1, Math.max(0, y / WALL_H))
}
