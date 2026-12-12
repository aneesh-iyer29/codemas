/**
 * The game's one lane feed (laneFeed.ts over the real API, clock, events and sign-ins), shared by the lane (LaneWorld.tsx)
 * and the gallery's "Show on the lane". Kept apart from LaneWorld.tsx so the gallery doesn't load the lane's 3D code.
 */
import { kernel, onActivityEvent } from '../../activity'
import { now as clockNow } from '../../lib/clock'
import { SHOT } from '../../lib/devflags'
import { gingerbreadApi, sampleHearts } from './api'
import { onBakedHere } from './bakes'
import { createLaneFeed, type LaneFeed, type LaneMode } from './laneFeed'
import { PLOTS } from './plots'

/** Dev `?gbLane=demo|max|empty`; shots use the samples so they don't depend on anyone's houses. */
export function laneMode(): LaneMode {
  const q = import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('gbLane') : null
  if (q === 'demo' || q === 'max' || q === 'empty') return q
  return SHOT ? 'demo' : 'live'
}

let feed: LaneFeed | null = null
/** The game's lane feed, made on first use. */
export function laneFeed(): LaneFeed {
  return (feed ??= createLaneFeed({
    api: gingerbreadApi,
    slots: PLOTS.length,
    mode: laneMode(),
    now: () => clockNow().getTime(),
    later: (f, ms) => {
      const t = setTimeout(f, ms)
      return () => clearTimeout(t)
    },
    onEvent: (cb) => onActivityEvent('gb', () => cb()),
    onBakedHere,
    onUser: (cb) => kernel.onUser(() => cb()),
    sampleHearts: () => sampleHearts(),
    heaviest: () => import('./heaviest').then((m) => m.heaviestRows(PLOTS.length)),
  }))
}
