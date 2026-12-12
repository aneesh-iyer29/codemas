/**
 * The lattice's geometry (tesseract.md §5, "The lattice" and "The home cell"), built once per page and kept: it's
 * small, and the atlas, which isn't, belongs to the scene. Everything is in a cell's frame with the room's centre at
 * the origin, so one geometry serves every instance:
 * - walls: each wall's outer quad (the corridor side: the atlas's fore-edges) and inner quad (the room side: its
 *   spines), alpha-tested, so you see into the room through the gaps above the books;
 * - solid: the walls' wood (uprights, boards, plinth, gallery beam, frieze, corner posts), the floor and ceiling slabs,
 *   the gallery round all four walls, and a stylised copy of the reading room (hearth, armchairs, island, tables,
 *   desk, catalogue, globe, tree, chandeliers);
 * - glow: the embers and flames, the lamps, the candles, the baubles and the star;
 * - the far tier's room: 4 opaque wall quads, whose gaps glow amber, and the 2 slab faces;
 * - the strings: line segments for the whole far block, relative to its centre cell.
 * The home cell's variants cut the door gap out of the back wall, frame it, and light it. Surfaces carry their
 * shading in their vertex colours, for the pocket's unlit materials.
 */
import * as THREE from 'three'
import { Asm, type ColorFn, type V3 } from '../../world/sectors/library/asm'
import { READING_ROOM } from '../../world/sectors/library/poi'
import { BAND, BOARD_T, GAP_GLOW, UPRIGHT_W, WALL_H } from './books'
import { BAY, cellHash, GAP, HALF, O, PERIOD, ROWS, TIER_TOP, TILE, WALL_DEPTH } from './lattice'

/** The room floor (the floor slab's top) in a cell's frame. */
export const FY = -O.y
/** The floor and ceiling slabs' thickness. */
const SLAB = HALF.y + FY
export type Block = { i: number; j: number; k: number }
/** The far block's half size in cells: 11 × 21 × 17 cells, or 7 × 13 × 11 on the low tier. */
export const FAR: Record<'high' | 'low', Block> = { high: { i: 5, j: 10, k: 8 }, low: { i: 3, j: 6, k: 5 } }
/** How far out from a wall's outer face the strings and rails run. */
export const STRING_OUT = 0.2
/**
 * Rails beyond the near ±2 cells stop at these offsets (cells): about 80 m up and down and 100 m along z, where the haze
 * is 70–85% (FogExp2 at 0.014). The design runs them to the block's edge; this keeps 50k tris of lines nobody sees.
 */
export const RAIL_FAR: Block = { i: 5, j: 6, k: 6 }

// ---- light and colour -----------------------------------------------------------------------------------------------
const LIGHT = new THREE.Vector3(0.3, 1, 0.5).normalize()
const shadeOf = (n: THREE.Vector3) => 0.62 + 0.38 * Math.max(0, n.dot(LIGHT))
/** The corridors' light, and the rooms' (warmer and brighter). */
const OUTSIDE = new THREE.Color('#ffd8a8')
const INSIDE = new THREE.Color('#ffe9c8').multiplyScalar(1.1)
const _n = new THREE.Vector3()

/** A small glow as an octahedron (8 tris, where an icosahedron takes 20): flames, candles, baubles, the star. */
const OCTA = new THREE.OctahedronGeometry(1, 0)
const _gm = new THREE.Matrix4()
const _gq = new THREE.Quaternion()
const _gs = new THREE.Vector3()
const _gp = new THREE.Vector3()
function gem(a: Asm, r: number | V3, color: string, pos: V3, intensity: number) {
  if (typeof r === 'number') _gs.setScalar(r)
  else _gs.set(r[0], r[1], r[2])
  a.add(OCTA, color, { glow: true, intensity }, _gm.compose(_gp.set(pos[0], pos[1], pos[2]), _gq, _gs))
}

/** A colour fn: the base colour times a tint, with the light baked in from the vertex normal. */
const bake = (hex: string, tint: THREE.Color = INSIDE, k = 1): ColorFn => (_p, n, out) => {
  out.set(hex).multiply(tint).multiplyScalar(k * shadeOf(n))
}

