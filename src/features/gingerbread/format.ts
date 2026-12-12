/**
 * Gingerbread houses' data (gingerbread.md §3, §9.1): the piece kinds and their sugar, the palettes, the limits and
 * tuning, and the parser every house goes through, whether it comes from storage, the server, a draft or a dev hook.
 * Pure: imports nothing at runtime, so the tests and the server-parity check read it directly.
 *
 * A house is a shell (the body: plan, size, roof, colours, trims) plus up to 140 pieces stuck on its surfaces. A piece
 * is `[kind, surface, u, v, rot, colour, extra?]`, every field a small integer: u and v in eighths of a metre in the
 * surface's own frame (surfaces.ts), `rot` in steps of 45°, `colour` an index into CANDY, and `extra` a size, a variant
 * or a line's length in quarter-metres.
 */

export const GB_VERSION = 1

/** Index = the id stored in JSON. Append-only: never reorder or remove a kind (old houses must keep rendering). */
export const KINDS = [
  'door',
  'window',
  'chimney',
  'gumdrop',
  'peppermint',
  'cane',
  'lollipop',
  'piping',
  'licorice',
  'sprinkles',
  'hearts',
  'buttons',
  'friend',
  'drift',
  'tree',
  'wreath',
  'lamp',
  'snowman',
] as const
export type Kind = (typeof KINDS)[number]

/** Kind ids by name. */
export const K = {
  door: 0,
  window: 1,
  chimney: 2,
  gumdrop: 3,
  peppermint: 4,
  cane: 5,
  lollipop: 6,
  piping: 7,
  licorice: 8,
  sprinkles: 9,
  hearts: 10,
  buttons: 11,
  friend: 12,
  drift: 13,
  tree: 14,
  wreath: 15,
  lamp: 16,
  snowman: 17,
} as const satisfies Record<Kind, number>

/**
 * Sugar by kind id. Lines (piping, licorice) cost 1 per started metre instead (`lineCost`). 0007_gingerbread.sql's
 * `gingerbread_valid` holds the same numbers, and a test keeps them in step.
 */
export const COST: readonly number[] = [0, 1, 2, 1, 1, 1, 2, 0, 0, 1, 1, 1, 2, 1, 2, 1, 2, 2]

/** Per house. The server checks the same limits (0007_gingerbread.sql). */
export const LIMITS = { pieces: 140, sugar: 120, bytes: 8192, doors: 2, windows: 12, chimneys: 2, name: 32 } as const

/** The largest `extra` by kind id, or -1 for kinds without one. Lines run 1 to 16 quarter-metres. */
export const EXTRA_MAX: readonly number[] = [2, 3, 2, 2, -1, -1, 1, 16, 16, -1, -1, -1, -1, 2, 1, -1, -1, -1]

export const isLine = (k: number) => k === K.piping || k === K.licorice
export const isOpening = (k: number) => k === K.door || k === K.window
/** A line's sugar: 1 per started metre of its `extra` quarter-metres. */
export const lineCost = (extra: number) => Math.ceil(Math.max(1, extra) / 4)
/** A piece's sugar. */
export const pieceCost = (p: PieceV1) => (isLine(p[0]) ? lineCost(p[6] ?? 4) : (COST[p[0]] ?? 0))

// ---- surfaces ------------------------------------------------------------------------------------------------------

/**
 * Surface ids (gingerbread.md §3.2). Rect: 1–4 are the front (+z), right (+x), back and left walls; 5–8 the roof
 * planes (gable and steep: 5 faces the front, or the right with the roof turned, and 6 the back or left; hip: 5 front,
 * 6 back, 7 right, 8 left); 9 the flat roof's top. Round: 1 is the round wall and 5 the cone or dome.
 */
export const S = { board: 0, front: 1, right: 2, back: 3, left: 4, roofA: 5, roofB: 6, roofC: 7, roofD: 8, top: 9 } as const
const M_BOARD = 1 << 0
const M_WALLS = (1 << 1) | (1 << 2) | (1 << 3) | (1 << 4)
const M_ROOF = (1 << 5) | (1 << 6) | (1 << 7) | (1 << 8)
const M_TOP = 1 << 9
const M_ANY = M_BOARD | M_WALLS | M_ROOF | M_TOP

