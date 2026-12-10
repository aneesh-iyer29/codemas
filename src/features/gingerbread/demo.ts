/**
 * The bakery's sample houses (gingerbread.md §6.4, build-gingerbread.md change 11): 12 original houses that fill the
 * lane's empty plots, in a fixed order. Outside the demo they read "A bakery sample" and take no hearts or reports;
 * in the demo (`kernel.demo`) they show their bakers and hearts that grow with time. A lazy chunk: data and a little
 * arithmetic only.
 *
 * Sample k (1-based) is baked at `releaseAt(1) + (k − 5) × 9 h`, so the rest arrive over the first days (they follow
 * `?asof`), but the first 7 (one per plot) are always on hand. Hearts are `base + floor(hours since its scheduled bake
 * / period)`, at most 99.
 * Every piece is checked against the placement rules in tests/gingerbread/demo.test.ts.
 */
import { EXTRA_MAX, K, S, isLine, type HouseBody, type PieceV1, type ShellV1 } from './format'

/** Metres → UNITs. */
const m = (x: number) => Math.round(x * 8)
type Opt = { rot?: number; col?: number; ex?: number }
function p(k: number, s: number, u: number, v: number, o: Opt = {}): PieceV1 {
  const [r, c] = [o.rot ?? 0, o.col ?? 0]
  return EXTRA_MAX[k] >= 0 ? [k, s, m(u), m(v), r, c, o.ex ?? (isLine(k) ? 4 : 0)] : [k, s, m(u), m(v), r, c]
}
const shell = (o: Partial<ShellV1>): ShellV1 => ({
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
  ...o,
})

export interface Sample {
  name: string
  /** Shown only in the demo. */
  baker: string
  base: number
  /** Hours per extra heart. */
  period: number
  body: HouseBody
}

const sample = (name: string, baker: string, base: number, period: number, sh: ShellV1, pieces: PieceV1[]): Sample => ({
  name,
  baker,
  base,
  period,
  body: { v: 1, shell: sh, pieces },
})

/** Morse "JOY" in gumdrop dots and piping dashes, centred at v on a wall (u in units from -15 to 15). */
function joy(s: number, v: number): PieceV1[] {
  const out: PieceV1[] = []
  const dot = (u8: number) => out.push([K.gumdrop, s, u8, m(v), 0, 0, 0])
  const dash = (u8: number) => out.push([K.piping, s, u8, m(v), 0, 12, 1])
  // J .---   O ---   Y -.--
  dot(-15)
  dash(-14)
  dash(-11)
  dash(-8)
  dash(-4)
  dash(-1)
  dash(2)
  dash(6)
  dot(9)
  dash(10)
  dash(13)
  return out
}

