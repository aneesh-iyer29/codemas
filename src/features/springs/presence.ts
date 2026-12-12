/**
 * How other players' geyser flights look (springs.md §6.1–6.2, build-springs.md 3), registered at boot so remotes are
 * posed before the activity's chunk ever loads. The same view poses your own avatar in the chase camera, fed by the
 * activity's `presence()`.
 *
 * Soakers (`act {k: 'soak', o, t0}`) sit at their seat from the seat table, sunk to the chest, with a towel.
 *
 * `act {k: 'geyser', ph, s, t0, n}`: `ph` 0 ride, 1 glide, 2 fold, 3 land, 4 hop (tuning.ts PH); `s` the vent; `t0` when
 * the phase began (`worldNow()` ms); `n[0]` the ride's launch strength in percent. A rider climbs on the shared curve
 * from `t0` (`ascentY`, the push held to `rideHoldEndAt` that launch moment), so every client sees the same ascent
 * between the 5 Hz packets; a glider is dead-reckoned as every remote is, and leans into its turns by its sideways speed.
 */
import { registerPresenceView, WORLD_EPOCH_MS, worldNow, wrapAngle, type PresenceView, type Remote } from '../../activity'
import { seatOf } from '../../world/sectors/springs/seats'
import { ventAt, SKIN } from './sites'
import { ascentApex, ascentY, geyserT, GLIDE, hopApex, hopY, PH, rideHoldEndAt, SOAK } from './tuning'

/** The eye convention: the avatar's root (the feet) + 1.6 m. */
const EYE = 1.6
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

/** A ride's launch strength from its `n` (percent), 1 when absent or odd. */
export function strengthOf(n: readonly number[] | undefined): number {
  const v = n && n.length ? n[0] / 100 : 1
  return Number.isFinite(v) && v > 0.5 && v <= 1 ? v : 1
}

/** The body's roll into a turn, −1..1 (positive leans right): its sideways speed against its facing. */
export function leanOf(vx: number, vz: number, yaw: number): number {
  return clamp(((vx * Math.cos(yaw) - vz * Math.sin(yaw)) / GLIDE.speed) * 0.8, -1, 1)
}

/** Seconds into the geyser's cycle at a `worldNow()` moment (ms): a ride's launch, from its `t0`. */
export const cycleAt = (ms: number): number => geyserT((ms - WORLD_EPOCH_MS) / 1000)

/** When a ride launched at `t0` (worldNow ms) at strength s stops being pushed: every client's answer (tuning.ts). */
export const holdEndOf = (s: number, t0: number): number => rideHoldEndAt(s, cycleAt(t0))

const phaseOf = (r: Readonly<Remote>) => {
  const ph = r.state.act?.ph
  return typeof ph === 'number' ? ph : PH.glide
}

export const geyserView: PresenceView = {
  pose(r, out) {
    const act = r.state.act
    const ph = phaseOf(r)
    if (ph === PH.ride || ph === PH.hop) {
      out.pose = 'ride'
      out.lean = 0
      const vent = ventAt(act?.s)
      const t0 = act?.t0
      if (!vent || typeof t0 !== 'number') return
      const tau = (worldNow() - t0) / 1000
      if (ph === PH.ride) {
        const s = strengthOf(act?.n)
        // the push ends where the rider's own client ended it: from the launch moment alone (rideHoldEndAt)
        const t2 = holdEndOf(s, t0)
        if (tau >= 0 && tau <= ascentApex(s, t2).t) out.pos.y = vent.floor + SKIN + ascentY(tau, s, t2) + EYE
      } else if (tau >= 0 && tau <= hopApex().t) out.pos.y = vent.floor + SKIN + hopY(tau) + EYE
      return
    }
    out.pose = ph === PH.fold || ph === PH.land ? 'fold' : 'glide'
    out.lean = leanOf(r.vel.x, r.vel.z, out.yaw)
  },
  badge(r) {
    const ph = phaseOf(r)
    return ph === PH.ride || ph === PH.hop ? 'Riding the geyser' : null
  },
}

// ---- soakers (springs.md §6.1–6.2) ---------------------------------------------------------------------------------
/** The soak pose's pelvis stands 0.60 above the avatar's root (Avatar.tsx: the seat 0.45, the coat's 0.15 below it). */
const PELVIS = 0.6
/** How far a soaker's head turns with their look, either way. */
const HEAD = (40 * Math.PI) / 180

/** A soaker's eye point (avatar root + 1.6) at water level `water`: the hips 0.55 under, the shoulders at the surface. */
export const soakEyeY = (water: number): number => water - SOAK.hips - PELVIS + EYE

/**
 * `act {k: 'soak', o: seat, t0}`: the body at the seat from the seat table (never the dead-reckoned packet), sunk to
 * the chest and facing the seat's way, the head turning with their look within ±40°, the towel (World.tsx) in place
 * of the hat. An unknown seat leaves them where the packet puts them.
 */
export const soakView: PresenceView = {
  pose(r, out) {
    out.pose = 'soak'
    out.hide = true
    out.lean = 0
    out.crouch = 0
    const seat = seatOf(r.state.act?.o)
    if (!seat) return
    out.pos.set(seat.x, soakEyeY(seat.water), seat.z)
    out.headYaw = clamp(wrapAngle(r.yaw - seat.yaw), -HEAD, HEAD)
    out.yaw = seat.yaw
  },
}

/** Registers the springs views; returns the unregister. */
export function registerSpringsViews(): () => void {
  const a = registerPresenceView('geyser', geyserView)
  const b = registerPresenceView('soak', soakView)
  return () => {
    a()
    b()
  }
}
