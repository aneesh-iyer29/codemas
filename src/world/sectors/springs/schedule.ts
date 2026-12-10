/**
 * The Great Geyser's schedule on the shared world clock (springs.md §3.2). `T = worldSec() mod 24` is the time since the
 * last burst, the same on every client, so everyone sees one eruption and the springs feature launches riders from the
 * same numbers. Pure, with no imports: the sector's geyser (landmarks.tsx), the feature and the tests all read it.
 *
 * | T (s)    | Phase   | Column (× 18.5 m)               | Launch | Tells                                                     |
 * |----------|---------|---------------------------------|--------|-----------------------------------------------------------|
 * | 0–0.6    | burst   | easeOutCubic up                 | 1      |                                                           |
 * | 0.6–1.5  | full    | 1                               | 1      |                                                           |
 * | 1.5–6    | full    | 1, ±4% flutter                  | 0.85   |                                                           |
 * | 6–9      | decline | smoothstep down                 | 0      |                                                           |
 * | 9–18     | rest    | 0.03–0.05 burbles               | 0      |                                                           |
 * | 18–24    | build   | pre-splashes at 19.5, 21.4, 22.8 | 0     | dome to 0.25 m, collar glow, steam × 1.5, rumble from 21 s |
 *
 * 24 divides a day and WORLD_EPOCH_MS is a UTC midnight, so this T equals springs.md's `(worldNow() / 1000) mod 24`.
 */
export const GEYSER = {
  cycle: 24,
  burst: 0.6,
  strongUntil: 1.5,
  fullUntil: 6,
  declineUntil: 9,
  buildFrom: 18,
  /** The column's full height above the vent's ground, metres. */
  column: 18.5,
  /** The launch disc: radius round the vent, and how far above its ground the feet may be. */
  disc: 2.4,
  discDy: 1.0,
  fence: 11.5,
  /** Pre-splashes: [T, height in metres], each `splashFor` s long. */
  splashes: [
    [19.5, 1.5],
    [21.4, 2.6],
    [22.8, 4.0],
  ],
  splashFor: 0.8,
  /** Launch strength after `strongUntil` (walking into the spray). */
  late: 0.85,
  /** The vent pool's dome: its height and when it is fully up. */
  dome: 0.25,
  domeUntil: 23.6,
  rumbleFrom: 21,
} as const

export type GeyserPhase = 'burst' | 'full' | 'decline' | 'rest' | 'build'

export interface GeyserState {
  /** Seconds since the last burst, 0 ≤ T < 24. */
  T: number
  phase: GeyserPhase
  /** Column height as a fraction of GEYSER.column (a pre-splash counts at its own height). */
  h: number
  /** Launch strength: 1 until 1.5 s, 0.85 until 6 s, else 0. */
  launch: number
  /** The vent pool's dome, metres: up to 0.25 through the build, gone in the burst. */
  dome: number
  /** Collar glow 0..1: up through the build, fading through the burst. */
  glow: number
  /** The vent's steam source × this: 1.5 through the build. */
  steam: number
  /** The pre-splash in the air now, metres (0 when none). */
  splash: number
  /** 0..1 from 21 s to the burst. */
  rumble: number
  /** Seconds to the next burst. */
  untilBurst: number
}

export const blankGeyserState = (): GeyserState => ({ T: 0, phase: 'rest', h: 0, launch: 0, dome: 0, glow: 0, steam: 1, splash: 0, rumble: 0, untilBurst: 0 })

const sat = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (a: number, b: number, v: number) => {
  const t = sat((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Seconds since the last burst, from world seconds (negative times included). */
export function geyserT(sec: number): number {
  const c = GEYSER.cycle
  const t = sec % c
  return t < 0 ? t + c : t
}

/** The vent's burbling at rest: 0.03–0.05 of the column. */
function burble(T: number) {
  return 0.04 + 0.01 * Math.sin(T * 2.3) * Math.sin(T * 0.71 + 1)
}

/** Everything the eruption shows and does at T (written into `out`: no allocation per frame). */
export function geyserState(T: number, out: GeyserState = blankGeyserState()): GeyserState {
  const G = GEYSER
  out.T = T
  out.untilBurst = G.cycle - T
  out.launch = T < G.strongUntil ? 1 : T < G.fullUntil ? G.late : 0
  out.splash = 0
  out.dome = 0
  out.rumble = 0
  // the glow and the extra steam carry over from the build and fade through the strong push
  out.glow = T < G.strongUntil ? 1 - T / G.strongUntil : 0
  out.steam = T < G.strongUntil ? 1.5 - 0.5 * smooth(0, G.strongUntil, T) : 1
  if (T < G.burst) {
    out.phase = 'burst'
    const k = 1 - (1 - T / G.burst) ** 3
    const b = burble(T)
    out.h = b + (1 - b) * k
    out.dome = G.dome * (1 - smooth(0, 0.25, T))
  } else if (T < G.fullUntil) {
    out.phase = 'full'
    // the flutter eases in after the strong push and out before the decline, so the height never jumps
    const amp = 0.04 * smooth(G.strongUntil, G.strongUntil + 0.5, T) * (1 - smooth(G.fullUntil - 0.5, G.fullUntil, T))
    out.h = 1 + amp * Math.sin(T * 9) * Math.sin(T * 3.1)
  } else if (T < G.declineUntil) {
    out.phase = 'decline'
    out.h = 1 + (burble(T) - 1) * smooth(G.fullUntil, G.declineUntil, T)
  } else if (T < G.buildFrom) {
    out.phase = 'rest'
    out.h = burble(T)
  } else {
    out.phase = 'build'
    out.h = burble(T)
    for (const [t, height] of G.splashes) if (T >= t && T < t + G.splashFor) out.splash = height * Math.sin((Math.PI * (T - t)) / G.splashFor)
    if (out.splash / G.column > out.h) out.h = out.splash / G.column
    out.dome = G.dome * smooth(G.buildFrom, G.domeUntil, T)
    out.glow = smooth(G.buildFrom, G.cycle, T)
    out.steam = 1 + 0.5 * smooth(G.buildFrom, G.buildFrom + 1.5, T)
    out.rumble = smooth(G.rumbleFrom, G.rumbleFrom + 0.5, T)
  }
  return out
}