/** The surfaces each kind may sit on, as bit masks over surface ids, by kind id (gingerbread.md §3.3). */
export const KIND_SURFACES: readonly number[] = [
  M_WALLS, // door
  M_WALLS, // window
  M_ROOF | M_TOP, // chimney
  M_ANY, // gumdrop
  M_BOARD | M_WALLS | M_ROOF, // peppermint
  M_BOARD | M_WALLS | M_ROOF, // cane
  M_BOARD | M_TOP, // lollipop
  M_BOARD | M_WALLS | M_ROOF, // piping
  M_BOARD | M_WALLS | M_ROOF, // licorice
  M_ANY, // sprinkles
  M_BOARD | M_WALLS | M_ROOF, // hearts
  M_WALLS | M_ROOF, // buttons
  M_BOARD | M_WALLS | M_TOP, // friend
  M_BOARD | M_ROOF | M_TOP, // drift
  M_BOARD | M_TOP, // tree
  M_WALLS, // wreath
  M_BOARD | M_TOP, // lamp
  M_BOARD | M_TOP, // snowman
]

export const isWall = (s: number) => s >= 1 && s <= 4
export const isRoof = (s: number) => s >= 5 && s <= 8
/** The flat faces whose v runs toward the front: the board and the flat roof's top. */
export const isFlatFace = (s: number) => s === S.board || s === S.top

/** Whether the surface exists on this shell. */
export function surfaceExists(sh: ShellV1, s: number): boolean {
  if (s === S.board || s === S.front) return true
  if (sh.plan === 'round') return s === S.roofA
  if (s >= 2 && s <= 4) return true
  if (s === S.roofA) return sh.roof !== 'flat'
  if (s === S.roofB) return sh.roof === 'gable' || sh.roof === 'steep' || sh.roof === 'hip'
  if (s === S.roofC || s === S.roofD) return sh.roof === 'hip'
  if (s === S.top) return sh.roof === 'flat'
  return false
}

/** Whether a kind may sit on a surface of this shell. */
export const kindFits = (sh: ShellV1, k: number, s: number) =>
  k >= 0 && k < KINDS.length && s >= 0 && s <= 9 && (KIND_SURFACES[k] & (1 << s)) !== 0 && surfaceExists(sh, s)

/**
 * Upright pieces stand on world up (lollipops, trees, lamps, snowmen, chimneys, and canes and friends on the board or
 * top); the rest lie flush on their surface.
 */
export function isUpright(k: number, s: number): boolean {
  if (k === K.lollipop || k === K.tree || k === K.lamp || k === K.snowman || k === K.chimney) return true
  if (k === K.cane) return s === S.board
  if (k === K.friend) return isFlatFace(s)
  return false
}

// ---- sizes ---------------------------------------------------------------------------------------------------------

/** Door width and height (m), every variant. */
export const DOOR = { w: 1.0, h: 1.9 } as const
/** Window width and height (m) by variant: square, arched, round, bay. */
export const WINDOWS: readonly (readonly [number, number])[] = [
  [0.7, 0.7],
  [0.7, 1.0],
  [0.7, 0.7],
  [1.1, 0.9],
]
/** An opening's width and height (m). */
export const openingSize = (k: number, extra: number): readonly [number, number] =>
  k === K.door ? [DOOR.w, DOOR.h] : (WINDOWS[Math.max(0, Math.min(3, extra))] ?? WINDOWS[0])

/** Uniform scale of a piece's template by its size (`extra`), for kinds that come in sizes. */
export function pieceScale(k: number, extra: number): number {
  if (k === K.gumdrop) return [0.72, 1, 1.43][extra] ?? 1
  if (k === K.lollipop) return [1, 1.58][extra] ?? 1
  if (k === K.drift) return [0.67, 1, 1.33][extra] ?? 1
  if (k === K.tree) return [1, 1.67][extra] ?? 1
  return 1
}

/** Footprint radius (m) at scale 1, by kind id: the edge rule's reach. Lines use LINE_R for their beads. */
const FOOT: readonly number[] = [0.5, 0.35, 0.3, 0.175, 0.15, 0.3, 0.22, 0, 0, 0.18, 0.14, 0.22, 0.22, 0.45, 0.35, 0.25, 0.15, 0.28]
/** Height (m) at scale 1 above the surface, by kind id (flush pieces: how far they stand out). */
const HEIGHT: readonly number[] = [1.9, 0.9, 0.95, 0.3, 0.06, 0.07, 1.2, 0.05, 0.06, 0.03, 0.05, 0.06, 0.06, 0.25, 1.2, 0.08, 1.5, 1.1]
/** Bead radius (m) of piping and licorice lines. */
export const LINE_R = { piping: 0.035, licorice: 0.045 } as const

