/**
 * The springs activities' defs (FEATURES.md §2.3, build-springs.md 1): cheap, registered at boot from entry.ts. Their
 * modules load on the first start, or earlier from `prefetchActivity` near the geyser and the pools.
 */
import { Glyph } from '../../activity'
import type { ActivityDef } from '../../activity'

/**
 * A geyser start (strings from `?activity=geyser&…` work too).
 * - A ride: `vent` ('great' or 0), with `t0` (the burst's or the step-in's `worldNow()` ms) and `s` (the launch
 *   strength, 1 or 0.85) from the launch detector. Without them (a dev start) it rides from now at full strength,
 *   after a teleport onto the vent if you aren't on it.
 * - A catch: `phase: 'glide'` with the fall's velocity `vy`, `vx`, `vz` (m/s): the parasol opens where you are.
 */
export type GeyserParams = {
  vent?: string | number
  phase?: string
  t0?: string | number
  s?: string | number
  vx?: string | number
  vy?: string | number
  vz?: string | number
}

/** A red paper parasol, open. */
export const ParasolGlyph = (p: { size?: number }) => (
  <Glyph {...p}>
    <path d="M3 11.5a9 6.5 0 0 1 18 0Z" />
    <path d="M12 5v14.5" />
    <path d="M12 14 6.5 11.5M12 14l5.5-2.5" />
  </Glyph>
)

export const geyserDef: ActivityDef<GeyserParams> = {
  id: 'geyser',
  feature: 'springs',
  title: 'Geyser ride',
  exitLabel: 'Land',
  badge: 'Gliding',
  glyph: ParasolGlyph,
  movement: 'motor',
  pointer: 'keep',
  presence: 'move',
  policy: { menu: 'continue', map: 'continue', modal: 'continue', hidden: 'continue', unlock: 'continue' },
  touch: 'stick',
  // flying over a site finds it (build-springs.md 1)
  allowDiscovery: true,
  load: () => import('./geyser'),
}

/** A soak start: `seat`, an id ('poi-lower-a') or a table index (3, 'poi-3'); without one, the seat nearest you. */
export type SoakParams = { seat?: string | number }

/** Steam rising off a pool. */
export const SteamGlyph = (p: { size?: number }) => (
  <Glyph {...p}>
    <path d="M4 17.5c2.7 1.6 13.3 1.6 16 0" />
    <path d="M8.5 13c-1-1.4 1-2.6 0-4s1-2.6 0-4" />
    <path d="M12.5 13c-1-1.4 1-2.6 0-4s1-2.6 0-4" />
    <path d="M16.5 13c-1-1.4 1-2.6 0-4s1-2.6 0-4" />
  </Glyph>
)

export const soakDef: ActivityDef<SoakParams> = {
  id: 'soak',
  feature: 'springs',
  title: 'Soaking',
  exitLabel: 'Get out',
  badge: 'Soaking',
  glyph: SteamGlyph,
  movement: 'pose',
  pointer: 'keep',
  presence: 'event',
  policy: { menu: 'continue', map: 'continue', modal: 'continue', hidden: 'continue', unlock: 'continue' },
  touch: 'look',
  load: () => import('./soak'),
}
