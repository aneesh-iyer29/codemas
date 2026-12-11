import { lazy } from 'react'
import type { FeatureEntry } from '../types'

/**
 * The rail feature's registry entry (FEATURES.md §2.14, build-rail change 6): the ring line's World, mounted at boot
 * with no near latch and even while the feature is switched off, since its track, halts, crossings and bridges are
 * permanent world. Inside, `featureOn('rail')` gates only what moves. The World builds itself in idle time after
 * "ready" (src/world/rail/Rail.tsx).
 */
export const entry: FeatureEntry = {
  key: 'rail',
  World: lazy(() => import('../../world/rail/Rail')),
  always: true,
}