/** A piece's footprint radius (m): how far it reaches across its surface from its anchor. */
export function footRadius(k: number, s: number, extra: number): number {
  if (k === K.cane && isUpright(k, s)) return 0.12
  if (k === K.friend && isUpright(k, s)) return 0.2
  return (FOOT[k] ?? 0.2) * pieceScale(k, extra)
}
/** A piece's height (m) above its surface. */
export function pieceHeight(k: number, s: number, extra: number): number {
  if (k === K.cane && isUpright(k, s)) return 0.85
  if (k === K.friend && isUpright(k, s)) return 0.62
  if (isOpening(k)) return openingSize(k, extra)[1]
  return (HEIGHT[k] ?? 0.1) * pieceScale(k, extra)
}

// ---- palettes ------------------------------------------------------------------------------------------------------

/** Piece colours and icing (gingerbread.md §5). */
export const CANDY: readonly string[] = [
  '#e8344e', // cherry
  '#ff6fa8', // bubblegum
  '#ff4f86', // raspberry
  '#ff8a2a', // tangerine
  '#ffd23f', // lemon
  '#7be07b', // apple
  '#2fb36a', // spearmint
  '#3fc6b8', // wintergreen
  '#5cc8ff', // blue raspberry
  '#2f9be0', // blueberry
  '#b98cff', // lavender
  '#9b6bff', // grape
  '#fff6f8', // icing white
  '#ffe7c2', // vanilla
  '#6b3a24', // chocolate
  '#2a1d22', // licorice
]
export const CANDY_NAMES: readonly string[] = [
  'Cherry',
  'Bubblegum',
  'Raspberry',
  'Tangerine',
  'Lemon',
  'Apple',
  'Spearmint',
  'Wintergreen',
  'Blue raspberry',
  'Blueberry',
  'Lavender',
  'Grape',
  'Icing white',
  'Vanilla',
  'Chocolate',
  'Licorice',
]
/** Walls. */
export const GINGER: readonly string[] = ['#c8803e', '#a3602b', '#e0a45e', '#7a4528', '#f0dcb4', '#eba2b0']
export const GINGER_NAMES: readonly string[] = ['Gingerbread', 'Molasses', 'Honey', 'Cocoa', 'Shortbread', 'Strawberry wafer']
/** Roofs. */
export const ROOF: readonly string[] = ['#b9733a', '#6e3d25', '#fff6f8', '#ffb3cf', '#b8f0d8', '#d9b8ff', '#d99a4e', '#c22a3a']
export const ROOF_NAMES: readonly string[] = [
  'Gingerbread',
  'Cocoa',
  'Icing',
  'Pink frosting',
  'Mint frosting',
  'Lilac frosting',
  'Caramel',
  'Licorice red',
]
/** Cake boards. */
export const BOARD_COLORS: readonly string[] = ['#fff6f8', '#c9f2df', '#ffd6e4', '#5a321f']
export const BOARD_NAMES: readonly string[] = ['Snow frosting', 'Mint', 'Pink', 'Chocolate']

// ---- tuning --------------------------------------------------------------------------------------------------------

/** u and v are stored in UNITs (m); placement snaps to GRID, or FINE with Alt. */
export const GRID = 0.25
export const FINE = 0.125
export const UNIT = 0.125
/** The cake board: a 7 m square (corner radius 0.4) or a 3.5 m radius disc, its top at house y 0. */
export const BOARD = 7.0
export const BOARD_R = 3.5
export const BOARD_CORNER = 0.4
export const BOARD_T = 0.16
/** The house's footprint is centred this far toward the back of its board (house z). */
export const HOUSE_Z = -0.5
export const OVERHANG = 0.25
/** Wall height (m) by storeys. */
export const WALL_H = [0, 2.4, 4.4] as const
/** Roof pitch (degrees). */
export const PITCH = { gable: 40, steep: 58, hip: 35, cone: 55 } as const
/** A dome's height over its radius. */
export const DOME_H = 0.75
/** The flat roof: its slab's top above the walls, and its wafer parapet's height and thickness (m). */
export const FLAT = { slab: 0.1, parapet: 0.35, wall: 0.12 } as const
/** No two pieces of a kind closer than this on one surface (m). */
export const DUP_R = 0.12
export const UNDO_MAX = 200
export const AUTOSAVE_MS = 500
/**
 * Where this device keeps a player's unbaked draft: the editor autosaves there, and the gallery's Remove keeps the
 * removed house there.
 */
