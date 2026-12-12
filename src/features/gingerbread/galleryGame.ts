/**
 * The game's gallery store (galleryState.ts over the real API), "Show me on the lane" (build-gingerbread change 14) and
 * what Remove my house… changes outside the gallery, shared by the gallery activity (gallery.ts) and its panel
 * (GalleryPanel.tsx).
 */
import * as THREE from 'three'
import { fadeTeleport, kernel } from '../../activity'
import { groundHeight } from '../../world/shape'
import { gingerbreadApi, sampleHearts } from './api'
import { draftKey, serializeHouse } from './format'
import { createGallery } from './galleryState'
import { laneFeed } from './laneGame'
import { plateStand } from './laneSite'
import { PLOTS, POI_YAW, poiToWorld } from './plots'
import { setHasHouse } from './table'
import type { GbRow } from './types'

/** "Show me on the lane"'s fade: sugar white, at most 600 ms (gingerbread.md §1 "Seeing it"). */
export const SUGAR_WHITE = '#fff8ef'
const FADE_MS = 600

let store: ReturnType<typeof createGallery> | null = null
/** The game's gallery, made on first use. */
export function gameGallery(): ReturnType<typeof createGallery> {
  return (store ??= createGallery({
    api: gingerbreadApi,
    later: (f, ms) => {
      const t = setTimeout(f, ms)
      return () => clearTimeout(t)
    },
    sampleHearts: () => sampleHearts(),
    onHeart: (owner, hearted, hearts) => laneFeed().noteHeart(owner, hearted, hearts),
    onGone: (owner) => laneFeed().forget(owner),
    onRemoved: removedHere,
  }))
}

/**
 * Your house left the gallery and the lane (Remove my house…): this device keeps it as your draft, unless a draft of
 * yours already waits here (that one stays), so the table opens on it; the stations say Build again; the lane reads
 * again without it.
 */
function removedHere(row: GbRow) {
  const uid = kernel.userId()
  if (uid) {
    if (kernel.kv.read<unknown>(draftKey(uid), null) === null) {
      kernel.kv.write(draftKey(uid), { house: JSON.parse(serializeHouse(row.body)), baseRev: 0 })
    }
    setHasHouse(uid, false)
  }
  laneFeed().forget(row.owner)
}

/**
 * "Show me on the lane": `row` goes on its plot for you (where it already stands, or the visitor plot) and builds
 * while the screen fades; at the fade's midpoint fadeTeleport ends the gallery and stands you at that plot's plate,
 * facing the house. Resolves with whether you moved (false: the stand spot was refused, and the gallery stays).
 */
export function showOnLane(row: GbRow): Promise<boolean> {
  const slot = laneFeed().show(row)
  const st = plateStand(PLOTS[slot])
  const [x, z] = poiToWorld(st.x, st.z)
  return fadeTeleport(new THREE.Vector3(x, groundHeight(x, z), z), POI_YAW + st.yaw, { color: SUGAR_WHITE, ms: FADE_MS })
}
