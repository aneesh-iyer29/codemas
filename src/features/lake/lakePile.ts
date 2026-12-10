/**
 * The pile's pure rules (fishing.md §9 "Pure pile rules", build-lake.md change 1): the cap, which slot a catch takes,
 * golden odds, wraps and their names, the demo's seeded pile and fake arrivals. Type-only imports, so Node runs it
 * directly (the sim script, the tests). `supabase/migrations/0008_lake.sql`'s `catch_gift` mirrors `chooseSlot` and
 * `rollGolden` line for line: change both together.
 */
import type { LakeGift, Pile, Quality } from './types'

/** The pile holds at most this many gifts (owner question 1: a fixed cap, as designed). */
export const PILE_CAP = 120
/** At most this many golden gifts under the tree, and per player. */
export const GOLDEN_CAP = 12
export const GOLDEN_PER_PLAYER = 3
/** Golden odds by reel quality (ok, great, perfect); doubled at the tarn's holes. */
export const GOLDEN_ODDS = [0.03, 0.06, 0.12] as const
/** The `wrap` value that means golden foil in the renderer (a stored gift keeps its paper wrap and the flag). */
export const WRAP_GOLDEN = 48
/** At most this many slots a catch may ask to avoid (`p_avoid` in SQL). */
export const AVOID_MAX = 16

/**
 * The 12 papers, in the order of Presents.tsx's WRAPS (tests/lake checks the colours still match): the paper colour,
 * its pattern colour and its name for the reveal card.
 */
export const PAPERS: readonly { hex: string; ink: string; name: string }[] = [
  { hex: '#b3203a', ink: '#f2d27a', name: 'cranberry' },
  { hex: '#1f6b4a', ink: '#f4e9d0', name: 'holly green' },
  { hex: '#2b4f9e', ink: '#e8c766', name: 'cobalt' },
  { hex: '#f1ece1', ink: '#c8213a', name: 'snow white' },
  { hex: '#7b2d8f', ink: '#f2d27a', name: 'plum' },
  { hex: '#c46a1d', ink: '#f8f1e2', name: 'ginger' },
  { hex: '#165a6e', ink: '#f3b5c4', name: 'teal' },
  { hex: '#d9a520', ink: '#9e1b32', name: 'honey' },
  { hex: '#9e1b32', ink: '#e6e6ef', name: 'berry red' },
  { hex: '#3c7d3c', ink: '#d94a5a', name: 'fir green' },
  { hex: '#24305e', ink: '#d8b765', name: 'midnight blue' },
  { hex: '#f2d27a', ink: '#b3203a', name: 'pale gold' },
]
export const PATTERNS = ['stripes', 'polka dots', 'plaid', 'zigzags'] as const

/** The demo's fake fishers (only while `kernel.demo`): ids that no real or local player can have. */
export const FAKE_FISHERS: readonly { id: string; username: string; coat: string; weight: number }[] = [
  { id: 'fake:frostbyte', username: 'frostbyte', coat: '#3b6fb6', weight: 12 },
  { id: 'fake:vigenere_vibes', username: 'vigenere_vibes', coat: '#7a4fb0', weight: 10 },
  { id: 'fake:patristocrat', username: 'patristocrat', coat: '#2f8f6f', weight: 8 },
  { id: 'fake:mistletoe_hill', username: 'mistletoe_hill', coat: '#d0743c', weight: 6 },
]
/** What a fisher's presence says came up during its reveal (`act.n[0]`, fishing.md §6): a wrap is 0–47, then these. */
export const REVEAL_CODE = { GOLDEN: WRAP_GOLDEN, BOOT: 49, FISH: 50 } as const
/** Where fake gifts say they were fished, in turn. */
export const FAKE_HOLES = ['long-2', 'tarn-1', 'poi-2'] as const
/** The demo's bot fishes here (frostbyte.ts), so the fake gifts from it are frostbyte's (FAKE_FISHERS[0]). */
export const BOT_HOLE = FAKE_HOLES[0]
/** Fake arrivals stop once this many have come on top of the seed. */
export const FAKE_MAX = 12

/** Hole ids the server accepts (the SQL check is the same pattern). */
export const HOLE_RE = /^(poi|long|tarn)-[1-9]$/

