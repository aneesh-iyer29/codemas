/**
 * Map fast travel: a visited site, the tree or spawn, reached behind a quick fade. You land on the tree side of a
 * site, facing it, the way you'd walk in; at the tree you land on the spawn side, facing the trunk.
 */
import * as THREE from 'three'
import { fadeTeleport } from '../activity'
import { clockPos, faceTreeYaw, poiById, POI_RING, SPAWN } from '../lib/config'
import { useGame } from '../lib/store'
import { resumePointer } from '../ui/Menu'
import { groundHeight } from './shape'

/** Where a site's warp lands, in metres from its centre toward the tree. */
const SITE_STAND = 30
/** Where the tree's warp lands, in metres from the trunk toward spawn. */
const TREE_STAND = 24

export type WarpTarget = 'tree' | 'spawn' | string

/** The player's yaw looking from (x, z) toward (tx, tz): the camera looks down its own -z. */
function yawFacing(x: number, z: number, tx: number, tz: number) {
  return Math.atan2(-(tx - x), -(tz - z))
}

/** The standing point and facing for a target, or null for a site that doesn't exist. */
export function warpSpot(target: WarpTarget): { pos: THREE.Vector3; yaw: number } | null {
  let x: number, z: number, lx: number, lz: number
  if (target === 'tree') {
    const d = Math.hypot(SPAWN.x, SPAWN.z) || 1
    x = (SPAWN.x / d) * TREE_STAND
    z = (SPAWN.z / d) * TREE_STAND
    lx = 0
    lz = 0
  } else if (target === 'spawn') {
    x = SPAWN.x
    z = SPAWN.z
    lx = 0
    lz = 0
  } else {
    const poi = poiById(target)
    if (!poi) return null
    const [cx, cz] = clockPos(poi.hour, POI_RING)
    const yaw = faceTreeYaw(poi.hour)
    x = cx + Math.sin(yaw) * SITE_STAND
    z = cz + Math.cos(yaw) * SITE_STAND
    lx = cx
    lz = cz
  }
  return { pos: new THREE.Vector3(x, groundHeight(x, z), z), yaw: yawFacing(x, z, lx, lz) }
}

let busy = false

/**
 * Closes the map and fades the player to `target`. A site counts only once it's been visited. Says so in a toast
 * when the move is refused (the plaza is still locked, or there's nowhere to stand).
 */
export async function warpTo(target: WarpTarget): Promise<boolean> {
  const st = useGame.getState()
  if (busy || st.phase !== 'ready') return false
  if (target !== 'tree' && target !== 'spawn' && !st.visited.includes(target)) return false
  const spot = warpSpot(target)
  if (!spot) return false
  busy = true
  try {
    st.setMode('play')
    resumePointer()
    const ok = await fadeTeleport(spot.pos, spot.yaw)
    if (!ok) st.toast({ title: 'Can’t travel there yet', body: 'Try again once the gates open.', tone: 'plain' })
    return ok
  } finally {
    busy = false
  }
}
