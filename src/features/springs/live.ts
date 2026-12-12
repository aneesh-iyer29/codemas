/**
 * What the geyser activity (geyser.ts) shares with its in-world part, its HUD and the dev hooks: plain values written
 * once a frame, never React state. The HUD's few switches (the Land button) go through a tiny external store, set on
 * changes only.
 */
import type { useRapier } from '@react-three/rapier'
import type { AvatarPose } from '../../activity'
import { PH, type Phase } from './tuning'

type RapierWorld = ReturnType<typeof useRapier>['world']
type RapierApi = ReturnType<typeof useRapier>['rapier']

export const live = {
  /** A geyser run is under way (from enter to exit). */
  on: false,
  /** wait: on its way to the vent (a dev start); fly: in the air; down: touched down, settling for 0.3 s. */
  mode: 'fly' as 'wait' | 'fly' | 'down',
  ph: PH.glide as Phase,
  pose: 'glide' as AvatarPose,
  /** The canopy, 0 furled to 1 open: the pop at the apex, a fold, the touchdown's fold. */
  open: 0,
  /** −1..1, the body's roll into a turn (the presence view's lean), and the parasol's pitch, radians. */
  lean: 0,
  tilt: 0,
  /** The ride: seconds into the push, the ground it started from, its strength, start (worldNow ms) and hold end (s). */
  tau: 0,
  base: 0,
  s: 1,
  t0: 0,
  t2: 0,
  /** Feet and velocity after the last step, and the air under the feet. */
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  clear: Infinity,
  /** 120 Hz steps run this flight. */
  steps: 0,
  /** 0..0.55: the column's mist at the screen's edges while the camera is in the spray. */
  spray: 0,
}

// ---- the HUD's switches ----------------------------------------------------------------------------------------------
export type HudView = { land: boolean }
let view: HudView = { land: false }
const subs = new Set<() => void>()

export const hudView = (): HudView => view
export function subscribeHud(cb: () => void): () => void {
  subs.add(cb)
  return () => {
    subs.delete(cb)
  }
}
export function setHudView(patch: Partial<HudView>) {
  let changed = false
  for (const k in patch) if (patch[k as keyof HudView] !== view[k as keyof HudView]) changed = true
  if (!changed) return
  view = { ...view, ...patch }
  subs.forEach((f) => f())
}

/** The HUD's Land button: read (and cleared) by the activity's next update. */
export const asks = { land: false }

/** Rapier's world and API while a springs World is mounted (the activity's rays: the air below, the camera's reach). */
export const phys: { world: RapierWorld | null; rapier: RapierApi | null } = { world: null, rapier: null }
let physUsers = 0
/** A springs World inside Physics hands over Rapier's world; returns the release (the last one out clears it). */
export function bindPhys(world: RapierWorld, rapier: RapierApi): () => void {
  phys.world = world
  phys.rapier = rapier
  physUsers++
  let done = false
  return () => {
    if (done) return
    done = true
    if (--physUsers > 0) return
    physUsers = 0
    phys.world = null
    phys.rapier = null
  }
}

/**
 * The soak's shared state (soak.ts writes it; the monkeys, the prompts and the dev hooks read it). `lastSeat`,
 * `lastT0` and `left` keep the last soak, so its monkeys can walk home after you get out.
 */
export const soakLive = {
  on: false,
  seat: '',
  /** worldNow() ms when you sat down. */
  t0: 0,
  /** worldNow() ms when the last soak ended (0: none yet). */
  left: 0,
  lastSeat: '',
  lastT0: 0,
}

/** Dev: the soakers' World's readout (Soakers.tsx sets it while mounted; dev.ts's `monkeys()` calls it). */
export const soakDev: { read: (() => unknown) | null } = { read: null }