export const draftKey = (uid: string) => `gb:draft:${uid}`
/** The model on a turntable, and on the showcase stand (P1). */
export const MODEL_SCALE = 1 / 12
export const SHOWCASE_SCALE = 1 / 10
/** The build camera (gingerbread.md §3.5): distances in world metres, angles in degrees, rates per CSS pixel. */
export const CAM = {
  dist: [0.55, 1.8],
  dist0: 1.05,
  tilt: [8, 70],
  tilt0: 28,
  fov: 40,
  spin: 0.0065,
  tiltRate: 0.004,
  inertia: 4,
  idleAfter: 20,
  idleSpin: 0.08,
} as const
/** The lane (gingerbread.md §3.8, build-gingerbread.md change 1): distances in metres from the player. */
export const LANE = {
  swapGuard: 9,
  decoLod1: 45,
  decoHide: 90,
  laneHide: 170,
  plateHide: 40,
  unload: 450,
  rebuild: 250,
  refreshDebounce: 30_000,
} as const
/** Server rules, kept the same by the local backend. */
export const BAKE_COOLDOWN = 10_000
export const BAKES_PER_DAY = 60
export const HEART_RATE = 30
export const REPORT_RATE = 10
export const REPORT_HIDE = 3

// ---- types ---------------------------------------------------------------------------------------------------------

export type Plan = 'rect' | 'round'
export type RoofStyle = 'gable' | 'steep' | 'hip' | 'flat' | 'cone' | 'dome'
export type WallPattern = 'plain' | 'bricks' | 'timber' | 'dots'
export type RoofPattern = 'smooth' | 'shingles' | 'wafers' | 'buttons'
export type Trim = 'drips' | 'scallops' | 'beads' | 'none'
export type BoardShape = 'round' | 'square'

export interface ShellV1 {
  plan: Plan
  /** Width in half-metres, 5–9 (the diameter on a round plan). */
  w: number
  /** Depth in half-metres, 5–9 (rect only). */
  d: number
  st: 1 | 2
  roof: RoofStyle
  /** Turn the roof: the gable faces the front and the ridge runs front to back. */
  gf: 0 | 1
  wall: number
  wp: WallPattern
  rt: number
  rp: RoofPattern
  ic: Trim
  icc: number
  snow: 0 | 1 | 2
  board: BoardShape
  bc: number
  lights: 0 | 1
}
/** [kind, surface, u, v, rot, colour, extra?]: u and v in eighths of a metre in the surface's frame. */
export type PieceV1 = [number, number, number, number, number, number, number?]
export interface HouseBody {
  v: 1
  shell: ShellV1
  pieces: PieceV1[]
}
export interface HouseV1 extends HouseBody {
  name: string
}

export const RECT_ROOFS: readonly RoofStyle[] = ['gable', 'steep', 'hip', 'flat']
export const ROUND_ROOFS: readonly RoofStyle[] = ['cone', 'dome']
export const WPS: readonly WallPattern[] = ['plain', 'bricks', 'timber', 'dots']
export const RPS: readonly RoofPattern[] = ['smooth', 'shingles', 'wafers', 'buttons']
export const TRIMS: readonly Trim[] = ['drips', 'scallops', 'beads', 'none']
export const BOARDS: readonly BoardShape[] = ['round', 'square']
const SHELL_KEYS = ['plan', 'w', 'd', 'st', 'roof', 'gf', 'wall', 'wp', 'rt', 'rp', 'ic', 'icc', 'snow', 'board', 'bc', 'lights'] as const

// ---- parsing -------------------------------------------------------------------------------------------------------

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
function int(x: unknown, lo: number, hi: number, dflt: number): number {
  const n = typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : dflt
}
const pick = <T extends string>(x: unknown, list: readonly T[], dflt: T): T => (list.includes(x as T) ? (x as T) : dflt)

/**
 * Characters newer Unicode gives NFKC forms that the server's Postgres (an older Unicode) doesn't: U+A7F1 and the
 * Legacy Computing Supplement, U+1CC00 to U+1CEBF. cleanName leaves them as they are, as the server does.
 */
const NFKC_NEWER = new RegExp(`([${String.fromCodePoint(0xa7f1)}${String.fromCodePoint(0x1cc00)}-${String.fromCodePoint(0x1cebf)}])`, 'u')
/**
 * A house name as it's stored, the server's way (save_gingerbread): NFKC first, so pasted fancy letters, full-width
 * forms and decomposed accents become the plain letters they stand for (all but NFKC_NEWER, with the text between
 * them normalized on its own), then runs of spaces, tabs and line breaks made one space, and trimmed.
 */
