import { lazy } from 'react'
import type { FeatureEntry } from '../types'
import { POI_X, POI_Z } from './plots'

/**
 * The gingerbread feature's registry entry (FEATURES.md §2.14, build-gingerbread change 2): the World (the Decorating
 * Tent at the bakery) mounts once the player comes within 450 m of the bakery. plots.ts imports nothing, so the entry
 * stays tiny.
 */
export const entry: FeatureEntry = {
  key: 'gingerbread',
  World: lazy(() => import('./place')),
  near: [{ x: POI_X, z: POI_Z, r: 450 }],
}
