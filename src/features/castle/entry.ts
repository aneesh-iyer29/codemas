/**
 * The castle feature's registry entry (FEATURES.md §2.14, build-castle.md): the great hall's snow pillars and the
 * pile at the end of their line. No activity and no HUD capsule: the World (mounted within 70 m of the hall) watches
 * for a soft landing in the pile. Main bundle, so only the anchor and the lazy parts live here.
 */
import { lazy } from 'react'
import { clockPos, faceTreeYaw } from '../../lib/config'
import type { FeatureEntry } from '../types'

// the great hall's middle: castle-local (0, −14.1), turned with the POI
const [cx, cz] = clockPos(11)
const yaw = faceTreeYaw(11)
const HALL_Z = -14.1

export const entry: FeatureEntry = {
  key: 'castle',
  boot: () => {
    if (import.meta.env.DEV) void import('./dev').then((m) => m.install())
  },
  World: lazy(() => import('./World')),
  near: [{ x: cx + HALL_Z * Math.sin(yaw), z: cz + HALL_Z * Math.cos(yaw), r: 70 }],
}