export const cleanName = (s: string) =>
  s
    .split(NFKC_NEWER)
    .map((part, i) => (i % 2 ? part : part.normalize('NFKC')))
    .join('')
    .replace(/[\t\n\v\f\r ]+/g, ' ')
    .trim()
/** The first `n` code points of a string (never half a surrogate pair). */
export const cutName = (s: string, n: number = LIMITS.name) => (s.length <= n ? s : [...s].slice(0, n).join(''))

/** Whether a shell's walls would stand past the round board: a 9 × 9 house has the square board. */
export const needsSquareBoard = (sh: Pick<ShellV1, 'plan' | 'w' | 'd'>) => sh.plan === 'rect' && sh.w === 9 && sh.d === 9

/** Untrusted input → a valid shell: every field clamped or defaulted, and a 9 × 9 house on the square board. */
export function parseShell(raw: unknown): ShellV1 {
  const r = isObj(raw) ? raw : {}
  const plan = pick(r.plan, ['rect', 'round'] as const, 'rect')
  const roofs = plan === 'round' ? ROUND_ROOFS : RECT_ROOFS
  const sh: ShellV1 = {
    plan,
    w: int(r.w, 5, 9, 7),
    d: int(r.d, 5, 9, 6),
    st: int(r.st, 1, 2, 1) as 1 | 2,
    roof: pick(r.roof, roofs, roofs[0]),
    gf: int(r.gf, 0, 1, 0) as 0 | 1,
    wall: int(r.wall, 0, GINGER.length - 1, 0),
    wp: pick(r.wp, WPS, 'plain'),
    rt: int(r.rt, 0, ROOF.length - 1, 0),
    rp: pick(r.rp, RPS, 'smooth'),
    ic: pick(r.ic, TRIMS, 'drips'),
    icc: int(r.icc, 0, CANDY.length - 1, 12),
    snow: int(r.snow, 0, 2, 1) as 0 | 1 | 2,
    board: pick(r.board, BOARDS, 'round'),
    bc: int(r.bc, 0, BOARD_COLORS.length - 1, 0),
    lights: int(r.lights, 0, 1, 0) as 0 | 1,
  }
  if (needsSquareBoard(sh)) sh.board = 'square'
  return sh
}

const isSmallInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= -999 && x <= 999

/**
 * One untrusted piece → a valid piece for this shell, or null. Kind, surface, u, v, rot and colour must be in range
 * (the server's ranges); `extra` is clamped to the kind's range, defaulted, or dropped for kinds without one, and a
 * door is put back on the bottom of its wall.
 */
export function parsePiece(sh: ShellV1, raw: unknown): PieceV1 | null {
  if (!Array.isArray(raw) || raw.length < 6 || raw.length > 7) return null
  // an index loop, not every(): every() skips the holes of a sparse array
  for (let i = 0; i < raw.length; i++) if (!isSmallInt(raw[i])) return null
  const [k, s, u, v, rot, col] = raw as number[]
  if (k < 0 || k >= KINDS.length || !kindFits(sh, k, s)) return null
  if (u < -64 || u > 96 || v < -64 || v > 96 || rot < 0 || rot > 7 || col < 0 || col >= CANDY.length) return null
  const max = EXTRA_MAX[k]
  if (max < 0) return [k, s, u, k === K.door ? 0 : v, rot, col]
  const lo = isLine(k) ? 1 : 0
  const ex = raw.length === 7 ? Math.min(max, Math.max(lo, raw[6] as number)) : isLine(k) ? 4 : 0
  return [k, s, u, k === K.door ? 0 : v, rot, col, ex]
}

/**
 * Untrusted input (an object or its JSON) → a safe house: every shell field clamped, bad or unknown pieces dropped,
 * and pieces past a cap or the sugar limit dropped in order, so the result is always one the server accepts. Null if
 * it isn't a house at all: not an object, the wrong version, oversize, or more than 140 pieces. Never throws.
 */