/** A deterministic PRNG in [0, 1) (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const emptyPile = (): Pile => Array.from({ length: PILE_CAP }, () => null)
export const pileCount = (pile: readonly (LakeGift | null)[]): number => pile.reduce((n, g) => n + (g ? 1 : 0), 0)
export const mineCount = (pile: readonly (LakeGift | null)[], userId: string | null): number =>
  userId ? pile.reduce((n, g) => n + (g && g.userId === userId ? 1 : 0), 0) : 0

const asSet = (avoid?: Iterable<number> | null): Set<number> => new Set(avoid ?? [])

/**
 * Where a new gift goes: the lowest empty slot that isn't avoided. Failing that (the pile is full, or every empty slot
 * is avoided), the replace rule on the whole pile, avoided slots included, as 0008's catch_gift does: an avoid list
 * keeps free slots free but never picks which gift goes. The rule: the oldest gift of whoever has the most gifts under
 * the tree (ties: whose oldest gift is oldest, then the lower id; between their gifts caught at once, the lower slot).
 * Null only for an empty pile with every slot avoided.
 */
export function chooseSlot(pile: readonly (LakeGift | null)[], avoid?: Iterable<number> | null): { slot: number; replaced: LakeGift | null } | null {
  const skip = asSet(avoid)
  for (let s = 0; s < PILE_CAP; s++) if (!pile[s] && !skip.has(s)) return { slot: s, replaced: null }
  // each player's count and oldest gift (ties: the lower slot)
  const by = new Map<string, { n: number; oldest: LakeGift }>()
  for (const g of pile) {
    if (!g) continue
    const e = by.get(g.userId)
    if (!e) by.set(g.userId, { n: 1, oldest: g })
    else {
      e.n++
      if (g.caughtAt < e.oldest.caughtAt || (g.caughtAt === e.oldest.caughtAt && g.slot < e.oldest.slot)) e.oldest = g
    }
  }
  // as the SQL orders them: the most gifts, then the oldest gift, then the lower id
  const order = [...by.entries()].sort((a, b) => b[1].n - a[1].n || a[1].oldest.caughtAt - b[1].oldest.caughtAt || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  const top = order[0]?.[1].oldest
  return top ? { slot: top.slot, replaced: top } : null
}

/**
 * Whether a catch is golden: `r` (uniform in [0, 1)) under the odds for its quality (doubled at `tarn-*`), while the pile
 * holds fewer than GOLDEN_CAP golden gifts and this player fewer than GOLDEN_PER_PLAYER. Counts are taken before the
 * catch lands, as the SQL does.
 */
export function rollGolden(pile: readonly (LakeGift | null)[], userId: string, quality: Quality, hole: string, r: number): boolean {
  const odds = GOLDEN_ODDS[quality] * (hole.startsWith('tarn-') ? 2 : 1)
  if (!(r < odds)) return false
  let all = 0
  let mine = 0
  for (const g of pile) {
    if (!g?.golden) continue
    all++
    if (g.userId === userId) mine++
  }
  return all < GOLDEN_CAP && mine < GOLDEN_PER_PLAYER
}

// ---- wraps ------------------------------------------------------------------------------------------------------
/** sRGB hex to OKLab. */
export function oklab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16)
  const lin = (c: number) => {
    c /= 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const r = lin((n >> 16) & 255)
  const g = lin((n >> 8) & 255)
  const b = lin(n & 255)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
const PAPER_LAB = PAPERS.map((p) => oklab(p.hex))

/**
 * A wrap for a catch: paper × 4 + pattern. The paper is one of the 12 that isn't within OKLab distance 0.1 of the
 * catcher's coat (so the ribbon shows), picked by `r1`; the pattern by `r2`.
 */
export function pickWrap(coat: string, r1: number, r2: number): number {
  const c = /^#[0-9a-fA-F]{6}$/.test(coat) ? oklab(coat) : null
  const ok: number[] = []
  for (let i = 0; i < PAPERS.length; i++) {
    const p = PAPER_LAB[i]
    if (!c || Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) >= 0.1) ok.push(i)
  }
  const list = ok.length ? ok : PAPERS.map((_, i) => i)
  const paper = list[Math.min(list.length - 1, Math.floor(r1 * list.length))]
  const pattern = Math.min(3, Math.floor(r2 * 4))
  return paper * 4 + pattern
}

/** 'teal polka dots' (golden foil reads 'golden foil'). */
export function wrapName(wrap: number): string {
  if (wrap === WRAP_GOLDEN) return 'golden foil'
  const w = Math.max(0, Math.min(47, Math.floor(wrap)))
  return `${PAPERS[w >> 2].name} ${PATTERNS[w & 3]}`
}

// ---- the demo's pile ----------------------------------------------------------------------------------------------
/** How many gifts the demo seeds on a day: min(60, 12 + 8 · day), so 36 on the demo's Day 3. */
export const seedCount = (day: number): number => Math.min(60, 12 + 8 * Math.max(0, Math.floor(day)))

