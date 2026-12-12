/**
 * The soaking prompts (springs.md §3.8, §7.2): one for each POI pool and one for the cedar tub. Each shows within
 * 1.6 m of its pool's rim (the distance to the ellipse) with your feet within 1.2 m of the water, and seats you in the
 * pool's nearest free seat: "Soak in the pool", "Soak in the tub", or "This pool is full" when another player holds
 * every seat (shown disabled, as the geyser's status lines are, until prompts have a key-less form).
 */
import * as THREE from 'three'
import { featureOn, registerInteractable, startActivity } from '../../activity'
import type { PromptLabel } from '../../activity'
import { player } from '../../lib/runtime'
import { SOAK_POOLS, rimDistance, type SoakPool, type SoakSeat } from '../../world/sectors/springs/seats'
import type { SoakParams } from './defs'
import { nearestFreeSeat, remoteSitters, type Sitter } from './seating'
import { SOAK } from './tuning'

const EYE = 1.6
const sitters: Sitter[] = []
const taken = new Set<string>()

/** The pool's free seat nearest you, or null when every one is taken. */
export function freeSeatNear(pi: number, x: number, z: number): SoakSeat | null {
  remoteSitters(sitters)
  taken.clear()
  for (const s of sitters) taken.add(s.seat)
  return nearestFreeSeat(pi, x, z, taken)
}

/** Whether you're close enough to get into pool `p`: by its rim, and not a terrace above or below it. */
export function inReach(p: SoakPool, x: number, feetY: number, z: number): boolean {
  return Math.abs(feetY - p.water) <= SOAK.dy && rimDistance(p, x, z) <= SOAK.enter
}

export function registerSoakPrompts(): () => void {
  const offs = SOAK_POOLS.map((p, pi) =>
    registerInteractable({
      id: `springs-soak-${p.key}`,
      pos: new THREE.Vector3(p.x, p.water, p.z),
      radius: Math.max(p.rx, p.rz) + SOAK.enter + 0.5,
      // the label measures the real reach (the rim, the water's height); the band only has to let it through
      band: [-SOAK.dy - 0.1, SOAK.dy + 0.1],
      when: () => featureOn('springs'),
      label: (): PromptLabel => {
        const feet = player.pos.y - EYE
        if (!inReach(p, player.pos.x, feet, player.pos.z)) return null
        if (!freeSeatNear(pi, player.pos.x, player.pos.z)) return { text: 'This pool is full', disabled: true }
        return p.label === 'tub' ? 'Soak in the tub' : 'Soak in the pool'
      },
      action: () => {
        const seat = freeSeatNear(pi, player.pos.x, player.pos.z)
        if (seat) void startActivity<SoakParams>('soak', { seat: seat.id })
      },
    }),
  )
  return () => offs.forEach((f) => f())
}