const C = {
  wood: '#5e3e28',
  woodDk: '#3b2617',
  board: '#4a3324',
  under: '#2e2014',
  joist: '#24180f',
  plank: '#7a5236',
  plaster: '#d9c4a0',
  stone: '#8a7a68',
  stoneLt: '#a39480',
  soot: '#1e1814',
  rug: '#8e2b2b',
  gold: '#c9a23a',
  brass: '#b08a3a',
  iron: '#3a3430',
  velvet: '#8e2b2b',
  velvetGn: '#3d6b4f',
  leaf: '#2f5a3a',
  bark: '#5a4033',
  cream: '#f1e8d2',
  // glows (Asm multiplies these by their intensity)
  ember: '#ff6a2a',
  flame: '#ffa040',
  lamp: '#ffd27a',
  shade: '#3f8a5a',
  candle: '#ffe2a0',
  star: '#ffe28a',
}

const CANDLE = new THREE.Color(1, 0.93, 0.82)
const MORNING = new THREE.Color(0.9, 0.95, 1.0)
/** A cell's tint: brightness 0.85–1.1, mostly candlelight, one in five morning. Home is plain. */
export function cellTint(i: number, j: number, k: number, out: THREE.Color): THREE.Color {
  if (!i && !j && !k) return out.setRGB(1, 1, 1)
  const h = cellHash(i, j, k)
  return out.copy((h >>> 16) % 5 ? CANDLE : MORNING).multiplyScalar(0.85 + 0.25 * ((h & 0xffff) / 0xffff))
}

// ---- walls ----------------------------------------------------------------------------------------------------------
/** A wall: its outward normal, the way u runs (left to right as seen from outside), its length and its distance out. */
export type Wall = { n: V3; t: V3; L: number; h: number }
/** 0 = +x, 1 = −x, 2 = +z, 3 = −z (the back wall, with home's door gap). */
export const WALLS: Wall[] = [
  { n: [1, 0, 0], t: [0, 0, -1], L: 2 * HALF.z, h: HALF.x },
  { n: [-1, 0, 0], t: [0, 0, 1], L: 2 * HALF.z, h: HALF.x },
  { n: [0, 0, 1], t: [1, 0, 0], L: 2 * HALF.x, h: HALF.z },
  { n: [0, 0, -1], t: [-1, 0, 0], L: 2 * HALF.x, h: HALF.z },
]
/** The point on wall w at along-wall u and height y above the room floor, `inset` in from the outer face. */
export function wallPoint(w: Wall, u: number, y: number, inset: number, out: THREE.Vector3): THREE.Vector3 {
  const a = w.h - inset, b = u - w.L / 2
  return out.set(w.n[0] * a + w.t[0] * b, FY + y, w.n[2] * a + w.t[2] * b)
}
/** The back wall's u range for home's door gap (x ∈ ±GAP.half, as u runs along −x). */
const BACK = WALLS[3]
const G0 = BACK.L / 2 - GAP.half
const G1 = BACK.L / 2 + GAP.half

/** A wall height as v in a band (not clamped: the far tier runs it on over the slabs' edges, into dark wood). */
const vOf = (band: 'fore' | 'spine', y: number) => BAND[band][0] + (BAND[band][1] - BAND[band][0]) * (y / WALL_H)

