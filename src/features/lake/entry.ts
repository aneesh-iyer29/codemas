/**
 * The lake feature's registry entry (FEATURES.md §2.14, build-lake.md): the `fish` activity, its prompts and remote view
 * at boot, and the World (the pile under the tree and the holes' dynamics), mounted at boot because the pile shows from
 * the clearing.
 */
import { lazy } from 'react'
import * as THREE from 'three'
import { FishGlyph, forEachRemote, prefetchActivity, prefetchNear, registerInteractable, registerPresenceView, startActivity } from '../../activity'
import type { ActivityDef, FeatureEntry } from '../../activity'
import { clusters, fishingHoles } from './holes'

export type FishParams = { hole?: string }

export const fishDef: ActivityDef<FishParams> = {
  id: 'fish',
  feature: 'lake',
  title: 'Fishing',
  exitLabel: 'Stop fishing',
  badge: 'Fishing',
  glyph: FishGlyph,
  movement: 'pose',
  pointer: 'lock',
  presence: 'event',
  touch: 'stick',
  load: () => import('./session'),
}

/** The username of whoever is fishing at hole `i` right now (another player or a demo bot), or null. */
export function fisherAt(i: number): string | null {
  let who: string | null = null
  forEachRemote((_id, _pose, r) => {
    const a = r.state.act
    if (!who && a?.k === 'fish' && a.s === i) who = r.state.username || 'Someone'
  })
  return who
}

function boot() {
  const offs: (() => void)[] = []
  const holes = fishingHoles()
  holes.forEach((h, i) => {
    offs.push(
      registerInteractable({
        id: `fish-${h.id}`,
        pos: new THREE.Vector3(h.seat[0], h.y, h.seat[1]),
        radius: 2.2,
        priority: 0,
        label: () => {
          const who = fisherAt(i)
          return who ? { text: `${who} is fishing here`, disabled: true } : 'Fish for gifts'
        },
        action: () => {
          if (fisherAt(i)) return
          void startActivity<FishParams>('fish', { hole: h.id })
        },
      }),
    )
  })
  // others at a hole: seated on its seat, facing the hole (the rod is drawn by the holes' part of the World)
  offs.push(
    registerPresenceView('fish', {
      pose(r, out) {
        const h = holes[r.state.act?.s ?? -1]
        if (!h) return
        out.pos.set(h.seat[0], h.seatY + 1.15, h.seat[1])
        out.yaw = h.face
        out.pitch = -0.4
        out.pose = 'sit'
        out.lean = 0
        out.crouch = 0
        out.headYaw = 0
      },
    }),
  )
  // the session's chunk loads as you walk up to the corner
  offs.push(prefetchNear(clusters(), 60, () => prefetchActivity('fish')))
  return () => offs.forEach((f) => f())
}

export const entry: FeatureEntry = {
  key: 'lake',
  activities: [fishDef],
  boot,
  World: lazy(() => import('./World')),
  Hud: lazy(() => import('./GiftTag')),
}
