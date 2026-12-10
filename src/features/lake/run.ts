/**
 * What the fishing session shares with its rig and HUD: `run` for per-frame values (read in frame loops, never through
 * React), `useFishUi` for what changes a few times a cast (phase, callouts, the reveal card).
 */
import * as THREE from 'three'
import { create } from 'zustand'
import type { FishState } from './sim'
import type { FishHole } from './holes'

export type Card = { title: string; body: string; meta?: string; tone: 'gift' | 'golden' | 'plain' | 'error' }

export type FishUi = {
  /** PH while fishing, −1 otherwise. */
  phase: number
  callout: { text: string; big: boolean; id: number } | null
  card: Card | null
  tip: string | null
  touch: boolean
  /** The first-catch cutaway's caption while it plays (fishing.md §7), else null. */
  caption: string | null
}
export const useFishUi = create<FishUi>(() => ({ phase: -1, callout: null, card: null, tip: null, touch: false, caption: null }))

let calloutId = 0
export function callout(text: string, big = false): void {
  useFishUi.setState({ callout: { text, big, id: ++calloutId } })
}

export const run = {
  active: false,
  hole: null as FishHole | null,
  sim: null as FishState | null,
  /** The seated eye (world), the body's yaw (facing the hole), the look's yaw offset and pitch. */
  eye: new THREE.Vector3(),
  body: 0,
  yaw: 0,
  pitch: 0,
  coat: '#c8324a',
  /** 0 none, 1 the frost beat (the catch hangs in front of you, waiting for the tree), 2 the card. */
  reveal: 0,
  revealT: 0,
  /** What came up: KIND, its wrap, and whether the tree made it golden. */
  kind: 0,
  wrap: 0,
  golden: false,
  /** Bumped when a new catch comes up (the rig rebuilds the catch's mesh). */
  catchId: 0,
  /** Seconds since the gift began its flight to the tree (−1: none). */
  flyT: -1,
}

/** Hole index → the username of the remote fishing there (filled by the holes' frame step). */
export const takenBy = new Map<number, string>()