/** Non-indexed quads with uv and colour (no normals: unlit materials don't need them). */
class Quads {
  pos: number[] = []
  uv: number[] = []
  col: number[] = []
  private p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  quad(p: THREE.Vector3[], uv: number[], c: THREE.Color) {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(p[i].x, p[i].y, p[i].z)
      this.uv.push(uv[i * 2], uv[i * 2 + 1])
      this.col.push(c.r, c.g, c.b)
    }
  }
  /** A rectangle on wall w from (u0, y0) to (u1, y1), `inset` in, facing out (1) or in (−1), mapped to a band. */
  rect(w: Wall, u0: number, u1: number, y0: number, y1: number, inset: number, facing: 1 | -1, band: 'fore' | 'spine', c: THREE.Color) {
    // seen from its front, the quad runs left to right: u up from outside, u down from inside
    const [a, b] = facing > 0 ? [u0, u1] : [u1, u0]
    const p = this.p
    wallPoint(w, a, y0, inset, p[0])
    wallPoint(w, b, y0, inset, p[1])
    wallPoint(w, b, y1, inset, p[2])
    wallPoint(w, a, y1, inset, p[3])
    const va = vOf(band, y0), vb = vOf(band, y1)
    this.quad(p, [a / TILE, va, b / TILE, va, b / TILE, vb, a / TILE, vb], c)
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeBoundingSphere()
    return g
  }
}

const wallTint = (w: Wall, facing: 1 | -1) => {
  _n.set(w.n[0] * facing, 0, w.n[2] * facing)
  return new THREE.Color().copy(facing > 0 ? OUTSIDE : INSIDE).multiplyScalar(shadeOf(_n))
}

/** The four walls' outer and inner quads; `door` cuts home's gap out of the back wall. */
function wallsGeometry(door: boolean): THREE.BufferGeometry {
  const q = new Quads(), D = WALL_DEPTH
  WALLS.forEach((w, i) => {
    const out = wallTint(w, 1), inn = wallTint(w, -1)
    const spans: [number, number, number, number][] =
      door && i === 3 ? [[0, G0, 0, WALL_H], [G1, w.L, 0, WALL_H], [G0, G1, GAP.y1, WALL_H]] : [[0, w.L, 0, WALL_H]]
    for (const [u0, u1, y0, y1] of spans) {
      q.rect(w, u0, u1, y0, y1, 0, 1, 'fore', out)
      // the room face is shorter by the other walls' depth at each end
      const a = Math.max(u0, D), b = Math.min(u1, w.L - D)
      if (b > a) q.rect(w, a, b, y0, y1, D, -1, 'spine', inn)
    }
  })
  return q.build()
}

// ---- the room's wood, slabs, gallery and furnishings ----------------------------------------------------------------
/** A box on wall w: along-wall u0…u1, height y0…y1, depth in0…in1 from the outer face. */
function wallBox(a: Asm, w: Wall, u0: number, u1: number, y0: number, y1: number, in0: number, in1: number, color: ColorFn) {
  const c = wallPoint(w, (u0 + u1) / 2, (y0 + y1) / 2, (in0 + in1) / 2, _n)
  const along = u1 - u0, deep = in1 - in0
  if (Math.abs(w.t[0]) > 0.5) a.box(along, y1 - y0, deep, color, [c.x, c.y, c.z])
  else a.box(deep, y1 - y0, along, color, [c.x, c.y, c.z])
}

/** A point in the reading room (its x, height above its floor, its z) in the cell's frame. */
const room = (x: number, y: number, z: number): V3 => [x - O.x, FY + y, z - O.z]
/** The cell-frame z at `inset` in from the back wall's outer face. */
const backZ = (inset: number) => -HALF.z + inset

