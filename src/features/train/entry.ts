/**
 * The train (FEATURES.md §2.14; build-central.md): the ride activity, the boarding prompts near every platform, the
 * riders' presence view, and the activity fetched ahead within 120 m of a platform. Codemas Central itself is
 * permanent world, drawn by the station sector (src/world/sectors/StationSector.tsx).
 */
import { lazy } from 'react'
import { TrainGlyph, prefetchActivity, prefetchNear } from '../../activity'
import type { ActivityDef, FeatureEntry } from '../../activity'
import { PLATFORM_ANCHORS, PLATFORM_MIDDLES } from './anchors'
import { registerTrainView } from './presenceView'
import type { TrainParams } from './types'

const train: ActivityDef<TrainParams> = {
  id: 'train',
  feature: 'train',
  title: 'On the train',
  exitLabel: 'Get off',
  badge: 'On the train',
  glyph: TrainGlyph,
  movement: 'pose',
  pointer: 'free',
  presence: 'event',
  policy: { menu: 'continue', map: 'continue', modal: 'continue', hidden: 'continue', unlock: 'continue' },
  touch: 'look',
  keys: ['KeyF'],
  load: () => import('./TrainActivity'),
}

export const entry: FeatureEntry = {
  key: 'train',
  activities: [train],
  boot() {
    const offView = registerTrainView()
    const offPrefetch = prefetchNear(PLATFORM_MIDDLES, 120, () => prefetchActivity('train'))
    if (import.meta.env.DEV) void import('./dev')
    return () => {
      offView()
      offPrefetch()
    }
  },
  World: lazy(() => import('./World')),
  near: PLATFORM_ANCHORS,
}
