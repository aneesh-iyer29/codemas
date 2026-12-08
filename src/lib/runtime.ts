import * as THREE from 'three'
import { SPAWN } from './config'
import type { PlayerState } from './types'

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

export type Remote = { state: PlayerState; last: number; pos: THREE.Vector3; yaw: number }
export const remotes = new Map<string, Remote>()

/** Things the player can press E on. Registered by world components. */
export type Interactable = {
  id: string
  pos: THREE.Vector3
  radius: number
  label: () => string | null
  action: () => void
}
export const interactables = new Map<string, Interactable>()

export function registerInteractable(i: Interactable) {
  interactables.set(i.id, i)
  return () => {
    interactables.delete(i.id)
  }
}