function wallWood(a: Asm, door: boolean) {
  const D = WALL_DEPTH, e = 0.005
  const wood = bake(C.wood, OUTSIDE), board = bake(C.board, OUTSIDE), dark = bake(C.woodDk, OUTSIDE)
  WALLS.forEach((w, i) => {
    const hole = door && i === 3
    for (let k = 1; k * BAY < w.L - 0.1; k++) {
      const u = k * BAY
      if (hole && Math.abs(u - w.L / 2) < GAP.half + UPRIGHT_W) continue
      wallBox(a, w, u - UPRIGHT_W / 2, u + UPRIGHT_W / 2, 0, WALL_H, e, D - e, wood)
    }
    const runs: [number, number][] = hole ? [[D, G0], [G1, w.L - D]] : [[D, w.L - D]]
    for (const [u0, u1] of runs) {
      for (const y of ROWS) wallBox(a, w, u0, u1, y - BOARD_T / 2, y + BOARD_T / 2, e, D - e, board)
      wallBox(a, w, u0, u1, 0, ROWS[0] - BOARD_T / 2, e, D - e, dark)
    }
    wallBox(a, w, D, w.L - D, TIER_TOP.lower, TIER_TOP.beam, e, D - e, dark)
    wallBox(a, w, D, w.L - D, TIER_TOP.upper, WALL_H, e, D - e, dark)
  })
  if (door) {
    // the gap's frame: a jamb either side through the wall's depth, a lintel, and the boards running on above it
    for (const u of [G0 - UPRIGHT_W / 2, G1 + UPRIGHT_W / 2]) wallBox(a, BACK, u - UPRIGHT_W / 2, u + UPRIGHT_W / 2, 0, WALL_H, 0.002, D, wood)
    wallBox(a, BACK, G0 - UPRIGHT_W, G1 + UPRIGHT_W, GAP.y1, GAP.y1 + BOARD_T, 0.002, D, wood)
    for (const y of ROWS) if (y - BOARD_T / 2 > GAP.y1 + BOARD_T) wallBox(a, BACK, G0, G1, y - BOARD_T / 2, y + BOARD_T / 2, e, D - e, board)
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) a.box(D, WALL_H, D, wood, [sx * (HALF.x - D / 2), FY + WALL_H / 2, sz * (HALF.z - D / 2)])
}

function slabs(a: Asm) {
  const D = WALL_DEPTH
  const tone = (hex: string, tint: THREE.Color, k = 1) => new THREE.Color(hex).multiply(tint).multiplyScalar(k)
  const faces = (top: THREE.Color, side: THREE.Color, bottom: THREE.Color): ColorFn => (_p, n, out) => {
    out.copy(n.y > 0.5 ? top : n.y < -0.5 ? bottom : side).multiplyScalar(shadeOf(n))
  }
  const under = tone(C.under, OUTSIDE)
  a.box(2 * HALF.x, SLAB, 2 * HALF.z, faces(tone(C.plank, INSIDE), under, under), [0, FY - SLAB / 2, 0])
  a.box(2 * HALF.x, SLAB, 2 * HALF.z, faces(under, under, tone(C.plaster, INSIDE, 0.8)), [0, FY + WALL_H + SLAB / 2, 0])
  // joists under the floor, beams under the ceiling, and a red-and-gold rug
  for (const x of [-7.5, -2.5, 2.5, 7.5]) a.box(0.14, 0.03, 2 * HALF.z - 0.3, bake(C.joist, OUTSIDE), [x, -HALF.y - 0.015, 0])
  for (const x of [-6, -2, 2, 6]) a.box(0.3, 0.3, 2 * HALF.z - 2 * D, bake(C.woodDk), [x, FY + WALL_H - 0.15, 0])
  a.box(6.4, 0.02, 3.6, bake(C.rug), room(1.0, 0.01, -8.0))
  a.box(6.0, 0.02, 3.2, bake(C.gold, INSIDE, 0.7), room(1.0, 0.025, -8.0))
  a.box(5.6, 0.02, 2.8, bake(C.rug, INSIDE, 1.1), room(1.0, 0.04, -8.0))
}

/** The glow on the breast's back: the fire's colour at the floor, the far tier's gap amber at the lintel, dim at the top. */
const HEARTH_BACK = {
  hot: new THREE.Color('#ff9a48'),
  warm: new THREE.Color(GAP_GLOW).multiplyScalar(0.8),
  top: new THREE.Color(GAP_GLOW).multiplyScalar(0.3),
}