function pickFisher(r: number) {
  const total = FAKE_FISHERS.reduce((n, f) => n + f.weight, 0)
  let x = r * total
  for (const f of FAKE_FISHERS) {
    x -= f.weight
    if (x < 0) return f
  }
  return FAKE_FISHERS[FAKE_FISHERS.length - 1]
}

/**
 * The demo's starting pile for `day` (only while `kernel.demo`): `seedCount(day)` gifts in the lowest slots, by the fake
 * fishers in proportion to their weights, caught from `startMs` (the Day 1 release; at least an hour back) to 10 minutes
 * before `nowMs`, oldest first; at most 3 golden. Deterministic in its arguments.
 */
export function seedPile(day: number, nowMs: number, startMs: number): Pile {
  const n = seedCount(day)
  const R = rng(7300 + Math.max(0, Math.floor(day)))
  const t1 = nowMs - 10 * 60_000
  const t0 = Math.min(startMs, t1 - 3_600_000)
  const pile = emptyPile()
  let golden = 0
  const goldenBy = new Map<string, number>()
  for (let i = 0; i < n; i++) {
    const f = pickFisher(R())
    const t = Math.round(t0 + ((t1 - t0) * (i + R() * 0.9)) / n)
    const wrap = pickWrap(f.coat, R(), R())
    const g = R() < 0.08 && golden < 3 && (goldenBy.get(f.id) ?? 0) < GOLDEN_PER_PLAYER
    if (g) {
      golden++
      goldenBy.set(f.id, (goldenBy.get(f.id) ?? 0) + 1)
    }
    pile[i] = { slot: i, userId: f.id, username: f.username, coat: f.coat, wrap, golden: g, hole: FAKE_HOLES[Math.floor(R() * FAKE_HOLES.length)], caughtAt: t }
  }
  return pile
}

/** The wait before fake arrival `k` (0-based), in ms: 75–150 s, deterministic in k. */
export function fakeDelay(k: number): number {
  return Math.round(75_000 + 75_000 * rng(4100 + k)())
}

/** Fake arrival `k`'s gift (never golden), for `slot`, caught at `atMs`. */
export function fakeGift(k: number, slot: number, atMs: number): LakeGift {
  const R = rng(9900 + k)
  const hole = FAKE_HOLES[k % FAKE_HOLES.length]
  // frostbyte sits at the bot's hole in the demo, so what comes up there is theirs; the draw stays either way
  const drawn = pickFisher(R())
  const f = hole === BOT_HOLE ? FAKE_FISHERS[0] : drawn
  return { slot, userId: f.id, username: f.username, coat: f.coat, wrap: pickWrap(f.coat, R(), R()), golden: false, hole, caughtAt: atMs }
}

/** A deterministic pile of `n` gifts (dev `?pile=N`, for shots): the seed's fishers, a few golden, never saved. */
export function demoPile(n: number, nowMs: number): Pile {
  const count = Math.max(0, Math.min(PILE_CAP, Math.floor(n)))
  const R = rng(5150 + count)
  const pile = emptyPile()
  let golden = 0
  for (let i = 0; i < count; i++) {
    const f = pickFisher(R())
    const g = golden < 6 && R() < 0.07
    if (g) golden++
    pile[i] = { slot: i, userId: f.id, username: f.username, coat: f.coat, wrap: pickWrap(f.coat, R(), R()), golden: g, hole: FAKE_HOLES[i % FAKE_HOLES.length], caughtAt: nowMs - (count - i) * 97_000 }
  }
  return pile
}

/** Whether a value read from storage or the network is a well-formed gift for `slot`. */
export function validGift(g: unknown, slot: number): g is LakeGift {
  if (!g || typeof g !== 'object') return false
  const o = g as Record<string, unknown>
  return (
    o.slot === slot &&
    typeof o.userId === 'string' &&
    typeof o.username === 'string' &&
    typeof o.coat === 'string' &&
    /^#[0-9a-fA-F]{6}$/.test(o.coat) &&
    Number.isInteger(o.wrap) &&
    (o.wrap as number) >= 0 &&
    (o.wrap as number) <= 47 &&
    typeof o.golden === 'boolean' &&
    typeof o.hole === 'string' &&
    typeof o.caughtAt === 'number' &&
    Number.isFinite(o.caughtAt)
  )
}

/** A pile from untrusted storage: PILE_CAP long, anything malformed dropped. */
export function cleanPile(v: unknown): Pile {
  const out = emptyPile()
  if (!Array.isArray(v)) return out
  for (let s = 0; s < PILE_CAP; s++) if (validGift(v[s], s)) out[s] = v[s] as LakeGift
  return out
}
