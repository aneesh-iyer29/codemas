/**
 * Dev-only URL switches for reviewing the world (always off in production builds):
 *   ?focus=7            render only sector 7 and its POI; also `center`, `frontier`, `6` (spawn town and its
 *                       sector). Comma-separate several: ?focus=7,8,frontier
 *   ?shot=1             no UI, no loader, no ground collider: a bare world for headless screenshots
 *                       (scripts/shoot.mjs drives it)
 *   ?shot=1&play=1      also sign in a local player `shot` (not saved), build the ground collider and run the player
 *                       loop and the activity driver, so a script can walk, jump and start activities
 *   ?shot=1&hud=1       also draw the HUD
 *   ?fps=30             step the game at exactly this many frames a second (10–240) from a timer, whatever the
 *                       display's refresh rate: for checking that movement is the same at 30, 60 and 120
 *   ?railmask=1         draw the rail corridor over the ground: flat bed green, blends yellow, keep-outs red, halt
 *                       reserves blue, Central's pad violet
 *   ?wt=600             offset world time (worldTime.ts) by this many seconds; ?wt=2026-12-20T12:00Z starts it at
 *                       that instant when the page loads, and it runs on (trains depart, timers advance)
 *   &wtfreeze=1         hold world time still where ?wt= puts it (or at load time without it): stills at an exact instant
 *   ?featfail=ski       the feature's World, Hud and activity chunks fail to load, as a broken import would (the
 *                       feature's error path); `ski:chunk` fails them as a deploy that replaced the chunk would (the
 *                       "new version" path). Comma-separate several
 *   ?perf=1             log `PERF avg=… p95=…` (frame times, ms) 5 s after the world is ready
 *   ?demo=0             preview production's local mode: no invented players, names, board rows or presence bots
 *                       (backend.ts); ?bots=0 keeps only the bots out (presence.ts)
 */
// `?.`: Node (tests, sims) has no import.meta.env; Vite still replaces the whole expression with false in builds
const q = import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search) : null

export const FOCUS: string[] | null =
  q
    ?.get('focus')
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean) ?? null

export const SHOT = !!q?.has('shot')

/** ?play=1 in shot mode: a signed-in local player on real ground, with the player loop and the activity driver. */
export const PLAY = SHOT && q?.get('play') === '1'

/** ?hud=1 in shot mode: the HUD too. */
export const HUD = SHOT && q?.get('hud') === '1'

const fps = Math.round(Number(q?.get('fps') ?? 0))
/** ?fps=N: frames a second for a timer-driven frame loop (0 = the display's own). */
export const FPS = fps >= 10 && fps <= 240 ? fps : 0

/** ?railmask=1: the rail corridor drawn over the ground (train.md §12). */
export const RAILMASK = q?.get('railmask') === '1'

/** ?wt=: seconds to offset world time by, or an ISO date to start it at (parsed by worldTime.ts); null without it. */
export const WT: string | null = q?.get('wt') ?? null

/** ?wtfreeze=1: world time held still where ?wt= puts it (worldTime.ts), for stills at an exact instant. */
export const WT_FREEZE = q?.get('wtfreeze') === '1'

/** ?featfail=key[:chunk],…: features whose chunks fail to load (registry.ts), with how. */
export const FEATFAIL: ReadonlyMap<string, 'error' | 'chunk'> = new Map(
  (q?.get('featfail') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const [k, how] = s.split(':')
      return [k, how === 'chunk' ? 'chunk' : 'error'] as const
    }),
)

/** ?perf=1: frame-time stats in the console 5 s after ready (dev.ts). */
export const PERF = q?.get('perf') === '1'

declare const __CODEMAS_ROOT__: string
declare const __CODEMAS_HEAD__: string
/** The dev server's folder and its git HEAD when it started (vite.config.ts), for `__codemas.build()`. Outside Vite (node
 * tests) the names aren't defined, hence the typeof checks. */
export const BUILD: { root: string; head: string } = {
  root: typeof __CODEMAS_ROOT__ === 'string' ? __CODEMAS_ROOT__ : '',
  head: typeof __CODEMAS_HEAD__ === 'string' ? __CODEMAS_HEAD__ : 'unknown',
}

/** Whether a part of the world is rendered under the current ?focus (always true without it). */
export const shows = (part: string | number) => !FOCUS || FOCUS.includes(String(part))
