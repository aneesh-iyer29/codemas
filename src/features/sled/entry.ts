/**
 * The sled feature's registry entry (FEATURES.md §2.14, build-sled.md): the `sled` activity, the red sled's prompt
 * ("Sled down the hill", by the house's front gate), the shut door's "Knock", how other riders look, and the
 * activity's chunk prefetched as you walk up to the house. The red sled itself, the sleds under other riders and the
 * house's door are the World (World.tsx, SledDoor.tsx).
 */
import { lazy } from 'react'
import * as THREE from 'three'
import { featureOn, prefetchActivity, prefetchNear, registerInteractable, registerPresenceView, SledGlyph, spotReach, startActivity } from '../../activity'
import type { ActivityDef, FeatureEntry } from '../../activity'
import { useGame } from '../../lib/store'
import { groundHeight } from '../../world/shape'
import { poiToWorld, SLED_SPOT } from '../../world/sectors/mill/anchors'
import { door, KNOCK } from './door'
import { doorOpenToday, noteLoad } from './state'

/** Dev and test starts (strings from `?activity=sled&…`, or values): see SledActivity.tsx. */
export type SledParams = {
  at?: string | number
  d?: string | number
  v?: string | number
  bot?: string | number | boolean
  assist?: string | number
  grade?: string | number
}

export const sledDef: ActivityDef<SledParams> = {
  id: 'sled',
  feature: 'sled',
  title: 'Sled run',
  exitLabel: 'Leave the run',
  badge: 'Sledding',
  glyph: SledGlyph,
  movement: 'pose',
  pointer: 'free',
  presence: 'move',
  policy: { menu: 'pause', map: 'pause', modal: 'pause', hidden: 'pause' },
  touch: 'halves',
  // a failed load counts toward opening the door for the day anyway (sled.md §3.9 "No hard locks")
  load: () =>
    import('./SledActivity').then(
      (m) => (noteLoad(true), m),
      (e: unknown) => {
        noteLoad(false)
        throw e
      },
    ),
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

/** The red sled (world), and the run's top, middle and bottom, for the World's mount and the chunk's prefetch. */
const SPOT = poiToWorld(SLED_SPOT.x, SLED_SPOT.z, { x: 0, z: 0 })
const POI = poiToWorld(0, 0, { x: 0, z: 0 })
const KNOCK_AT = poiToWorld(KNOCK.x, KNOCK.z, { x: 0, z: 0 })
const RUN = [
  { x: 730.5, z: -414.8 },
  { x: 640.6, z: -382.6 },
  { x: 577.3, z: -315.8 },
  { x: 482.0, z: -297.1 },
  { x: 401.8, z: -248.4 },
]

function boot() {
  const offs: (() => void)[] = []
  offs.push(
    registerInteractable({
      id: 'sled-start',
      pos: new THREE.Vector3(SPOT.x, groundHeight(SPOT.x, SPOT.z) + 0.3, SPOT.z),
      radius: 2.2,
      priority: 0,
      when: () => featureOn('sled'),
      label: () => 'Sled down the hill',
      action: () => void startActivity<SledParams>('sled', {}),
    }),
  )
  // the shut door: knocking says how to open it (the door itself, and whether it is shut, are SledDoor's)
  offs.push(
    registerInteractable({
      id: 'sled-knock',
      pos: new THREE.Vector3(KNOCK_AT.x, groundHeight(POI.x, POI.z) + KNOCK.y, KNOCK_AT.z),
      radius: KNOCK.radius,
      priority: 0,
      when: () => featureOn('sled') && door.mounted && door.shut,
      label: () => 'Knock',
      action: () =>
        useGame.getState().toast({
          title: 'The door is shut',
          body: 'Ride the red sled down the hill and it will open for you. The sled is by the front gate.',
        }),
    }),
  )
  // other riders sit on their sleds and lean with their steering
  offs.push(
    registerPresenceView('sled', {
      pose(r, out) {
        // no s yet: the ride's entry fade, still on foot by the gate
        if (typeof r.state.act?.s !== 'number') return
        const n = r.state.act.n
        out.pose = 'sled'
        out.lean = n && Number.isFinite(n[0]) ? clamp(n[0], -1, 1) : 0
        out.crouch = 0
      },
    }),
  )
  offs.push(prefetchNear([{ x: SPOT.x, z: SPOT.z }], 120, () => prefetchActivity('sled')))
  if (import.meta.env.DEV) devHooks()
  return () => offs.forEach((f) => f())
}

/**
 * Dev (`__codemas.sled`, next to the ride's own hooks): `reach(spotId, x, y, z)`, whether a hiding spot of the house
 * can be reached from POI-local feet (x, y, z); `door(open)`, forcing the door (true / false, null follows the day
 * record) and returning its state.
 */
function devHooks() {
  const w = window as unknown as { __codemas?: Record<string, unknown> }
  const dev = (w.__codemas ??= {})
  const v = new THREE.Vector3()
  dev.sled = {
    ...((dev.sled ?? {}) as Record<string, unknown>),
    reach: (spotId: string, x: number, y: number, z: number) => spotReach('mill', spotId, v.set(x, y, z)),
    door: (open?: boolean | null) => {
      if (open !== undefined) door.force = open
      return { force: door.force, record: doorOpenToday(), mounted: door.mounted, shut: door.shut }
    },
  }
}

export const entry: FeatureEntry = {
  key: 'sled',
  activities: [sledDef],
  boot,
  World: lazy(() => import('./World')),
  near: [{ x: POI.x, z: POI.z, r: 260 }, ...RUN.map((p) => ({ ...p, r: 220 }))],
}