/** The hearth as the real one stands (poi.ts): stone piers and lintel, the breast to the ceiling, the mantel, embers. */
function hearth(a: Asm) {
  const x = READING_ROOM.FIRE.x - O.x
  const stone = bake(C.stone), light = bake(C.stoneLt)
  for (const s of [-1, 1]) a.box(0.7, 1.4, 0.88, light, [x + s * 1.25, FY + 0.7, backZ(0.46)])
  a.box(3.2, 0.45, 0.93, light, [x, FY + 1.62, backZ(0.485)])
  a.box(3.8, 0.12, 0.55, bake(C.woodDk), [x, FY + 1.91, backZ(0.75)])
  a.box(2.6, WALL_H - 1.97, 0.68, stone, [x, FY + (1.97 + WALL_H) / 2, backZ(0.36)])
  a.box(1.8, 1.4, 0.04, bake(C.soot), [x, FY + 0.7, backZ(WALL_DEPTH + 0.04)])
  a.box(3.9, 0.1, 1.3, bake(C.stone, INSIDE, 0.8), [x, FY + 0.05, backZ(1.55)])
  a.box(1.35, 0.05, 0.4, C.ember, [x, FY + 0.12, backZ(0.85)], 0, { glow: true, intensity: 2.6 })
  for (let i = 0; i < 3; i++) gem(a, [0.14, 0.32 - (i % 2) * 0.08, 0.1], C.flame, [x - 0.32 + i * 0.32, FY + 0.38, backZ(0.85)], 2.8)
  for (const s of [-1, 1]) {
    a.cyl(0.05, 0.05, 0.28, bake(C.cream), [x + s * 1.6, FY + 2.11, backZ(0.75)], 0, 6)
    gem(a, [0.04, 0.07, 0.04], C.candle, [x + s * 1.6, FY + 2.31, backZ(0.75)], 3)
  }
  // from the corridor behind, the breast's back glows with the fire through the shelves (the design's arrival): two
  // quads facing out just behind the boards, over the piers and lintel then the breast, hottest at the firebox
  const top = 1.62 + 0.45 / 2
  const warm: ColorFn = (p, _n, out) => {
    const h = p.y - FY
    if (h <= top) out.copy(HEARTH_BACK.hot).lerp(HEARTH_BACK.warm, h / top)
    else out.copy(HEARTH_BACK.warm).lerp(HEARTH_BACK.top, (h - top) / (WALL_H - top))
  }
  const back: [number, number, number][] = [[3.2, 0, top], [2.6, top, WALL_H]]
  for (const [w, y0, y1] of back) {
    _gm.makeRotationY(Math.PI).setPosition(x, FY + (y0 + y1) / 2, backZ(0.012))
    a.add(new THREE.PlaneGeometry(w, y1 - y0), warm, { glow: true, intensity: 1 }, _gm)
  }
}

/** The gallery: a deck reaching `depth` in from the outer faces all round, cut round the chimney breast, its rail. */
function gallery(a: Asm) {
  const G = READING_ROOM.GALLERY, D = WALL_DEPTH
  const deck = bake(C.wood), rail = bake(C.woodDk)
  const ix = HALF.x - D, iz = HALF.z - D // the room faces
  const fx = HALF.x - G.depth, fz = HALF.z - G.depth // the deck's front edge
  const dy = FY + G.y - 0.1, w = G.depth - D
  for (const [x0, x1] of G.runs) a.box(x1 - x0, 0.2, w, deck, [(x0 + x1) / 2 - O.x, dy, -(iz + fz) / 2])
  a.box(2 * ix, 0.2, w, deck, [0, dy, (iz + fz) / 2])
  for (const s of [-1, 1]) a.box(w, 0.2, 2 * fz, deck, [(s * (ix + fx)) / 2, dy, 0])
  // the rail's runs at the deck's front edge (the back one split round the breast)
  const b0 = G.runs[0][1] - O.x, b1 = G.runs[1][0] - O.x
  const rx = fx + 0.03, rz = fz + 0.03 // on the deck, just behind its front edge
  const runs: [number, number, number, number][] = [
    [-rx, -rz, b0, -rz],
    [b1, -rz, rx, -rz],
    [-rx, rz, rx, rz],
    [-rx, -rz, -rx, rz],
    [rx, -rz, rx, rz],
  ]
  for (const [x0, z0, x1, z1] of runs) {
    for (const [y, t] of [[G.rail, 0.07], [G.y + 0.15, 0.05]]) a.bar([x0, FY + y, z0], [x1, FY + y, z1], t, t, rail)
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / (2 * BAY)))
    for (let s = 0; s <= n; s++) {
      const t = s / n
      a.box(0.05, G.rail - G.y, 0.05, rail, [x0 + (x1 - x0) * t, FY + (G.y + G.rail) / 2, z0 + (z1 - z0) * t])
    }
  }
}

