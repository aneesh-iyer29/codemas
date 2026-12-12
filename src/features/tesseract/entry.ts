/**
 * The tesseract feature's registry entry (FEATURES.md §2.14, build-tesseract.md): the `float` activity ("Behind the
 * shelves"), how other floaters look, the pocket's chunk prefetched as you walk up to the library, and the World host
 * the pocket mounts in. The secret door itself is drawn by the library (places/Library.tsx mounts Door.tsx).
 */
import { lazy } from 'react'
import * as THREE from 'three'
import { ArrowDownGlyph, ArrowUpGlyph, BookGlyph, prefetchActivity, prefetchNear, registerPresenceView, teleportPlayer } from '../../activity'
import type { ActivityDef, FeatureEntry } from '../../activity'
import { player } from '../../lib/runtime'
import { DOOR, POI, POI_YAW, ROOM, toLocal, toWorld, yawToWorld } from './constants'
import { door, pocket } from './state'

/** `?activity=float&…` (strings) or values: `from` says who started it; `float: '6dof'` flies along the view's pitch. */
export type FloatParams = { from?: string; float?: string }

export const floatDef: ActivityDef<FloatParams> = {
  id: 'float',
  feature: 'tesseract',
  title: 'Behind the shelves',
  exitLabel: 'Step out',
  badge: 'Behind the shelves',
  glyph: BookGlyph,
  movement: 'pose',
  pointer: 'lock',
  presence: 'event',
  policy: { menu: 'pause', map: 'pause', modal: 'pause', hidden: 'pause', unlock: 'pause' },
  touch: 'stick',
  touchButtons: [
    { id: 'up', label: 'Float up', glyph: ArrowUpGlyph, hold: true },
    { id: 'down', label: 'Float down', glyph: ArrowDownGlyph, hold: true },
  ],
  crosshair: true,
  load: () => import('./Pocket'),
}

/** The door's foot, in the world: the prefetch's anchor. */
const DOOR_AT = toWorld(0, 0, DOOR.front, new THREE.Vector3())

function boot() {
  const offs: (() => void)[] = []
  // other floaters drift gently where they are (the default view dead-reckons their position between packets)
  offs.push(
    registerPresenceView('float', {
      pose(r, out) {
        out.pose = 'float'
        out.lean = 0
        out.crouch = 0
        out.pos.y += Math.sin(performance.now() * 0.0016 + (r.actAt % 1000) * 0.0063) * 0.06
      },
    }),
  )
  offs.push(
    // the module's chunk and the scene's (the World host loads that one): a failure is logged, and loads on entry
    prefetchNear([{ x: DOOR_AT.x, z: DOOR_AT.z }], 60, () => Promise.all([prefetchActivity('float'), import('./PocketScene')])),
  )
  if (import.meta.env.DEV) devHooks()
  return () => offs.forEach((f) => f())
}

/** Dev: `?tessdoor=open` holds the door open, and `__codemas.tesseract` has the helpers below. */
function devHooks() {
  if (new URLSearchParams(location.search).get('tessdoor') === 'open') door.force = true
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  const dev = (w.__codemas ??= {})
  const v = new THREE.Vector3()
  dev.tesseract = {
    ...((dev.tesseract ?? {}) as Record<string, unknown>),
    /** The door as this player sees it; door(true | false) forces it open or shut, door(null) lets it follow the walker. */
    door: (open?: boolean | null) => {
      if (open !== undefined) door.force = open
      return { ...door }
    },
    pocket: () => ({ ...pocket }),
    /** The library's frame: its pad's centre and yaw. */
    poi: () => ({ ...POI, yaw: POI_YAW }),
    /** A POI-local point in the world (drop 400 for a pocket-local one). */
    world: (x: number, y: number, z: number, drop = 0) => toWorld(x, y, z, v, drop).toArray(),
    /** The player's eye, POI-local (drop 400 while floating gives it pocket-local). */
    local: (drop = 0) => toLocal(player.pos.x, player.pos.y, player.pos.z, v, drop).toArray(),
    /** Stand in the reading room `dist` m in front of the door, facing it. */
    goDoor: (dist = 3) => teleportPlayer(toWorld(0, ROOM.floor, DOOR.front + dist, new THREE.Vector3()), yawToWorld(0), { pitch: 0 }),
    /** While floating: put the eye at a pocket-local point, looking along a local yaw (π faces home) and pitch. */
    float: async (x: number, y: number, z: number, yaw = Math.PI, pitch = 0) => (await import('./Pocket')).devPlace(x, y, z, yaw, pitch),
    /** The float's phase, eye (pocket-local), view and metres floated, the lattice's cell, the aimed book, the pushes. */
    floating: async () => (await import('./Pocket')).devState(),
    /** Pushes the book the view aims at, as E would. */
    pushAt: async () => (await import('./Pocket')).devPushAt(),
    /** Starts every pushed book home now (the rewind without the 40 s wait); returns how many. */
    rewind: async () => (await import('./Pocket')).devRewind(),
  }
}

export const entry: FeatureEntry = {
  key: 'tesseract',
  activities: [floatDef],
  boot,
  World: lazy(() => import('./World')),
}