export const SAMPLES: readonly Sample[] = [
  sample(
    'Peppermint Palace',
    'frostbyte',
    31,
    7,
    shell({ w: 9, d: 7, st: 2, roof: 'steep', wall: 4, rt: 2, rp: 'buttons', ic: 'beads', icc: 0, board: 'square', lights: 1 }),
    [
      p(K.door, S.front, 0, 0, { col: 0 }),
      p(K.window, S.front, -1.375, 0.875, { col: 0 }),
      p(K.window, S.front, 1.375, 0.875, { col: 0 }),
      p(K.window, S.front, -1.25, 2.75, { col: 0 }),
      p(K.window, S.front, 1.25, 2.75, { col: 0 }),
      p(K.window, S.front, 0, 2.75, { col: 0, ex: 1 }),
      p(K.window, S.right, 0, 0.875, { col: 0 }),
      p(K.window, S.right, 0, 2.75, { col: 0 }),
      p(K.window, S.right, 0, 4.75, { col: 0, ex: 2 }),
      p(K.window, S.left, 0, 0.875, { col: 0 }),
      p(K.window, S.left, 0, 2.75, { col: 0 }),
      p(K.window, S.left, 0, 4.75, { col: 0, ex: 2 }),
      p(K.peppermint, S.front, -2.0, 1.25, { col: 0 }),
      p(K.peppermint, S.front, 2.0, 1.25, { col: 0 }),
      p(K.peppermint, S.front, -1.25, 3.75, { col: 0, rot: 2 }),
      p(K.peppermint, S.front, 1.25, 3.75, { col: 0, rot: 2 }),
      p(K.peppermint, S.front, 0, 4.0, { col: 0, rot: 1 }),
      p(K.cane, S.front, -0.75, 1.0, { col: 0 }),
      p(K.cane, S.front, 0.75, 1.0, { col: 0 }),
      p(K.lollipop, S.board, -1.75, 2.25, { col: 0, ex: 1 }),
      p(K.lollipop, S.board, 1.75, 2.25, { col: 1, ex: 1, rot: 4 }),
      p(K.gumdrop, S.board, -2.75, 2.75, { col: 6, ex: 1 }),
      p(K.gumdrop, S.board, 2.75, 2.75, { col: 5, ex: 1 }),
    ],
  ),
  sample(
    'Gumdrop Manor',
    'vigenere_vibes',
    27,
    8,
    shell({ w: 8, d: 7, roof: 'hip', wp: 'bricks', rt: 3, rp: 'shingles', bc: 1 }),
    [
      p(K.door, S.front, 0, 0, { col: 14, ex: 1 }),
      p(K.window, S.front, -1.25, 0.75, { col: 6 }),
      p(K.window, S.front, 1.25, 0.75, { col: 6 }),
      p(K.window, S.back, -1.0, 0.75, { col: 6 }),
      p(K.window, S.back, 1.0, 0.75, { col: 6 }),
      p(K.window, S.right, -0.75, 0.75, { col: 6 }),
      p(K.window, S.right, 0.75, 0.75, { col: 6 }),
      p(K.window, S.left, -0.75, 0.75, { col: 6 }),
      p(K.window, S.left, 0.75, 0.75, { col: 6 }),
      p(K.wreath, S.right, 0, 1.75, { col: 0 }),
      ...[-1.375, -0.625, 0, 0.625, 1.375].map((u, i) => p(K.gumdrop, S.roofA, u, 0.5, { col: [0, 4, 6, 9, 11][i], ex: 1 })),
      ...[-0.75, 0, 0.75].map((u, i) => p(K.gumdrop, S.roofA, u, 1.25, { col: [1, 3, 7][i], ex: 1 })),
      ...[-1.375, -0.625, 0, 0.625, 1.375].map((u, i) => p(K.gumdrop, S.roofB, u, 0.5, { col: [11, 9, 6, 4, 0][i], ex: 1 })),
      p(K.gumdrop, S.board, -2.0, 2.25, { col: 0, ex: 2 }),
      p(K.gumdrop, S.board, 2.0, 2.25, { col: 9, ex: 2 }),
    ],
  ),
  sample(
    'Butterscotch Lodge',
    'patristocrat',
    24,
    9,
    shell({ w: 8, d: 6, gf: 1, wall: 2, wp: 'timber', rt: 6, rp: 'wafers', ic: 'beads', icc: 13, board: 'square', bc: 3, lights: 1 }),
    [
      p(K.door, S.front, 0, 0, { col: 14 }),
      p(K.window, S.front, -1.25, 0.75, { col: 3 }),
      p(K.window, S.front, 1.25, 0.75, { col: 3 }),
      p(K.window, S.front, 0, 2.625, { col: 3, ex: 2 }),
      p(K.window, S.right, -0.625, 0.75, { col: 3 }),
      p(K.window, S.right, 0.625, 0.75, { col: 3 }),
      p(K.window, S.left, -0.625, 0.75, { col: 3 }),
      p(K.window, S.left, 0.625, 0.75, { col: 3 }),
      p(K.chimney, S.roofA, 0.75, 1.25, { col: 0, ex: 0 }),
      p(K.hearts, S.front, 0, 3.5, { col: 0 }),
      p(K.snowman, S.board, 2.25, 2.25, { col: 0, rot: 7 }),
      p(K.lamp, S.board, -2.25, 2.25, { col: 3 }),
    ],
  ),
  sample(
    'Mistletoe Cottage',
    'mistletoe_hill',
    22,
    10,
    shell({ plan: 'round', w: 7, roof: 'cone', wp: 'dots', rt: 4, ic: 'scallops', bc: 1 }),
    [
      p(K.door, S.front, 0, 0, { col: 0, ex: 2 }),
      p(K.window, S.front, -1.5, 0.75, { col: 6, ex: 2 }),
      p(K.window, S.front, 1.5, 0.75, { col: 6, ex: 2 }),
      p(K.window, S.front, -3.625, 0.75, { col: 6 }),
      p(K.window, S.front, 3.625, 0.75, { col: 6 }),
      p(K.hearts, S.front, -0.75, 2.0, { col: 0 }),
      p(K.hearts, S.front, 0.75, 2.0, { col: 1 }),
      ...[-3.0, -1.5, 0, 1.5, 3.0].map((u, i) => p(K.hearts, S.roofA, u, 0.75, { col: [0, 2, 1, 2, 0][i] })),
      p(K.tree, S.board, -2.25, 2.0, { col: 6 }),
      p(K.tree, S.board, 2.25, 2.0, { col: 6, rot: 3 }),
      p(K.tree, S.board, -2.5, -1.0, { col: 6, ex: 1 }),
    ],
  ),
  sample(
    'Toffee Tower',
    'nutcracker_nora',
    19,
    11,
    shell({ plan: 'round', w: 6, st: 2, roof: 'dome', wall: 1, rt: 5, ic: 'beads', icc: 10, bc: 2, lights: 1 }),
    [
      p(K.door, S.front, 0, 0, { col: 10 }),
      p(K.window, S.front, 0, 2.75, { col: 10, ex: 1 }),
      p(K.window, S.front, -2.0, 0.875, { col: 10 }),
      p(K.window, S.front, 2.0, 0.875, { col: 10 }),
      p(K.window, S.front, -2.75, 2.875, { col: 10 }),
      p(K.window, S.front, 2.75, 2.875, { col: 10 }),
      p(K.licorice, S.front, 1.5, 0.25, { rot: 1, col: 15, ex: 16 }),
      p(K.licorice, S.front, -4.5, 0.25, { rot: 1, col: 15, ex: 16 }),
      p(K.lamp, S.board, 1.75, 2.0, { col: 10 }),
      p(K.gumdrop, S.roofA, 0, 0.5, { col: 10, ex: 1 }),
      p(K.gumdrop, S.roofA, -1.0, 0.5, { col: 1, ex: 1 }),
      p(K.gumdrop, S.roofA, 1.0, 0.5, { col: 4, ex: 1 }),
    ],
  ),
  sample(
    'Snowdrop Chalet',
    'cipher_snowfox',
    17,
    12,
    shell({ w: 7, d: 6, roof: 'steep', wall: 4, rt: 2, icc: 8, snow: 2 }),
    [
      p(K.door, S.front, 0, 0, { col: 9, ex: 1 }),
      p(K.window, S.front, -1.125, 0.875, { col: 8 }),
      p(K.window, S.front, 1.125, 0.875, { col: 8 }),
      p(K.window, S.right, 0, 0.875, { col: 8 }),
      p(K.window, S.right, 0, 2.75, { col: 8, ex: 1 }),
      p(K.window, S.left, 0, 0.875, { col: 8 }),
      p(K.window, S.left, 0, 2.75, { col: 8, ex: 1 }),
      p(K.drift, S.board, 2.0, 1.5, { col: 12, ex: 1 }),
      p(K.drift, S.board, -2.25, -0.5, { col: 12, ex: 2 }),
      p(K.drift, S.board, 1.0, 2.25, { col: 8 }),
      p(K.drift, S.roofA, -1.0, 0.75, { col: 12, ex: 1 }),
      p(K.gumdrop, S.roofA, 1.0, 1.0, { col: 8, ex: 0 }),
    ],
  ),
  sample(
    'Sugarplum Villa',
    'jinglebytes',
    15,
    13,
    shell({ w: 9, d: 9, roof: 'flat', wall: 5, wp: 'dots', rt: 3, ic: 'scallops', icc: 1, board: 'square', bc: 2, lights: 1 }),
    [
      p(K.door, S.front, 0, 0, { col: 11 }),
      p(K.window, S.front, -1.5, 0.75, { col: 11, ex: 3 }),
      p(K.window, S.front, 1.5, 0.75, { col: 11, ex: 3 }),
      p(K.window, S.right, 0, 0.75, { col: 11 }),
      p(K.window, S.left, 0, 0.75, { col: 11 }),
      p(K.tree, S.top, -1.25, -1.25, { col: 6 }),
      p(K.tree, S.top, 1.25, -1.25, { col: 5, rot: 2 }),
      p(K.tree, S.top, -1.25, 1.25, { col: 5, rot: 5 }),
      p(K.tree, S.top, 1.25, 1.25, { col: 6, rot: 1 }),
      p(K.tree, S.top, 0, 0, { col: 6, ex: 1 }),
      p(K.snowman, S.board, -2.75, 2.75, { col: 11, rot: 1 }),
    ],
  ),
  sample(
    'Cinnamon Nook',
    'polar_pixel',
    12,
    14,
    shell({ w: 5, d: 5, wall: 1, rp: 'shingles' }),
    [
      p(K.door, S.front, 0, 0, { col: 0 }),
      p(K.window, S.left, 0, 0.875, { col: 0, ex: 2 }),
      p(K.friend, S.board, 0.875, 1.25, { col: 0, rot: 7 }),
      p(K.peppermint, S.board, 0, 1.625, { col: 0 }),
      p(K.peppermint, S.board, 0, 2.375, { col: 6, rot: 2 }),
      p(K.peppermint, S.board, 0, 3.0, { col: 0, rot: 4 }),
    ],
  ),
  sample(
    'Marshmallow Hideaway',
    'cocoa_cat',
    10,
    16,
    shell({ plan: 'round', w: 8, roof: 'dome', wall: 4, rt: 2, snow: 2 }),
    [
      p(K.door, S.front, 0, 0, { col: 14, ex: 2 }),
      p(K.window, S.front, -1.75, 0.75, { col: 13, ex: 2 }),
      p(K.window, S.front, 1.75, 0.75, { col: 13, ex: 2 }),
      p(K.snowman, S.board, -2.25, 1.75, { col: 0, rot: 1 }),
      p(K.snowman, S.board, 2.25, 1.75, { col: 8, rot: 7 }),
      p(K.snowman, S.board, 0, 2.75, { col: 5 }),
      p(K.drift, S.board, -1.25, 2.5, { col: 12, ex: 1 }),
    ],
  ),
  sample(
    'Jellybean Cabin',
    'tinsel_tom',
    8,
    18,
    shell({ w: 8, d: 6, rp: 'buttons', ic: 'beads', icc: 15, board: 'square', lights: 1 }),
    [
      p(K.door, S.front, 0, 0, { col: 0, ex: 1 }),
      p(K.window, S.front, -1.25, 0.75, { col: 15 }),
      p(K.window, S.front, 1.25, 0.75, { col: 15 }),
      p(K.window, S.right, 0, 0.75, { col: 15 }),
      p(K.window, S.left, 0, 0.75, { col: 15 }),
      p(K.licorice, S.front, -1.875, 2.125, { col: 15, ex: 15 }),
      p(K.buttons, S.front, -1.25, 0.375, { col: 4 }),
      p(K.buttons, S.front, 1.25, 0.375, { col: 8 }),
    ],
  ),
  sample(
    'Frosted Hall',
    'snowglobe_sam',
    6,
    20,
    shell({ w: 9, d: 8, st: 2, roof: 'hip', wp: 'bricks', rt: 1, rp: 'shingles', ic: 'scallops', board: 'square' }),
    [
      p(K.door, S.front, 0, 0, { col: 0 }),
      p(K.window, S.front, -1.375, 0.875, { col: 12 }),
      p(K.window, S.front, 1.375, 0.875, { col: 12 }),
      p(K.window, S.front, -1.375, 2.75, { col: 12 }),
      p(K.window, S.front, 1.375, 2.75, { col: 12 }),
      p(K.window, S.front, 0, 2.75, { col: 12, ex: 1 }),
      p(K.window, S.back, -1.25, 0.875, { col: 12 }),
      p(K.window, S.back, 1.25, 0.875, { col: 12 }),
      p(K.window, S.back, -1.25, 2.75, { col: 12 }),
      p(K.window, S.back, 1.25, 2.75, { col: 12 }),
      p(K.window, S.right, 0, 2.75, { col: 12 }),
      p(K.chimney, S.roofC, 0, 0.875, { ex: 0 }),
      p(K.chimney, S.roofD, 0, 0.875, { ex: 2 }),
    ],
  ),
  sample(
    'Cipher Cottage',
    'ginger_gus',
    4,
    24,
    shell({ w: 9, d: 7, rt: 7 }),
    [
      p(K.door, S.front, 0, 0, { col: 7 }),
      p(K.window, S.front, -1.5, 0.875, { col: 7 }),
      p(K.window, S.front, 1.5, 0.875, { col: 7 }),
      p(K.window, S.right, 0, 0.875, { col: 7 }),
      p(K.window, S.left, 0, 0.875, { col: 7 }),
      ...joy(S.front, 2.125),
    ],
  ),
]

const HOUR = 3_600_000

/** Samples always on hand, as many as the lane has plots, so it never shows an empty board (even before Day 1). */
export const ALWAYS = 7

/** When sample i (0-based) is scheduled to be baked (ms), given the Day 1 release (ms). */
export const sampleScheduled = (i: number, day1: number) => day1 + (i + 1 - 5) * 9 * HOUR

/**
 * When sample i was baked as of `now` (ms): its scheduled time, except that the first ALWAYS samples are never in the
 * future (they were baked an hour apart just before now, in order). A sample with a time after `now` doesn't exist yet.
 */
export function sampleBakedAt(i: number, day1: number, now: number): number {
  const at = sampleScheduled(i, day1)
  return i < ALWAYS ? Math.min(at, now - (ALWAYS - i) * HOUR) : at
}

/** Sample i's hearts at `now` (ms), before any of your own: they grow from its scheduled time. */
export function sampleHearts(i: number, now: number, day1: number): number {
  const s = SAMPLES[i]
  const hours = Math.max(0, (now - sampleScheduled(i, day1)) / HOUR)
  return Math.min(99, s.base + Math.floor(hours / s.period))
}