function furnishings(a: Asm) {
  const R = READING_ROOM, timber = bake(C.woodDk), wood = bake(C.wood), brass = bake(C.brass), iron = bake(C.iron)
  // the two armchairs either side of the hearth, shaped as the real ones (poi.ts armchair)
  const chair = (x: number, z: number, yaw: number, fabric: string) =>
    a.at(room(x, 0, z), yaw, () => {
      const f = bake(fabric), lt = bake(fabric, INSIDE, 1.12), dk = bake(fabric, INSIDE, 0.75)
      for (const [lx, lz] of [[-0.55, -0.42], [0.55, -0.42], [-0.55, 0.45], [0.55, 0.45]]) a.box(0.08, 0.1, 0.08, timber, [lx, 0.05, lz])
      a.box(1.32, 0.38, 1.08, f, [0, 0.29, 0])
      a.box(0.92, 0.16, 0.86, lt, [0, 0.54, 0.08])
      a.box(1.32, 0.98, 0.3, f, [0, 0.95, -0.4])
      a.box(0.96, 0.46, 0.14, lt, [0, 0.9, -0.33], [-0.08, 0, 0])
      for (const s of [-1, 1]) {
        a.box(0.22, 0.34, 1.06, f, [s * 0.56, 0.62, 0])
        a.box(0.24, 0.12, 1.06, dk, [s * 0.56, 0.84, 0])
        a.box(0.24, 0.52, 0.34, f, [s * 0.55, 1.2, -0.37])
      }
    })
  chair(R.CHAIR.x, R.CHAIR.z, R.CHAIR.yaw, C.velvet)
  chair(R.GREEN_CHAIR.x, R.GREEN_CHAIR.z, R.GREEN_CHAIR.yaw, C.velvetGn)
  // the island bookcase, with two bands of books
  const I = R.ISLAND
  a.box(I.w, I.h, I.d, wood, room(I.x, I.h / 2, I.z))
  for (let k = 0; k < 2; k++) a.box(I.w - 0.16, 0.34, I.d + 0.02, bake(k ? '#2b3550' : '#6b2737', INSIDE, 0.95), room(I.x, 0.5 + k * 0.95, I.z))
  // the reading tables, each with two banker's lamps
  for (const [cx, cz, tw] of R.TABLES) {
    a.box(tw, 0.07, 1.1, wood, room(cx, 0.84, cz))
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) a.box(0.08, 0.8, 0.08, timber, room(cx + sx * (tw / 2 - 0.15), 0.4, cz + sz * 0.42))
    for (const s of [-1, 1]) {
      const lx = cx + s * tw * 0.25
      a.box(0.05, 0.3, 0.05, brass, room(lx, 1.02, cz))
      a.box(0.36, 0.1, 0.16, C.shade, room(lx, 1.2, cz), 0, { glow: true, intensity: 1.3 })
      a.box(0.3, 0.03, 0.12, C.lamp, room(lx, 1.14, cz), 0, { glow: true, intensity: 2.2 })
    }
  }
  // the circulation desk, the card catalogue, the globe on its stand
  a.box(2.8, 1.1, 0.8, wood, room(R.DESK.x, 0.55, R.DESK.z))
  a.box(2.9, 0.05, 0.9, timber, room(R.DESK.x, 1.125, R.DESK.z))
  a.box(1.0, 1.3, 0.5, timber, room(R.CATALOGUE.x, 0.65, R.CATALOGUE.z))
  a.blob(0.48, bake('#2d5c5c'), room(R.GLOBE.x, 1.5, R.GLOBE.z), 0, 0)
  a.cyl(0.04, 0.06, 1.0, brass, room(R.GLOBE.x, 0.5, R.GLOBE.z), 0, 6)
  a.torus(0.53, 0.02, Math.PI, brass, room(R.GLOBE.x, 1.5, R.GLOBE.z), [0, Math.PI / 2, 0.4], [3, 8])
  // the tree, its baubles and its star
  const T = R.TREE
  a.box(0.22, 0.5, 0.22, bake(C.bark), room(T.x, 0.25, T.z))
  for (let k = 0; k < 3; k++) a.cone(1.25 - k * 0.32, 1.5, bake(C.leaf), room(T.x, 1.15 + k * 0.85, T.z), 0, 8)
  const baubles = ['#ff5a4a', '#ffd27a', '#7fd0ff', '#ff9ad8']
  for (let k = 0; k < 10; k++) {
    const ang = k * 2.4, t = k / 10, y = 0.75 + t * 2.3, r = 1.12 - t * 0.85
    gem(a, 0.08, baubles[k % 4], room(T.x + Math.cos(ang) * r, y, T.z + Math.sin(ang) * r), 1.8)
  }
  gem(a, [0.16, 0.2, 0.06], C.star, room(T.x, T.h + 0.1, T.z), 2.6)
  // the chandeliers: an iron ring on a rod from the ceiling, eight candles
  for (const [cx, cz] of R.CHANDELIERS) {
    a.torus(0.7, 0.04, Math.PI * 2, iron, room(cx, 5.9, cz), [Math.PI / 2, 0, 0], [3, 12])
    a.box(0.04, WALL_H - 5.9, 0.04, iron, room(cx, (5.9 + WALL_H) / 2, cz))
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2
      gem(a, [0.04, 0.09, 0.04], C.candle, room(cx + Math.cos(ang) * 0.7, 6.02, cz + Math.sin(ang) * 0.7), 2.2)
    }
  }
}

