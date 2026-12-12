/**
 * How other riders look (train.md §6.1–6.2): in their seat, or standing on the rear balcony or the footplate, posed
 * every frame from this client's own rail clock, so a rider is always inside the coach as this client draws it, with
 * no lag at 12 m/s. The packet's `p` is ignored while `act.s` names a seat.
 *
 * `act`: `{ k: 'train', ph, s, t0 }`, where ph is 0 riding, 1 boarding, 2 alighting, 3 on the platform choosing or
 * waiting (they stand there, so the default walk view draws them), `s` is train × 100 + seat (seatCode.ts), and
 * `t0` is when they sat in that seat (`worldNow()` ms): riders take seats nobody shows, and in a clash the earlier
 * claim keeps it (rules.ts freeSeat and yieldSeat).
 *
 * Registered from entry.ts `boot()`, so it lives in the main bundle: it imports only the rail timetable (main bundle
 * already) and the decoder.
 */
import * as THREE from 'three'
import { featureOn, registerPresenceView, type PresenceView } from '../../activity'
import { railNow, seatPose } from '../../world/rail/timetable'
import { decodeSeat } from './seatCode'

const ref = { train: 0, seat: 0 }
const at = { pos: new THREE.Vector3(), yaw: 0 }

export const PH_RIDE = 0, PH_BOARD = 1, PH_ALIGHT = 2, PH_PLATFORM = 3

const view: PresenceView = {
  pose(r, out) {
    const act = r.state.act
    if (!act || act.ph === PH_PLATFORM) return
    // with the rail switched off here there's no train to seat them in: the default view stands them where they
    // boarded, where a rider's body stays parked
    if (!featureOn('rail')) return
    if (!decodeSeat(act.s, ref)) return
    seatPose(ref, railNow(), at)
    out.pos.set(at.pos.x, at.pos.y + 1.6, at.pos.z)
    out.yaw = at.yaw
    out.pitch = 0
    out.headYaw = 0
    out.pose = ref.seat >= 90 ? 'stand' : 'sit'
    out.lean = 0
    out.crouch = 0
    out.prop = null
  },
  badge(r) {
    return r.state.act?.ph === PH_PLATFORM ? 'Waiting for a train' : null
  },
}

let off: (() => void) | null = null

/** Idempotent: entry.ts boot() calls it once while the feature is on. */
export function registerTrainView(): () => void {
  off ??= registerPresenceView('train', view)
  return () => {
    off?.()
    off = null
  }
}
