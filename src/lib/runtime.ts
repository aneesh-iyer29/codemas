import * as THREE from 'three'
import { SPAWN } from './config'
import type { PlayerState } from './types'
import type { ActivityId } from '../activity/types'

// Per-frame state shared between components without going through React.
export const player = {
  pos: new THREE.Vector3(SPAWN.x, 2, SPAWN.z),
  yaw: SPAWN.yaw,
  pitch: 0.2, // start looking up a little, so the tree rises over the board
  moving: false,
  grounded: true,
  speed: 0,
}

export const keys = new Set<string>()

/** Where the gift being carried home is right now, so the camera can follow it. Written by HiddenGifts. */
export const flight = { active: false, pos: new THREE.Vector3(), target: new THREE.Vector3() }

/** Another player as this tab sees them (FEATURES.md §2.9). Written by presence (src/activity/presence.ts). */
export type Remote = {
  /** The latest validated packet. */
  state: PlayerState
  /** performance.now() when it arrived. */
  last: number
  /** Where the default view draws them (the eye convention: avatar root + 1.6), dead-reckoned and smoothed. */
  pos: THREE.Vector3
  yaw: number
  /** The packet's velocity (m/s). */
  vel: THREE.Vector3
  /** performance.now() when `act.k` last changed (the first packet counts). */
  actAt: number
  /** Demo bots and ghosts (`bot:` and `ghost:` ids): never counted in remoteCount and never timed out. */
  bot: boolean
}
export const remotes = new Map<string, Remote>()

/**
 * What a prompt says: a plain string (shown with E), or text with its own key, a disabled or pending look (an
 * activity still loading), and a ring (its value comes from `setPromptRing`). null = no prompt here right now.
 */
export type PromptLabel = string | { text: string; key?: string; disabled?: boolean; ring?: boolean; pending?: boolean } | null

/** Things the player can press E on. Registered by world components; resolved by `resolvePrompt` (src/activity/prompts.ts). */
export type Interactable = {
  id: string
  pos: THREE.Vector3
  radius: number
  /** band (default): horizontal distance ≤ radius and pos.y inside the band; sphere: 3D distance from the eye ≤ radius. */
  reach?: 'band' | 'sphere'
  /** Band limits from the player's feet, default [−0.5, 2.2] m: no prompts through floors. */
  band?: [number, number]
  /** Unfound gifts and presents 10; features 0 (the default); a found gift's Reopen −1. */
  priority?: number
  /** Default ['world']: live only with no activity. */
  modes?: (ActivityId | 'world')[]
  /** A cheap gate. */
  when?: () => boolean
  /** Existing string labels keep working. */
  label: () => PromptLabel
  /** E, or a tap on the touch prompt. */
  action: () => void
}
export const interactables = new Map<string, Interactable>()

export function registerInteractable(i: Interactable) {
  interactables.set(i.id, i)
  return () => {
    // only this registration: a newer one under the same id stays
    if (interactables.get(i.id) === i) interactables.delete(i.id)
  }
}