/** Home's door gap, lit warm from the library side: a radial gradient across the doorway, as the portal is there. */
function gapLight(a: Asm) {
  const cols = 8, rows = 14, w = GAP.half * 2, h = GAP.y1, z = backZ(WALL_DEPTH - 0.02)
  const inner = new THREE.Color('#fff0c8'), outer = new THREE.Color('#ffb45e'), c = new THREE.Color()
  const pos: number[] = [], col: number[] = []
  const at = (i: number, j: number) => {
    const u = i / cols, v = j / rows
    const d = Math.min(1, Math.hypot((u - 0.5) * 2, (v - 0.45) * 2 * (h / w) * 0.55))
    c.copy(inner).lerp(outer, d).multiplyScalar(1.9 - 0.6 * d)
    pos.push(-w / 2 + u * w, FY + v * h, z)
    col.push(c.r, c.g, c.b)
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) for (const [di, dj] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) at(i + di, j + dj)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  // Asm colours a part by a fn of each vertex in order: hand it the gradient that way
  let k = 0
  a.add(g, (_p, _nn, out) => {
    out.setRGB(col[k * 3], col[k * 3 + 1], col[k * 3 + 2])
    k++
  }, { glow: true, intensity: 1 })
}

function roomParts(a: Asm, door: boolean) {
  wallWood(a, door)
  slabs(a)
  hearth(a)
  gallery(a)
  furnishings(a)
  if (door) gapLight(a)
}

// ---- the far tier's room, and the strings ---------------------------------------------------------------------------
function farWallsGeometry(): THREE.BufferGeometry {
  const q = new Quads()
  // from the floor slab's underside to the ceiling slab's top, so the slabs' edges close the box
  for (const w of WALLS) q.rect(w, 0, w.L, -SLAB, WALL_H + SLAB, 0, 1, 'fore', wallTint(w, 1))
  return q.build()
}

function farSlabsGeometry(): THREE.BufferGeometry {
  const q = new Quads(), x = HALF.x, z = HALF.z, y = HALF.y
  const tone = (ny: number) => new THREE.Color(C.under).multiply(OUTSIDE).multiplyScalar(shadeOf(_n.set(0, ny, 0)))
  const v = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c)
  const uv = [0, 0, 1, 0, 1, 1, 0, 1] // unused: the slabs' material has no map
  q.quad([v(-x, y, z), v(x, y, z), v(x, y, -z), v(-x, y, -z)], uv, tone(1))
  q.quad([v(-x, -y, -z), v(x, -y, -z), v(x, -y, z), v(-x, -y, z)], uv, tone(-1))
  return q.build()
}