export function parseHouse(raw: unknown, name?: string): HouseV1 | null {
  let r: unknown = raw
  if (typeof r === 'string') {
    if (r.length > LIMITS.bytes * 2) return null
    try {
      r = JSON.parse(r)
    } catch {
      return null
    }
  }
  if (!isObj(r) || r.v !== 1 || !Array.isArray(r.pieces) || r.pieces.length > LIMITS.pieces) return null
  const shell = parseShell(r.shell)
  const pieces: PieceV1[] = []
  let sugar = 0
  let doors = 0
  let windows = 0
  let chimneys = 0
  for (const x of r.pieces) {
    const p = parsePiece(shell, x)
    if (!p) continue
    const c = pieceCost(p)
    if (sugar + c > LIMITS.sugar) continue
    if (p[0] === K.door && doors >= LIMITS.doors) continue
    if (p[0] === K.window && windows >= LIMITS.windows) continue
    if (p[0] === K.chimney && chimneys >= LIMITS.chimneys) continue
    sugar += c
    if (p[0] === K.door) doors++
    if (p[0] === K.window) windows++
    if (p[0] === K.chimney) chimneys++
    pieces.push(p)
  }
  const nm = typeof name === 'string' ? name : typeof r.name === 'string' ? r.name : ''
  return { v: 1, shell, pieces, name: cutName(cleanName(nm)) }
}

/**
 * Stable key order and no whitespace. The name is not part of the body (the server keeps it in its own column). A
 * piece whose `extra` slot holds undefined is written without it, as parsePiece reads it.
 */
export function serializeHouse(h: HouseBody): string {
  const shell: Record<string, unknown> = {}
  for (const key of SHELL_KEYS) shell[key] = h.shell[key]
  const pieces = h.pieces.map((p) => (p.length > 6 && p[6] === undefined ? p.slice(0, 6) : p))
  return JSON.stringify({ v: 1, shell, pieces })
}

export function sugarOf(h: HouseBody): number {
  let n = 0
  for (const p of h.pieces) n += pieceCost(p)
  return n
}

/** FNV-1a (32 bit) of a string, as 8 hex digits. */
export function fnv1a(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}
/** The same hash as a number in [0, 2^32), for seeding. */
export const fnvNum = (s: string) => parseInt(fnv1a(s), 16)

/** For "is this what I baked?" checks. */
export const houseHash = (h: HouseBody) => fnv1a(serializeHouse(h))

export const cloneBody = (h: HouseBody): HouseBody => ({ v: 1, shell: { ...h.shell }, pieces: h.pieces.map((p) => [...p] as PieceV1) })

export type StarterKind = 'cottage' | 'tower' | 'chalet' | 'blank'

/** Starter houses for the House tab (gingerbread.md §3.6), each 6 sugar or less. 'blank' is the plain cottage. */
export function starter(kind: StarterKind): HouseBody {
  const base: ShellV1 = {
    plan: 'rect',
    w: 7,
    d: 6,
    st: 1,
    roof: 'gable',
    gf: 0,
    wall: 0,
    wp: 'plain',
    rt: 0,
    rp: 'smooth',
    ic: 'drips',
    icc: 12,
    snow: 1,
    board: 'round',
    bc: 0,
    lights: 0,
  }
  if (kind === 'blank') return { v: 1, shell: base, pieces: [] }
  if (kind === 'cottage')
    return {
      v: 1,
      shell: { ...base, rt: 3 },
      pieces: [
        [K.door, S.front, 0, 0, 0, 0, 0],
        [K.window, S.front, -10, 8, 0, 12, 0],
        [K.window, S.front, 10, 8, 0, 12, 0],
        [K.chimney, S.roofB, -6, 10, 0, 0, 0],
      ],
    }
  if (kind === 'tower')
    return {
      v: 1,
      shell: { ...base, plan: 'round', w: 6, st: 2, roof: 'cone', wall: 2, rt: 5, ic: 'scallops', icc: 1 },
      pieces: [
        [K.door, S.front, 0, 0, 0, 10, 0],
        [K.window, S.front, 0, 22, 0, 12, 1],
        [K.window, S.front, 12, 8, 0, 12, 2],
        [K.window, S.front, -12, 8, 0, 12, 2],
      ],
    }
  return {
    v: 1,
    shell: { ...base, d: 7, roof: 'steep', gf: 1, wall: 4, wp: 'timber', rt: 1, snow: 2 },
    pieces: [
      [K.door, S.front, 0, 0, 0, 0, 1],
      [K.window, S.front, -10, 8, 0, 12, 0],
      [K.window, S.front, 10, 8, 0, 12, 0],
      [K.window, S.front, 0, 24, 0, 12, 1],
      [K.chimney, S.roofA, -6, 10, 0, 0, 2],
    ],
  }
}
