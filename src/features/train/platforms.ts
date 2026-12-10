/**
 * The boarding prompts (train.md §3.4; build-central.md change 4): one per platform, "Take the train" (E) while you
 * stand on it, which starts the activity with the destination picker. Registered by the feature's World, so none
 * exist until the player nears a station, and none with the rail switched off (no trains run then).
 *
 * The spawn lock: every platform lies outside the spawn plaza (tests/train/platforms.test.ts checks it), so a locked
 * player never reaches one. Should one be reached anyway, the prompt says when trains start and does nothing.
 */
import * as THREE from 'three'
import { featureOn, registerInteractable, startActivity } from '../../activity'
import { dayDateLabel } from '../../lib/config'
import { player } from '../../lib/runtime'
import { spawnLocked } from '../../lib/spawnLock'
import { STOPS } from '../../world/rail/timetable'
import { platformAt, platformMid } from './rules'
import type { TrainParams } from './types'

/** Whether the train can be taken here at all right now (both switches on). */
export const trainsRun = () => featureOn('train') && featureOn('rail')

/** The stop whose platform the player stands on, −1 for none (eye convention: standing feet are eye − 1.65). */
export const playerPlatform = () => platformAt(player.pos.x, player.pos.y - 1.65, player.pos.z)

export function registerPlatformPrompts(): () => void {
  const offs: (() => void)[] = []
  for (let j = 0; j < STOPS.length; j++) {
    const m = platformMid(j)
    const stop = STOPS[j].id
    offs.push(
      registerInteractable({
        id: `train-${stop}`,
        pos: new THREE.Vector3(m.x, m.y, m.z),
        radius: m.r,
        when: () => trainsRun() && playerPlatform() === j,
        label: () => (spawnLocked() ? { text: `Trains run from ${dayDateLabel(1)}`, disabled: true } : 'Take the train'),
        action: () => {
          if (spawnLocked() || !trainsRun()) return
          void startActivity<TrainParams>('train', { stop })
        },
      }),
    )
  }
  return () => {
    for (const off of offs) off()
  }
}