/**
 * The strings as line segments for the whole far block, relative to its centre cell (tesseract.md §5): a string
 * STRING_OUT out from every upright, straight through the block's height, in the columns within one cell of the
 * centre, and from every other upright beyond; and rails along the walls' feet and heads, 8 per cell within two cells
 * of the centre and the 4 at the feet beyond, out to RAIL_FAR.
 */
export function stringSegments(b: Block): Float32Array {
  const s: number[] = [], top = (b.j + 0.5) * PERIOD.y, p = new THREE.Vector3(), q = new THREE.Vector3()
  for (let di = -b.i; di <= b.i; di++)
    for (let dk = -b.k; dk <= b.k; dk++) {
      const near = Math.abs(di) <= 1 && Math.abs(dk) <= 1, ox = di * PERIOD.x, oz = dk * PERIOD.z
      for (const w of WALLS)
        for (let k = 1; k * BAY < w.L - 0.1; k++) {
          if (!near && k % 2) continue
          wallPoint(w, k * BAY, 0, -STRING_OUT, p)
          s.push(p.x + ox, -top, p.z + oz, p.x + ox, top, p.z + oz)
        }
    }
  for (let di = -b.i; di <= b.i; di++)
    for (let dj = -b.j; dj <= b.j; dj++)
      for (let dk = -b.k; dk <= b.k; dk++) {
        const near = Math.max(Math.abs(di), Math.abs(dj), Math.abs(dk)) <= 2
        if (!near && (Math.abs(di) > RAIL_FAR.i || Math.abs(dj) > RAIL_FAR.j || Math.abs(dk) > RAIL_FAR.k)) continue
        const ox = di * PERIOD.x, oy = dj * PERIOD.y, oz = dk * PERIOD.z
        for (const w of WALLS)
          for (const y of near ? [0, WALL_H] : [0]) {
            wallPoint(w, -STRING_OUT, y, -STRING_OUT, p)
            wallPoint(w, w.L + STRING_OUT, y, -STRING_OUT, q)
            s.push(p.x + ox, p.y + oy, p.z + oz, q.x + ox, q.y + oy, q.z + oz)
          }
      }
  return new Float32Array(s)
}

// ---- built once -----------------------------------------------------------------------------------------------------
export type LatticeGeometry = {
  walls: THREE.BufferGeometry
  solid: THREE.BufferGeometry
  glow: THREE.BufferGeometry
  homeWalls: THREE.BufferGeometry
  homeSolid: THREE.BufferGeometry
  homeGlow: THREE.BufferGeometry
  farWalls: THREE.BufferGeometry
  farSlabs: THREE.BufferGeometry
}
let _geo: LatticeGeometry | null = null
export function latticeGeometry(): LatticeGeometry {
  if (_geo) return _geo
  const built = (door: boolean) => {
    const a = new Asm()
    roomParts(a, door)
    const { solid, glow } = a.build().prop
    if (!solid || !glow) throw new Error('tesseract: empty room geometry')
    return { solid, glow }
  }
  const cell = built(false), home = built(true)
  _geo = {
    walls: wallsGeometry(false),
    solid: cell.solid,
    glow: cell.glow,
    homeWalls: wallsGeometry(true),
    homeSolid: home.solid,
    homeGlow: home.glow,
    farWalls: farWallsGeometry(),
    farSlabs: farSlabsGeometry(),
  }
  return _geo
}

const _strings = new Map<string, Float32Array>()
/** The strings for a block size, kept per page (a few hundred KB). */
export function latticeStrings(b: Block): Float32Array {
  const key = `${b.i}:${b.j}:${b.k}`
  let s = _strings.get(key)
  if (!s) _strings.set(key, (s = stringSegments(b)))
  return s
}

/** Tris in a geometry, for the census notes and the tests. */
export const trisOf = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3
